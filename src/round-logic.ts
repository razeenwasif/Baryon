// Pure parsing, provider assignment, verdict scoring & formatting logic for /round-<round>-<score>-<multi>.

export interface RoundCommandConfig {
  matched: boolean;
  maxRounds: number;
  infinite: boolean;
  targetScore: number;
  multi: boolean;
  prompt: string;
  rawArgs: string;
}

export interface CriticRoleSpec {
  id: string;
  role: string;
  shortRole: string;
  focus: string;
}

export type RoundProviderId = 'claude' | 'gemini' | 'codex';

export interface AssignedCritic extends CriticRoleSpec {
  provider: RoundProviderId;
}

export interface CriticVerdict {
  score: number | null;
  verdict: 'pass' | 'revise';
  summary: string;
  strengths: string[];
  issues: string[];
  fixes: string[];
}

export interface RoundCriticOutcome {
  id: string;
  role: string;
  shortRole: string;
  provider: RoundProviderId;
  model: string;
  status: 'done' | 'failed';
  verdict: CriticVerdict;
  raw?: string;
  error?: string;
}

export interface RoundAggregate {
  averageScore: number | null;
  scoredCount: number;
  totalCount: number;
  passed: boolean;
  targetScore: number;
  revisionBrief: string;
}

export const DEFAULT_ROUND_MAX = 4;
export const DEFAULT_ROUND_TARGET = 7;

export const CRITIC_ROLES: readonly CriticRoleSpec[] = Object.freeze([
  {
    id: 'critic-logic',
    role: 'Logic & Correctness Critic',
    shortRole: 'Logic',
    focus: 'Verify functional correctness, edge cases, state transitions, error handling, async races, and completeness against the user request.',
  },
  {
    id: 'critic-ui',
    role: 'UI & UX Critic',
    shortRole: 'UI / UX',
    focus: 'Evaluate visual polish, layout hierarchy, CSS spacing/contrast, keyboard navigation, accessibility, or API/DX clarity if there is no UI.',
  },
  {
    id: 'critic-arch',
    role: 'Architecture & Tests Critic',
    shortRole: 'Arch & Tests',
    focus: 'Inspect modularity, type safety, security/sandbox boundaries, maintainability, and test coverage or verification rigor.',
  },
]);

const MULTI_TRUE = new Set(['multi', 'true', '1', 'yes', 'on', 'm']);
const MULTI_FALSE = new Set(['single', 'false', '0', 'no', 'off', 's']);
const INF_TOKENS = new Set(['inf', '∞', 'infinite', 'unlimited']);

function clampScore(value: number): number {
  const clamped = Math.max(0, Math.min(10, value));
  return Math.round(clamped * 10) / 10;
}

function clampTargetScore(value: number): number {
  const clamped = Math.max(1, Math.min(10, value));
  return Math.round(clamped * 10) / 10;
}

export function roundProviderLabel(provider: string | undefined): string {
  const key = String(provider || '').toLowerCase();
  if (key === 'claude') return 'Claude';
  if (key === 'gemini' || key === 'antigravity') return 'Gemini';
  if (key === 'codex') return 'Codex';
  return key ? key[0].toUpperCase() + key.slice(1) : 'Auto';
}

