import { execFile, type ChildProcess, type ExecFileException } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { homedir, hostname } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { commandPath } from './work-sandbox.mjs';

const STREAMING_TYPES = new Set(['pull_progress', 'image_push_progress', 'build_log', 'exec_output', 'log', 'xray_event']);
const HOST_NAME = /^(?!-)[A-Za-z0-9._@-]{1,120}$/;

const PYTHON_GRAVITON_BRIDGE = [
  'import json,os,socket,sys',
  "sock_path=os.path.expanduser(os.environ.get('GRAVITON_SOCKET','~/Library/Application Support/Graviton/gravitond.sock'))",
  "stream_types={'pull_progress','image_push_progress','build_log','exec_output','log','xray_event'}",
  'req=sys.stdin.readline()',
  's=socket.socket(socket.AF_UNIX)',
  's.connect(sock_path)',
  's.sendall(req.encode())',
  'f=s.makefile("r",encoding="utf-8",errors="replace")',
  'for line in f:',
  ' line=line.strip()',
  ' if not line: continue',
  ' print(line,flush=True)',
  ' try:',
  '  obj=json.loads(line)',
  '  if obj.get("type") not in stream_types: break',
  ' except Exception:',
  '  break',
].join('\n');

export interface GravitonFrame<T = any> {
  type: string;
  data?: T;
}

export interface GravitonHostEntry {
  name: string;
  label: string;
  local: boolean;
  address?: string;
  port?: number;
  hostName?: string;
  isDefault?: boolean;
}

export interface GravitonRequestResult<T = any> {
  frames: GravitonFrame[];
  terminal: GravitonFrame<T>;
}

export type GravitonCaller = (
  host: string,
  method: string,
  params?: Record<string, unknown>,
  options?: { timeout?: number },
) => Promise<GravitonRequestResult>;

export function defaultGravitonSocketPath(): string {
  return process.env.GRAVITON_SOCKET || join(homedir(), 'Library', 'Application Support', 'Graviton', 'gravitond.sock');
}

export function defaultGravitonHostsPath(): string {
  return process.env.GRAVITON_HOSTS || join(homedir(), 'Library', 'Application Support', 'Graviton', 'hosts.json');
}

export function readGravitonHosts(hostsPath = defaultGravitonHostsPath()): { defaultHost: string; hosts: GravitonHostEntry[] } {
  const localName = hostname().replace(/\.local$/i, '') || 'local';
  const local: GravitonHostEntry = {
    name: 'local',
    label: localName,
    local: true,
    address: 'local gravitond',
    hostName: localName,
  };
  try {
    if (!existsSync(hostsPath)) return { defaultHost: 'local', hosts: [local] };
    const parsed = JSON.parse(readFileSync(hostsPath, 'utf8')) as {
      default?: string;
      hosts?: Array<{ name?: string; address?: string; port?: number; host_name?: string; service_name?: string }>;
    };
    const list: GravitonHostEntry[] = [local];
    for (const h of parsed?.hosts || []) {
      const name = String(h?.name || '').trim();
      if (!name || name === 'local') continue;
      list.push({
        name,
        label: `${name}${h.address ? ` (${h.address})` : ''}`,
        local: false,
        address: h.address ? String(h.address).trim() : undefined,
        port: typeof h.port === 'number' ? h.port : undefined,
        hostName: h.host_name || h.service_name || undefined,
        isDefault: parsed.default === name,
      });
    }
    return { defaultHost: parsed?.default && list.some(x => x.name === parsed.default) ? parsed.default : 'local', hosts: list };
  } catch {
    return { defaultHost: 'local', hosts: [local] };
  }
}

