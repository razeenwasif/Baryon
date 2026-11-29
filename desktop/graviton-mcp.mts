// Standalone stdio MCP server for Graviton (`grav` CLI / `gravitond`).
// Zero local imports so `build-ts/desktop/graviton-mcp.mjs` runs standalone on any Mac.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';

export const MCP_PROTOCOL_VERSION = '2025-06-18';
const MAX_LINE_BYTES = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 120_000;
const HOST_RE = /^[A-Za-z0-9._-]{1,64}$/;
const NAME_RE = /^(?!-)[A-Za-z0-9._:@/-]{1,256}$/;

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export type JsonRpcId = string | number;

export interface JsonRpcError {
  code: number;
  message: string;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: JsonRpcId | null;
  result?: unknown;
  error?: JsonRpcError;
}

export interface McpInputStream {
  setEncoding?: (encoding: BufferEncoding) => unknown;
  on(event: 'data', listener: (chunk: Buffer | string) => void): unknown;
  on(event: 'end' | 'close', listener: () => void): unknown;
  off?: ((event: 'data', listener: (chunk: Buffer | string) => void) => unknown) &
    ((event: 'end' | 'close', listener: () => void) => unknown);
  resume?: () => unknown;
}

export interface McpOutputStream {
  destroyed?: boolean;
  writableEnded?: boolean;
  write(chunk: string): unknown;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
}

export type GravExecFn = (
  bin: string,
  args: string[],
  options: { timeout: number },
) => Promise<ExecResult>;

export interface GravitonMcpHandlerOptions {
  gravBin?: string;
  exec?: GravExecFn;
}

export interface GravitonMcpHandler {
  handleMessage: (message: unknown) => Promise<JsonRpcResponse | null>;
  callTool: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
}

export interface StartGravitonMcpServerOptions extends GravitonMcpHandlerOptions {
  input?: McpInputStream;
  output?: McpOutputStream;
  log?: (msg: string) => void;
}

export interface GravitonMcpServer {
  closed: Promise<void>;
  close: () => void;
}

const hostProp = {
  type: 'string',
  description: 'Optional paired Graviton host name (from `grav hosts`), or `local` for this Mac.',
};

const containerProp = {
  type: 'string',
  description: 'Container name, full ID, or unique ID prefix.',
};