export function parseRoundCommand(text: unknown): RoundCommandConfig {
  const raw = String(text ?? '').trim();
  const match = /^\/round(?:-(?<args>[^\s]+))?(?:\s+(?<prompt>[\s\S]*))?$/i.exec(raw);
  if (!match) {
    return {
      matched: false,
      maxRounds: DEFAULT_ROUND_MAX,
      infinite: false,
      targetScore: DEFAULT_ROUND_TARGET,
      multi: false,
      prompt: '',
      rawArgs: '',
    };
  }

  const rawArgs = String(match.groups?.args ?? '').trim();
  const prompt = String(match.groups?.prompt ?? '').trim();
  let maxRounds = DEFAULT_ROUND_MAX;
  let infinite = false;
  let targetScore = DEFAULT_ROUND_TARGET;
  let multi = false;

  if (rawArgs) {
    const parts = rawArgs.split('-').map(p => p.trim()).filter(Boolean);
    const p0 = (parts[0] ?? '').toLowerCase();

    if (parts.length === 1 && MULTI_TRUE.has(p0)) {
      multi = true;
    } else if (parts.length === 1 && MULTI_FALSE.has(p0)) {
      multi = false;
    } else {
      if (INF_TOKENS.has(p0)) {
        maxRounds = Infinity;
        infinite = true;
      } else if (/^\d+$/.test(p0)) {
        const n = Number(p0);
        if (n > 0) maxRounds = Math.min(50, Math.max(1, Math.floor(n)));
      }

      const p1 = (parts[1] ?? '').toLowerCase();
      if (p1) {
        if (MULTI_TRUE.has(p1)) {
          multi = true;
        } else if (MULTI_FALSE.has(p1)) {
          multi = false;
        } else {
          const scoreNum = Number(p1);
          if (Number.isFinite(scoreNum) && scoreNum > 0) {
            targetScore = clampTargetScore(scoreNum);
          }
        }
      }

      const p2 = (parts[2] ?? '').toLowerCase();
      if (p2) {
        if (MULTI_TRUE.has(p2)) multi = true;
        else if (MULTI_FALSE.has(p2)) multi = false;
      }
    }
  }

  return {
    matched: true,
    maxRounds,
    infinite,
    targetScore,
    multi,
    prompt,
    rawArgs,
  };
}

export function normalizeRoundProvider(provider: unknown): RoundProviderId {
  const key = String(provider ?? '').toLowerCase();
  if (key === 'gemini' || key === 'antigravity') return 'gemini';
  if (key === 'codex') return 'codex';
  return 'claude';
}

export function assignCriticProviders({
  roles = CRITIC_ROLES,
  activeProvider = 'claude',
  connected = { claude: true, gemini: false, codex: false },
  multi = false,
}: {
  roles?: readonly CriticRoleSpec[];
  activeProvider?: string;
  connected?: Partial<Record<RoundProviderId, boolean>>;
  multi?: boolean;
} = {}): AssignedCritic[] {
  const home = normalizeRoundProvider(activeProvider);
  const allOrder: RoundProviderId[] = ['claude', 'gemini', 'codex'];
  const online = allOrder.filter(p => connected[p] === true);
  const fallbackPool: RoundProviderId[] = online.length ? online : [home];

  if (!multi || online.length < 2) {
    const chosen = connected[home] !== false ? home : fallbackPool[0];
    return roles.map(spec => ({ ...spec, provider: chosen }));
  }

  // Put independent model families before the home worker provider so diverse judges critique first.
  const ordered = [
    ...online.filter(p => p !== home),
    ...online.filter(p => p === home),
  ];

  return roles.map((spec, idx) => ({
    ...spec,
    provider: ordered[idx % ordered.length],
  }));
}

function cleanStringList(value: unknown, limit = 6): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(item => String(item ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, limit);
}

export function parseCriticVerdict(text: unknown, targetScore = DEFAULT_ROUND_TARGET): CriticVerdict {
  const raw = String(text ?? '').trim();
  if (!raw) {
    return {
      score: null,
      verdict: 'revise',
      summary: 'No critique text returned.',
      strengths: [],
      issues: [],
      fixes: [],
    };
  }

  const candidates: string[] = [];
  for (const fence of raw.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) {
    if (fence[1]) candidates.push(fence[1].trim());
  }
  const lastBraceStart = raw.lastIndexOf('{');
  const lastBraceEnd = raw.lastIndexOf('}');
  if (lastBraceStart >= 0 && lastBraceEnd > lastBraceStart) {
    candidates.push(raw.slice(lastBraceStart, lastBraceEnd + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        const rawScore = Number(parsed.score);
        const score = Number.isFinite(rawScore) ? clampScore(rawScore) : null;
        const verdictStr = String(parsed.verdict ?? '').toLowerCase();
        const verdict: 'pass' | 'revise' =
          score !== null
            ? (score >= targetScore ? 'pass' : 'revise')
            : (verdictStr === 'pass' ? 'pass' : 'revise');
        const summary = String(parsed.summary ?? '').replace(/\s+/g, ' ').trim()
          || raw.split('\n').find(l => l.trim() && !l.trim().startsWith('```'))?.trim().slice(0, 220)
          || 'Evaluation completed.';
        return {
          score,
          verdict,
          summary: summary.slice(0, 320),
          strengths: cleanStringList(parsed.strengths),
          issues: cleanStringList(parsed.issues),
          fixes: cleanStringList(parsed.fixes),
        };
      }
    } catch {
      // Try next JSON candidate or regex fallback.
    }
  }

  const scoreMatch =
    /(?:SCORE|Score|Rating|Overall)\s*[:=]\s*(\d+(?:\.\d+)?)\s*(?:\/\s*10)?/i.exec(raw)
    || /\b(\d+(?:\.\d+)?)\s*\/\s*10\b/.exec(raw);
  const parsedScore = scoreMatch ? Number(scoreMatch[1]) : NaN;
  const score = Number.isFinite(parsedScore) ? clampScore(parsedScore) : null;
  const summaryLine = raw
    .split('\n')
    .map(l => l.trim())
    .find(l => l && !l.startsWith('```') && !l.startsWith('{'))
    ?.slice(0, 260) || 'Evaluation completed.';

  return {
    score,
    verdict: score !== null && score >= targetScore ? 'pass' : 'revise',
    summary: summaryLine,
    strengths: [],
    issues: [],
    fixes: [],
  };
}