export function findGravBinary(): string {
  const candidates = [
    join(homedir(), '.local', 'bin', 'grav'),
    '/opt/homebrew/bin/grav',
    '/usr/local/bin/grav',
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return 'grav';
}

export function gravitonSocketRequest(
  socketPath: string,
  payload: { method: string; params?: Record<string, unknown> },
  { timeout = 30000 }: { timeout?: number } = {},
): Promise<GravitonRequestResult> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const frames: GravitonFrame[] = [];
    const done = (error: Error | null, value?: GravitonRequestResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket.destroy(); } catch {}
      error ? reject(error) : resolve(value as GravitonRequestResult);
    };
    const socket = createConnection(socketPath);
    let buffer = '';
    const timer = setTimeout(() => done(new Error('Graviton timed out waiting for gravitond.')), timeout);
    socket.on('error', (error: NodeJS.ErrnoException) => {
      const msg = error.code === 'ENOENT' || error.code === 'ECONNREFUSED'
        ? 'Graviton engine isn’t running on this Mac.'
        : error.message;
      done(Object.assign(new Error(msg), { code: error.code, missing: error.code === 'ENOENT' }));
    });
    socket.on('connect', () => {
      socket.write(`${JSON.stringify(payload)}\n`);
    });
    const processLine = (raw: string): boolean => {
      const line = raw.trim();
      if (!line) return false;
      let frame: GravitonFrame;
      try {
        frame = JSON.parse(line) as GravitonFrame;
      } catch {
        done(new Error('Graviton returned unreadable JSON.'));
        return true;
      }
      frames.push(frame);
      if (!STREAMING_TYPES.has(frame.type)) {
        if (frame.type === 'error') {
          done(new Error(String(frame.data?.message || 'Graviton returned an error.')));
        } else {
          done(null, { frames, terminal: frame });
        }
        return true;
      }
      return false;
    };
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      while (!settled) {
        const nl = buffer.indexOf('\n');
        if (nl < 0) break;
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        if (processLine(line)) return;
      }
    });
    socket.on('end', () => {
      if (settled) return;
      if (buffer.trim()) {
        processLine(buffer);
        if (settled) return;
      }
      const last = frames.at(-1);
      if (last) {
        done(null, { frames, terminal: last });
      } else {
        done(new Error('Graviton closed the connection before answering.'));
      }
    });
  });
}

export type SshExec = (
  file: string,
  args: readonly string[],
  options: { env: NodeJS.ProcessEnv; timeout: number; maxBuffer: number; encoding: 'utf8' },
  callback: (error: ExecFileException | null, stdout: string, stderr: string) => void,
) => ChildProcess;

export function sshGravitonSocketRequest(
  hostTarget: string,
  payload: { method: string; params?: Record<string, unknown> },
  { timeout = 45000, exec = execFile }: { timeout?: number; exec?: SshExec } = {},
): Promise<GravitonRequestResult> {
  if (!HOST_NAME.test(hostTarget)) {
    return Promise.reject(new Error(`Invalid Graviton remote host: ${hostTarget}`));
  }
  return new Promise((resolve, reject) => {
    const b64 = Buffer.from(PYTHON_GRAVITON_BRIDGE, 'utf8').toString('base64');
    const args = ['-T', '-o', 'LogLevel=ERROR', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', hostTarget, `python3 -c "import base64;exec(base64.b64decode('${b64}'))"`];
    const child = exec('ssh', args, { env: { ...process.env, PATH: commandPath() }, timeout, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' }, (error, stdout, stderr) => {
      if (error) {
        const msg = String(stderr || error.message).trim();
        reject(new Error(/No such file|Connection refused/i.test(msg) ? `Graviton isn’t running on ${hostTarget}.` : msg || `Couldn’t reach Graviton on ${hostTarget}.`));
        return;
      }
      const lines = String(stdout || '').split('\n').map(l => l.trim()).filter(Boolean);
      if (!lines.length) {
        reject(new Error(`Graviton on ${hostTarget} closed without answering.`));
        return;
      }
      const frames: GravitonFrame[] = [];
      for (const line of lines) {
        try {
          frames.push(JSON.parse(line) as GravitonFrame);
        } catch {
          reject(new Error(`Graviton on ${hostTarget} returned unreadable JSON.`));
          return;
        }
      }
      const terminal = frames.at(-1)!;
      if (terminal.type === 'error') {
        reject(new Error(String(terminal.data?.message || `Graviton on ${hostTarget} returned an error.`)));
        return;
      }
      resolve({ frames, terminal });
    });
    child.stdin?.end(`${JSON.stringify(payload)}\n`);
  });
}

function cleanStr(v: unknown, what: string, max = 512): string {
  const s = String(v ?? '').trim();
  if (!s || s.length > max) throw new Error(`Give a valid ${what}.`);
  return s;
}

function optStr(v: unknown, max = 512): string | undefined {
  if (v == null) return undefined;
  const s = String(v).trim();
  return s ? s.slice(0, max) : undefined;
}

function strList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(x => String(x ?? '').trim()).filter(Boolean);
  if (typeof v === 'string') return v.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  return [];
}