export const GRAVITON_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'graviton_status',
    description: 'Check Graviton daemon health (`ping`), engine info (kernel, architecture, Rosetta, CPU/RAM), and paired remote hosts.',
    inputSchema: {
      type: 'object',
      properties: { host: hostProp },
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_ps',
    description: 'List running Graviton containers (or all including stopped when `all: true`).',
    inputSchema: {
      type: 'object',
      properties: {
        all: { type: 'boolean', description: 'Include stopped containers.' },
        host: hostProp,
      },
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_inspect',
    description: 'Inspect a container configuration and state as structured JSON.',
    inputSchema: {
      type: 'object',
      properties: {
        container: containerProp,
        host: hostProp,
      },
      required: ['container'],
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_logs',
    description: 'Fetch logs from a container, optionally limiting lines with `tail` or filtering with `since`.',
    inputSchema: {
      type: 'object',
      properties: {
        container: containerProp,
        tail: { type: 'integer', minimum: 1, maximum: 5000 },
        timestamps: { type: 'boolean' },
        since: { type: 'string', description: 'Relative duration (e.g. `10m`) or RFC 3339 timestamp.' },
        host: hostProp,
      },
      required: ['container'],
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_images',
    description: 'List locally cached OCI images on Graviton.',
    inputSchema: {
      type: 'object',
      properties: { host: hostProp },
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_volumes',
    description: 'List named Graviton volumes.',
    inputSchema: {
      type: 'object',
      properties: { host: hostProp },
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_networks',
    description: 'List container networks on Graviton.',
    inputSchema: {
      type: 'object',
      properties: { host: hostProp },
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_df',
    description: 'Show Graviton disk usage across images, container disks, and the build cache.',
    inputSchema: {
      type: 'object',
      properties: { host: hostProp },
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_events',
    description: 'Show recent container, pull, and build events on Graviton.',
    inputSchema: {
      type: 'object',
      properties: { host: hostProp },
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_snapshots',
    description: 'Show cached VM memory snapshots (`snapshot status`) for fast container starts.',
    inputSchema: {
      type: 'object',
      properties: { host: hostProp },
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_compose_ls',
    description: 'List all Compose stacks currently on the Graviton engine.',
    inputSchema: {
      type: 'object',
      properties: { host: hostProp },
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_container_action',
    description: 'Start, stop, restart, pause, unpause, or remove (`rm`) a Graviton container.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['start', 'stop', 'restart', 'pause', 'unpause', 'rm'] },
        container: containerProp,
        host: hostProp,
      },
      required: ['action', 'container'],
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_exec',
    description: 'Execute a command inside a running Graviton container.',
    inputSchema: {
      type: 'object',
      properties: {
        container: containerProp,
        command: {
          oneOf: [
            { type: 'string', minLength: 1 },
            { type: 'array', items: { type: 'string' }, minItems: 1 },
          ],
          description: 'Command argv array or shell command string.',
        },
        workdir: { type: 'string' },
        user: { type: 'string' },
        env: { type: 'array', items: { type: 'string' }, description: 'KEY=VALUE pairs.' },
        host: hostProp,
      },
      required: ['container', 'command'],
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_pull',
    description: 'Pull an OCI image from its registry into Graviton.',
    inputSchema: {
      type: 'object',
      properties: {
        image: { type: 'string', minLength: 1 },
        host: hostProp,
      },
      required: ['image'],
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_run',
    description: 'Run a command in a new Graviton container VM (use `detach: true` for long-lived containers).',
    inputSchema: {
      type: 'object',
      properties: {
        image: { type: 'string', minLength: 1 },
        name: { type: 'string' },
        detach: { type: 'boolean' },
        rm: { type: 'boolean' },
        cpus: { type: 'integer', minimum: 1, maximum: 64 },
        memory: { type: 'integer', minimum: 64, maximum: 131072 },
        workdir: { type: 'string' },
        ports: { type: 'array', items: { type: 'string' }, description: 'Port mappings like `127.0.0.1:8080:80`.' },
        env: { type: 'array', items: { type: 'string' }, description: 'KEY=VALUE pairs.' },
        volumes: { type: 'array', items: { type: 'string' }, description: 'Volume mounts like `/host:/container:ro` or `vol:/path`.' },
        command: {
          oneOf: [
            { type: 'string', minLength: 1 },
            { type: 'array', items: { type: 'string' }, minItems: 1 },
          ],
        },
        host: hostProp,
      },
      required: ['image'],
      additionalProperties: false,
    },
  },
  {
    name: 'graviton_prune',
    description: 'Prune unused Graviton build cache, or pass `all: true` / `dry_run: true` to inspect or remove unused images & stopped containers.',
    inputSchema: {
      type: 'object',
      properties: {
        all: { type: 'boolean' },
        dry_run: { type: 'boolean' },
        host: hostProp,
      },
      additionalProperties: false,
    },
  },
];

function errorText(err: unknown, fallback?: string): string {
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (msg) return String(msg);
  }
  return fallback !== undefined ? fallback : String(err);
}

export function resolveGravBin(override?: string): string {
  if (override?.trim()) return override.trim();
  if (process.env.GRAVITON_BIN?.trim()) return process.env.GRAVITON_BIN.trim();
  const candidates = [
    '/Applications/Graviton.app/Contents/MacOS/grav',
    `${process.env.HOME || ''}/.local/bin/grav`,
    '/usr/local/bin/grav',
  ];
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return 'grav';
}

function defaultExec(bin: string, args: string[], { timeout }: { timeout: number }): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      {
        timeout,
        maxBuffer: 8 * 1024 * 1024,
        encoding: 'utf8',
      },
      (err, stdout = '', stderr = '') => {
        if (err) {
          const detail = [stderr.trim(), stdout.trim(), err.message].filter(Boolean).join('\n');
          reject(new Error(detail || 'grav command failed'));
          return;
        }
        resolve({ stdout, stderr });
      },
    );
  });
}

function hostArgs(host: unknown): string[] {
  if (host === undefined || host === null || host === '') return [];
  const h = String(host).trim();
  if (!HOST_RE.test(h)) throw new Error('Invalid Graviton host name.');
  return ['--host', h];
}

function requireRef(value: unknown, label: string): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s || !NAME_RE.test(s)) throw new Error(`Invalid or missing ${label}.`);
  return s;
}

function commandArgv(command: unknown): string[] {
  if (Array.isArray(command) && command.length > 0) {
    return command.map(part => String(part));
  }
  if (typeof command === 'string' && command.trim()) {
    return ['/bin/sh', '-c', command];
  }
  throw new Error('Provide `command` as a non-empty string or argument array.');
}

export function createGravitonMcpHandler({
  gravBin,
  exec = defaultExec,
}: GravitonMcpHandlerOptions = {}): GravitonMcpHandler {
  const bin = resolveGravBin(gravBin);

  const runGrav = async (args: string[], timeout = DEFAULT_TIMEOUT_MS): Promise<string> => {
    const { stdout, stderr } = await exec(bin, args, { timeout });
    return [stdout.trimEnd(), stderr.trimEnd()].filter(Boolean).join('\n') || 'ok';
  };

  async function callTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    const h = hostArgs(args.host);
    switch (name) {
      case 'graviton_status': {
        const [ping, info, hosts] = await Promise.all([
          runGrav([...h, 'ping'], 15_000),
          runGrav([...h, 'info'], 15_000),
          runGrav(['hosts'], 15_000).catch(() => ''),
        ]);
        return { ping, info, ...(hosts ? { hosts } : {}) };
      }
      case 'graviton_ps': {
        const extra = args.all ? ['-a'] : [];
        return { output: await runGrav([...h, 'ps', ...extra], 30_000) };
      }
      case 'graviton_inspect': {
        const container = requireRef(args.container, 'container');
        const raw = await runGrav([...h, 'inspect', container], 30_000);
        try {
          return JSON.parse(raw);
        } catch {
          return { output: raw };
        }
      }
      case 'graviton_logs': {
        const container = requireRef(args.container, 'container');
        const cmd = [...h, 'logs'];
        if (args.tail !== undefined) {
          const tail = Math.floor(Number(args.tail));
          if (!Number.isSafeInteger(tail) || tail < 1 || tail > 5000) throw new Error('`tail` must be between 1 and 5000.');
          cmd.push('--tail', String(tail));
        }
        if (args.timestamps) cmd.push('--timestamps');
        if (typeof args.since === 'string' && args.since.trim()) cmd.push('--since', args.since.trim());
        cmd.push(container);
        return { output: await runGrav(cmd, 30_000) };
      }
      case 'graviton_images':
        return { output: await runGrav([...h, 'images'], 30_000) };
      case 'graviton_volumes':
        return { output: await runGrav([...h, 'volumes', 'ls'], 30_000) };
      case 'graviton_networks':
        return { output: await runGrav([...h, 'network', 'ls'], 30_000) };
      case 'graviton_df':
        return { output: await runGrav([...h, 'df'], 30_000) };
      case 'graviton_events':
        return { output: await runGrav([...h, 'events'], 30_000) };
      case 'graviton_snapshots':
        return { output: await runGrav([...h, 'snapshot', 'status'], 30_000) };
      case 'graviton_compose_ls':
        return { output: await runGrav([...h, 'compose', 'ls'], 30_000) };
      case 'graviton_container_action': {
        const action = String(args.action || '');
        if (!['start', 'stop', 'restart', 'pause', 'unpause', 'rm'].includes(action)) {
          throw new Error(`Unsupported container action: ${action}`);
        }
        const container = requireRef(args.container, 'container');
        return { output: await runGrav([...h, action, container], 60_000) };
      }
      case 'graviton_exec': {
        const container = requireRef(args.container, 'container');
        const cmd = [...h, 'exec'];
        if (typeof args.workdir === 'string' && args.workdir.trim()) cmd.push('--workdir', args.workdir.trim());
        if (typeof args.user === 'string' && args.user.trim()) cmd.push('--user', args.user.trim());
        if (Array.isArray(args.env)) {
          for (const e of args.env) cmd.push('-e', String(e));
        }
        cmd.push(container, ...commandArgv(args.command));
        return { output: await runGrav(cmd, 120_000) };
      }
      case 'graviton_pull': {
        const image = requireRef(args.image, 'image');
        return { output: await runGrav([...h, 'pull', image], 300_000) };
      }
      case 'graviton_run': {
        const image = requireRef(args.image, 'image');
        const cmd = [...h, 'run'];
        if (typeof args.name === 'string' && args.name.trim()) cmd.push('--name', args.name.trim());
        if (args.detach) cmd.push('--detach');
        if (args.rm) cmd.push('--rm');
        if (args.cpus !== undefined) cmd.push('--cpus', String(Math.max(1, Math.floor(Number(args.cpus)))));
        if (args.memory !== undefined) cmd.push('--memory', String(Math.max(64, Math.floor(Number(args.memory)))));
        if (typeof args.workdir === 'string' && args.workdir.trim()) cmd.push('--workdir', args.workdir.trim());
        if (Array.isArray(args.ports)) {
          for (const p of args.ports) cmd.push('-p', String(p));
        }
        if (Array.isArray(args.env)) {
          for (const e of args.env) cmd.push('-e', String(e));
        }
        if (Array.isArray(args.volumes)) {
          for (const v of args.volumes) cmd.push('-v', String(v));
        }
        cmd.push(image);
        if (args.command !== undefined) cmd.push(...commandArgv(args.command));
        return { output: await runGrav(cmd, 180_000) };
      }
      case 'graviton_prune': {
        const cmd = [...h, 'prune'];
        if (args.all) cmd.push('--all');
        if (args.dry_run) cmd.push('--dry-run');
        return { output: await runGrav(cmd, 120_000) };
      }
      default:
        throw new Error(`Unknown Graviton MCP tool: ${name}`);
    }
  }

  let initialized = false;

  async function handleMessage(message: unknown): Promise<JsonRpcResponse | null> {
    if (!message || typeof message !== 'object' || (message as { jsonrpc?: unknown }).jsonrpc !== '2.0') {
      const rawId =
        typeof message === 'object' && message !== null && 'id' in message
          ? (message as { id?: unknown }).id
          : undefined;
      const errId = typeof rawId === 'string' || typeof rawId === 'number' ? rawId : null;
      return { jsonrpc: '2.0', id: errId, error: { code: -32600, message: 'Invalid Request' } };
    }

    const req = message as { id?: unknown; method?: unknown; params?: Record<string, unknown> };
    const { id, method, params } = req;
    if (id === undefined || id === null) {
      if (method === 'notifications/initialized') initialized = true;
      return null;
    }
    const rpcId = id as JsonRpcId;

    try {
      if (method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'graviton-mcp', version: '1.0.0' },
          },
        };
      }
      if (method === 'ping') {
        return { jsonrpc: '2.0', id: rpcId, result: { initialized } };
      }
      if (method === 'tools/list') {
        return { jsonrpc: '2.0', id: rpcId, result: { tools: GRAVITON_MCP_TOOLS } };
      }
      if (method === 'tools/call') {
        const toolName = typeof params?.name === 'string' ? params.name : '';
        const toolArgs = (params?.arguments ?? {}) as Record<string, unknown>;
        try {
          const data = await callTool(toolName, toolArgs);
          const text = typeof (data as { output?: unknown })?.output === 'string'
            ? (data as { output: string }).output
            : JSON.stringify(data, null, 2);
          return {
            jsonrpc: '2.0',
            id: rpcId,
            result: {
              content: [{ type: 'text', text }],
              structuredContent: data,
              isError: false,
            },
          };
        } catch (err: unknown) {
          return {
            jsonrpc: '2.0',
            id: rpcId,
            result: {
              content: [{ type: 'text', text: errorText(err) }],
              isError: true,
            },
          };
        }
      }
      return { jsonrpc: '2.0', id: rpcId, error: { code: -32601, message: `Method not found: ${String(method)}` } };
    } catch (err: unknown) {
      return { jsonrpc: '2.0', id: rpcId, error: { code: -32603, message: errorText(err, 'Internal error') } };
    }
  }

  return { handleMessage, callTool };
}

