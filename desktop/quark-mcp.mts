// Standalone stdio MCP server for Quark (PDF reader, library manager, and LaTeX/writing studio).
// Zero local imports so `build-ts/desktop/quark-mcp.mjs` runs standalone on any Mac.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const MCP_PROTOCOL_VERSION = '2025-06-18';
const MAX_LINE_BYTES = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_TEXT_CHARS = 64_000;
const MAX_PAGES_PER_CALL = 25;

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

export type QuarkExecFn = (
  bin: string,
  args: string[],
  options: { timeout: number },
) => Promise<ExecResult>;

export interface QuarkBook {
  path: string;
  root?: string;
  shelf?: string;
  size?: number;
  mtime?: number;
  in_cloud?: boolean;
  title?: string;
  author?: string;
  pages?: number;
  [key: string]: unknown;
}

export interface QuarkLibrary {
  books: QuarkBook[];
  names: unknown[];
  read: unknown[];
}

export interface QuarkSettings {
  library_folders?: string[];
  tex_projects?: string[];
  tex_parent?: string;
  docs_folder?: string;
  docs_recent?: string[];
  ocr_langs?: string[];
  ai_backend?: string;
  ai_model?: string;
  [key: string]: unknown;
}

export interface QuarkMcpHandlerOptions {
  quarkBin?: string;
  quarkApp?: string;
  dataDir?: string;
  pdfinfoBin?: string;
  pdftotextBin?: string;
  openBin?: string;
  exec?: QuarkExecFn;
}

export interface QuarkMcpHandler {
  handleMessage: (message: unknown) => Promise<JsonRpcResponse | null>;
  callTool: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
}

export interface StartQuarkMcpServerOptions extends QuarkMcpHandlerOptions {
  input?: McpInputStream;
  output?: McpOutputStream;
  log?: (msg: string) => void;
}

export interface QuarkMcpServer {
  closed: Promise<void>;
  close: () => void;
}

const pathOrTitleProps = {
  path: {
    type: 'string',
    description: 'Explicit path to a PDF or document file (supports `~/`).',
  },
  title: {
    type: 'string',
    description: 'Book title (case-insensitive substring/exact match against Quark library.json).',
  },
};

