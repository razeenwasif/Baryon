import { createHash } from 'node:crypto';
import { createReadStream, existsSync, type Dirent, type Stats } from 'node:fs';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, relative, sep } from 'node:path';
import { createInterface } from 'node:readline';
import {
  importSignature,
  projectName,
  workFolderFor,
  type ImportProgress,
  type ImportedChatRecord,
  type SessionGroup,
  type TranscriptHistoryEntry,
  type TranscriptRow,
  type TranscriptTurn,
} from './claude-import.mjs';
import { atomicJSON } from './json-store.mjs';
import { inNotebook, titleFor } from './sessions.mjs';

export const ANTIGRAVITY_MODE = 'antigravity';
export const CODEX_MODE = 'codex';
export const AGY_CHAT_ID = /^agy-[a-z0-9-]{1,60}$/;
export const CDX_CHAT_ID = /^cdx-[a-z0-9-]{1,60}$/;

const MAX_ENTRIES = 1000;
const MAX_ROWS = 200;
const MAX_USER = 20000;
const MAX_REPLY = 60000;
const MAX_OUTPUT = 1500;
const MAX_ERROR = 800;

const CONV_DIR = /^[a-z0-9-]{8,60}$/i;
const UUID_TAIL = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i;
const TEMP_ROOTS = [tmpdir(), '/tmp', '/private/tmp', '/private/var/folders', '/var/folders'];

const clip = (text: unknown, limit: number): string => {
  const value = String(text ?? '');
  return value.length <= limit ? value : `${value.slice(0, limit)}\n… ${value.length - limit} more characters`;
};

const safeParse = (line: string): Record<string, any> | null => {
  try {
    const parsed = JSON.parse(line);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : null;
  } catch {
    return null;
  }
};

export interface ConvertExternalSessionsOptions {
  todo: readonly SessionGroup[];
  sessionsDir: string;
  dataDir?: string;
  home?: string;
  tempRoots?: readonly string[];
  onProgress?: (progress: ImportProgress) => void;
}

export interface ConvertExternalSessionsResult {
  chats: ImportedChatRecord[];
  failed: Array<{ id: string; message: string }>;
}

