import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { planImport } from '../desktop/claude-import.mjs';
import { ClaudeSyncReceiver, cleanHistory } from '../desktop/claude-sync.mjs';
import {
  ANTIGRAVITY_MODE,
  CODEX_MODE,
  cleanAntigravityUserText,
  cleanCodexUserText,
  convertAntigravitySessions,
  convertCodexSessions,
  findAntigravitySessions,
  findCodexSessions,
  formatImportSummary,
} from '../desktop/external-session-import.mjs';
import { LOCAL } from '../desktop/remote-channels.mjs';

test('Antigravity discovery, cleaning, tool conversion, error marking, and idempotency', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'baryon-agy-import-'));
  try {
    const brainDir = join(dir, 'brain');
    const sessionsDir = join(dir, 'sessions');
    await mkdir(sessionsDir, { recursive: true });

    const convId = '98f5bb08-5176-450e-b856-305654ff126c';
    const logsDir = join(brainDir, convId, '.system_generated', 'logs');
    await mkdir(logsDir, { recursive: true });

    const transcript = [
      JSON.stringify({ type: 'EPHEMERAL_MESSAGE', source: 'SYSTEM_SDK', content: 'Plugin banner', created_at: '2026-11-29T00:00:00Z' }),
      JSON.stringify({ type: 'USER_INPUT', source: 'USER_EXPLICIT', content: '<USER_REQUEST>\nFix the broken chart\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\ntime: now\n</ADDITIONAL_METADATA>', created_at: '2026-11-29T00:00:05Z' }),
      JSON.stringify({ type: 'PLANNER_RESPONSE', source: 'MODEL', content: '', thinking: 'hidden thought', tool_calls: [{ name: 'read_file', args: { Path: '"/tmp/repo/chart.ts"' } }], created_at: '2026-11-29T00:00:06Z' }),
      JSON.stringify({ type: 'GENERIC', source: 'MODEL', status: 'ERROR', error: 'file missing', content: 'Encountered error', created_at: '2026-11-29T00:00:07Z' }),
      JSON.stringify({ type: 'PLANNER_RESPONSE', source: 'MODEL', content: 'I updated the chart helper.', created_at: '2026-11-29T00:00:10Z' }),
    ].join('\n');
    await writeFile(join(logsDir, 'transcript.jsonl'), transcript);

    // System-only conversation (no USER_INPUT) should be skipped (turns: 0)
    const emptyId = '11111111-2222-3333-4444-555555555555';
    await mkdir(join(brainDir, emptyId, '.system_generated', 'logs'), { recursive: true });
    await writeFile(join(brainDir, emptyId, '.system_generated', 'logs', 'transcript.jsonl'), JSON.stringify({ type: 'SYSTEM_MESSAGE', content: 'auto' }));

    // Symlinked conversation directory should be ignored
    const linkTarget = join(dir, 'outside');
    await mkdir(join(linkTarget, '.system_generated', 'logs'), { recursive: true });
    await writeFile(join(linkTarget, '.system_generated', 'logs', 'transcript.jsonl'), transcript);
    await symlink(linkTarget, join(brainDir, 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'));

    const { groups } = await findAntigravitySessions({ brainDir });
    assert.equal(groups.length, 2);
    assert.ok(groups.some(g => g.id === `agy-${convId}`));

    const { chats, failed } = await convertAntigravitySessions({ todo: groups, sessionsDir });
    assert.equal(failed.length, 0);

    const imported = chats.find(c => c.id === `agy-${convId}`)!;
    assert.equal(imported.turns, 2);
    assert.equal(imported.imported?.from, ANTIGRAVITY_MODE);
    assert.equal(imported.title, 'Fix the broken chart');

    const skipped = chats.find(c => c.id === `agy-${emptyId}`)!;
    assert.equal(skipped.turns, 0);

    const saved = JSON.parse(await readFile(join(sessionsDir, `agy-${convId}.json`), 'utf8'));
    assert.equal(saved[0].role, 'user');
    assert.equal(saved[0].content, 'Fix the broken chart');
    assert.equal(saved[0].mode, ANTIGRAVITY_MODE);
    assert.equal(saved[1].role, 'assistant');
    assert.equal(saved[1].content, 'I updated the chart helper.');
    assert.equal(saved[1].activity[0].tool, 'read');
    assert.equal(saved[1].activity[0].status, 'failed');
    assert.equal(saved[1].activity[0].output, 'file missing');

    // Re-running planImport with recorded manifest skips already-imported groups
    const manifest = Object.fromEntries(chats.map(c => [c.id, { signature: c.signature, turns: c.turns }]));
    const replan = planImport(groups, manifest, { sessionById: id => ({ turns: manifest[id]!.turns }) });
    assert.equal(replan.todo.length, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('Codex discovery, guardian_review skipping, prompt deduplication, tool mapping, and sync receiver', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'baryon-cdx-import-'));
  try {
    const codexDir = join(dir, 'codex');
    const sessionsDir = join(dir, 'sessions');
    await mkdir(join(codexDir, 'sessions', '2026', '11', '28'), { recursive: true });
    await mkdir(sessionsDir, { recursive: true });

    const humanId = '01a20c92-af10-7b53-a805-031be0672927';
    const reviewId = '01a20c99-3199-7962-8df5-7c56b93fab94';
    const autoReviewFileId = '01a20c99-9999-7962-8df5-7c56b93fab99';

    await writeFile(
      join(codexDir, 'session_index.jsonl'),
      [
        JSON.stringify({ id: humanId, thread_name: 'Refactor Analytics UI' }),
        JSON.stringify({ id: reviewId, thread_name: 'Guardian review' }),
      ].join('\n'),
    );

    const humanLog = [
      JSON.stringify({ timestamp: '2026-11-28T08:00:00Z', type: 'session_meta', payload: { session_id: humanId, cwd: '/tmp/work' } }),
      JSON.stringify({ timestamp: '2026-11-28T08:00:01Z', type: 'response_item', payload: { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'System dev prompt' }] } }),
      JSON.stringify({ timestamp: '2026-11-28T08:00:02Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '# AGENTS.md instructions\n<INSTRUCTIONS>ignore</INSTRUCTIONS>' }] } }),
      JSON.stringify({ timestamp: '2026-11-28T08:00:03Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Audit the login flow' }] } }),
      JSON.stringify({ timestamp: '2026-11-28T08:00:03Z', type: 'event_msg', payload: { type: 'item_completed', item: { type: 'UserMessage', content: [{ type: 'text', text: 'Audit the login flow' }] } } }),
      JSON.stringify({ timestamp: '2026-11-28T08:00:05Z', type: 'response_item', payload: { type: 'custom_tool_call', call_id: 'call_1', name: 'exec', input: '{"cmd":"npm test"}' } }),
      JSON.stringify({ timestamp: '2026-11-28T08:00:06Z', type: 'response_item', payload: { type: 'custom_tool_call_output', call_id: 'call_1', output: [{ type: 'input_text', text: 'All tests passed' }] } }),
      JSON.stringify({ timestamp: '2026-11-28T08:00:08Z', type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Verified login flow tests.' }] } }),
    ].join('\n');

    await writeFile(join(codexDir, 'sessions', '2026', '11', '28', `rollout-2026-11-28T08-00-00-${humanId}.jsonl`), humanLog);
    await writeFile(join(codexDir, 'sessions', '2026', '11', '28', `rollout-2026-11-28T08-01-00-${reviewId}.jsonl`), humanLog);
    await writeFile(
      join(codexDir, 'sessions', '2026', '11', '28', `rollout-2026-11-28T08-02-00-${autoReviewFileId}.jsonl`),
      [
        JSON.stringify({ timestamp: '2026-11-28T08:02:00Z', type: 'event_msg', payload: { type: 'task_started', turn_attribution: { turn_trigger: 'guardian_review' } } }),
        JSON.stringify({ timestamp: '2026-11-28T08:02:01Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Review diff' }] } }),
      ].join('\n'),
    );

    const { groups } = await findCodexSessions({ codexDir });
    // reviewId skipped via session_index 'Guardian review'
    assert.equal(groups.length, 2);
    const humanGroup = groups.find(g => g.id === `cdx-${humanId}`)!;
    assert.equal(humanGroup.title, 'Refactor Analytics UI');

    const { chats, failed } = await convertCodexSessions({ todo: groups, sessionsDir });
    assert.equal(failed.length, 0);

    const converted = chats.find(c => c.id === `cdx-${humanId}`)!;
    assert.equal(converted.turns, 2);
    assert.equal(converted.imported?.from, CODEX_MODE);

    const autoSkipped = chats.find(c => c.id === `cdx-${autoReviewFileId}`)!;
    assert.equal(autoSkipped.turns, 0);

    const saved = JSON.parse(await readFile(join(sessionsDir, `cdx-${humanId}.json`), 'utf8'));
    assert.equal(saved.length, 2); // Deduplicated UserMessage + response_item!
    assert.equal(saved[0].content, 'Audit the login flow');
    assert.equal(saved[0].mode, CODEX_MODE);
    assert.equal(saved[1].content, 'Verified login flow tests.');
    assert.equal(saved[1].activity[0].tool, 'run');
    assert.equal(saved[1].activity[0].summary, 'npm test');
    assert.equal(saved[1].activity[0].output, 'All tests passed');

    // Sync receiver preserves agy-* and cdx-* imported.from
    const addedRecords: Array<Record<string, any>> = [];
    const receiver = new ClaudeSyncReceiver({
      sessions: {
        writeJSON: async () => {},
        path: id => join(sessionsDir, `${id}.json`),
        addImported: async chatsIn => { addedRecords.push(...chatsIn); return chatsIn.length; },
      },
      artifacts: null,
      readJSON: async (_p, fb) => fb,
      writeJSON: async () => {},
      dataDir: dir,
      files: { manifest: join(dir, 'manifest.json'), state: join(dir, 'state.json') },
      stageDir: join(dir, 'stage'),
      sessionById: () => null,
      busy: () => false,
    });
    const res = await receiver.chat({ id: `cdx-${humanId}`, signature: 'sig-1', title: 'Codex Title', history: saved });
    assert.equal(res.result, 'added');
    assert.equal(addedRecords[0]!.imported.from, CODEX_MODE);
    assert.equal(cleanHistory(saved, CODEX_MODE)[0]!.mode, CODEX_MODE);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('cleaners, summary formatter, and IPC/slash-command wiring are consistent', async () => {
  assert.equal(cleanAntigravityUserText('<USER_REQUEST>\nHello world\n</USER_REQUEST>\n<USER_SETTINGS_CHANGE>x</USER_SETTINGS_CHANGE>'), 'Hello world');
  assert.equal(cleanCodexUserText('# AGENTS.md instructions\nfoo'), '');
  assert.equal(cleanCodexUserText('Ship it'), 'Ship it');
  assert.equal(formatImportSummary('Antigravity', { added: 2, updated: 0, kept: 1, failed: 0 }), 'Imported 2 chats from Antigravity. Left 1 you’ve changed or deleted here.');
  assert.equal(formatImportSummary('ChatGPT Codex', { added: 0, updated: 0, kept: 0, failed: 0 }), 'No new chats in ChatGPT Codex.');

  assert.ok(LOCAL.includes('antigravity-import'));
  assert.ok(LOCAL.includes('codex-import'));

  const [mainSrc, faceSrc, appSrc] = await Promise.all([
    readFile('desktop/main.cts', 'utf8'),
    readFile('desktop/face-main.cts', 'utf8'),
    readFile('src/app.ts', 'utf8'),
  ]);
  assert.match(mainSrc, /handle\('antigravity-import'/);
  assert.match(mainSrc, /handle\('codex-import'/);
  assert.match(faceSrc, /'antigravity-import':/);
  assert.match(faceSrc, /'codex-import':/);
  assert.match(appSrc, /name:\s*'import-antigravity'/);
  assert.match(appSrc, /name:\s*'import-codex'/);
  assert.match(appSrc, /name:\s*'import-all'/);
});
