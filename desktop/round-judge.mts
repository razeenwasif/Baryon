import {
  aggregateRoundScores,
  parseCriticVerdict,
  roundProviderLabel,
  type AssignedCritic,
  type RoundAggregate,
  type RoundCriticOutcome,
} from '../src/round-logic.js';
import { WorkTools, type WorkActivityRow, type WorkSubagentInfo } from './work-tools.mjs';
import { runReview, type ReviewChanges } from './work-agent.mjs';
import type { ConversationHistoryEntry, ProviderSettings } from './core.mjs';

export interface RoundResolvedSeat {
  provider: Parameters<typeof runReview>[0]['provider'];
  settings: ProviderSettings;
  model: string;
}

export interface RunRoundCriticsOptions {
  critics: readonly AssignedCritic[];
  root: string;
  sandboxed: boolean;
  history: readonly ConversationHistoryEntry[];
  changes: ReviewChanges;
  prompt: string;
  round: number;
  maxRounds: number;
  targetScore: number;
  signal: AbortSignal;
  tools: WorkTools;
  resolveSeat: (critic: AssignedCritic) => RoundResolvedSeat;
}

export interface RunRoundCriticsResult {
  outcomes: RoundCriticOutcome[];
  aggregate: RoundAggregate;
}

export function criticFocusPrompt({
  critic,
  round,
  maxRounds,
  targetScore,
  prompt,
}: {
  critic: AssignedCritic;
  round: number;
  maxRounds: number;
  targetScore: number;
  prompt: string;
}): string {
  const maxLabel = Number.isFinite(maxRounds) ? String(maxRounds) : 'unlimited';
  return [
    `You are the **${critic.role}** (${roundProviderLabel(critic.provider)}) evaluating Round ${round} of ${maxLabel} (Target score: ${targetScore}/10).`,
    `Primary critique domain: ${critic.focus}`,
    prompt ? `Original task / goal:\n${prompt}` : '',
    'Inspect the workspace changes, code, tests, or UI carefully using read-only tools, then give concrete critique and a strict numerical score from 0 to 10 (where 7/10 means solid production quality, >= target passes).',
    'End your response with a JSON block in this exact format:',
    '```json',
    `{`,
    `  "score": 8.0,`,
    `  "verdict": "pass",`,
    `  "summary": "One concise sentence summarizing your evaluation.",`,
    `  "strengths": ["What works well"],`,
    `  "issues": ["Specific bugs, UI flaws, or gaps found (if any)"],`,
    `  "fixes": ["Concrete actionable fix to raise the score (if < ${targetScore})"]`,
    `}`,
    '```',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function runRoundCritics({
  critics,
  root,
  sandboxed,
  history,
  changes,
  prompt,
  round,
  maxRounds,
  targetScore,
  signal,
  tools,
  resolveSeat,
}: RunRoundCriticsOptions): Promise<RunRoundCriticsResult> {
  const maxRoundsValue = Number.isFinite(maxRounds) ? maxRounds : null;

  const outcomes = await Promise.all(
    critics.map(async (critic): Promise<RoundCriticOutcome> => {
      const seat = resolveSeat(critic);
      const providerLabel = roundProviderLabel(critic.provider);
      const initialSubagent: WorkSubagentInfo = {
        id: critic.id,
        role: critic.role,
        shortRole: critic.shortRole,
        provider: critic.provider,
        model: seat.model,
        round,
        maxRounds: maxRoundsValue,
        targetScore,
        status: 'running',
        score: null,
      };
      const row: WorkActivityRow = tools.begin('subagent', `${critic.role} · ${providerLabel}`, {
        helper: critic.id,
        seat: {
          model: seat.model || providerLabel,
          role: critic.role,
          provider: critic.provider,
        },
        subagent: initialSubagent,
      });

      const readTools = new WorkTools({
        root,
        permission: 'plan',
        sandboxed,
        signal,
        onEvent: () => {},
      });

      try {
        const focus = criticFocusPrompt({ critic, round, maxRounds, targetScore, prompt });
        const raw = await runReview({
          provider: seat.provider,
          settings: seat.settings,
          tools: readTools,
          history,
          changes,
          focus,
          signal,
        });
        const verdict = parseCriticVerdict(raw, targetScore);
        const doneSubagent: WorkSubagentInfo = {
          ...initialSubagent,
          status: 'done',
          score: verdict.score,
          summary: verdict.summary,
        };
        const scoreSuffix = verdict.score !== null ? `Scored ${verdict.score}/10 — ` : '';
        tools.end(row, 'done', {
          output: `${scoreSuffix}${verdict.summary}`,
          subagent: doneSubagent,
        });
        return {
          id: critic.id,
          role: critic.role,
          shortRole: critic.shortRole,
          provider: critic.provider,
          model: seat.model,
          status: 'done',
          verdict,
          raw,
        };
      } catch (error: unknown) {
        const message = (error instanceof Error ? error.message : String(error)).slice(0, 260) || 'Critic failed.';
        const failedSubagent: WorkSubagentInfo = {
          ...initialSubagent,
          status: 'failed',
          score: null,
          summary: message,
        };
        tools.end(row, 'failed', {
          output: message,
          subagent: failedSubagent,
        });
        return {
          id: critic.id,
          role: critic.role,
          shortRole: critic.shortRole,
          provider: critic.provider,
          model: seat.model,
          status: 'failed',
          verdict: {
            score: null,
            verdict: 'revise',
            summary: message,
            strengths: [],
            issues: [message],
            fixes: [],
          },
          error: message,
        };
      }
    }),
  );

  const aggregate = aggregateRoundScores(outcomes, targetScore);
  return { outcomes, aggregate };
}
