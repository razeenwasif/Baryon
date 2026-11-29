import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { atomicJSON } from './json-store.mjs';

export const APPLE_EPOCH_OFFSET_SEC = 978307200;

export interface VorssaintTodoItem {
  id: number;
  title: string;
  done: boolean;
  created_ms: number;
  updated_ms: number;
  due: string;
  time: string;
  priority: number;
  minutes: number;
  profile: string;
  source: string;
  by_agent: boolean;
  [key: string]: unknown;
}

export interface VorssaintNoteItem {
  id: string;
  name: string;
  text: string;
  updatedAt: string;
  updatedMs: number;
}

export interface VorssaintSyncSnapshot {
  todos: VorssaintTodoItem[];
  notes: VorssaintNoteItem[];
  updatedAt: string;
}

export interface VorssaintTodoActionInput {
  action?: unknown;
  id?: unknown;
  title?: unknown;
  done?: unknown;
  due?: unknown;
  time?: unknown;
  priority?: unknown;
  minutes?: unknown;
  profile?: unknown;
  source?: unknown;
}

export interface VorssaintNoteActionInput {
  action?: unknown;
  id?: unknown;
  name?: unknown;
  previousName?: unknown;
  text?: unknown;
}

export interface CreateVorssaintSyncStoreOptions {
  todosPath?: string;
  scratchpadPath?: string;
  mdNotesDir?: string;
  now?: () => number;
}

interface RawScratchpadPad {
  id?: unknown;
  name?: unknown;
  text?: unknown;
  modifiedAt?: unknown;
  [key: string]: unknown;
}

interface RawScratchpadDoc {
  pads?: RawScratchpadPad[];
  selectedID?: unknown;
  [key: string]: unknown;
}

interface RawTodosDoc {
  items?: Record<string, unknown>[];
  tombstones?: Record<string, number>;
  [key: string]: unknown;
}

export function safeNoteStem(name: unknown): string {
  const cleaned = String(name ?? '')
    .replace(/[\/\\:\0\n\r]+/g, '-')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .trim();
  return cleaned || 'Note';
}

export function appleSecToUnixMs(appleSec: unknown): number {
  const n = Number(appleSec);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + APPLE_EPOCH_OFFSET_SEC) * 1000);
}

export function unixMsToAppleSec(unixMs: number): number {
  return unixMs / 1000 - APPLE_EPOCH_OFFSET_SEC;
}

function clampPriority(value: unknown): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(3, n));
}

function cleanTodo(raw: Record<string, unknown>, fallbackNow: number): VorssaintTodoItem | null {
  const id = Number(raw.id);
  const title = String(raw.title ?? '').trim();
  if (!Number.isFinite(id) || !title) return null;
  const created = Number(raw.created_ms);
  const updated = Number(raw.updated_ms);
  return {
    ...raw,
    id: Math.trunc(id),
    title,
    done: Boolean(raw.done),
    created_ms: Number.isFinite(created) ? Math.trunc(created) : fallbackNow,
    updated_ms: Number.isFinite(updated) ? Math.trunc(updated) : (Number.isFinite(created) ? Math.trunc(created) : fallbackNow),
    due: typeof raw.due === 'string' ? raw.due.trim().slice(0, 32) : '',
    time: typeof raw.time === 'string' ? raw.time.trim().slice(0, 16) : '',
    priority: clampPriority(raw.priority),
    minutes: Math.max(0, Math.min(1440, Math.floor(Number(raw.minutes) || 0))),
    profile: typeof raw.profile === 'string' && raw.profile.trim() ? raw.profile.trim().slice(0, 60) : 'Personal',
    source: typeof raw.source === 'string' ? raw.source.slice(0, 60) : '',
    by_agent: Boolean(raw.by_agent),
  };
}

function tombstoneKey(item: Pick<VorssaintTodoItem, 'profile' | 'title'>): string {
  return `${item.profile || 'Personal'}|${item.title}`;
}

async function readJsonOrDefault<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return fallback;
    throw error;
  }
}