export function aggregateRoundScores(
  outcomes: readonly RoundCriticOutcome[],
  targetScore = DEFAULT_ROUND_TARGET,
): RoundAggregate {
  const scored = outcomes.filter(o => o.verdict.score !== null && Number.isFinite(o.verdict.score));
  const averageScore = scored.length
    ? Math.round((scored.reduce((sum, o) => sum + (o.verdict.score ?? 0), 0) / scored.length) * 10) / 10
    : null;
  const passed = averageScore !== null && averageScore >= targetScore;

  const feedbackParts: string[] = [];
  for (const outcome of outcomes) {
    const scoreTag = outcome.verdict.score !== null ? `${outcome.verdict.score}/10` : 'unscored';
    const lines: string[] = [`### ${outcome.role} (${roundProviderLabel(outcome.provider)}, ${scoreTag})`, outcome.verdict.summary];
    if (outcome.verdict.issues.length) {
      lines.push(`Issues:\n${outcome.verdict.issues.map(i => `- ${i}`).join('\n')}`);
    }
    if (outcome.verdict.fixes.length) {
      lines.push(`Required fixes:\n${outcome.verdict.fixes.map(f => `- ${f}`).join('\n')}`);
    }
    feedbackParts.push(lines.join('\n'));
  }

  return {
    averageScore,
    scoredCount: scored.length,
    totalCount: outcomes.length,
    passed,
    targetScore,
    revisionBrief: feedbackParts.join('\n\n'),
  };
}

export function formatRoundHeader(config: Pick<RoundCommandConfig, 'maxRounds' | 'infinite' | 'targetScore' | 'multi'>, round: number): string {
  const maxLabel = config.infinite || !Number.isFinite(config.maxRounds) ? '∞' : String(config.maxRounds);
  const modeLabel = config.multi ? 'multi-provider' : 'single-provider';
  return `### Round ${round}/${maxLabel} · Target ${config.targetScore}/10 (${modeLabel})`;
}

export function formatRoundMarkdown({
  round,
  config,
  outcomes,
  aggregate,
}: {
  round: number;
  config: Pick<RoundCommandConfig, 'maxRounds' | 'infinite' | 'targetScore' | 'multi'>;
  outcomes: readonly RoundCriticOutcome[];
  aggregate: RoundAggregate;
}): string {
  const header = formatRoundHeader(config, round);
  const rows = outcomes.map(o => {
    const score = o.verdict.score !== null ? `**${o.verdict.score}/10**` : o.status === 'failed' ? 'failed' : 'n/a';
    const status = o.verdict.score !== null
      ? (o.verdict.score >= config.targetScore ? 'PASS' : 'REVISE')
      : o.status.toUpperCase();
    return `| ${o.role} | ${roundProviderLabel(o.provider)}${o.model ? ` (\`${o.model}\`)` : ''} | ${score} | ${status} | ${o.verdict.summary.replace(/\|/g, '\\|')} |`;
  });

  const avgText = aggregate.averageScore !== null ? `**${aggregate.averageScore}/10**` : 'unavailable';
  const verdictLine = aggregate.passed
    ? `Average score: ${avgText} — reached target **${config.targetScore}/10**.`
    : `Average score: ${avgText} — below target **${config.targetScore}/10**.`;

  return [
    header,
    '',
    '| Critic Role | Provider | Score | Verdict | Summary |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
    verdictLine,
  ].join('\n');
}