export interface GravitonOptions {
  call?: GravitonCaller | null;
  socketPath?: string;
  hostsPath?: string;
}

export class Graviton {
  socketPath: string;
  hostsPath: string;
  private customCall: GravitonCaller | null;

  constructor({ call = null, socketPath = defaultGravitonSocketPath(), hostsPath = defaultGravitonHostsPath() }: GravitonOptions = {}) {
    this.customCall = call;
    this.socketPath = socketPath;
    this.hostsPath = hostsPath;
  }

  hosts(): { defaultHost: string; hosts: GravitonHostEntry[] } {
    return readGravitonHosts(this.hostsPath);
  }

  private resolveSshTarget(host: string): string | null {
    const clean = String(host || 'local').trim();
    if (!clean || clean === 'local') return null;
    const envKey = `GRAVITON_SSH_HOST_${clean.replace(/[^A-Za-z0-9]/g, '_').toUpperCase()}`;
    if (process.env[envKey]) return process.env[envKey]!;
    const { hosts } = this.hosts();
    const match = hosts.find(h => h.name === clean || h.address === clean || h.hostName === clean);
    return match?.address || clean;
  }

  async rpc(host = 'local', method: string, params?: Record<string, unknown>, { timeout = 30000 }: { timeout?: number } = {}): Promise<GravitonRequestResult> {
    if (this.customCall) return this.customCall(host, method, params, { timeout });
    const payload = params === undefined ? { method } : { method, params };
    const sshHost = this.resolveSshTarget(host);
    if (!sshHost) return gravitonSocketRequest(this.socketPath, payload, { timeout });
    return sshGravitonSocketRequest(sshHost, payload, { timeout });
  }

  private async data<T = any>(host: string, method: string, params?: Record<string, unknown>, options?: { timeout?: number }): Promise<T> {
    const res = await this.rpc(host, method, params, options);
    return res.terminal.data as T;
  }

  /* ── reads ── */
  async ping(host = 'local') { return this.data(host, 'ping'); }
  async engineInfo(host = 'local') { return this.data(host, 'engine_info'); }
  async listContainers(host = 'local') { return this.data(host, 'list_containers'); }
  async listImages(host = 'local') { return this.data(host, 'list_images'); }
  async listVolumes(host = 'local') { return this.data(host, 'list_volumes'); }
  async listNetworks(host = 'local') { return this.data(host, 'list_networks'); }
  async networkInfo(host = 'local') { return this.data(host, 'network_info'); }
  async diskUsage(host = 'local') { return this.data(host, 'disk_usage'); }
  async snapshotStatus(host = 'local') { return this.data(host, 'snapshot_status'); }
  async listLogins(host = 'local') { return this.data(host, 'list_logins'); }
  async listPortTunnels(host = 'local') { return this.data(host, 'list_port_tunnels'); }
  async listStackCheckpoints(host = 'local') { return this.data(host, 'list_stack_checkpoints'); }
  async listWarmTemplates(host = 'local') { return this.data(host, 'list_warm_templates'); }
  async getPowerAndOffload(host = 'local') { return this.data(host, 'get_power_and_offload'); }

  async events(host = 'local', params: { since?: number; limit?: number } = {}) {
    return this.data(host, 'events', {
      ...(typeof params.since === 'number' ? { since: params.since } : {}),
      limit: Math.min(200, Math.max(1, Number(params.limit) || 60)),
    });
  }

