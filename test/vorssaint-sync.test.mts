import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, utimes, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  APPLE_EPOCH_OFFSET_SEC,
  appleSecToUnixMs,
  createVorssaintSyncStore,
  safeNoteStem,
  unixMsToAppleSec,
} from '../desktop/vorssaint-sync.mjs';

test('appleSecToUnixMs and unixMsToAppleSec round-trip Apple Reference Date', () => {
  const unixMs = 1_780_000_000_000;
  const appleSec = unixMsToAppleSec(unixMs);
  assert.equal(Math.round(appleSec + APPLE_EPOCH_OFFSET_SEC), Math.round(unixMs / 1000));
  assert.equal(appleSecToUnixMs(appleSec), unixMs);
});

test('safeNoteStem sanitizes path-unsafe characters consistently with Vorssaint', () => {
  assert.equal(safeNoteStem('Research / Notes: v1'), 'Research - Notes- v1');
  assert.equal(safeNoteStem('...hidden...'), 'hidden');
  assert.equal(safeNoteStem('   '), 'Note');
});

test('VorssaintSyncStore manages todos.json with add, toggle, update, delete & tombstones', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vorssaint-todos-'));
  let clock = 1_785_000_000_000;
  try {
    const todosPath = join(dir, 'todos.json');
    await writeFile(
      todosPath,
      JSON.stringify({
        items: [
          { id: 1, title: 'Existing item', done: false, created_ms: 1000, updated_ms: 1000, due: '', time: '', priority: 2, minutes: 0, profile: 'Personal', source: 'vorssaint', by_agent: false },
        ],
        tombstones: { 'Uni|Old': 500 },
      }),
    );
    const store = createVorssaintSyncStore({
      todosPath,
      scratchpadPath: join(dir, 'Scratchpad.json'),
      mdNotesDir: join(dir, 'md-notes'),
      now: () => ++clock,
    });

    const added = await store.addTodo({ title: 'Phone task', priority: 1, due: '2026-12-01' });
    assert.equal(added.todo.id, 2);
    assert.equal(added.todo.priority, 1);
    assert.equal(added.todos.length, 2);

    const toggled = await store.toggleTodo(1, true);
    assert.equal(toggled.todo.done, true);

    const deleted = await store.deleteTodo(1);
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.todos.length, 1);

    const raw = JSON.parse(await readFile(todosPath, 'utf8'));
    assert.equal(raw.tombstones['Uni|Old'], 500);
    assert.ok(raw.tombstones['Personal|Existing item'] > 1_785_000_000_000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('VorssaintSyncStore reconciles Scratchpad.json and md-notes/*.md, saves, renames, and deletes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vorssaint-notes-'));
  let clock = 1_790_000_000_000;
  try {
    const scratchpadPath = join(dir, 'Scratchpad.json');
    const mdNotesDir = join(dir, 'md-notes');
    await mkdir(mdNotesDir, { recursive: true });

    const olderAppleSec = unixMsToAppleSec(clock - 60_000);
    const newerMs = clock - 5_000;
    await writeFile(
      scratchpadPath,
      JSON.stringify({
        selectedID: 'PAD-1',
        pads: [
          { id: 'PAD-1', name: 'Research', text: 'stale pad text', modifiedAt: olderAppleSec },
        ],
      }),
    );
    const mdFile = join(mdNotesDir, 'Research.md');
    await writeFile(mdFile, 'fresh disk text');
    await utimes(mdFile, newerMs / 1000, newerMs / 1000);
    await writeFile(join(mdNotesDir, 'OnlyOnDisk.md'), 'disk note body');

    const store = createVorssaintSyncStore({
      todosPath: join(dir, 'todos.json'),
      scratchpadPath,
      mdNotesDir,
      now: () => (clock += 2000),
    });

    const initial = await store.listNotes();
    assert.equal(initial.length, 2);
    const research = initial.find(n => n.name === 'Research')!;
    assert.equal(research.text, 'fresh disk text');

    const saved = await store.saveNote({
      id: 'PAD-1',
      name: 'Research Renamed',
      previousName: 'Research',
      text: 'edited from phone',
    });
    assert.equal(saved.note.name, 'Research Renamed');
    assert.equal(await readFile(join(mdNotesDir, 'Research Renamed.md'), 'utf8'), 'edited from phone');
    const padDoc = JSON.parse(await readFile(scratchpadPath, 'utf8'));
    assert.equal(padDoc.pads[0].name, 'Research Renamed');
    assert.ok(appleSecToUnixMs(padDoc.pads[0].modifiedAt) > newerMs);

    const deleted = await store.deleteNote({ id: 'PAD-1', name: 'Research Renamed' });
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.notes.some(n => n.id === 'PAD-1'), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
