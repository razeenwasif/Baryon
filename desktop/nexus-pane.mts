import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { basename, join } from 'node:path';
import { commandPath } from './work-sandbox.mjs';

const SAFE_ID = /^[A-Za-z0-9._:/-]{1,200}$/;
const SAFE_STAGE = new Set(['candidate', 'staging', 'production', 'archived']);
const SAFE_IMAGE_INTO = new Set(['checkpoints', 'loras', 'vaes', 'upscalers']);

export function resolveNexusCoordinator({ home = homedir(), env = process.env }: { home?: string; env?: NodeJS.ProcessEnv } = {}): string {
  const fromEnv = String(env.NEXUS_COORDINATOR || '').trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, '');
  if (existsSync(join(home, '.duet', 'coordinator.log'))) return 'http://127.0.0.1:7420';
  try {
    const out = execFileSync('ssh', ['-G', 'mini'], { encoding: 'utf8', timeout: 2500 });
    const match = out.match(/^hostname\s+(\S+)/im);
    const host = match?.[1]?.trim();
    if (host && host !== 'mini') return `http://${host}:7420`;
  } catch {}
  return 'http://127.0.0.1:7420';
}

export function readNexusToken({ home = homedir(), env = process.env }: { home?: string; env?: NodeJS.ProcessEnv } = {}): string {
  const candidates = [
    env.NEXUS_TOKEN_FILE,
    join(home, '.duet', 'token'),
    env.FAIRY_NEXUS_TOKEN_FILE,
    join(home, '.duet', 'request-token'),
  ].filter((p): p is string => Boolean(p));
  for (const path of candidates) {
    try {
      if (existsSync(path)) {
        const tok = readFileSync(path, 'utf8').trim();
        if (tok) return tok;
      }
    } catch {}
  }
  return String(env.NEXUS_TOKEN || env.DUET_TOKEN || '').trim();
}

export function findNexusCli({ home = homedir(), env = process.env }: { home?: string; env?: NodeJS.ProcessEnv } = {}): string {
  const candidates = [
    env.FAIRY_NEXUS_CLI,
    join(home, 'nexus-cluster', '.venv', 'bin', 'nexus'),
    join(home, '.local', 'bin', 'nexus'),
  ].filter((p): p is string => Boolean(p));
  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  return 'nexus';
}

export type NexusHttpFn = (
  url: string,
  options: { method: string; headers: Record<string, string>; body?: string; timeout?: number },
) => Promise<{ status: number; json?: any; text?: string }>;

async function defaultHttp(
  url: string,
  options: { method: string; headers: Record<string, string>; body?: string; timeout?: number },
): Promise<{ status: number; json?: any; text?: string }> {
  const res = await fetch(url, {
    method: options.method,
    headers: options.headers,
    body: options.body,
    signal: AbortSignal.timeout(options.timeout || 10_000),
  });
  const text = await res.text();
  let json: any;
  try { json = text ? JSON.parse(text) : undefined; } catch {}
  return { status: res.status, json, text };
}

export type NexusCliRunner = (
  cli: string,
  args: readonly string[],
  options: { env: Record<string, string>; timeout: number },
) => Promise<{ stdout: string; stderr: string }>;