export function startGravitonMcpServer({
  gravBin,
  exec,
  input = process.stdin,
  output = process.stdout,
  log = (msg: string) => { process.stderr.write(`${msg}\n`); },
}: StartGravitonMcpServerOptions = {}): GravitonMcpServer {
  const { handleMessage } = createGravitonMcpHandler({ gravBin, exec });
  let buffer = '';
  let inFlight = Promise.resolve();
  let stopped = false;
  let resolveClosed!: () => void;
  const closed = new Promise<void>(resolve => { resolveClosed = resolve; });

  const writeResponse = (msg: JsonRpcResponse | null): void => {
    if (!msg || output.destroyed || output.writableEnded) return;
    output.write(`${JSON.stringify(msg)}\n`);
  };

  const processLine = (line: string): void => {
    inFlight = inFlight.then(async () => {
      let msg: unknown;
      try {
        msg = JSON.parse(line);
      } catch {
        writeResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
        return;
      }
      const reply = await handleMessage(msg);
      if (reply) writeResponse(reply);
    }).catch((err: unknown) => log(`graviton-mcp: ${errorText(err)}`));
  };

  const onData = (chunk: Buffer | string): void => {
    buffer += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    if (Buffer.byteLength(buffer, 'utf8') > MAX_LINE_BYTES) {
      buffer = '';
      writeResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Request too large' } });
      return;
    }
    let at: number;
    while ((at = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      if (line.trim()) processLine(line);
    }
  };

  const finish = (): void => {
    if (stopped) return;
    stopped = true;
    input.off?.('data', onData);
    input.off?.('end', finish);
    input.off?.('close', finish);
    inFlight.finally(() => resolveClosed());
  };

  input.setEncoding?.('utf8');
  input.on('data', onData);
  input.on('end', finish);
  input.on('close', finish);
  input.resume?.();

  return { closed, close: finish };
}