export class VorssaintSyncStore {
  readonly todosPath: string;
  readonly scratchpadPath: string;
  readonly mdNotesDir: string;
  private readonly now: () => number;
  private queue: Promise<unknown> = Promise.resolve();

  constructor({
    todosPath = join(homedir(), 'Library', 'Application Support', 'dev.flux.browser', 'todos.json'),
    scratchpadPath = join(homedir(), 'Library', 'Application Support', 'baryon-vorssaint', 'Scratchpad.json'),
    mdNotesDir = join(homedir(), 'Library', 'Application Support', 'dev.flux.browser', 'md-notes'),
    now = Date.now,
  }: CreateVorssaintSyncStoreOptions = {}) {
    this.todosPath = todosPath;
    this.scratchpadPath = scratchpadPath;
    this.mdNotesDir = mdNotesDir;
    this.now = now;
  }

  private serialized<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => {});
    return next;
  }

  private async readTodosDoc(): Promise<RawTodosDoc> {
    return readJsonOrDefault<RawTodosDoc>(this.todosPath, { items: [], tombstones: {} });
  }

  async listTodos(): Promise<VorssaintTodoItem[]> {
    const doc = await this.readTodosDoc();
    const now = this.now();
    const items = Array.isArray(doc.items)
      ? doc.items
          .map(entry => (entry && typeof entry === 'object' ? cleanTodo(entry, now) : null))
          .filter((entry): entry is VorssaintTodoItem => entry !== null)
      : [];
    items.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (a.priority !== b.priority) {
        if (a.priority === 0) return 1;
        if (b.priority === 0) return -1;
        return a.priority - b.priority;
      }
      return b.updated_ms - a.updated_ms;
    });
    return items;
  }

  async addTodo(input: VorssaintTodoActionInput): Promise<{ todo: VorssaintTodoItem; todos: VorssaintTodoItem[] }> {
    return this.serialized(async () => {
      const title = String(input.title ?? '').trim().slice(0, 500);
      if (!title) throw Object.assign(new Error('Say what the task is.'), { status: 400 });
      const doc = await this.readTodosDoc();
      const now = this.now();
      const rawItems = Array.isArray(doc.items) ? [...doc.items] : [];
      const maxId = rawItems.reduce((acc, item) => Math.max(acc, Math.trunc(Number(item?.id) || 0)), 0);
      const profile = typeof input.profile === 'string' && input.profile.trim() ? input.profile.trim().slice(0, 60) : 'Personal';
      const item: VorssaintTodoItem = {
        id: Math.max(maxId + 1, 1),
        title,
        done: input.done === true,
        created_ms: now,
        updated_ms: now,
        due: typeof input.due === 'string' ? input.due.trim().slice(0, 32) : '',
        time: typeof input.time === 'string' ? input.time.trim().slice(0, 16) : '',
        priority: clampPriority(input.priority),
        minutes: Math.max(0, Math.min(1440, Math.floor(Number(input.minutes) || 0))),
        profile,
        source: typeof input.source === 'string' && input.source.trim() ? input.source.trim().slice(0, 60) : 'baryon-phone',
        by_agent: false,
      };
      const tombstones = { ...(doc.tombstones && typeof doc.tombstones === 'object' ? doc.tombstones : {}) };
      delete tombstones[tombstoneKey(item)];
      await atomicJSON(this.todosPath, JSON.stringify({ ...doc, items: [...rawItems, item], tombstones }, null, 2));
      return { todo: item, todos: await this.listTodos() };
    });
  }

  async toggleTodo(rawId: unknown, done?: unknown): Promise<{ todo: VorssaintTodoItem; todos: VorssaintTodoItem[] }> {
    return this.serialized(async () => {
      const id = Math.trunc(Number(rawId));
      if (!Number.isFinite(id) || id <= 0) throw Object.assign(new Error('Say which task.'), { status: 400 });
      const doc = await this.readTodosDoc();
      const now = this.now();
      const items = Array.isArray(doc.items) ? [...doc.items] : [];
      const index = items.findIndex(item => Math.trunc(Number(item?.id)) === id);
      if (index < 0) throw Object.assign(new Error('That task was deleted on your Mac.'), { status: 404 });
      const current = cleanTodo(items[index], now);
      if (!current) throw Object.assign(new Error('That task is invalid.'), { status: 404 });
      const nextDone = typeof done === 'boolean' ? done : !current.done;
      const updated: VorssaintTodoItem = { ...current, done: nextDone, updated_ms: now };
      items[index] = updated;
      await atomicJSON(this.todosPath, JSON.stringify({ ...doc, items }, null, 2));
      return { todo: updated, todos: await this.listTodos() };
    });
  }

  async updateTodo(input: VorssaintTodoActionInput): Promise<{ todo: VorssaintTodoItem; todos: VorssaintTodoItem[] }> {
    return this.serialized(async () => {
      const id = Math.trunc(Number(input.id));
      if (!Number.isFinite(id) || id <= 0) throw Object.assign(new Error('Say which task.'), { status: 400 });
      const doc = await this.readTodosDoc();
      const now = this.now();
      const items = Array.isArray(doc.items) ? [...doc.items] : [];
      const index = items.findIndex(item => Math.trunc(Number(item?.id)) === id);
      if (index < 0) throw Object.assign(new Error('That task was deleted on your Mac.'), { status: 404 });
      const current = cleanTodo(items[index], now);
      if (!current) throw Object.assign(new Error('That task is invalid.'), { status: 404 });
      const title = input.title !== undefined ? String(input.title).trim().slice(0, 500) : current.title;
      if (!title) throw Object.assign(new Error('Say what the task is.'), { status: 400 });
      const updated: VorssaintTodoItem = {
        ...current,
        title,
        done: typeof input.done === 'boolean' ? input.done : current.done,
        due: input.due !== undefined ? String(input.due ?? '').trim().slice(0, 32) : current.due,
        time: input.time !== undefined ? String(input.time ?? '').trim().slice(0, 16) : current.time,
        priority: input.priority !== undefined ? clampPriority(input.priority) : current.priority,
        minutes: input.minutes !== undefined ? Math.max(0, Math.min(1440, Math.floor(Number(input.minutes) || 0))) : current.minutes,
        profile: input.profile !== undefined && String(input.profile).trim() ? String(input.profile).trim().slice(0, 60) : current.profile,
        updated_ms: now,
      };
      items[index] = updated;
      await atomicJSON(this.todosPath, JSON.stringify({ ...doc, items }, null, 2));
      return { todo: updated, todos: await this.listTodos() };
    });
  }

  async deleteTodo(rawId: unknown): Promise<{ deleted: boolean; todos: VorssaintTodoItem[] }> {
    return this.serialized(async () => {
      const id = Math.trunc(Number(rawId));
      if (!Number.isFinite(id) || id <= 0) throw Object.assign(new Error('Say which task.'), { status: 400 });
      const doc = await this.readTodosDoc();
      const now = this.now();
      const items = Array.isArray(doc.items) ? [...doc.items] : [];
      const index = items.findIndex(item => Math.trunc(Number(item?.id)) === id);
      if (index < 0) return { deleted: false, todos: await this.listTodos() };
      const removed = cleanTodo(items[index], now);
      items.splice(index, 1);
      const tombstones = { ...(doc.tombstones && typeof doc.tombstones === 'object' ? doc.tombstones : {}) };
      if (removed) tombstones[tombstoneKey(removed)] = now;
      await atomicJSON(this.todosPath, JSON.stringify({ ...doc, items, tombstones }, null, 2));
      return { deleted: true, todos: await this.listTodos() };
    });
  }

  async todoAction(input: VorssaintTodoActionInput) {
    const action = String(input.action ?? '').trim();
    if (action === 'add') return this.addTodo(input);
    if (action === 'toggle') return this.toggleTodo(input.id, input.done);
    if (action === 'update') return this.updateTodo(input);
    if (action === 'delete') return this.deleteTodo(input.id);
    throw Object.assign(new Error('Unknown todo action.'), { status: 400 });
  }

  private async readDiskNotes(): Promise<Map<string, { stem: string; text: string; updatedMs: number }>> {
    const out = new Map<string, { stem: string; text: string; updatedMs: number }>();
    try {
      const entries = await readdir(this.mdNotesDir, { withFileTypes: true });
      await Promise.all(
        entries
          .filter(entry => entry.isFile() && entry.name.toLowerCase().endsWith('.md'))
          .map(async entry => {
            const full = join(this.mdNotesDir, entry.name);
            const [text, info] = await Promise.all([readFile(full, 'utf8'), stat(full)]);
            const stem = basename(entry.name, entry.name.slice(-3));
            const updatedMs = Math.round(info.mtimeMs || this.now());
            out.set(safeNoteStem(stem).toLowerCase(), { stem, text, updatedMs });
          }),
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error;
    }
    return out;
  }

  async listNotes(): Promise<VorssaintNoteItem[]> {
    const [doc, disk] = await Promise.all([
      readJsonOrDefault<RawScratchpadDoc>(this.scratchpadPath, { pads: [] }),
      this.readDiskNotes(),
    ]);
    const pads = Array.isArray(doc.pads) ? doc.pads : [];
    const seenKeys = new Set<string>();
    const notes: VorssaintNoteItem[] = [];

    for (const pad of pads) {
      if (!pad || typeof pad !== 'object') continue;
      const name = String(pad.name ?? '').trim() || 'Note';
      const stem = safeNoteStem(name);
      const key = stem.toLowerCase();
      seenKeys.add(key);
      const padMs = appleSecToUnixMs(pad.modifiedAt);
      const diskEntry = disk.get(key);
      const padText = typeof pad.text === 'string' ? pad.text : '';
      const useDisk = Boolean(diskEntry && (diskEntry.updatedMs > padMs + 1500 || (!padText && diskEntry.text)));
      const text = useDisk ? diskEntry!.text : padText;
      const updatedMs = useDisk ? diskEntry!.updatedMs : (padMs || diskEntry?.updatedMs || this.now());
      notes.push({
        id: typeof pad.id === 'string' && pad.id.trim() ? pad.id.trim() : `pad-${key}`,
        name,
        text,
        updatedAt: new Date(updatedMs).toISOString(),
        updatedMs,
      });
    }

    for (const [key, entry] of disk.entries()) {
      if (seenKeys.has(key)) continue;
      notes.push({
        id: `md:${entry.stem}`,
        name: entry.stem,
        text: entry.text,
        updatedAt: new Date(entry.updatedMs).toISOString(),
        updatedMs: entry.updatedMs,
      });
    }

    notes.sort((a, b) => b.updatedMs - a.updatedMs || a.name.localeCompare(b.name));
    return notes;
  }

  async saveNote(input: VorssaintNoteActionInput): Promise<{ note: VorssaintNoteItem; notes: VorssaintNoteItem[] }> {
    return this.serialized(async () => {
      const rawName = String(input.name ?? '').trim().slice(0, 80);
      if (!rawName) throw Object.assign(new Error('Give this note a title.'), { status: 400 });
      const text = typeof input.text === 'string' ? input.text : String(input.text ?? '');
      if (text.length > 200_000) throw Object.assign(new Error('Note is too long (200,000 character limit).'), { status: 400 });
      const now = this.now();
      const stem = safeNoteStem(rawName);
      const previousName = typeof input.previousName === 'string' && input.previousName.trim() ? input.previousName.trim() : '';
      const previousStem = previousName ? safeNoteStem(previousName) : '';

      const doc = await readJsonOrDefault<RawScratchpadDoc>(this.scratchpadPath, { pads: [] });
      const pads = Array.isArray(doc.pads) ? [...doc.pads] : [];
      const reqId = typeof input.id === 'string' ? input.id.trim() : '';

      let idx = reqId ? pads.findIndex(p => String(p?.id ?? '') === reqId) : -1;
      if (idx < 0 && previousStem) {
        idx = pads.findIndex(p => safeNoteStem(p?.name).toLowerCase() === previousStem.toLowerCase());
      }
      if (idx < 0) {
        idx = pads.findIndex(p => safeNoteStem(p?.name).toLowerCase() === stem.toLowerCase());
      }

      const id = idx >= 0 && typeof pads[idx]?.id === 'string' && pads[idx].id ? String(pads[idx].id) : randomUUID().toUpperCase();
      const nextPad: RawScratchpadPad = {
        ...(idx >= 0 ? pads[idx] : {}),
        id,
        name: rawName,
        text,
        modifiedAt: unixMsToAppleSec(now),
      };
      if (idx >= 0) pads[idx] = nextPad;
      else pads.unshift(nextPad);

      await atomicJSON(this.scratchpadPath, JSON.stringify({ ...doc, pads, selectedID: doc.selectedID || id }, null, 2));

      await mkdir(this.mdNotesDir, { recursive: true });
      if (previousStem && previousStem.toLowerCase() !== stem.toLowerCase()) {
        const oldPath = join(this.mdNotesDir, `${previousStem}.md`);
        const newPath = join(this.mdNotesDir, `${stem}.md`);
        await rename(oldPath, newPath).catch(() => {});
      }
      const notePath = join(this.mdNotesDir, `${stem}.md`);
      await writeFile(notePath, text, 'utf8');
      const sec = now / 1000;
      await utimes(notePath, sec, sec).catch(() => {});

      const note: VorssaintNoteItem = {
        id,
        name: rawName,
        text,
        updatedAt: new Date(now).toISOString(),
        updatedMs: now,
      };
      return { note, notes: await this.listNotes() };
    });
  }

  async deleteNote(input: VorssaintNoteActionInput): Promise<{ deleted: boolean; notes: VorssaintNoteItem[] }> {
    return this.serialized(async () => {
      const reqId = typeof input.id === 'string' ? input.id.trim() : '';
      const rawName = typeof input.name === 'string' ? input.name.trim() : '';
      if (!reqId && !rawName) throw Object.assign(new Error('Say which note to delete.'), { status: 400 });

      const doc = await readJsonOrDefault<RawScratchpadDoc>(this.scratchpadPath, { pads: [] });
      const pads = Array.isArray(doc.pads) ? [...doc.pads] : [];
      const targetStem = rawName ? safeNoteStem(rawName).toLowerCase() : '';
      let removedName = rawName;
      let removedPad = false;

      const kept = pads.filter(pad => {
        const idMatch = reqId && String(pad?.id ?? '') === reqId;
        const nameMatch = targetStem && safeNoteStem(pad?.name).toLowerCase() === targetStem;
        if (idMatch || nameMatch) {
          removedPad = true;
          if (!removedName && typeof pad?.name === 'string') removedName = pad.name;
          return false;
        }
        return true;
      });

      if (removedPad) {
        const selectedStillExists = kept.some(p => String(p?.id ?? '') === String(doc.selectedID ?? ''));
        const nextSelectedID = selectedStillExists ? doc.selectedID : (kept[0]?.id ?? null);
        await atomicJSON(this.scratchpadPath, JSON.stringify({ ...doc, pads: kept, selectedID: nextSelectedID }, null, 2));
      }

      let removedFile = false;
      const fileStem = removedName ? safeNoteStem(removedName) : (reqId.startsWith('md:') ? safeNoteStem(reqId.slice(3)) : '');
      if (fileStem) {
        const notePath = join(this.mdNotesDir, `${fileStem}.md`);
        try {
          await rm(notePath);
          removedFile = true;
        } catch (error) {
          if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error;
        }
      }

      return { deleted: removedPad || removedFile, notes: await this.listNotes() };
    });
  }

  async noteAction(input: VorssaintNoteActionInput) {
    const action = String(input.action ?? '').trim();
    if (action === 'save') return this.saveNote(input);
    if (action === 'delete') return this.deleteNote(input);
    throw Object.assign(new Error('Unknown note action.'), { status: 400 });
  }

  async snapshot(): Promise<VorssaintSyncSnapshot> {
    const [todos, notes] = await Promise.all([this.listTodos(), this.listNotes()]);
    return {
      todos,
      notes,
      updatedAt: new Date(this.now()).toISOString(),
    };
  }
}

export function createVorssaintSyncStore(options: CreateVorssaintSyncStoreOptions = {}): VorssaintSyncStore {
  return new VorssaintSyncStore(options);
}