function defaultCli(
  cli: string,
  args: readonly string[],
  options: { env: Record<string, string>; timeout: number },
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(cli, args, { env: options.env, timeout: options.timeout, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8' }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(String(stderr || stdout || err.message).trim() || 'Nexus CLI command failed.'));
        return;
      }
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function reqSafeId(val: unknown, what: string): string {
  const s = String(val ?? '').trim();
  if (!s || !SAFE_ID.test(s)) throw new Error(`Invalid ${what}.`);
  return s;
}

function reqSafeFileName(val: unknown, what = 'file name'): string {
  const s = String(val ?? '').trim();
  if (!s || s.length > 260 || s.includes('..') || s.includes('/') || s.includes('\\')) {
    throw new Error(`Invalid ${what}.`);
  }
  return s;
}

export class NexusPaneClient {
  private coordinator: string;
  private token: string;
  private cli: string;
  private http: NexusHttpFn;
  private runCli: NexusCliRunner;

  constructor({
    coordinator = resolveNexusCoordinator(),
    token = readNexusToken(),
    cli = findNexusCli(),
    http = defaultHttp,
    runCli = defaultCli,
  }: {
    coordinator?: string;
    token?: string;
    cli?: string;
    http?: NexusHttpFn;
    runCli?: NexusCliRunner;
  } = {}) {
    this.coordinator = coordinator.replace(/\/+$/, '');
    this.token = token;
    this.cli = cli;
    this.http = http;
    this.runCli = runCli;
  }

  private async request(path: string, { method = 'GET', body, timeout = 10_000 }: { method?: string; body?: unknown; timeout?: number } = {}): Promise<any> {
    const headers: Record<string, string> = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await this.http(`${this.coordinator}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      timeout,
    });
    if (res.status >= 400) {
      const detail = res.json?.detail || res.json?.error || res.text || `HTTP ${res.status}`;
      throw new Error(String(detail));
    }
    return res.json ?? (res.text ? { text: res.text } : {});
  }

  private async exec(args: readonly string[], timeout = 30_000): Promise<{ ok: boolean; output: string }> {
    const env: Record<string, string> = {
      ...Object.fromEntries(Object.entries(process.env).filter((e): e is [string, string] => typeof e[1] === 'string')),
      PATH: commandPath(),
      NEXUS_COORDINATOR: this.coordinator,
      ...(this.token ? { NEXUS_TOKEN: this.token } : {}),
    };
    const { stdout, stderr } = await this.runCli(this.cli, args, { env, timeout });
    return { ok: true, output: [stdout, stderr].filter(Boolean).join('\n').trim() };
  }

  async callRead(action: string, params: Record<string, any> = {}): Promise<any> {
    switch (action) {
      case 'snapshot': {
        const snap = await this.request('/v1/ui/snapshot', { timeout: 10_000 });
        let auth: any = null;
        try { auth = await this.request('/v1/ui/auth', { timeout: 3_000 }); } catch {}
        let localUser = '';
        try { localUser = userInfo().username || ''; } catch {}
        return { coordinator: this.coordinator, connected: true, auth, localUser, ...snap };
      }
      case 'jobTrack': {
        const id = reqSafeId(params.id, 'job ID');
        const headers: Record<string, string> = {};
        if (this.token) headers.Authorization = `Bearer ${this.token}`;
        const res = await this.http(`${this.coordinator}/v1/jobs/${encodeURIComponent(id)}/track`, {
          method: 'GET',
          headers,
          timeout: 10_000,
        });
        if (res.status === 404) {
          return { series: {}, media: {}, summary: {}, done: true, points: 0 };
        }
        if (res.status >= 400) {
          const detail = res.json?.detail || res.json?.error || res.text || `HTTP ${res.status}`;
          throw new Error(String(detail));
        }
        return res.json ?? { series: {}, media: {}, summary: {}, done: true, points: 0 };
      }
      case 'jobPoints': {
        const id = reqSafeId(params.id, 'job ID');
        const qs = new URLSearchParams();
        if (params.metric !== undefined && params.metric !== null && String(params.metric).trim()) {
          qs.set('metric', String(params.metric));
        }
        if (params.lo !== undefined && Number.isFinite(Number(params.lo))) qs.set('lo', String(Number(params.lo)));
        if (params.hi !== undefined && Number.isFinite(Number(params.hi))) qs.set('hi', String(Number(params.hi)));
        const suffix = qs.toString() ? `?${qs.toString()}` : '';
        return this.request(`/v1/jobs/${encodeURIComponent(id)}/points${suffix}`);
      }
      case 'jobMedia': {
        const id = reqSafeId(params.id, 'job ID');
        return this.request(`/v1/jobs/${encodeURIComponent(id)}/media`);
      }
      case 'artifactFiles': {
        const name = reqSafeId(params.name, 'artifact name');
        const rawVer = params.version === undefined || params.version === null ? '0' : String(params.version);
        const version = reqSafeId(rawVer, 'version');
        return this.request(`/v1/ui/artifacts/${encodeURIComponent(name)}/v${encodeURIComponent(version)}/files`);
      }
      case 'jobLogs': {
        const id = reqSafeId(params.id, 'job ID');
        return this.exec(['logs', id], 15_000);
      }
      case 'chatCompletion': {
        const endpoint = String(params.endpoint || `${this.coordinator}/llm/v1`).replace(/\/+$/, '');
        if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(endpoint)) {
          throw new Error('Invalid endpoint URL.');
        }
        const model = String(params.model || '').trim();
        const prompt = String(params.prompt || '').trim();
        if (!model || !prompt) throw new Error('Model and prompt are required.');
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const apiKey = String(params.apiKey || '').trim();
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
        const res = await this.http(`${endpoint}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], max_tokens: 256 }),
          timeout: 30_000,
        });
        if (res.status >= 400) {
          const detail = res.json?.error?.message || res.json?.detail || res.text || `HTTP ${res.status}`;
          throw new Error(String(detail));
        }
        return res.json ?? { text: res.text || '' };
      }
      default:
        throw new Error(`Unsupported Nexus read action: ${action}`);
    }
  }

  async callWrite(action: string, params: Record<string, any> = {}): Promise<any> {
    switch (action) {
      case 'submitJob': {
        const mode = params.target === 'cpu' ? 'cpu' : 'gpu';
        const command = String(params.command || '').trim();
        if (!command || command.length > 4000) throw new Error('Give a valid command to run.');
        const args: string[] = [mode];
        if (params.pod && SAFE_ID.test(String(params.pod))) args.push('--on', String(params.pod).trim());
        if (params.name && SAFE_ID.test(String(params.name))) args.push('--name', String(params.name).trim());
        if (typeof params.gpuMemGb === 'number' && params.gpuMemGb > 0) args.push('--gpu-mem', String(params.gpuMemGb));
        if (typeof params.memGb === 'number' && params.memGb > 0) args.push('--mem', String(params.memGb));
        args.push('--', command);
        return this.exec(args, 30_000);
      }
      case 'submitSweep': {
        const command = String(params.command || '').trim();
        if (!command || command.length > 4000) throw new Error('Give a valid command to run.');
        const accelerator = ['any', 'cuda', 'appleGPU', 'cpu'].includes(String(params.accelerator))
          ? String(params.accelerator)
          : 'any';
        const rawParams = Array.isArray(params.sweep?.parameters) ? params.sweep.parameters : [];
        const cleanParams = rawParams
          .map((p: any) => ({
            name: String(p?.name || '').trim(),
            values: Array.isArray(p?.values) ? p.values.map((v: any) => String(v).trim()).filter(Boolean) : [],
          }))
          .filter((p: any) => /^[A-Za-z_][A-Za-z0-9_-]*$/.test(p.name) && p.values.length > 0);
        if (cleanParams.length === 0) throw new Error('Add at least one sweep parameter with values.');
        const body: Record<string, unknown> = {
          name: String(params.name || '').trim() || 'sweep',
          command,
          accelerator,
          gpu_memory_gb: accelerator === 'cpu' ? 0 : Math.max(0, Number(params.gpu_memory_gb ?? 4) || 0),
          memory_gb: Math.max(0, Number(params.memory_gb ?? 0) || 0),
          cpus: Math.max(1, Number(params.cpus ?? 2) || 2),
          sweep: {
            parameters: cleanParams,
            max_concurrent: Math.max(1, Number(params.sweep?.max_concurrent ?? 1) || 1),
          },
        };
        if (params.node && SAFE_ID.test(String(params.node))) body.node = String(params.node).trim();
        return this.request('/v1/jobs', { method: 'POST', body, timeout: 30_000 });
      }
      case 'approveTicket': {
        const id = reqSafeId(params.id, 'job ID');
        return this.exec(['approve', id]);
      }
      case 'declineTicket': {
        const id = reqSafeId(params.id, 'job ID');
        return this.exec(['decline', id]);
      }
      case 'stopJob': {
        const id = reqSafeId(params.id, 'job ID');
        return this.exec(['stop', id]);
      }
      case 'deleteJob': {
        const id = reqSafeId(params.id, 'job ID');
        return this.request(`/v1/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' });
      }
      case 'startNode': {
        const nodeId = reqSafeId(params.id, 'node ID');
        return this.request(`/v1/nodes/${encodeURIComponent(nodeId)}/start`, { method: 'POST', body: {} });
      }
      case 'serveModel': {
        const model = reqSafeId(params.model, 'model ID');
        const plan = reqSafeId(params.plan, 'plan ID');
        const context = Math.max(512, Math.min(Number(params.context || 8192) || 8192, 262_144));
        return this.request('/v1/inference/serve', { method: 'POST', body: { model, plan, context }, timeout: 25_000 });
      }
      case 'stopServing': {
        return this.request('/v1/inference/stop', { method: 'POST', body: {}, timeout: 15_000 });
      }
      case 'downloadModel': {
        const node = reqSafeId(params.node, 'node ID');
        const url = String(params.url || '').trim();
        if (!url || url.length > 2000) throw new Error('Give a valid model URL or Ollama tag.');
        const into = params.into ? String(params.into).trim() : null;
        if (into && !SAFE_IMAGE_INTO.has(into)) throw new Error('Invalid image model folder.');
        return this.request('/v1/models/download', { method: 'POST', body: { node, url, into }, timeout: 20_000 });
      }
      case 'deleteModelFile': {
        const node = reqSafeId(params.node, 'node ID');
        const file = reqSafeFileName(params.file, 'model file');
        const into = params.into ? String(params.into).trim() : null;
        if (into && !SAFE_IMAGE_INTO.has(into)) throw new Error('Invalid image model folder.');
        return this.request('/v1/inference/delete', { method: 'POST', body: { node, file, into }, timeout: 15_000 });
      }
      case 'serveImages': {
        const node = reqSafeId(params.node, 'node ID');
        return this.request('/v1/inference/images/serve', { method: 'POST', body: { node }, timeout: 20_000 });
      }
      case 'stopImages': {
        return this.request('/v1/inference/images/stop', { method: 'POST', body: {}, timeout: 15_000 });
      }
      case 'remoteModel': {
        const act = params.action === 'remove' ? 'remove' : params.action === 'add' ? 'add' : '';
        if (!act) throw new Error('Invalid remote model action.');
        const model = String(params.model || '').trim();
        if (!model || model.length > 200 || !model.includes('/')) throw new Error('Give a valid OpenRouter model ID.');
        return this.request('/v1/inference/remote', { method: 'POST', body: { action: act, model }, timeout: 15_000 });
      }
      case 'registerModelVersion': {
        const body = {
          model_id: params.model_id ? reqSafeId(params.model_id, 'model ID') : null,
          new_model_name: String(params.new_model_name || '').trim(),
          run_id: String(params.run_id || '').trim(),
          pod_id: String(params.pod_id || '').trim(),
          artifact: params.artifact && typeof params.artifact === 'object' ? params.artifact : null,
          summary: params.summary && typeof params.summary === 'object' ? params.summary : {},
          notes: String(params.notes || '').trim(),
          tags: Array.isArray(params.tags) ? params.tags.map((t: any) => String(t).trim()).filter(Boolean) : [],
        };
        if (!body.model_id && !body.new_model_name) throw new Error('Model name is required.');
        return this.request('/v1/registry/versions', { method: 'POST', body, timeout: 15_000 });
      }
      case 'setModelStage': {
        const versionId = reqSafeId(params.id, 'version ID');
        const stage = String(params.stage || '').trim();
        if (!SAFE_STAGE.has(stage)) throw new Error('Invalid model stage.');
        return this.request(`/v1/registry/versions/${encodeURIComponent(versionId)}/stage`, {
          method: 'PATCH',
          body: { stage },
        });
      }
      case 'deleteModelVersion': {
        const versionId = reqSafeId(params.id, 'version ID');
        return this.request(`/v1/registry/versions/${encodeURIComponent(versionId)}`, { method: 'DELETE' });
      }
      case 'deleteRegistryModel': {
        const modelId = reqSafeId(params.id, 'model ID');
        return this.request(`/v1/registry/models/${encodeURIComponent(modelId)}`, { method: 'DELETE' });
      }
      case 'markNoticeRead': {
        const id = reqSafeId(params.id, 'notification ID');
        return this.request(`/v1/notifications/${encodeURIComponent(id)}/read`, { method: 'POST', body: {} });
      }
      case 'markAllRead': {
        return this.request('/v1/notifications/read-all', { method: 'POST', body: {} });
      }
      case 'clearNotifications': {
        return this.request('/v1/notifications', { method: 'DELETE' });
      }
      case 'downloadArtifact': {
        const name = reqSafeId(params.name, 'artifact name');
        const rawVer = params.version === undefined || params.version === null ? '0' : String(params.version);
        const version = reqSafeId(rawVer, 'version');
        const ref = `v${version}`;
        const url = `${this.coordinator}/v1/artifacts/${encodeURIComponent(name)}/${encodeURIComponent(ref)}/download`;
        const headers: Record<string, string> = {};
        if (this.token) headers.Authorization = `Bearer ${this.token}`;
        const res = await fetch(url, { method: 'GET', headers, signal: AbortSignal.timeout(120_000) });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          throw new Error(text || `Download failed (HTTP ${res.status})`);
        }
        const buf = Buffer.from(await res.arrayBuffer());
        const downloadsDir = join(homedir(), 'Downloads');
        mkdirSync(downloadsDir, { recursive: true });
        const safeBase = basename(`${name}-v${version}.tar.gz`).replace(/[^A-Za-z0-9._-]/g, '_');
        const outPath = join(downloadsDir, safeBase);
        writeFileSync(outPath, buf);
        return { ok: true, path: outPath, bytes: buf.length };
      }
      default:
        throw new Error(`Unsupported Nexus write action: ${action}`);
    }
  }
}