  async overview(host = 'local') {
    const [engine, containers, images, volumes, network, disk, snapshots, events, checkpoints, templates, power, tunnels, logins] = await Promise.all([
      this.engineInfo(host).catch(() => null),
      this.listContainers(host).catch(() => []),
      this.listImages(host).catch(() => []),
      this.listVolumes(host).catch(() => []),
      this.networkInfo(host).catch(() => null),
      this.diskUsage(host).catch(() => null),
      this.snapshotStatus(host).catch(() => null),
      this.events(host, { limit: 40 }).catch(() => []),
      this.listStackCheckpoints(host).catch(() => []),
      this.listWarmTemplates(host).catch(() => []),
      this.getPowerAndOffload(host).catch(() => null),
      this.listPortTunnels(host).catch(() => []),
      this.listLogins(host).catch(() => []),
    ]);
    return {
      host,
      connected: Boolean(engine),
      engine,
      containers: Array.isArray(containers) ? containers : [],
      images: Array.isArray(images) ? images : [],
      volumes: Array.isArray(volumes) ? volumes : [],
      network,
      disk,
      snapshots,
      events: Array.isArray(events) ? events : [],
      checkpoints: Array.isArray(checkpoints) ? checkpoints : [],
      templates: Array.isArray(templates) ? templates : [],
      power,
      tunnels: Array.isArray(tunnels) ? tunnels : [],
      logins: Array.isArray(logins) ? logins : [],
    };
  }

  async inspect(host = 'local', params: { id?: string } = {}) {
    return this.data(host, 'inspect', { id: cleanStr(params.id, 'container id') });
  }

  async logs(host = 'local', params: { id?: string; tail?: number; since_ms?: number } = {}) {
    return this.data(host, 'logs', {
      id: cleanStr(params.id, 'container id'),
      tail: Math.min(5000, Math.max(10, Number(params.tail) || 200)),
      follow: false,
      ...(typeof params.since_ms === 'number' ? { since_ms: params.since_ms } : {}),
    });
  }

  async stats(host = 'local', params: { id?: string } = {}) {
    return this.data(host, 'stats', { id: cleanStr(params.id, 'container id') });
  }

  async diff(host = 'local', params: { id?: string } = {}) {
    return this.data(host, 'diff', { id: cleanStr(params.id, 'container id') });
  }

  async listFiles(host = 'local', params: { id?: string; path?: string } = {}) {
    return this.data(host, 'list_files', {
      id: cleanStr(params.id, 'container id'),
      path: optStr(params.path, 2048) || '/',
    });
  }

  async readFile(host = 'local', params: { id?: string; path?: string } = {}) {
    const res = await this.data<{ path: string; size: number; data: number[]; truncated: boolean }>(host, 'read_file', {
      id: cleanStr(params.id, 'container id'),
      path: cleanStr(params.path, 'file path', 2048),
    });
    const raw = Buffer.from(Array.isArray(res?.data) ? res.data : []);
    const binary = raw.includes(0);
    return {
      path: res?.path || params.path || '',
      size: res?.size ?? raw.length,
      truncated: Boolean(res?.truncated),
      binary,
      text: binary ? null : raw.toString('utf8'),
    };
  }

  async xray(host = 'local', params: { id?: string; limit?: number } = {}) {
    return this.data(host, 'xray', {
      id: cleanStr(params.id, 'container id'),
      follow: false,
      limit: Math.min(1000, Math.max(10, Number(params.limit) || 200)),
    });
  }

  async getNetworkPolicy(host = 'local', params: { id?: string } = {}) {
    return this.data(host, 'get_network_policy', { id: cleanStr(params.id, 'container id') });
  }