export function formatImportSummary(
  sourceLabel: string,
  { added, updated, kept, failed }: { added: number; updated: number; kept: number; failed: number },
): string {
  return [
    added ? `Imported ${added} ${added === 1 ? 'chat' : 'chats'} from ${sourceLabel}.` : updated ? '' : `No new chats in ${sourceLabel}.`,
    updated ? `Updated ${updated}.` : '',
    kept ? `Left ${kept} you’ve changed or deleted here.` : '',
    failed ? `Couldn’t read ${failed}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/* ── Antigravity Sessions (~/.gemini/antigravity/brain/<convId>/.system_generated/logs/transcript.jsonl) ── */

export function cleanAntigravityUserText(raw: unknown): string {
  let value = String(raw ?? '');
  const reqMatch = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i.exec(value);
  if (reqMatch) value = reqMatch[1] ?? '';
  value = value
    .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
    .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '');
  return value.trim();
}

const agyToolArgs = (rawArgs: unknown): Record<string, unknown> => {
  if (!rawArgs || typeof rawArgs !== 'object') return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawArgs as Record<string, unknown>)) {
    if (typeof v === 'string' && v.startsWith('"') && v.endsWith('"')) {
      try {
        out[k] = JSON.parse(v);
        continue;
      } catch {}
    }
    out[k] = v;
  }
  return out;
};

const shortAgyTool = (name: unknown): string => String(name ?? '').replace(/^mcp__[^_]+__/, '') || 'tool';

const insideFolder = (filePath: unknown, cwd: string): unknown => {
  if (!cwd || typeof filePath !== 'string') return filePath;
  const rel = relative(cwd, filePath);
  return rel && !rel.startsWith('..') && !rel.startsWith(sep) ? rel : filePath;
};

function toAgyRow(call: { name?: string; args?: unknown }, idx: number, cwd: string): TranscriptRow {
  const name = String(call?.name || 'tool');
  const input = agyToolArgs(call?.args);
  const base = { id: `agy-${idx}`, status: 'done' };
  if (name === 'run_command') {
    return { ...base, tool: 'run', summary: clip(input.CommandLine || input.command || '', 300), ...(input.toolSummary ? { reason: clip(input.toolSummary, 200) } : {}) };
  }
  if (name === 'read_file') {
    return { ...base, tool: 'read', summary: clip(insideFolder(input.Path || input.AbsolutePath, cwd), 300) };
  }
  if (name === 'write_file') {
    return { ...base, tool: 'write', summary: clip(insideFolder(input.Path || input.TargetFile, cwd), 300) };
  }
  if (name === 'edit_file' || name === 'replace_file_content' || name === 'multi_replace_file_content') {
    return { ...base, tool: 'edit', summary: clip(insideFolder(input.Path || input.TargetFile, cwd), 300) };
  }
  if (name === 'grep_search' || name === 'find_by_name' || name === 'search_web') {
    return { ...base, tool: 'search', summary: clip(input.Query || input.query || input.Pattern || '', 300) };
  }
  if (name === 'invoke_subagent') {
    return { ...base, tool: 'helper', summary: clip(input.Role || input.Prompt || '', 300) };
  }
  const firstStr = Object.values(input).find((v): v is string => typeof v === 'string' && Boolean(v.trim()));
  return { ...base, tool: shortAgyTool(name), summary: clip(firstStr || '', 200) };
}

function inferWorkspaceFromPath(candidate: unknown, home: string, exists: (p: string) => boolean = existsSync): string {
  const raw = String(candidate ?? '').trim();
  if (!raw.startsWith('/')) return '';
  if (raw.startsWith(join(home, '.gemini')) || raw.includes('/.gemini/')) return '';
  // Strip any line/suffix and walk up until a directory with .git or top project dir under ~/Github or ~/Documents
  let cur = raw;
  if (!exists(cur)) return '';
  // Heuristic: if path is a file (has extension or basename has '.'), step up to dirname
  if (/\.[^/]{1,12}$/.test(basename(cur))) cur = dirname(cur);
  let probe = cur;
  for (let i = 0; i < 6 && probe && probe !== home && probe !== '/'; i++) {
    if (exists(join(probe, '.git'))) return probe;
    const parent = dirname(probe);
    if (parent === home || parent === join(home, 'Github') || parent === join(home, 'Documents')) break;
    probe = parent;
  }
  return cur;
}

export async function findAntigravitySessions({
  brainDir = join(homedir(), '.gemini', 'antigravity', 'brain'),
}: { brainDir?: string } = {}): Promise<{ groups: SessionGroup[]; paths: Record<string, string> }> {
  const groups: SessionGroup[] = [];
  const paths: Record<string, string> = {};
  let entries: Dirent[] = [];
  try {
    entries = await readdir(brainDir, { withFileTypes: true });
  } catch (error: unknown) {
    if ((error as { code?: string })?.code !== 'ENOENT') throw error;
    return { groups, paths };
  }

  for (const entry of entries) {
    if (!entry.isDirectory() || !CONV_DIR.test(entry.name)) continue;
    const convPath = join(brainDir, entry.name);
    let convStat: Stats;
    try { convStat = await lstat(convPath); } catch { continue; }
    if (convStat.isSymbolicLink() || !convStat.isDirectory()) continue;

    const transcriptPath = join(convPath, '.system_generated', 'logs', 'transcript.jsonl');
    let trStat: Stats;
    try { trStat = await lstat(transcriptPath); } catch { continue; }
    if (trStat.isSymbolicLink() || !trStat.isFile()) continue;

    const cleanId = entry.name.toLowerCase();
    const id = `agy-${cleanId}`;
    const fileInfo = { id: cleanId, path: transcriptPath, size: trStat.size, mtimeMs: Math.round(trStat.mtimeMs), helper: false };
    groups.push({ id, files: [fileInfo], title: '', cwd: '', recorded: true });
    paths[cleanId] = transcriptPath;
  }
  return { groups, paths };
}

export async function parseAntigravityTranscript(
  path: string,
  { home = homedir(), exists = existsSync }: { home?: string; exists?: (p: string) => boolean } = {},
): Promise<{ history: TranscriptHistoryEntry[]; cwd: string }> {
  const history: TranscriptHistoryEntry[] = [];
  let turn: TranscriptTurn | null = null;
  let inferredCwd = '';
  let rowSeq = 0;

  const flush = () => {
    const active = turn;
    turn = null;
    if (!active || (!active.texts.length && !active.rows.length)) return;
    history.push({
      role: 'assistant',
      content: clip(active.texts.join('\n\n'), MAX_REPLY) || '(No written reply.)',
      at: active.at,
      mode: ANTIGRAVITY_MODE,
      ...(active.rows.length ? { activity: active.rows.slice(-MAX_ROWS) } : {}),
    });
  };

  for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
    const ev = safeParse(line);
    if (!ev) continue;
    const type = String(ev.type || '');
    const at = typeof ev.created_at === 'string' ? ev.created_at : '';

    if (type === 'USER_INPUT') {
      const content = cleanAntigravityUserText(ev.content);
      if (!content) continue;
      flush();
      history.push({
        role: 'user',
        content: clip(content, MAX_USER),
        at,
        mode: ANTIGRAVITY_MODE,
      });
      turn = { texts: [], rows: [], at };
      continue;
    }

    if (type === 'PLANNER_RESPONSE') {
      turn ||= { texts: [], rows: [], at };
      if (at) turn.at = at;
      if (Array.isArray(ev.tool_calls)) {
        for (const call of ev.tool_calls) {
          if (!inferredCwd) {
            const args = agyToolArgs(call?.args);
            const pathCand = args.Path || args.AbsolutePath || args.Cwd || args.TargetFile;
            const found = inferWorkspaceFromPath(pathCand, home, exists);
            if (found) inferredCwd = found;
          }
          turn.rows.push(toAgyRow(call || {}, ++rowSeq, inferredCwd));
        }
      }
      if (typeof ev.content === 'string' && ev.content.trim()) {
        turn.texts.push(ev.content.trim());
      }
      continue;
    }

    if (type === 'GENERIC' && String(ev.status || '').toUpperCase() === 'ERROR' && turn && turn.rows.length) {
      const lastRow = turn.rows[turn.rows.length - 1]!;
      lastRow.status = 'failed';
      const errText = ev.error || ev.content;
      if (errText) lastRow.output = clip(errText, MAX_ERROR);
      if (at) turn.at = at;
    }
  }

  flush();
  return { history: history.slice(-MAX_ENTRIES), cwd: inferredCwd };
}

export async function convertAntigravitySessions({
  todo,
  sessionsDir,
  dataDir,
  home = homedir(),
  tempRoots = TEMP_ROOTS,
  onProgress = () => {},
}: ConvertExternalSessionsOptions): Promise<ConvertExternalSessionsResult> {
  const chats: ImportedChatRecord[] = [];
  const failed: Array<{ id: string; message: string }> = [];
  let done = 0;

  for (const group of todo) {
    try {
      const signature = importSignature(group);
      const primary = group.files[0];
      if (!primary?.path) {
        chats.push({ id: group.id, signature, turns: 0 });
        onProgress({ done: ++done, total: todo.length });
        continue;
      }
      const { history, cwd: parsedCwd } = await parseAntigravityTranscript(primary.path, { home });
      if (!history.some((e) => e.role === 'user')) {
        chats.push({ id: group.id, signature, turns: 0 });
        onProgress({ done: ++done, total: todo.length });
        continue;
      }
      const cwd = group.cwd || parsedCwd;
      const folder = cwd ? workFolderFor(cwd, { dataDir, home, tempRoots }) : null;
      await atomicJSON(join(sessionsDir, `${group.id}.json`), JSON.stringify(history));
      chats.push({
        id: group.id,
        signature,
        turns: history.length,
        cwd,
        title: group.title || titleFor(history),
        createdAt: history[0]!.at,
        updatedAt: history.at(-1)!.at,
        imported: {
          from: ANTIGRAVITY_MODE,
          project: projectName(cwd, home, tempRoots),
          turns: history.length,
          ...(inNotebook(cwd) ? { notebook: true } : {}),
        },
        ...(folder ? { work: { folder, permission: 'ask' } } : {}),
      });
    } catch (error: unknown) {
      failed.push({ id: group.id, message: String(error instanceof Error ? error.message : error).slice(0, 200) });
    }
    onProgress({ done: ++done, total: todo.length });
  }
  return { chats, failed };
}

/* ── ChatGPT Codex Sessions (~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl) ── */

const CODEX_SKIP_USER_PREFIXES = [
  '# AGENTS.md instructions',
  '<INSTRUCTIONS>',
  '<environment_context>',
  '<turn_aborted>',
];

export function cleanCodexUserText(raw: unknown): string {
  let value = String(raw ?? '').trim();
  if (!value) return '';
  for (const prefix of CODEX_SKIP_USER_PREFIXES) {
    if (value.startsWith(prefix)) return '';
  }
  // Strip noisy AGENTS/environment wrappers if mixed inline
  value = value
    .replace(/<environment_context>[\s\S]*?<\/environment_context>/gi, '')
    .trim();
  if (value.startsWith('<INSTRUCTIONS>') || value.startsWith('# AGENTS.md instructions')) return '';
  return value;
}

const codexBlocksText = (content: unknown): string => {
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  return content
    .map((block) => (typeof block === 'object' && block ? String((block as any).text || '') : ''))
    .filter(Boolean)
    .join('\n')
    .trim();
};

function toCodexRow(name: string, input: unknown, callId: string): TranscriptRow {
  const toolName = String(name || 'tool');
  const rawStr = typeof input === 'string' ? input : JSON.stringify(input ?? '');
  const base = { id: callId || `cdx-${Date.now()}`, status: 'done' };
  if (toolName === 'exec' || toolName === 'shell' || toolName === 'shell_command') {
    let cmd = rawStr;
    try {
      const obj = typeof input === 'string' ? JSON.parse(input) : input;
      if (obj && typeof obj === 'object') cmd = String((obj as any).cmd || (obj as any).command || rawStr);
    } catch {}
    return { ...base, tool: 'run', summary: clip(cmd, 300) };
  }
  if (toolName === 'apply_patch') {
    return { ...base, tool: 'edit', summary: clip(rawStr, 300) };
  }
  return { ...base, tool: toolName, summary: clip(rawStr, 250) };
}

export async function findCodexSessions({
  codexDir = join(homedir(), '.codex'),
}: { codexDir?: string } = {}): Promise<{ groups: SessionGroup[]; paths: Record<string, string> }> {
  const groups: SessionGroup[] = [];
  const paths: Record<string, string> = {};
  const indexTitles = new Map<string, string>();

  // Optional session_index.jsonl has { id, thread_name, updated_at }
  try {
    const idxRaw = await readFile(join(codexDir, 'session_index.jsonl'), 'utf8');
    for (const line of idxRaw.split('\n')) {
      const rec = safeParse(line);
      if (rec && typeof rec.id === 'string' && typeof rec.thread_name === 'string' && rec.thread_name.trim()) {
        indexTitles.set(rec.id.toLowerCase(), rec.thread_name.trim());
      }
    }
  } catch {}

  const sessionsRoot = join(codexDir, 'sessions');
  const walk = async (dir: string, depth: number): Promise<void> => {
    let entries: Dirent[] = [];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error: unknown) {
      if ((error as { code?: string })?.code !== 'ENOENT') throw error;
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      let info: Stats;
      try { info = await lstat(full); } catch { continue; }
      if (info.isSymbolicLink()) continue;
      if (info.isDirectory()) {
        if (depth > 0) await walk(full, depth - 1);
        continue;
      }
      if (!info.isFile() || !entry.name.endsWith('.jsonl')) continue;

      const tail = UUID_TAIL.exec(entry.name)?.[1]?.toLowerCase();
      const rawId = tail || createHash('sha256').update(relative(sessionsRoot, full)).digest('hex').slice(0, 24);
      const indexedTitle = indexTitles.get(rawId) || '';
      if (indexedTitle.toLowerCase() === 'guardian review') continue;

      const groupId = `cdx-${rawId}`;
      const fileInfo = { id: rawId, path: full, size: info.size, mtimeMs: Math.round(info.mtimeMs), helper: false };
      groups.push({ id: groupId, files: [fileInfo], title: indexedTitle, cwd: '', recorded: true });
      paths[rawId] = full;
    }
  };

  await walk(sessionsRoot, 4);
  return { groups, paths };
}

export async function parseCodexTranscript(path: string): Promise<{
  history: TranscriptHistoryEntry[];
  cwd: string;
  backgroundOnly: boolean;
}> {
  const history: TranscriptHistoryEntry[] = [];
  const rowsByCall = new Map<string, TranscriptRow>();
  let turn: TranscriptTurn | null = null;
  let cwd = '';
  let sawGuardianReview = false;
  let lastUserPrompt = '';

  const flush = () => {
    const active = turn;
    turn = null;
    if (!active || (!active.texts.length && !active.rows.length)) return;
    history.push({
      role: 'assistant',
      content: clip(active.texts.join('\n\n'), MAX_REPLY) || '(No written reply.)',
      at: active.at,
      mode: CODEX_MODE,
      ...(active.rows.length ? { activity: active.rows.slice(-MAX_ROWS) } : {}),
    });
  };

  const pushUser = (rawText: string, at: string) => {
    const clean = cleanCodexUserText(rawText);
    if (!clean) return;
    // Codex emits both response_item(message:user) and event_msg(item_completed:UserMessage) for the same prompt.
    if (clean === lastUserPrompt && history.length > 0 && history[history.length - 1]!.role === 'user' && (!turn || (!turn.texts.length && !turn.rows.length))) {
      return;
    }
    lastUserPrompt = clean;
    flush();
    history.push({ role: 'user', content: clip(clean, MAX_USER), at, mode: CODEX_MODE });
    turn = { texts: [], rows: [], at };
  };

  for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
    const ev = safeParse(line);
    if (!ev) continue;
    const type = String(ev.type || '');
    const payload = (ev.payload && typeof ev.payload === 'object' ? ev.payload : {}) as Record<string, any>;
    const at = typeof ev.timestamp === 'string' ? ev.timestamp : '';

    if (type === 'session_meta' || type === 'turn_context') {
      if (!cwd && typeof payload.cwd === 'string' && payload.cwd.startsWith('/')) cwd = payload.cwd;
      continue;
    }

    if (type === 'event_msg') {
      const pType = String(payload.type || '');
      if (pType === 'task_started' && payload.turn_attribution?.turn_trigger === 'guardian_review') {
        sawGuardianReview = true;
      } else if (pType === 'thread_settings_applied' && payload.thread_settings?.model === 'codex-auto-review') {
        sawGuardianReview = true;
      } else if (pType === 'item_completed' && payload.item?.type === 'UserMessage') {
        pushUser(codexBlocksText(payload.item.content), at);
      }
      continue;
    }

    if (type === 'response_item') {
      const pType = String(payload.type || '');
      if (pType === 'message') {
        if (payload.role === 'user') {
          pushUser(codexBlocksText(payload.content), at);
        } else if (payload.role === 'assistant') {
          const reply = codexBlocksText(payload.content);
          if (reply) {
            turn ||= { texts: [], rows: [], at };
            if (at) turn.at = at;
            turn.texts.push(reply);
          }
        }
      } else if (pType === 'custom_tool_call' || pType === 'function_call') {
        turn ||= { texts: [], rows: [], at };
        if (at) turn.at = at;
        const callId = String(payload.call_id || payload.id || '');
        const row = toCodexRow(String(payload.name || 'tool'), payload.input ?? payload.arguments, callId);
        if (callId) rowsByCall.set(callId, row);
        turn.rows.push(row);
      } else if (pType === 'custom_tool_call_output' || pType === 'function_call_output') {
        const callId = String(payload.call_id || '');
        const row = callId ? rowsByCall.get(callId) : undefined;
        if (row) {
          const out = codexBlocksText(payload.output);
          if (row.tool === 'run' && out) row.output = clip(out, MAX_OUTPUT);
          if (turn && at) turn.at = at;
        }
      }
    }
  }

  flush();
  return { history: history.slice(-MAX_ENTRIES), cwd, backgroundOnly: sawGuardianReview };
}

export async function convertCodexSessions({
  todo,
  sessionsDir,
  dataDir,
  home = homedir(),
  tempRoots = TEMP_ROOTS,
  onProgress = () => {},
}: ConvertExternalSessionsOptions): Promise<ConvertExternalSessionsResult> {
  const chats: ImportedChatRecord[] = [];
  const failed: Array<{ id: string; message: string }> = [];
  let done = 0;

  for (const group of todo) {
    try {
      const signature = importSignature(group);
      const primary = group.files[0];
      if (!primary?.path) {
        chats.push({ id: group.id, signature, turns: 0 });
        onProgress({ done: ++done, total: todo.length });
        continue;
      }
      const { history, cwd: parsedCwd, backgroundOnly } = await parseCodexTranscript(primary.path);
      if (backgroundOnly || !history.some((e) => e.role === 'user')) {
        chats.push({ id: group.id, signature, turns: 0 });
        onProgress({ done: ++done, total: todo.length });
        continue;
      }
      const cwd = group.cwd || parsedCwd;
      const folder = cwd ? workFolderFor(cwd, { dataDir, home, tempRoots }) : null;
      await atomicJSON(join(sessionsDir, `${group.id}.json`), JSON.stringify(history));
      chats.push({
        id: group.id,
        signature,
        turns: history.length,
        cwd,
        title: group.title || titleFor(history),
        createdAt: history[0]!.at,
        updatedAt: history.at(-1)!.at,
        imported: {
          from: CODEX_MODE,
          project: projectName(cwd, home, tempRoots),
          turns: history.length,
          ...(inNotebook(cwd) ? { notebook: true } : {}),
        },
        ...(folder ? { work: { folder, permission: 'ask' } } : {}),
      });
    } catch (error: unknown) {
      failed.push({ id: group.id, message: String(error instanceof Error ? error.message : error).slice(0, 200) });
    }
    onProgress({ done: ++done, total: todo.length });
  }
  return { chats, failed };
}
