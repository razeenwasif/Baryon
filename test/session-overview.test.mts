import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitStatus } from '../desktop/git-tools.mjs';
import {
  extractBackgroundTasks,
  extractSessionSubagents,
  formatDiffCounts,
  sessionArtifacts,
  shouldShowOverview,
} from '../src/session-overview.js';

const GIT_ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };

test('shouldShowOverview shows only in non-home open sessions with side-pane closed and user unhidden', () => {
  assert.equal(
    shouldShowOverview({ floating: false, home: false, paneOpen: false, boardOpen: false, hiddenByUser: false }),
    true,
  );
  assert.equal(
    shouldShowOverview({ floating: false, home: false, paneOpen: true, boardOpen: false, hiddenByUser: false }),
    false,
    'hidden when right side panel is open',
  );
  assert.equal(
    shouldShowOverview({ floating: false, home: true, paneOpen: false, boardOpen: false, hiddenByUser: false }),
    false,
    'hidden on home screen',
  );
  assert.equal(
    shouldShowOverview({ floating: true, home: false, paneOpen: false, boardOpen: false, hiddenByUser: false }),
    false,
    'hidden in floating companion window',
  );
  assert.equal(
    shouldShowOverview({ floating: false, home: false, paneOpen: false, boardOpen: true, hiddenByUser: false }),
    false,
    'hidden when full-screen board view is open',
  );
  assert.equal(
    shouldShowOverview({ floating: false, home: false, paneOpen: false, boardOpen: false, hiddenByUser: true }),
    false,
    'hidden when collapsed by user toggle',
  );
});

test('formatDiffCounts formats repo diff totals cleanly', () => {
  assert.deepEqual(formatDiffCounts(null), { added: 0, removed: 0, files: 0, show: false });
  assert.deepEqual(formatDiffCounts({ repo: false, files: [] }), { added: 0, removed: 0, files: 0, show: false });
  assert.deepEqual(
    formatDiffCounts({ repo: true, added: 0, removed: 0, files: [] }),
    { added: 0, removed: 0, files: 0, show: false },
  );
  assert.deepEqual(
    formatDiffCounts({ repo: true, added: 142, removed: 37, files: [{}] }),
    { added: 142, removed: 37, files: 1, show: true },
  );
  assert.deepEqual(
    formatDiffCounts({ repo: true, added: 0, removed: 0, files: [{ path: 'new.ts' }] }),
    { added: 0, removed: 0, files: 1, show: true },
  );
});

test('extractSessionSubagents merges swarm agents and work helper rows with active items first', () => {
  const list = extractSessionSubagents({
    swarm: {
      agents: [
        { id: 'a1', role: 'Schema Done', kind: 'write', status: 'done' },
        { id: 'a2', role: 'Live Builder', kind: 'write', status: 'running' },
      ],
    },
    liveRows: [
      { id: 'h1', tool: 'start_helper', status: 'running', summary: 'Fix test helper' },
      { id: 'r1', tool: 'read_file', status: 'done', summary: 'Read file' },
    ],
    history: [
      {
        activity: [
          { id: 'd1', tool: 'designer', status: 'done', summary: 'Design architecture' },
          { id: 'h1', tool: 'start_helper', status: 'done', summary: 'Duplicate helper id' },
        ],
      },
    ],
  });

  assert.equal(list.length, 4);
  assert.deepEqual(
    list.slice(0, 2).map(x => [x.id, x.running, x.targetPane]),
    [
      ['a2', true, 'swarm'],
      ['h1', true, 'trace'],
    ],
  );
  assert.equal(list.filter(x => x.id === 'h1').length, 1, 'deduplicates trace rows by id');
});

test('extractSessionSubagents preserves role, provider, model, and latest round score on subagent rows', () => {
  const list = extractSessionSubagents({
    liveRows: [
      {
        id: 'row-r1',
        tool: 'subagent',
        helper: 'critic-logic',
        status: 'done',
        seat: { role: 'Logic & Correctness Critic', provider: 'claude', model: 'claude-opus-5-5' },
        subagent: { id: 'critic-logic', role: 'Logic & Correctness Critic', shortRole: 'Logic', provider: 'claude', model: 'claude-opus-5-5', round: 1, score: 6.0, targetScore: 7 },
      },
      {
        id: 'row-r2',
        tool: 'subagent',
        helper: 'critic-logic',
        status: 'done',
        seat: { role: 'Logic & Correctness Critic', provider: 'claude', model: 'claude-opus-5-5' },
        subagent: { id: 'critic-logic', role: 'Logic & Correctness Critic', shortRole: 'Logic', provider: 'claude', model: 'claude-opus-5-5', round: 2, score: 8.5, targetScore: 7 },
      },
      {
        id: 'row-ui',
        tool: 'subagent',
        helper: 'critic-ui',
        status: 'running',
        seat: { role: 'UI & UX Critic', provider: 'gemini', model: 'gemini-4-hydrogen-high' },
        subagent: { id: 'critic-ui', role: 'UI & UX Critic', shortRole: 'UI / UX', provider: 'gemini', model: 'gemini-4-hydrogen-high', round: 2, score: null, targetScore: 7 },
      },
    ],
  });

  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'critic-ui');
  assert.equal(list[0].running, true);
  assert.equal(list[0].provider, 'gemini');
  assert.equal(list[1].id, 'critic-logic');
  assert.equal(list[1].provider, 'claude');
  assert.equal(list[1].score, 8.5);
  assert.equal(list[1].round, 2);
});