  /* ── writes ── */
  async runContainer(host = 'local', params: Record<string, any> = {}) {
    const image = cleanStr(params.image, 'image', 300);
    const cmdStr = typeof params.command === 'string' ? params.command.trim() : '';
    const command = Array.isArray(params.command)
      ? params.command.map(String).filter(Boolean)
      : cmdStr
        ? ['/bin/sh', '-c', cmdStr]
        : undefined;
    const spec: Record<string, unknown> = {
      image,
      name: optStr(params.name, 128) ?? null,
      command: command ?? null,
      env: strList(params.env),
      cpus: params.cpus ? Number(params.cpus) : null,
      memory_mib: params.memory_mib ? Number(params.memory_mib) : null,
      ports: strList(params.ports),
      volumes: strList(params.volumes),
      ...(optStr(params.restart, 40) ? { restart: optStr(params.restart, 40) } : {}),
      ...(params.auto_remove ? { auto_remove: true } : {}),
      ...(optStr(params.platform, 80) ? { platform: optStr(params.platform, 80) } : {}),
      ...(optStr(params.working_dir, 512) ? { working_dir: optStr(params.working_dir, 512) } : {}),
      ...(optStr(params.user, 80) ? { user: optStr(params.user, 80) } : {}),
      ...(params.read_only ? { read_only: true } : {}),
      ...(params.init ? { init: true } : {}),
      ...(strList(params.networks).length ? { networks: strList(params.networks) } : {}),
    };
    return this.data(host, 'run', spec, { timeout: 10 * 60 * 1000 });
  }

  async start(host = 'local', params: { id?: string } = {}) { return this.data(host, 'start', { id: cleanStr(params.id, 'container id') }, { timeout: 120000 }); }
  async stop(host = 'local', params: { id?: string } = {}) { return this.data(host, 'stop', { id: cleanStr(params.id, 'container id') }, { timeout: 60000 }); }
  async restart(host = 'local', params: { id?: string } = {}) { return this.data(host, 'restart', { id: cleanStr(params.id, 'container id') }, { timeout: 120000 }); }
  async pause(host = 'local', params: { id?: string } = {}) { return this.data(host, 'pause', { id: cleanStr(params.id, 'container id') }); }
  async unpause(host = 'local', params: { id?: string } = {}) { return this.data(host, 'unpause', { id: cleanStr(params.id, 'container id') }); }
  async remove(host = 'local', params: { id?: string } = {}) { return this.data(host, 'remove', { id: cleanStr(params.id, 'container id') }); }

  async fork(host = 'local', params: { source?: string; names?: string[]; count?: number; start?: boolean; auto_remove?: boolean; env?: string[] } = {}) {
    return this.data(host, 'fork', {
      source: cleanStr(params.source, 'source container'),
      ...(Array.isArray(params.names) && params.names.length ? { names: params.names.map(s => String(s).trim()).filter(Boolean) } : {}),
      count: Math.max(1, Math.min(16, Number(params.count) || 1)),
      start: params.start !== false,
      auto_remove: Boolean(params.auto_remove),
      ...(strList(params.env).length ? { env: strList(params.env) } : {}),
    }, { timeout: 120000 });
  }

  async commit(host = 'local', params: { container?: string; reference?: string; author?: string; message?: string } = {}) {
    return this.data(host, 'commit', {
      container: cleanStr(params.container, 'container id'),
      reference: optStr(params.reference, 300) || '',
      ...(optStr(params.author, 200) ? { author: optStr(params.author, 200) } : {}),
      ...(optStr(params.message, 500) ? { message: optStr(params.message, 500) } : {}),
    }, { timeout: 180000 });
  }

  async exec(host = 'local', params: { id?: string; command?: string | string[]; working_dir?: string; user?: string; env?: string[] } = {}) {
    const id = cleanStr(params.id, 'container id');
    const cmdArr = Array.isArray(params.command)
      ? params.command.map(String).filter(Boolean)
      : ['/bin/sh', '-c', cleanStr(params.command, 'command', 8000)];
    const res = await this.rpc(host, 'exec', {
      id,
      command: cmdArr,
      tty: false,
      rows: 0,
      cols: 0,
      env: strList(params.env),
      ...(optStr(params.working_dir, 512) ? { working_dir: optStr(params.working_dir, 512) } : {}),
      ...(optStr(params.user, 128) ? { user: optStr(params.user, 128) } : {}),
    }, { timeout: 120000 });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    for (const f of res.frames) {
      if (f.type === 'exec_output' && Array.isArray(f.data?.data)) {
        const buf = Buffer.from(f.data.data);
        if (f.data.stream === 'stderr') stderrChunks.push(buf);
        else stdoutChunks.push(buf);
      }
    }
    return {
      code: Number(res.terminal?.data?.code ?? 0),
      stdout: Buffer.concat(stdoutChunks).toString('utf8'),
      stderr: Buffer.concat(stderrChunks).toString('utf8'),
    };
  }