export const QUARK_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'quark_status',
    description: 'Check Quark app/CLI availability, data directory files (library.json, settings.toml), book/shelf/project counts, and pdfinfo/pdftotext readiness.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'quark_list_books',
    description: 'List books indexed in Quark `library.json`, with optional filtering by shelf, search query, unread status, and limit.',
    inputSchema: {
      type: 'object',
      properties: {
        shelf: { type: 'string', description: 'Optional exact shelf name filter (case-insensitive).' },
        query: { type: 'string', description: 'Optional case-insensitive query matched against title, author, shelf, or path.' },
        unreadOnly: { type: 'boolean', description: 'When true, exclude books marked in `read`.' },
        limit: { type: 'integer', description: 'Maximum books to return (default 50, max 500).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'quark_list_shelves',
    description: 'Aggregate shelves from Quark `library.json` with book counts and total pages per shelf.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'quark_get_book',
    description: 'Get details for a Quark book or PDF by `path` or `title`, including `library.json` entry, disk existence, and live `pdfinfo` metadata.',
    inputSchema: {
      type: 'object',
      properties: pathOrTitleProps,
      additionalProperties: false,
    },
  },
  {
    name: 'quark_read_pdf_pages',
    description: 'Extract layout-preserved text from a PDF page range via `pdftotext` (max 25 pages per call, text capped cleanly at 64,000 chars).',
    inputSchema: {
      type: 'object',
      properties: {
        ...pathOrTitleProps,
        firstPage: { type: 'integer', description: '1-based start page (default 1).' },
        lastPage: { type: 'integer', description: '1-based end page (default `firstPage + 4`, max 25 pages total).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'quark_search_pdf',
    description: 'Search across a PDF via `pdftotext` and return matching 1-based page numbers with context snippets.',
    inputSchema: {
      type: 'object',
      properties: {
        ...pathOrTitleProps,
        query: { type: 'string', description: 'Search string to match inside the PDF text (case-insensitive).' },
        maxMatches: { type: 'integer', description: 'Maximum page matches to return (default 20, max 100).' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'quark_list_projects',
    description: 'Return configured library folders, LaTeX projects (`tex_projects`, `tex_parent`), writing docs folder (`docs_folder`, `docs_recent`), and discovered writing/LaTeX files.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'quark_open',
    description: 'Open a PDF or document in Quark (`open -a Quark.app <file>`).',
    inputSchema: {
      type: 'object',
      properties: pathOrTitleProps,
      additionalProperties: false,
    },
  },
  {
    name: 'quark_print',
    description: 'Send a PDF or document to print via Quark CLI (`quark --print <file>`).',
    inputSchema: {
      type: 'object',
      properties: pathOrTitleProps,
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

function expandHome(rawPath: string): string {
  if (rawPath === '~') return homedir();
  if (rawPath.startsWith('~/')) return join(homedir(), rawPath.slice(2));
  return rawPath;
}

function defaultExec(bin: string, args: string[], { timeout }: { timeout: number }): Promise<ExecResult> {
  return new Promise((resolvePromise, reject) => {
    execFile(
      bin,
      args,
      {
        timeout,
        maxBuffer: 16 * 1024 * 1024,
        encoding: 'utf8',
      },
      (err, stdout = '', stderr = '') => {
        if (err) {
          const detail = [stderr.trim(), stdout.trim(), err.message].filter(Boolean).join('\n');
          reject(new Error(detail || `${bin} command failed`));
          return;
        }
        resolvePromise({ stdout, stderr });
      },
    );
  });
}

function resolveBin(override: string | undefined, candidates: string[], fallback: string): string {
  if (override?.trim()) return override.trim();
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return fallback;
}

export function resolveQuarkBin(override?: string): string {
  return resolveBin(
    override || process.env.QUARK_BIN,
    [
      '/Applications/Quark.app/Contents/MacOS/quark',
      join(homedir(), 'Applications/Quark.app/Contents/MacOS/quark'),
      join(homedir(), '.local/bin/quark'),
      '/usr/local/bin/quark',
    ],
    'quark',
  );
}

export function resolveQuarkApp(override?: string): string {
  return resolveBin(
    override || process.env.QUARK_APP,
    [
      '/Applications/Quark.app',
      join(homedir(), 'Applications/Quark.app'),
    ],
    '/Applications/Quark.app',
  );
}

function resolvePdfTool(override: string | undefined, name: string): string {
  return resolveBin(
    override,
    [
      `/opt/homebrew/bin/${name}`,
      `/usr/local/bin/${name}`,
      `/usr/bin/${name}`,
    ],
    name,
  );
}

function resolveDataDir(override?: string): string {
  if (override?.trim()) return expandHome(override.trim());
  if (process.env.QUARK_DATA_DIR?.trim()) return expandHome(process.env.QUARK_DATA_DIR.trim());
  return join(homedir(), 'Library/Application Support/Quark');
}

function stripTomlComment(line: string): string {
  let inQuote = false;
  let escaped = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inQuote) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inQuote = !inQuote;
      continue;
    }
    if (ch === '#' && !inQuote) {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseTomlScalar(rawValue: string): unknown {
  const trimmed = rawValue.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function parseTomlStringArray(rawArray: string): string[] {
  const inner = rawArray.trim().replace(/^\[/, '').replace(/\]$/, '');
  const items: string[] = [];
  const tokenRe = /"((?:\\.|[^"\\])*)"/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(inner)) !== null) {
    try {
      items.push(String(JSON.parse(`"${match[1]}"`)));
    } catch {
      items.push(match[1]);
    }
  }
  return items;
}

export function parseQuarkSettingsToml(raw: string): QuarkSettings {
  const settings: QuarkSettings = {};
  const lines = raw.split(/\r?\n/);
  let currentSection = '';
  let pendingKey: string | null = null;
  let pendingBuffer = '';

  for (const rawLine of lines) {
    const cleaned = stripTomlComment(rawLine).trim();
    if (!cleaned) continue;

    if (pendingKey !== null) {
      pendingBuffer += `\n${cleaned}`;
      if (cleaned.includes(']')) {
        settings[pendingKey] = parseTomlStringArray(pendingBuffer);
        pendingKey = null;
        pendingBuffer = '';
      }
      continue;
    }

    const sectionMatch = /^\[([^\]]+)\]$/.exec(cleaned);
    if (sectionMatch) {
      currentSection = sectionMatch[1].trim();
      continue;
    }

    const eqIdx = cleaned.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = cleaned.slice(0, eqIdx).trim();
    const val = cleaned.slice(eqIdx + 1).trim();
    const fullKey = currentSection ? `${currentSection}.${key}` : key;

    if (val.startsWith('[')) {
      if (val.endsWith(']')) {
        settings[fullKey] = parseTomlStringArray(val);
      } else {
        pendingKey = fullKey;
        pendingBuffer = val;
      }
    } else {
      settings[fullKey] = parseTomlScalar(val);
    }
  }

  return settings;
}

async function readLibrary(dataDir: string): Promise<QuarkLibrary> {
  const libPath = join(dataDir, 'library.json');
  if (!existsSync(libPath)) {
    return { books: [], names: [], read: [] };
  }
  const raw = await readFile(libPath, 'utf8');
  const parsed = JSON.parse(raw) as Partial<QuarkLibrary>;
  return {
    books: Array.isArray(parsed.books) ? parsed.books : [],
    names: Array.isArray(parsed.names) ? parsed.names : [],
    read: Array.isArray(parsed.read) ? parsed.read : [],
  };
}

async function readSettings(dataDir: string): Promise<QuarkSettings> {
  const settingsPath = join(dataDir, 'settings.toml');
  if (!existsSync(settingsPath)) return {};
  const raw = await readFile(settingsPath, 'utf8');
  return parseQuarkSettingsToml(raw);
}

function validateExplicitPath(rawPath: string): string {
  if (rawPath.includes('\0')) throw new Error('Invalid path containing null byte.');
  const trimmed = rawPath.trim();
  if (!trimmed) throw new Error('Invalid empty path.');
  return resolve(expandHome(trimmed));
}

function readSetPaths(library: QuarkLibrary): Set<string> {
  const out = new Set<string>();
  for (const item of library.read) {
    if (typeof item === 'string') out.add(item);
    else if (item && typeof item === 'object' && typeof (item as { path?: unknown }).path === 'string') {
      out.add((item as { path: string }).path);
    }
  }
  return out;
}

async function resolveBookOrPath(
  dataDir: string,
  args: { path?: unknown; title?: unknown },
): Promise<{ filePath: string; book: QuarkBook | null }> {
  const library = await readLibrary(dataDir);
  if (typeof args.path === 'string' && args.path.trim()) {
    const filePath = validateExplicitPath(args.path);
    const book =
      library.books.find(b => b.path === filePath || resolve(expandHome(b.path)) === filePath) ?? null;
    return { filePath, book };
  }
  if (typeof args.title === 'string' && args.title.trim()) {
    const needle = args.title.trim().toLowerCase();
    const exact = library.books.find(b => (b.title || '').trim().toLowerCase() === needle);
    const match =
      exact ??
      library.books.find(b => (b.title || '').toLowerCase().includes(needle)) ??
      library.books.find(b => b.path.toLowerCase().includes(needle));
    if (!match) {
      throw new Error(`No Quark book found matching title: ${args.title.trim()}`);
    }
    return { filePath: validateExplicitPath(match.path), book: match };
  }
  throw new Error('Provide either `path` or `title`.');
}

function parsePdfInfoOutput(raw: string): Record<string, string> {
  const info: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (key) info[key] = val;
  }
  return info;
}

function clampInt(value: unknown, fallback: number, min: number, max: number, label: string): number {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Math.floor(Number(value));
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    throw new Error(`\`${label}\` must be an integer between ${min} and ${max}.`);
  }
  return num;
}

function makeSnippet(pageText: string, index: number, queryLen: number): string {
  const start = Math.max(0, index - 90);
  const end = Math.min(pageText.length, index + queryLen + 110);
  const prefix = start > 0 ? '...' : '';
  const suffix = end < pageText.length ? '...' : '';
  return `${prefix}${pageText.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

export function createQuarkMcpHandler({
  quarkBin,
  quarkApp,
  dataDir,
  pdfinfoBin,
  pdftotextBin,
  openBin = '/usr/bin/open',
  exec = defaultExec,
}: QuarkMcpHandlerOptions = {}): QuarkMcpHandler {
  const resolvedQuarkBin = resolveQuarkBin(quarkBin);
  const resolvedQuarkApp = resolveQuarkApp(quarkApp);
  const resolvedDataDir = resolveDataDir(dataDir);
  const resolvedPdfinfo = resolvePdfTool(pdfinfoBin, 'pdfinfo');
  const resolvedPdftotext = resolvePdfTool(pdftotextBin, 'pdftotext');

  async function callTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    switch (name) {
      case 'quark_status': {
        const appExists = existsSync(resolvedQuarkApp);
        const binExists = existsSync(resolvedQuarkBin) || resolvedQuarkBin === 'quark';
        const libraryPath = join(resolvedDataDir, 'library.json');
        const settingsPath = join(resolvedDataDir, 'settings.toml');
        const hasLibrary = existsSync(libraryPath);
        const hasSettings = existsSync(settingsPath);

        const [versionRes, pdfinfoOk, pdftotextOk, library, settings] = await Promise.all([
          exec(resolvedQuarkBin, ['--version'], { timeout: 10_000 })
            .then(r => (r.stdout || r.stderr).trim())
            .catch(() => ''),
          exec(resolvedPdfinfo, ['-v'], { timeout: 10_000 })
            .then(r => (r.stderr || r.stdout).split(/\r?\n/)[0]?.trim() || 'available')
            .catch(() => ''),
          exec(resolvedPdftotext, ['-v'], { timeout: 10_000 })
            .then(r => (r.stderr || r.stdout).split(/\r?\n/)[0]?.trim() || 'available')
            .catch(() => ''),
          readLibrary(resolvedDataDir).catch(() => ({ books: [], names: [], read: [] })),
          readSettings(resolvedDataDir).catch(() => ({} as QuarkSettings)),
        ]);

        const shelves = new Set(library.books.map(b => (b.shelf || '').trim()).filter(Boolean));
        const texProjects = Array.isArray(settings.tex_projects) ? settings.tex_projects : [];

        return {
          app: { path: resolvedQuarkApp, exists: appExists },
          cli: { path: resolvedQuarkBin, exists: binExists, ...(versionRes ? { version: versionRes } : {}) },
          dataDir: { path: resolvedDataDir, hasLibrary, hasSettings },
          counts: {
            books: library.books.length,
            read: library.read.length,
            shelves: shelves.size,
            texProjects: texProjects.length,
          },
          pdfTools: {
            pdfinfo: { path: resolvedPdfinfo, available: Boolean(pdfinfoOk), ...(pdfinfoOk ? { version: pdfinfoOk } : {}) },
            pdftotext: { path: resolvedPdftotext, available: Boolean(pdftotextOk), ...(pdftotextOk ? { version: pdftotextOk } : {}) },
          },
        };
      }

      case 'quark_list_books': {
        const library = await readLibrary(resolvedDataDir);
        const shelfFilter = typeof args.shelf === 'string' ? args.shelf.trim().toLowerCase() : '';
        const queryFilter = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
        const unreadOnly = Boolean(args.unreadOnly);
        const limit = clampInt(args.limit, 50, 1, 500, 'limit');
        const readPaths = readSetPaths(library);

        const filtered = library.books.filter(book => {
          if (unreadOnly && readPaths.has(book.path)) return false;
          if (shelfFilter && (book.shelf || '').trim().toLowerCase() !== shelfFilter) return false;
          if (queryFilter) {
            const haystack = [book.title || '', book.author || '', book.shelf || '', book.path || '']
              .join(' ')
              .toLowerCase();
            if (!haystack.includes(queryFilter)) return false;
          }
          return true;
        });

        return {
          totalMatched: filtered.length,
          returned: Math.min(filtered.length, limit),
          books: filtered.slice(0, limit),
        };
      }

      case 'quark_list_shelves': {
        const library = await readLibrary(resolvedDataDir);
        const shelfMap = new Map<string, { shelf: string; count: number; totalPages: number }>();
        for (const book of library.books) {
          const name = (book.shelf || '').trim() || '(Unshelved)';
          const entry = shelfMap.get(name) ?? { shelf: name, count: 0, totalPages: 0 };
          entry.count += 1;
          if (typeof book.pages === 'number' && Number.isFinite(book.pages)) {
            entry.totalPages += book.pages;
          }
          shelfMap.set(name, entry);
        }
        const shelves = [...shelfMap.values()].sort((a, b) => a.shelf.localeCompare(b.shelf));
        return {
          totalBooks: library.books.length,
          shelves,
        };
      }

      case 'quark_get_book': {
        const { filePath, book } = await resolveBookOrPath(resolvedDataDir, args);
        const exists = existsSync(filePath);
        let pdfinfo: Record<string, string> | undefined;
        let pdfinfoError: string | undefined;
        if (exists) {
          try {
            const { stdout } = await exec(resolvedPdfinfo, [filePath], { timeout: 20_000 });
            pdfinfo = parsePdfInfoOutput(stdout);
          } catch (err: unknown) {
            pdfinfoError = errorText(err);
          }
        }
        return {
          path: filePath,
          exists,
          book,
          ...(pdfinfo ? { pdfinfo } : {}),
          ...(pdfinfoError ? { pdfinfoError } : {}),
        };
      }

      case 'quark_read_pdf_pages': {
        const { filePath, book } = await resolveBookOrPath(resolvedDataDir, args);
        if (!existsSync(filePath)) {
          throw new Error(`PDF file does not exist: ${filePath}`);
        }
        const firstPage = clampInt(args.firstPage, 1, 1, 100_000, 'firstPage');
        const defaultLast = firstPage + 4;
        const lastPage = clampInt(args.lastPage, defaultLast, firstPage, 100_000, 'lastPage');
        if (lastPage - firstPage + 1 > MAX_PAGES_PER_CALL) {
          throw new Error(`Requested page span exceeds limit of ${MAX_PAGES_PER_CALL} pages per call.`);
        }

        const { stdout } = await exec(
          resolvedPdftotext,
          ['-f', String(firstPage), '-l', String(lastPage), '-layout', filePath, '-'],
          { timeout: DEFAULT_TIMEOUT_MS },
        );

        const truncated = stdout.length > MAX_TEXT_CHARS;
        const text = truncated ? stdout.slice(0, MAX_TEXT_CHARS) : stdout;
        return {
          path: filePath,
          ...(book?.title ? { title: book.title } : {}),
          firstPage,
          lastPage,
          truncated,
          text,
        };
      }

      case 'quark_search_pdf': {
        const query = typeof args.query === 'string' ? args.query.trim() : '';
        if (!query) throw new Error('Provide a non-empty `query` string.');
        const maxMatches = clampInt(args.maxMatches, 20, 1, 100, 'maxMatches');
        const { filePath, book } = await resolveBookOrPath(resolvedDataDir, args);
        if (!existsSync(filePath)) {
          throw new Error(`PDF file does not exist: ${filePath}`);
        }

        const { stdout } = await exec(resolvedPdftotext, [filePath, '-'], { timeout: DEFAULT_TIMEOUT_MS });
        const pages = stdout.split('\f');
        const needle = query.toLowerCase();
        const matches: Array<{ page: number; occurrences: number; snippet: string }> = [];

        for (let i = 0; i < pages.length; i += 1) {
          const pageText = pages[i];
          if (!pageText) continue;
          const lower = pageText.toLowerCase();
          const firstIdx = lower.indexOf(needle);
          if (firstIdx < 0) continue;

          let occurrences = 0;
          let searchFrom = firstIdx;
          while (searchFrom >= 0) {
            occurrences += 1;
            const next = lower.indexOf(needle, searchFrom + needle.length);
            searchFrom = next;
          }

          if (matches.length < maxMatches) {
            matches.push({
              page: i + 1,
              occurrences,
              snippet: makeSnippet(pageText, firstIdx, needle.length),
            });
          }
        }

        return {
          path: filePath,
          ...(book?.title ? { title: book.title } : {}),
          query,
          totalPagesScanned: pages.length,
          matchCount: matches.length,
          matches,
        };
      }

      case 'quark_list_projects': {
        const settings = await readSettings(resolvedDataDir);
        const libraryFolders = Array.isArray(settings.library_folders) ? settings.library_folders : [];
        const texProjects = Array.isArray(settings.tex_projects) ? settings.tex_projects : [];
        const texParent = typeof settings.tex_parent === 'string' ? settings.tex_parent : '';
        const docsFolder = typeof settings.docs_folder === 'string' ? settings.docs_folder : '';
        const docsRecent = Array.isArray(settings.docs_recent) ? settings.docs_recent : [];

        const docsFiles: string[] = [];
        if (docsFolder) {
          const expandedDocs = resolve(expandHome(docsFolder));
          if (existsSync(expandedDocs)) {
            const entries = await readdir(expandedDocs, { withFileTypes: true }).catch(() => []);
            for (const entry of entries) {
              if (!entry.isFile()) continue;
              if (/\.(?:md|tex|txt)$/i.test(entry.name)) {
                docsFiles.push(join(expandedDocs, entry.name));
                if (docsFiles.length >= 100) break;
              }
            }
          }
        }

        return {
          library_folders: libraryFolders,
          tex_projects: texProjects,
          tex_parent: texParent,
          docs_folder: docsFolder,
          docs_recent: docsRecent,
          docs_files: docsFiles,
        };
      }

      case 'quark_open': {
        const { filePath, book } = await resolveBookOrPath(resolvedDataDir, args);
        if (!existsSync(filePath)) {
          throw new Error(`File does not exist: ${filePath}`);
        }
        await exec(openBin, ['-a', resolvedQuarkApp, filePath], { timeout: 20_000 });
        return {
          opened: true,
          path: filePath,
          ...(book?.title ? { title: book.title } : {}),
          app: resolvedQuarkApp,
        };
      }

      case 'quark_print': {
        const { filePath, book } = await resolveBookOrPath(resolvedDataDir, args);
        if (!existsSync(filePath)) {
          throw new Error(`File does not exist: ${filePath}`);
        }
        const { stdout, stderr } = await exec(resolvedQuarkBin, ['--print', filePath], { timeout: DEFAULT_TIMEOUT_MS });
        const output = [stdout.trimEnd(), stderr.trimEnd()].filter(Boolean).join('\n') || 'sent to print';
        return {
          printed: true,
          path: filePath,
          ...(book?.title ? { title: book.title } : {}),
          output,
        };
      }

      default:
        throw new Error(`Unknown Quark MCP tool: ${name}`);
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
            serverInfo: { name: 'quark-mcp', version: '1.0.0' },
          },
        };
      }
      if (method === 'ping') {
        return { jsonrpc: '2.0', id: rpcId, result: { initialized } };
      }
      if (method === 'tools/list') {
        return { jsonrpc: '2.0', id: rpcId, result: { tools: QUARK_MCP_TOOLS } };
      }
      if (method === 'tools/call') {
        const toolName = typeof params?.name === 'string' ? params.name : '';
        const toolArgs = (params?.arguments ?? {}) as Record<string, unknown>;
        try {
          const data = await callTool(toolName, toolArgs);
          const text = typeof (data as { text?: unknown })?.text === 'string'
            ? (data as { text: string }).text
            : typeof (data as { output?: unknown })?.output === 'string'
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

export function startQuarkMcpServer({
  quarkBin,
  quarkApp,
  dataDir,
  pdfinfoBin,
  pdftotextBin,
  openBin,
  exec,
  input = process.stdin,
  output = process.stdout,
  log = (msg: string) => { process.stderr.write(`${msg}\n`); },
}: StartQuarkMcpServerOptions = {}): QuarkMcpServer {
  const { handleMessage } = createQuarkMcpHandler({
    quarkBin,
    quarkApp,
    dataDir,
    pdfinfoBin,
    pdftotextBin,
    openBin,
    exec,
  });
  let buffer = '';
  let inFlight = Promise.resolve();
  let stopped = false;
  let resolveClosed!: () => void;
  const closed = new Promise<void>(resolvePromise => { resolveClosed = resolvePromise; });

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
    }).catch((err: unknown) => log(`quark-mcp: ${errorText(err)}`));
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