test('extractBackgroundTasks collects active commands and non-cancelled WorkTasks', () => {
  const tasks = extractBackgroundTasks({
    tasks: [
      { status: 'pending', text: 'Write tests' },
      { status: 'in_progress', text: 'Run tsrs build' },
      { status: 'cancelled', text: 'Dropped step' },
    ],
    liveRows: [
      { id: 'c1', tool: 'run_command', status: 'running', command: 'npm test', summary: 'Run full suite' },
      { id: 'c2', tool: 'read_file', status: 'done', summary: 'Ignored file read' },
    ],
  });

  assert.deepEqual(
    tasks.map(t => [t.label, t.running, t.targetPane]),
    [
      ['Run full suite', true, 'trace'],
      ['Run tsrs build', true, 'tasks'],
      ['Write tests', false, 'tasks'],
    ],
  );
});

test('sessionArtifacts filters to active session newest first', () => {
  const items = [
    { id: 'p1', title: 'First Page', session: 's1', kind: 'doc', origin: 'fairy', sources: [], granted: [], versions: [{ seq: 1 }], comments: [] },
    { id: 'p2', title: 'Other Session', session: 's2', kind: 'doc', origin: 'fairy', sources: [], granted: [], versions: [{ seq: 1 }], comments: [] },
    { id: 'p3', title: 'Latest Draft', session: 's1', kind: 'canvas', origin: 'fairy', sources: [], granted: [], versions: [{ seq: 2 }], comments: [] },
  ];
  assert.deepEqual(
    sessionArtifacts(items, 's1').map(x => x.id),
    ['p3', 'p1'],
  );
  assert.deepEqual(sessionArtifacts(items, ''), []);
});

test('gitStatus returns working-tree added and removed line totals cleanly', async (t: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), 'fairy-overview-git-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', '-c', 'commit.gpgsign=false', ...args],
      { cwd: dir, encoding: 'utf8', env: GIT_ENV },
    );

  git('init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'a.txt'), 'line1\nline2\nline3\n');
  git('add', 'a.txt');
  git('commit', '-q', '-m', 'init');

  const clean = await gitStatus(dir);
  assert.equal(clean.repo, true);
  assert.equal(clean.added, 0);
  assert.equal(clean.removed, 0);

  writeFileSync(join(dir, 'a.txt'), 'line1\nchanged\nline3\nextra1\nextra2\n');
  const dirty = await gitStatus(dir);
  assert.equal(dirty.repo, true);
  assert.equal(dirty.added, 3);
  assert.equal(dirty.removed, 1);
});

test('session overview card container, CSS visibility rules, and live hooks are wired cleanly', () => {
  const appTs = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/session-overview.css', import.meta.url), 'utf8');
  const overviewTs = readFileSync(new URL('../src/session-overview.ts', import.meta.url), 'utf8');

  assert.match(appTs, /setupSessionOverview[^;]*from '\.\/session-overview\.js';/);
  assert.match(appTs, /<aside id="session-overview" class="session-overview" aria-label="Session overview" hidden><\/aside>/);
  assert.match(appTs, /setupSessionOverview\(/);
  assert.match(appTs, /sessionOverview\?\.sync\(\)/);
  assert.match(appTs, /sessionOverview\?\.refreshGit\(\)/);

  assert.match(css, /\.session-overview-open[\s\S]*?main\s*\{[^}]*grid-template-columns:\s*var\(--sidebar-column\)\s+minmax\(0,\s*1fr\)\s+316px/);
  assert.match(css, /#session-overview\[hidden\][\s\S]*?\.pane-open[\s\S]*?#session-overview\s*\{[^}]*display:\s*none/);
  assert.match(css, /@media \(max-width:\s*1079px\)/);
  assert.match(css, /\.so-provider-pill\.is-claude/);
  assert.match(css, /\.so-provider-pill\.is-gemini/);
  assert.match(css, /\.so-score-pill\.is-pass/);
  assert.match(css, /\.graviton-open/);
  assert.match(overviewTs, /'graviton-open'/);

  assert.match(overviewTs, /sidePane\.show\(snap\.work \? 'changes' : 'git'\)/);
  assert.match(overviewTs, /sidePane\.show\('files'\)/);
  assert.match(overviewTs, /sidePane\.show\('terminal'\)/);
  assert.match(overviewTs, /sidePane\.show\('side-chat'\)/);
  assert.match(overviewTs, /sidePane\.show\('artifacts'/);
  assert.match(overviewTs, /'All Plugins & MCPs…'/);
});
