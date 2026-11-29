// Standalone stdio MCP server for Neutrino (`neutrinod.sock` / remote SSH forwarding).
import { Neutrino, type NeutrinoCaller } from './neutrino.mjs';

export const MCP_PROTOCOL_VERSION = '2025-06-18';
const MAX_LINE_BYTES = 2 * 1024 * 1024;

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

export interface NeutrinoMcpHandlerOptions {
  neutrino?: Neutrino;
  call?: NeutrinoCaller | null;
  cwd?: string | null;
  socketPath?: string;
  server?: string;
}

export interface NeutrinoMcpHandler {
  handleMessage: (message: unknown) => Promise<JsonRpcResponse | null>;
  callTool: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
}

export interface StartNeutrinoMcpServerOptions extends NeutrinoMcpHandlerOptions {
  input?: McpInputStream;
  output?: McpOutputStream;
  log?: (msg: string) => void;
}

export interface NeutrinoMcpServer {
  closed: Promise<void>;
  close: () => void;
}

const str = { type: 'string' };
const int = { type: 'integer' };
const bool = { type: 'boolean' };
const repoProp = {
  type: 'string',
  description: 'Neutrino repository id or name (e.g. "graviton", "neutrino").',
};

export const NEUTRINO_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'neutrino_status',
    description: 'Overview of the Neutrino server and scheduler: daemon version/role, Graviton CI capacity, waiting approvals, pull requests, recent runs, and failing mirrors.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'neutrino_repos',
    description: 'List repositories in Neutrino (hosted server repos by default, or workstation working copies with `kind: "workstation"`).',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['server', 'workstation'] },
        query: str,
        limit: int,
      },
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_repo',
    description: 'Full overview of one hosted Neutrino repository: stats, languages, branches, open pull requests, recent CI runs, rules, environments, and mirror status.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp },
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_prs',
    description: 'List pull requests in a Neutrino repository (open by default, or closed, merged, or all).',
    inputSchema: {
      type: 'object',
      properties: {
        repo: repoProp,
        state: { type: 'string', enum: ['open', 'closed', 'merged', 'all'] },
        limit: int,
      },
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_pr',
    description: 'Inspect one Neutrino pull request: description, mergeability, changed files, review notes, commits, branch rule, and CI check runs.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, number: int },
      required: ['number'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_pr_diff',
    description: 'Read unified diff for a Neutrino pull request, or one changed file when `path` is given.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, number: int, path: str },
      required: ['number'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_runs',
    description: 'List recent CI workflow runs in a repository, optionally filtered by pull request number or branch.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, pull: int, branch: str, limit: int },
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_run',
    description: 'Inspect one CI run by id: jobs, executors, steps, exit codes, deploy approvals, and warnings.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, id: int },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_ci_log',
    description: 'Read log output from a Neutrino CI run (defaults to its failing, waiting, or latest job if `job` is omitted).',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, run: int, job: int },
      required: ['run'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_workflows',
    description: 'Inspect `.neutrino/workflows/` files and triggers on a branch.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, branch: str },
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_mirrors',
    description: 'Check GitHub mirror status across all hosted Neutrino repositories.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'neutrino_rules',
    description: 'List branch protection rules and recent rule overrides for a repository.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp },
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_vault',
    description: 'List Neutrino Vault secret names/scopes (values never exposed), variables, and deploy environments.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, environment: str },
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_pr_create',
    description: 'Open a new pull request on Neutrino from a pushed source branch into target.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, title: str, body: str, source: str, target: str },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_pr_note',
    description: 'Add a line-level review note on a Neutrino pull request diff.',
    inputSchema: {
      type: 'object',
      properties: {
        repo: repoProp,
        number: int,
        path: str,
        side: { type: 'string', enum: ['new', 'old'] },
        line: int,
        text: str,
      },
      required: ['number', 'path', 'line', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_pr_resolve_note',
    description: 'Mark a pull request review note resolved or unresolved by note id.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, number: int, note: int, resolved: bool },
      required: ['number', 'note'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_pr_update',
    description: 'Close, reopen, or update title/body on a Neutrino pull request.',
    inputSchema: {
      type: 'object',
      properties: {
        repo: repoProp,
        number: int,
        state: { type: 'string', enum: ['open', 'closed'] },
        title: str,
        body: str,
      },
      required: ['number'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_pr_merge',
    description: 'Merge a Neutrino pull request (`merge`, `squash`, `rebase`, or `fast_forward`).',
    inputSchema: {
      type: 'object',
      properties: {
        repo: repoProp,
        number: int,
        strategy: { type: 'string', enum: ['merge', 'squash', 'rebase', 'fast_forward'] },
        message: str,
        delete_source: bool,
      },
      required: ['number'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_run_start',
    description: 'Dispatch a `workflow_dispatch` CI workflow on a branch.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, workflow: str, branch: str },
      required: ['workflow', 'branch'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_run_rerun',
    description: 'Rerun an existing Neutrino CI run on the same commit.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, id: int },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_run_cancel',
    description: 'Cancel an active or queued Neutrino CI run.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, id: int },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_job_approve',
    description: 'Approve or reject a Neutrino deploy job waiting on an environment gate.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp, job: int, approve: bool },
      required: ['job'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_mirror_now',
    description: 'Sync a hosted Neutrino repository to its GitHub mirror now.',
    inputSchema: {
      type: 'object',
      properties: { repo: repoProp },
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_create_repo',
    description: 'Create a new hosted bare repository on the Neutrino server.',
    inputSchema: {
      type: 'object',
      properties: { name: str, description: str },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'neutrino_backup',
    description: 'Take a snapshot backup of the Neutrino server database now.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

function errorText(err: unknown, fallback?: string): string {
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (msg) return String(msg);
  }
  return fallback !== undefined ? fallback : String(err);
}

export function createNeutrinoMcpHandler({
  neutrino: client,
  call,
  cwd,
  socketPath,
  server,
}: NeutrinoMcpHandlerOptions = {}): NeutrinoMcpHandler {
  const neutrino = client ?? new Neutrino({ call, cwd, socketPath, server });

  async function callTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    switch (name) {
      case 'neutrino_status':
        return neutrino.status();
      case 'neutrino_repos':
        return neutrino.repos(args as { kind?: string; query?: string; limit?: number });
      case 'neutrino_repo':
        return neutrino.repoOverview(args as { repo?: string });
      case 'neutrino_prs':
        return neutrino.prs(args as { repo?: string; state?: string; limit?: number });
      case 'neutrino_pr':
        return neutrino.pr(args as { repo?: string; number?: number });
      case 'neutrino_pr_diff':
        return neutrino.prDiff(args as { repo?: string; number?: number; path?: string });
      case 'neutrino_runs':
        return neutrino.runs(args as { repo?: string; pull?: number | null; branch?: string; limit?: number });
      case 'neutrino_run':
        return neutrino.run(args as { repo?: string; id?: number });
      case 'neutrino_ci_log':
        return neutrino.ciLog(args as { repo?: string; run?: number; job?: number | null });
      case 'neutrino_workflows':
        return neutrino.workflows(args as { repo?: string; branch?: string });
      case 'neutrino_mirrors':
        return neutrino.mirrors();
      case 'neutrino_rules':
        return neutrino.rules(args as { repo?: string });
      case 'neutrino_vault': {
        const repo = typeof args.repo === 'string' ? args.repo : '';
        const environment = typeof args.environment === 'string' ? args.environment : '';
        const [secrets, variables, environments] = await Promise.all([
          neutrino.secrets({ repo, environment }),
          neutrino.variables({ repo, environment }),
          repo ? neutrino.environments({ repo }) : Promise.resolve({ environments: [] }),
        ]);
        return {
          secrets: secrets.secrets,
          variables: variables.variables,
          environments: environments.environments,
        };
      }
      case 'neutrino_pr_create':
        return neutrino.prCreate(args as { repo?: string; title?: string; body?: string; source?: string; target?: string });
      case 'neutrino_pr_note':
        return neutrino.prNote(args as { repo?: string; number?: number; path?: string; side?: string; line?: number; text?: string });
      case 'neutrino_pr_resolve_note':
        return neutrino.prResolveNote(args as { repo?: string; number?: number; note?: number; resolved?: boolean });
      case 'neutrino_pr_update':
        return neutrino.prUpdate(args as { repo?: string; number?: number; title?: string; body?: string; state?: string });
      case 'neutrino_pr_merge':
        return neutrino.prMerge({
          repo: typeof args.repo === 'string' ? args.repo : undefined,
          number: args.number as number | undefined,
          strategy: typeof args.strategy === 'string' ? args.strategy : 'merge',
          message: typeof args.message === 'string' ? args.message : '',
          deleteSource: args.delete_source === true,
        });
      case 'neutrino_run_start':
        return neutrino.runStart(args as { repo?: string; workflow?: string; branch?: string });
      case 'neutrino_run_rerun':
        return neutrino.runRerun(args as { repo?: string; id?: number });
      case 'neutrino_run_cancel':
        return neutrino.runCancel(args as { repo?: string; id?: number });
      case 'neutrino_job_approve':
        return neutrino.jobApprove({
          repo: typeof args.repo === 'string' ? args.repo : undefined,
          job: args.job as number | undefined,
          approve: args.approve !== false,
        });
      case 'neutrino_mirror_now':
        return neutrino.mirrorNow(args as { repo?: string });
      case 'neutrino_create_repo':
        return neutrino.createHosted(args as { name?: string; description?: string });
      case 'neutrino_backup':
        return neutrino.backupNow();
      default:
        throw new Error(`Unknown Neutrino MCP tool: ${name}`);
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
            serverInfo: { name: 'neutrino-mcp', version: '1.0.0' },
          },
        };
      }
      if (method === 'ping') {
        return { jsonrpc: '2.0', id: rpcId, result: { initialized } };
      }
      if (method === 'tools/list') {
        return { jsonrpc: '2.0', id: rpcId, result: { tools: NEUTRINO_MCP_TOOLS } };
      }
      if (method === 'tools/call') {
        const toolName = typeof params?.name === 'string' ? params.name : '';
        const toolArgs = (params?.arguments ?? {}) as Record<string, unknown>;
        try {
          const data = await callTool(toolName, toolArgs);
          return {
            jsonrpc: '2.0',
            id: rpcId,
            result: {
              content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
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

export function startNeutrinoMcpServer({
  neutrino,
  call,
  cwd,
  socketPath,
  server,
  input = process.stdin,
  output = process.stdout,
  log = (msg: string) => { process.stderr.write(`${msg}\n`); },
}: StartNeutrinoMcpServerOptions = {}): NeutrinoMcpServer {
  const { handleMessage } = createNeutrinoMcpHandler({ neutrino, call, cwd, socketPath, server });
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
    }).catch((err: unknown) => log(`neutrino-mcp: ${errorText(err)}`));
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