  async setXray(host = 'local', params: { id?: string; enabled?: boolean } = {}) {
    return this.data(host, 'set_xray', { id: cleanStr(params.id, 'container id'), enabled: Boolean(params.enabled) });
  }

  async setNetworkPolicy(host = 'local', params: { id?: string; egress?: unknown; chaos?: unknown } = {}) {
    return this.data(host, 'set_network_policy', {
      id: cleanStr(params.id, 'container id'),
      ...(params.egress !== undefined ? { egress: params.egress } : {}),
      ...(params.chaos !== undefined ? { chaos: params.chaos } : {}),
    });
  }

  async pull(host = 'local', params: { reference?: string; platform?: string } = {}) {
    const reference = cleanStr(params.reference, 'image reference', 300);
    const res = await this.rpc(host, 'pull', {
      reference,
      progress: true,
      ...(optStr(params.platform, 80) ? { platform: optStr(params.platform, 80) } : {}),
    }, { timeout: 15 * 60 * 1000 });
    return { image: res.terminal.data, layers: res.frames.filter(f => f.type === 'pull_progress').length };
  }

  async build(host = 'local', params: { context?: string; dockerfile?: string; tag?: string; platform?: string; no_cache?: boolean; build_args?: string[] } = {}) {
    const context = cleanStr(params.context, 'build context path', 1024);
    const res = await this.rpc(host, 'build', {
      context,
      dockerfile: optStr(params.dockerfile, 1024) ?? null,
      tag: optStr(params.tag, 300) ?? null,
      build_args: strList(params.build_args),
      target: null,
      no_cache: Boolean(params.no_cache),
      ...(optStr(params.platform, 80) ? { platform: optStr(params.platform, 80) } : {}),
    }, { timeout: 20 * 60 * 1000 });
    const logs = res.frames.filter(f => f.type === 'build_log').map(f => String(f.data?.line || '')).join('\n');
    return { image: res.terminal.data, logs };
  }

  async tagImage(host = 'local', params: { source?: string; target?: string } = {}) {
    return this.data(host, 'tag_image', { source: cleanStr(params.source, 'source image'), target: cleanStr(params.target, 'target tag') });
  }

  async pushImage(host = 'local', params: { reference?: string } = {}) {
    return this.data(host, 'push_image', { reference: cleanStr(params.reference, 'image reference'), progress: true }, { timeout: 15 * 60 * 1000 });
  }

  async removeImage(host = 'local', params: { reference?: string } = {}) {
    return this.data(host, 'remove_image', { reference: cleanStr(params.reference, 'image reference') });
  }

  async registryLogin(host = 'local', params: { registry?: string; username?: string; password?: string } = {}) {
    return this.data(host, 'registry_login', {
      registry: cleanStr(params.registry, 'registry'),
      username: cleanStr(params.username, 'username'),
      password: cleanStr(params.password, 'password', 2048),
    });
  }

  async registryLogout(host = 'local', params: { registry?: string } = {}) {
    return this.data(host, 'registry_logout', { registry: cleanStr(params.registry, 'registry') });
  }

  async createVolume(host = 'local', params: { name?: string } = {}) {
    return this.data(host, 'create_volume', { name: cleanStr(params.name, 'volume name', 120) });
  }

  async removeVolume(host = 'local', params: { name?: string } = {}) {
    return this.data(host, 'remove_volume', { name: cleanStr(params.name, 'volume name', 120) });
  }

  async createNetwork(host = 'local', params: { name?: string; internal?: boolean } = {}) {
    return this.data(host, 'create_network', { name: cleanStr(params.name, 'network name', 120), internal: Boolean(params.internal) });
  }

  async removeNetwork(host = 'local', params: { name?: string } = {}) {
    return this.data(host, 'remove_network', { name: cleanStr(params.name, 'network name', 120) });
  }

