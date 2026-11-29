import { execFile, type ExecFileException } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { commandPath } from './work-sandbox.mjs';

const SAFE_ID = /^[A-Za-z0-9._:@/-]{1,240}$/;

export function findStratusBinary(): string {
  const fromEnv = String(process.env.STRATUS_BIN || '').trim();
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const candidates = [
    join(homedir(), '.local', 'bin', 'stratus'),
    join(homedir(), 'Applications', 'Stratus.app', 'Contents', 'MacOS', 'Stratus'),
    '/Applications/Stratus.app/Contents/MacOS/Stratus',
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return 'stratus';
}

export type StratusExec = (
  file: string,
  args: readonly string[],
  options: { env: NodeJS.ProcessEnv; timeout: number; maxBuffer: number; encoding: 'utf8' },
  callback: (error: ExecFileException | null, stdout: string, stderr: string) => void,
) => void;

export async function runStratusCli(
  args: readonly string[],
  { timeout = 30_000, bin = findStratusBinary(), exec = execFile }: { timeout?: number; bin?: string; exec?: StratusExec } = {},
): Promise<any> {
  return new Promise((resolve, reject) => {
    exec(
      bin,
      args,
      {
        env: { ...process.env, PATH: commandPath() },
        timeout,
        maxBuffer: 16 * 1024 * 1024,
        encoding: 'utf8',
      },
      (error, stdout, stderr) => {
        const rawOut = String(stdout || '').trim();
        const rawErr = String(stderr || '').trim();
        if (rawOut) {
          try {
            const parsed = JSON.parse(rawOut);
            if (parsed && typeof parsed === 'object' && typeof parsed.error === 'string' && parsed.error) {
              reject(new Error(parsed.error));
              return;
            }
            if (error) {
              reject(new Error(rawErr || rawOut || error.message));
              return;
            }
            resolve(parsed);
            return;
          } catch {
            if (!error) {
              resolve({ text: rawOut });
              return;
            }
          }
        }
        if (error) {
          reject(new Error(rawErr || rawOut || error.message || 'Stratus command failed'));
          return;
        }
        resolve({});
      },
    );
  });
}

function reqId(val: unknown, what: string): string {
  const s = String(val ?? '').trim();
  if (!s || !SAFE_ID.test(s)) throw new Error(`Invalid ${what}.`);
  return s;
}

function optId(val: unknown): string | undefined {
  if (val == null) return undefined;
  const s = String(val).trim();
  if (!s) return undefined;
  if (!SAFE_ID.test(s)) throw new Error('Invalid identifier.');
  return s;
}

function appendProjectAndDemo(args: string[], params: Record<string, any>): void {
  const project = optId(params.project ?? params.projectId);
  if (project) args.push('-p', project);
  if (params.demo === true) args.push('--demo');
}

export type StratusRunner = (args: readonly string[], options?: { timeout?: number }) => Promise<any>;

export class Stratus {
  private runner: StratusRunner;

  constructor({ runner }: { runner?: StratusRunner } = {}) {
    this.runner = runner || (args => runStratusCli(args));
  }

  async callRead(action: string, params: Record<string, any> = {}): Promise<any> {
    const args: string[] = [];
    let timeout = 30_000;

    switch (action) {
      case 'status':
        args.push('status');
        break;
      case 'projects':
        args.push('projects');
        break;
      case 'overview':
        args.push('overview');
        break;
      case 'vms':
        args.push('vm', 'list');
        break;
      case 'gke':
        args.push('gke');
        break;
      case 'cloudRun':
        args.push('run', 'list');
        break;
      case 'functions':
        args.push('functions');
        break;
      case 'network':
        args.push('network');
        break;
      case 'artifacts':
        args.push('artifacts');
        break;
      case 'builds':
        args.push('builds');
        break;
      case 'scheduler':
        args.push('scheduler');
        break;
      case 'buckets':
        args.push('storage', 'buckets');
        break;
      case 'objects': {
        const bucket = reqId(params.bucket, 'bucket');
        args.push('storage', 'ls', bucket);
        const prefix = String(params.prefix || '').trim();
        if (prefix) args.push(prefix);
        break;
      }
      case 'readObject': {
        const bucket = reqId(params.bucket, 'bucket');
        const object = String(params.object || '').trim();
        if (!object || object.length > 1024) throw new Error('Invalid object path.');
        args.push('storage', 'cat', bucket, object);
        break;
      }
      case 'logs': {
        args.push('logs');
        const filter = String(params.filter || '').trim();
        if (filter) args.push('--filter', filter.slice(0, 600));
        const limit = Math.min(500, Math.max(1, Number(params.limit) || 80));
        args.push('--limit', String(limit));
        break;
      }
      case 'monitoring': {
        const metric = reqId(params.metric || 'computeCPU', 'metric');
        if (!['computeCPU', 'cloudRunRequests', 'sqlCPU', 'sqlMemory'].includes(metric)) {
          throw new Error(`Unsupported metric: ${metric}`);
        }
        args.push('metrics', metric);
        break;
      }
      case 'bqDatasets':
        args.push('bq', 'datasets');
        break;
      case 'bqTables':
        args.push('bq', 'tables', reqId(params.datasetId ?? params.dataset, 'dataset ID'));
        break;
      case 'bqQuery': {
        const sql = String(params.sql || '').trim();
        if (!sql || sql.length > 20_000) throw new Error('Give a SQL query.');
        timeout = 120_000;
        args.push('bq', 'query', sql);
        break;
      }
      case 'sqlList':
        args.push('sql', 'list');
        break;
      case 'dbFirestore': {
        args.push('db', 'firestore');
        break;
      }
      case 'dbSpanner':
        args.push('db', 'spanner');
        break;
      case 'dbRedis':
        args.push('db', 'redis');
        break;
      case 'pubsub':
        args.push('pubsub');
        break;
      case 'firebase': {
        const sub = String(params.sub || 'project').trim();
        if (!['project', 'apps', 'auth', 'hosting', 'rules', 'remote-config', 'rtdb'].includes(sub)) {
          throw new Error(`Unsupported Firebase view: ${sub}`);
        }
        args.push('firebase', sub);
        break;
      }
      case 'iam':
        args.push('iam');
        break;
      case 'apis':
        args.push('apis', 'list');
        break;
      case 'secrets':
        args.push('secrets', 'list');
        break;
      case 'secretVersions':
        args.push('secrets', 'versions', reqId(params.name, 'secret name'));
        break;
      default:
        throw new Error(`Unsupported Stratus read action: ${action}`);
    }

    appendProjectAndDemo(args, params);
    return this.runner(args, { timeout });
  }

  async callWrite(action: string, params: Record<string, any> = {}): Promise<any> {
    const args: string[] = [];
    let timeout = 60_000;

    switch (action) {
      case 'vmAction': {
        const op = String(params.op || '').trim();
        if (!['start', 'stop', 'reset'].includes(op)) throw new Error(`Unsupported VM operation: ${op}`);
        const name = reqId(params.name, 'VM name');
        const zone = reqId(params.zone, 'zone');
        args.push('vm', op, name, '--zone', zone);
        timeout = 120_000;
        break;
      }
      case 'toggleApi': {
        const op = String(params.op || 'enable').trim();
        if (!['enable', 'disable'].includes(op)) throw new Error(`Unsupported API operation: ${op}`);
        const service = reqId(params.service, 'API service');
        args.push('apis', op, service);
        timeout = 120_000;
        break;
      }
      case 'sqlRestart': {
        const instance = reqId(params.instance, 'Cloud SQL instance');
        args.push('sql', 'restart', instance);
        timeout = 120_000;
        break;
      }
      case 'secretReveal': {
        const name = reqId(params.name, 'secret name');
        args.push('secrets', 'reveal', name);
        const version = optId(params.version);
        if (version) args.push(version);
        break;
      }
      case 'openNative': {
        const section = optId(params.section) || 'overview';
        args.push('open', section);
        break;
      }
      default:
        throw new Error(`Unsupported Stratus write action: ${action}`);
    }

    appendProjectAndDemo(args, params);
    return this.runner(args, { timeout });
  }
}
