import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  aggregateRoundScores,
  assignCriticProviders,
  formatRoundMarkdown,
  parseCriticVerdict,
  parseRoundCommand,
} from '../src/round-logic.js';
import { runRoundCritics } from '../desktop/round-judge.mjs';
import { WorkTools } from '../desktop/work-tools.mjs';

test('parseRoundCommand handles defaults, explicit counts, inf, scores, and multi flag', () => {
  assert.equal(parseRoundCommand('hello world').matched, false);
  assert.equal(parseRoundCommand('/rounding up notes').matched, false);

  const def = parseRoundCommand('/round improve this button');
  assert.equal(def.matched, true);
  assert.equal(def.maxRounds, 4);
  assert.equal(def.infinite, false);
  assert.equal(def.targetScore, 7);
  assert.equal(def.multi, false);
  assert.equal(def.prompt, 'improve this button');

  const full = parseRoundCommand('/round-6-8.5-multi check edge cases');
  assert.equal(full.matched, true);
  assert.equal(full.maxRounds, 6);
  assert.equal(full.infinite, false);
  assert.equal(full.targetScore, 8.5);
  assert.equal(full.multi, true);
  assert.equal(full.prompt, 'check edge cases');

  const infSingle = parseRoundCommand('/round-inf-9-single audit everything');
  assert.equal(infSingle.matched, true);
  assert.equal(infSingle.maxRounds, Infinity);
  assert.equal(infSingle.infinite, true);
  assert.equal(infSingle.targetScore, 9);
  assert.equal(infSingle.multi, false);

  const shortMulti = parseRoundCommand('/round-multi');
  assert.equal(shortMulti.matched, true);
  assert.equal(shortMulti.maxRounds, 4);
  assert.equal(shortMulti.targetScore, 7);
  assert.equal(shortMulti.multi, true);
  assert.equal(shortMulti.prompt, '');
});

test('assignCriticProviders spreads across connected providers when multi=true and keeps single otherwise', () => {
  const single = assignCriticProviders({
    activeProvider: 'claude',
    connected: { claude: true, gemini: true, codex: true },
    multi: false,
  });
  assert.deepEqual(single.map(c => c.provider), ['claude', 'claude', 'claude']);

  const multiAll = assignCriticProviders({
    activeProvider: 'claude',
    connected: { claude: true, gemini: true, codex: true },
    multi: true,
  });
  // Non-home providers (gemini, codex) are scheduled first, then claude.
  assert.deepEqual(multiAll.map(c => c.provider), ['gemini', 'codex', 'claude']);

  const multiTwo = assignCriticProviders({
    activeProvider: 'claude',
    connected: { claude: true, gemini: true, codex: false },
    multi: true,
  });
  assert.deepEqual(multiTwo.map(c => c.provider), ['gemini', 'claude', 'gemini']);
});

test('parseCriticVerdict parses structured JSON and regex fallback scores clamped to 0..10', () => {
  const fromJson = parseCriticVerdict(
    'Looks solid overall.\n```json\n{"score": 8.4, "verdict": "pass", "summary": "Clean UI and solid error checks.", "issues": [], "fixes": []}\n```',
    7,
  );
  assert.equal(fromJson.score, 8.4);
  assert.equal(fromJson.verdict, 'pass');
  assert.equal(fromJson.summary, 'Clean UI and solid error checks.');

  const fromRegex = parseCriticVerdict('Logic has an off-by-one bug.\nScore: 12/10');
  assert.equal(fromRegex.score, 10);
  assert.equal(fromRegex.verdict, 'pass');
});

test('runRoundCritics runs critics in parallel, records provider/score metadata on WorkTools, and aggregates scores', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'round-judge-'));
  try {
    const events: any[] = [];
    const tools = new WorkTools({
      root: dir,
      permission: 'plan',
      sandboxed: true,
      signal: new AbortController().signal,
      onEvent: ev => events.push(ev),
    });

    const critics = assignCriticProviders({
      activeProvider: 'claude',
      connected: { claude: true, gemini: true, codex: true },
      multi: true,
    });

    const makeMockProvider = (reply: string) => ({
      turn: async () => ({ text: reply }),
    });

    const { outcomes, aggregate } = await runRoundCritics({
      critics,
      root: dir,
      sandboxed: true,
      history: [],
      changes: { what: 'test', diff: '', untracked: [], truncated: false },
      prompt: 'Polish modal keyboard nav',
      round: 1,
      maxRounds: 4,
      targetScore: 7.5,
      signal: new AbortController().signal,
      tools,
      resolveSeat: critic => {
        if (critic.provider === 'gemini') {
          return {
            provider: makeMockProvider('```json\n{"score": 8.5, "verdict": "pass", "summary": "Logic sound", "issues": [], "fixes": []}\n```') as any,
            settings: { backend: 'antigravity', antigravityModel: 'gemini-4-hydrogen-high' } as any,
            model: 'gemini-4-hydrogen-high',
          };
        }
        if (critic.provider === 'codex') {
          return {
            provider: makeMockProvider('```json\n{"score": 6.5, "verdict": "revise", "summary": "Focus ring faint", "issues": ["Low contrast"], "fixes": ["Brighten outline"]}\n```') as any,
            settings: { backend: 'codex', model: 'gpt-6-astra' } as any,
            model: 'gpt-6-astra',
          };
        }
        return {
          provider: { turn: async () => { throw new Error('provider busy'); } } as any,
          settings: { backend: 'claude', claudeModel: 'claude-opus-5-5' } as any,
          model: 'claude-opus-5-5',
        };
      },
    });

    assert.equal(outcomes.length, 3);
    assert.equal(outcomes[0].verdict.score, 8.5);
    assert.equal(outcomes[1].verdict.score, 6.5);
    assert.equal(outcomes[2].status, 'failed');
    assert.equal(aggregate.averageScore, 7.5);
    assert.equal(aggregate.passed, true);

    const subRows = tools.activity.filter(r => r.tool === 'subagent');
    assert.equal(subRows.length, 3);
    assert.equal(subRows[0].subagent?.provider, 'gemini');
    assert.equal(subRows[0].subagent?.score, 8.5);
    assert.equal(subRows[1].subagent?.provider, 'codex');
    assert.equal(subRows[1].subagent?.score, 6.5);
    assert.equal(subRows[2].subagent?.provider, 'claude');
    assert.equal(subRows[2].status, 'failed');

    const md = formatRoundMarkdown({
      round: 1,
      config: { maxRounds: 4, infinite: false, targetScore: 7.5, multi: true },
      outcomes,
      aggregate,
    });
    assert.match(md, /Round 1\/4/);
    assert.match(md, /Gemini/);
    assert.match(md, /Codex/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('aggregateRoundScores builds revision brief when below target', () => {
  const agg = aggregateRoundScores(
    [
      {
        id: 'critic-ui',
        role: 'UI & UX Critic',
        shortRole: 'UI / UX',
        provider: 'gemini',
        model: 'gemini-4-hydrogen-high',
        status: 'done',
        verdict: { score: 5.5, verdict: 'revise', summary: 'Spacing tight', strengths: [], issues: ['Cramped cards'], fixes: ['Add 12px gap'] },
      },
    ],
    7,
  );
  assert.equal(agg.averageScore, 5.5);
  assert.equal(agg.passed, false);
  assert.match(agg.revisionBrief, /Add 12px gap/);
});