  async connectNetwork(host = 'local', params: { network?: string; container?: string } = {}) {
    return this.data(host, 'connect_network', { network: cleanStr(params.network, 'network'), container: cleanStr(params.container, 'container') });
  }

  async disconnectNetwork(host = 'local', params: { network?: string; container?: string } = {}) {
    return this.data(host, 'disconnect_network', { network: cleanStr(params.network, 'network'), container: cleanStr(params.container, 'container') });
  }

  async stopPortTunnel(host = 'local', params: { id?: string } = {}) {
    return this.data(host, 'stop_port_tunnel', { id: cleanStr(params.id, 'tunnel id') });
  }

  async prune(host = 'local', params: { images?: boolean; containers?: boolean; dry_run?: boolean } = {}) {
    return this.data(host, 'prune', { images: Boolean(params.images), containers: Boolean(params.containers), dry_run: Boolean(params.dry_run) }, { timeout: 120000 });
  }

  async snapshotWarm(host = 'local', params: { cpus?: number; memory_mib?: number; rosetta?: boolean; slots?: number } = {}) {
    return this.data(host, 'snapshot_warm', {
      ...(params.cpus ? { cpus: Number(params.cpus) } : {}),
      ...(params.memory_mib ? { memory_mib: Number(params.memory_mib) } : {}),
      rosetta: Boolean(params.rosetta),
      ...(params.slots ? { slots: Number(params.slots) } : {}),
    }, { timeout: 180000 });
  }

  async snapshotClear(host = 'local') {
    return this.data(host, 'snapshot_clear');
  }

  async hibernateStack(host = 'local', params: { key?: string; project?: string } = {}) {
    return this.data(host, 'hibernate_stack', { key: cleanStr(params.key, 'checkpoint key'), project: cleanStr(params.project, 'project') }, { timeout: 180000 });
  }

  async thawStack(host = 'local', params: { key?: string; stop_conflicts?: boolean } = {}) {
    return this.data(host, 'thaw_stack', { key: cleanStr(params.key, 'checkpoint key'), stop_conflicts: params.stop_conflicts !== false }, { timeout: 180000 });
  }

  async deleteStackCheckpoint(host = 'local', params: { key?: string } = {}) {
    return this.data(host, 'delete_stack_checkpoint', { key: cleanStr(params.key, 'checkpoint key') });
  }

  async deleteWarmTemplate(host = 'local', params: { key?: string } = {}) {
    return this.data(host, 'delete_warm_template', { key: cleanStr(params.key, 'template key') });
  }

  async setOffloadPolicy(host = 'local', params: Record<string, any> = {}) {
    return this.data(host, 'set_offload_policy', {
      enabled: Boolean(params.enabled),
      preferred_host: optStr(params.preferred_host, 120) ?? null,
      battery_threshold: Math.min(100, Math.max(5, Number(params.battery_threshold) || 50)),
      offload_multi_arch: params.offload_multi_arch !== false,
      offload_builds: params.offload_builds !== false,
      offload_compose: params.offload_compose !== false,
    });
  }

  async compose({ host = 'local', action = 'ps', dir = '', tail = 100, build = false }: { host?: string; action?: string; dir?: string; tail?: number; build?: boolean } = {}) {
    const cleanAction = String(action || 'ps').trim();
    if (!['up', 'down', 'ps', 'logs', 'restart', 'pull'].includes(cleanAction)) {
      throw new Error(`Unsupported compose action: ${cleanAction}`);
    }
    const cleanDir = cleanStr(dir, 'project folder path', 1024);
    if (!isAbsolute(cleanDir)) throw new Error('Give an absolute folder path containing compose.yml / docker-compose.yml.');
    const args: string[] = [];
    if (host && host !== 'local') args.push('--host', host);
    args.push('compose');
    if (cleanAction === 'up') {
      args.push('up', '-d');
      if (build) args.push('--build');
    } else if (cleanAction === 'logs') {
      args.push('logs', '--tail', String(Math.min(1000, Math.max(10, Number(tail) || 100))));
    } else {
      args.push(cleanAction);
    }
    const bin = findGravBinary();
    return new Promise<{ ok: boolean; output: string }>((resolve, reject) => {
      execFile(bin, args, { cwd: cleanDir, env: { ...process.env, PATH: commandPath() }, timeout: 10 * 60 * 1000, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8' }, (error, stdout, stderr) => {
        const combined = [stdout, stderr].filter(Boolean).join('\n').trim();
        if (error) reject(new Error(combined || error.message));
        else resolve({ ok: true, output: combined });
      });
    });
  }

  async callRead(host = 'local', action: string, params: Record<string, any> = {}): Promise<any> {
    switch (action) {
      case 'overview': return this.overview(host);
      case 'ping': return this.ping(host);
      case 'engineInfo': return this.engineInfo(host);
      case 'listContainers': return this.listContainers(host);
      case 'inspect': return this.inspect(host, params);
      case 'logs': return this.logs(host, params);
      case 'stats': return this.stats(host, params);
      case 'diff': return this.diff(host, params);
      case 'listFiles': return this.listFiles(host, params);
      case 'readFile': return this.readFile(host, params);
      case 'xray': return this.xray(host, params);
      case 'getNetworkPolicy': return this.getNetworkPolicy(host, params);
      case 'listImages': return this.listImages(host);
      case 'listLogins': return this.listLogins(host);
      case 'listVolumes': return this.listVolumes(host);
      case 'networkInfo': return this.networkInfo(host);
      case 'listNetworks': return this.listNetworks(host);
      case 'listPortTunnels': return this.listPortTunnels(host);
      case 'diskUsage': return this.diskUsage(host);
      case 'snapshotStatus': return this.snapshotStatus(host);
      case 'listStackCheckpoints': return this.listStackCheckpoints(host);
      case 'listWarmTemplates': return this.listWarmTemplates(host);
      case 'getPowerAndOffload': return this.getPowerAndOffload(host);
      case 'events': return this.events(host, params);
      default: throw new Error(`Unsupported Graviton read action: ${action}`);
    }
  }

  async callWrite(host = 'local', action: string, params: Record<string, any> = {}): Promise<any> {
    switch (action) {
      case 'run': return this.runContainer(host, params);
      case 'start': return this.start(host, params);
      case 'stop': return this.stop(host, params);
      case 'restart': return this.restart(host, params);
      case 'pause': return this.pause(host, params);
      case 'unpause': return this.unpause(host, params);
      case 'remove': return this.remove(host, params);
      case 'fork': return this.fork(host, params);
      case 'commit': return this.commit(host, params);
      case 'exec': return this.exec(host, params);
      case 'setXray': return this.setXray(host, params);
      case 'setNetworkPolicy': return this.setNetworkPolicy(host, params);
      case 'pull': return this.pull(host, params);
      case 'build': return this.build(host, params);
      case 'tagImage': return this.tagImage(host, params);
      case 'pushImage': return this.pushImage(host, params);
      case 'removeImage': return this.removeImage(host, params);
      case 'registryLogin': return this.registryLogin(host, params);
      case 'registryLogout': return this.registryLogout(host, params);
      case 'createVolume': return this.createVolume(host, params);
      case 'removeVolume': return this.removeVolume(host, params);
      case 'createNetwork': return this.createNetwork(host, params);
      case 'removeNetwork': return this.removeNetwork(host, params);
      case 'connectNetwork': return this.connectNetwork(host, params);
      case 'disconnectNetwork': return this.disconnectNetwork(host, params);
      case 'stopPortTunnel': return this.stopPortTunnel(host, params);
      case 'prune': return this.prune(host, params);
      case 'snapshotWarm': return this.snapshotWarm(host, params);
      case 'snapshotClear': return this.snapshotClear(host);
      case 'hibernateStack': return this.hibernateStack(host, params);
      case 'thawStack': return this.thawStack(host, params);
      case 'deleteStackCheckpoint': return this.deleteStackCheckpoint(host, params);
      case 'deleteWarmTemplate': return this.deleteWarmTemplate(host, params);
      case 'setOffloadPolicy': return this.setOffloadPolicy(host, params);
      default: throw new Error(`Unsupported Graviton write action: ${action}`);
    }
  }
}
