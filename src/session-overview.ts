import type { ArtifactItem } from './artifacts-pane.js';
import type { GitStatus } from './changes-pane.js';
import type { SideChatTurn } from './side-chat-pane.js';
import type { SidePaneController } from './side-pane.js';
import type { SwarmPaneState } from './swarm-pane.js';
import type { WorkTask } from './work-view.js';

export interface OverviewDiffSummary {
  added: number;
  removed: number;
  files: number;
  show: boolean;
}

export interface OverviewSubagentItem {
  id: string;
  label: string;
  running: boolean;
  targetPane: 'swarm' | 'trace';
  role?: string;
  provider?: string;
  model?: string;
  score?: number | null;
  round?: number | null;
  targetScore?: number | null;
}

export interface OverviewTaskItem {
  id: string;
  label: string;
  running: boolean;
  targetPane: 'tasks' | 'trace';
}

export interface OverviewVisibilityFlags {
  floating: boolean;
  home: boolean;
  paneOpen: boolean;
  boardOpen: boolean;
  hiddenByUser: boolean;
}

export interface OverviewSubagentMeta {
  id?: string;
  role?: string;
  shortRole?: string;
  provider?: string;
  model?: string;
  round?: number | null;
  maxRounds?: number | null;
  targetScore?: number | null;
  status?: string;
  score?: number | null;
  summary?: string;
}

export interface OverviewActivityRow {
  id?: string;
  tool?: string;
  status?: string;
  summary?: string;
  command?: string;
  helper?: string;
  seat?: { role?: string; provider?: string; model?: string } | null;
  subagent?: OverviewSubagentMeta | null;
}

export interface OverviewHistoryEntry {
  activity?: OverviewActivityRow[];
}

export interface OverviewWorkState {
  name?: string;
  path?: string;
  folder?: string;
  branch?: string;
}

export interface OverviewConnector {
  id?: string;
  name?: string;
}

export interface SessionOverviewSnapshot {
  sessionId: string;
  work: OverviewWorkState | null;
  artifacts: ArtifactItem[];
  sideTurns: SideChatTurn[];
  swarm: SwarmPaneState | null;
  tasks: WorkTask[];
  liveRows: OverviewActivityRow[];
  history: OverviewHistoryEntry[];
}

export interface SessionOverviewApi {
  gitStatus?: () => Promise<GitStatus | null>;
  connectorsState?: () => Promise<OverviewConnector[] | null | undefined>;
}

export interface SetupSessionOverviewOptions {
  root: HTMLElement;
  api?: SessionOverviewApi | null;
  sidePane: Pick<SidePaneController, 'show' | 'current'>;
  getState: () => SessionOverviewSnapshot;
  onOpenPlugins?: () => void;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

export interface SessionOverviewController {
  sync: () => void;
  refreshGit: () => Promise<void>;
  destroy: () => void;
}

export const OVERVIEW_HIDDEN_STORAGE_KEY = 'baryon.sessionOverviewHidden';

const BOARD_CLASSES = [
  'notebook-open',
  'academy-open',
  'research-open',
  'diffusion-open',
  'studio-open',
  'worlds-open',
  'game-open',
  'runs-open',
  'goals-open',
  'plugins-open',
  'pricing-open',
  'boards-open',
  'analytics-open',
  'usage-open',
  'neutrino-open',
  'graviton-open',
  'stratus-open',
  'nexus-open',
  'pane-full',
] as const;

const ICONS = {
  review:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="4" width="12" height="14" rx="2"/><path d="M4 8v10a2 2 0 0 0 2 2h10"/><path d="M12 9h4M14 7v4M12 14h4"/></svg>',
  files:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
  terminal:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m8 10 3 2-3 2M13 14h4"/></svg>',
  plugins:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a2 2 0 0 1 2 2v1h3a2 2 0 0 1 2 2v3h-1a2 2 0 0 0 0 4h1v3a2 2 0 0 1-2 2h-3v-1a2 2 0 0 0-4 0v1H7a2 2 0 0 1-2-2v-3H4a2 2 0 0 1 0-4h1V8a2 2 0 0 1 2-2h3V5a2 2 0 0 1 2-2Z"/></svg>',
  more:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>',
  sideChat:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.3 7.3L4 21l1.7-4.7A8 8 0 1 1 21 12Z"/><path d="M12 9v6M9 12h6"/></svg>',
  taskCmd:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 5 4-5 4M12 16h7"/></svg>',
  artifactCode:
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12"/></svg>',
  browser:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  simulator:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M10.5 5.5h3M11 18.5h2"/></svg>',
  swarm:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="2.2"/><circle cx="5.5" cy="18" r="2.2"/><circle cx="12" cy="18" r="2.2"/><circle cx="18.5" cy="18" r="2.2"/><path d="M12 7.2v8.6M10.5 6.8 6.5 16M13.5 6.8l4 9.2"/></svg>',
  git:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="2.4"/><circle cx="6" cy="18" r="2.4"/><circle cx="18" cy="12" r="2.4"/><path d="M6 8.4v7.2M8.4 6H12a3 3 0 0 1 3 3v.6"/></svg>',
  data:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v13c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8v-13"/><path d="M4.5 12c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8"/></svg>',
  compute:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>',
  trace:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h4l2.5-6 4 12 2.5-6h5"/></svg>',
  journal:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H19v18H7.5A2.5 2.5 0 0 0 5 22z"/><path d="M9 7h6M9 11h6"/></svg>',
  mcp:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8"/></svg>',
} as const;

const ACTIVE_AGENT_STATUSES = new Set(['running', 'queued', 'waiting', 'in_progress', 'working']);

function cleanLabel(value: unknown, fallback = 'Untitled'): string {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text || fallback;
}

function normalizeProviderBadge(rawProvider?: unknown, rawModel?: unknown): string {
  const p = String(rawProvider ?? '').toLowerCase().trim();
  if (p === 'claude' || p.includes('anthropic')) return 'claude';
  if (p === 'gemini' || p === 'antigravity' || p.includes('google')) return 'gemini';
  if (p === 'codex' || p === 'openai' || p.includes('gpt')) return 'codex';
  const m = String(rawModel ?? '').toLowerCase();
  if (m.includes('claude') || m.includes('fable') || m.includes('opus') || m.includes('sonnet') || m.includes('haiku')) return 'claude';
  if (m.includes('gemini') || m.includes('hydrogen') || m.includes('neon') || m.includes('argon') || m.includes('carbon')) return 'gemini';
  if (m.includes('gpt') || m.includes('codex') || m.includes('o3') || m.includes('o4')) return 'codex';
  return p || '';
}

function providerShortTitle(provider: string): string {
  if (provider === 'claude') return 'Claude';
  if (provider === 'gemini') return 'Gemini';
  if (provider === 'codex') return 'Codex';
  return provider ? provider[0].toUpperCase() + provider.slice(1) : '';
}

export function formatDiffCounts(
  status: { repo?: boolean; added?: number; removed?: number; files?: unknown[] } | null | undefined,
): OverviewDiffSummary {
  if (!status?.repo) return { added: 0, removed: 0, files: 0, show: false };
  const added = Math.max(0, Number(status.added) || 0);
  const removed = Math.max(0, Number(status.removed) || 0);
  const files = Array.isArray(status.files) ? status.files.length : 0;
  return { added, removed, files, show: added > 0 || removed > 0 || files > 0 };
}

export function extractSessionSubagents({
  swarm = null,
  liveRows = [],
  history = [],
}: {
  swarm?: SwarmPaneState | null;
  liveRows?: OverviewActivityRow[];
  history?: OverviewHistoryEntry[];
}): OverviewSubagentItem[] {
  const seen = new Set<string>();
  const items: OverviewSubagentItem[] = [];
  const push = (entry: OverviewSubagentItem): void => {
    const key = `${entry.targetPane}:${entry.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(entry);
  };

  for (const agent of swarm?.agents || []) {
    const label = cleanLabel(agent.role || agent.id, 'Swarm agent');
    const status = String(agent.status || '').toLowerCase();
    const provider = normalizeProviderBadge(agent.seat?.provider || agent.provider, agent.seat?.model);
    push({
      id: String(agent.id || label),
      label,
      running: ACTIVE_AGENT_STATUSES.has(status),
      targetPane: 'swarm',
      role: cleanLabel(agent.role || '', ''),
      ...(provider ? { provider } : {}),
      ...(agent.seat?.model ? { model: String(agent.seat.model) } : {}),
    });
  }

  const allRows: OverviewActivityRow[] = [];
  for (const entry of history || []) {
    if (Array.isArray(entry?.activity)) allRows.push(...entry.activity);
  }
  if (Array.isArray(liveRows)) allRows.push(...liveRows);

  for (let i = allRows.length - 1; i >= 0; i--) {
    const row = allRows[i];
    if (!row) continue;
    const isAgentRow =
      row.tool === 'subagent' ||
      row.tool === 'start_helper' ||
      row.tool === 'designer' ||
      Boolean(row.subagent) ||
      Boolean(row.helper);
    if (!isAgentRow) continue;
    const sub = row.subagent || null;
    const role = cleanLabel(sub?.shortRole || sub?.role || row.seat?.role || '', '');
    const label = cleanLabel(sub?.shortRole || sub?.role || row.summary || row.helper || row.seat?.role || row.tool, 'Helper');
    const id = String(sub?.id || row.helper || row.id || label);
    const provider = normalizeProviderBadge(sub?.provider || row.seat?.provider, sub?.model || row.seat?.model);
    const model = String(sub?.model || row.seat?.model || '');
    const rawScore = sub?.score;
    const score = typeof rawScore === 'number' && Number.isFinite(rawScore) ? rawScore : null;
    push({
      id,
      label,
      running: ACTIVE_AGENT_STATUSES.has(String(sub?.status || row.status || '').toLowerCase()),
      targetPane: 'trace',
      ...(role ? { role: cleanLabel(sub?.role || role) } : {}),
      ...(provider ? { provider } : {}),
      ...(model ? { model } : {}),
      ...(score !== null ? { score } : {}),
      ...(typeof sub?.round === 'number' ? { round: sub.round } : {}),
      ...(typeof sub?.targetScore === 'number' ? { targetScore: sub.targetScore } : {}),
    });
  }

  items.sort((a, b) => Number(b.running) - Number(a.running));
  return items;
}

const COMMAND_TOOLS = new Set(['run_command', 'command', 'shell', 'bash']);

export function extractBackgroundTasks({
  tasks = [],
  liveRows = [],
  history = [],
}: {
  tasks?: WorkTask[];
  liveRows?: OverviewActivityRow[];
  history?: OverviewHistoryEntry[];
}): OverviewTaskItem[] {
  const seen = new Set<string>();
  const items: OverviewTaskItem[] = [];
  const push = (entry: OverviewTaskItem): void => {
    const key = `${entry.targetPane}:${entry.label.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(entry);
  };

  const rows: OverviewActivityRow[] = [...(liveRows || [])];
  for (let i = (history || []).length - 1; i >= 0; i--) {
    const act = history[i]?.activity;
    if (Array.isArray(act)) rows.push(...act);
  }

  for (const row of rows) {
    if (!row) continue;
    const tool = String(row.tool || '').toLowerCase();
    const isCommand = COMMAND_TOOLS.has(tool) || Boolean(row.command);
    if (!isCommand) continue;
    const running = ACTIVE_AGENT_STATUSES.has(String(row.status || '').toLowerCase());
    if (!running && items.length >= 12) continue;
    const label = cleanLabel(row.summary || row.command || row.tool, 'Command');
    push({
      id: String(row.id || label),
      label,
      running,
      targetPane: 'trace',
    });
  }

  for (const task of tasks || []) {
    const status = String(task?.status || '').toLowerCase();
    if (status === 'cancelled') continue;
    const label = cleanLabel(task?.text, 'Task');
    push({
      id: `task:${label}`,
      label,
      running: status === 'in_progress' || status === 'running',
      targetPane: 'tasks',
    });
  }

  items.sort((a, b) => Number(b.running) - Number(a.running));
  return items;
}

export function sessionArtifacts(
  artifacts: readonly ArtifactItem[] | null | undefined,
  sessionId: string | null | undefined,
): ArtifactItem[] {
  const sid = String(sessionId || '').trim();
  if (!sid || !Array.isArray(artifacts)) return [];
  const matched = artifacts.filter(item => item && item.session === sid);
  return matched.reverse();
}

export function shouldShowOverview({
  floating,
  home,
  paneOpen,
  boardOpen,
  hiddenByUser,
}: OverviewVisibilityFlags): boolean {
  return !floating && !home && !paneOpen && !boardOpen && !hiddenByUser;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function iconBox(className: string, svg: string): HTMLSpanElement {
  const span = el('span', className);
  span.innerHTML = svg;
  return span;
}

function fourDots(running: boolean): HTMLSpanElement {
  const wrap = el('span', 'so-item-icon');
  const grid = el('span', `so-dots${running ? ' is-running' : ''}`);
  grid.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i++) grid.append(el('i'));
  wrap.append(grid);
  return wrap;
}

export function setupSessionOverview({
  root,
  api = null,
  sidePane,
  getState,
  onOpenPlugins,
  storage = (() => {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  })(),
}: SetupSessionOverviewOptions): SessionOverviewController {
  let hiddenByUser = false;
  try {
    hiddenByUser = storage?.getItem(OVERVIEW_HIDDEN_STORAGE_KEY) === '1';
  } catch {
    hiddenByUser = false;
  }

  const collapsed = new Map<string, boolean>();
  let gitStatus: GitStatus | null = null;
  let gitInFlight: Promise<void> | null = null;
  let gitWorkKey = '';
  let connectors: OverviewConnector[] = [];
  let connectorsLoaded = false;
  let flyoutEl: HTMLDivElement | null = null;
  let menuEl: HTMLDivElement | null = null;
  let restoreBtn: HTMLButtonElement | null = null;
  let flyoutTimer: ReturnType<typeof setTimeout> | null = null;
  let syncQueued = false;

  const setHiddenByUser = (next: boolean): void => {
    hiddenByUser = next;
    try {
      storage?.setItem(OVERVIEW_HIDDEN_STORAGE_KEY, next ? '1' : '0');
    } catch {}
  };

  const closeMenu = (): void => {
    menuEl?.remove();
    menuEl = null;
    const moreBtn = root.querySelector('.so-more');
    moreBtn?.setAttribute('aria-expanded', 'false');
  };

  const cancelFlyoutTimer = (): void => {
    if (flyoutTimer !== null) {
      clearTimeout(flyoutTimer);
      flyoutTimer = null;
    }
  };

  const closeFlyout = (): void => {
    cancelFlyoutTimer();
    flyoutEl?.remove();
    flyoutEl = null;
    root.querySelector('.so-row--plugins')?.classList.remove('is-open');
  };

  const scheduleCloseFlyout = (): void => {
    cancelFlyoutTimer();
    flyoutTimer = setTimeout(() => closeFlyout(), 140);
  };

  const onDocPointerDown = (event: PointerEvent): void => {
    const target = event.target as Node | null;
    if (menuEl && !menuEl.contains(target) && !root.querySelector('.so-more')?.contains(target)) {
      closeMenu();
    }
    if (
      flyoutEl &&
      !flyoutEl.contains(target) &&
      !root.querySelector('.so-row--plugins')?.contains(target)
    ) {
      closeFlyout();
    }
  };

  const onDocKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      closeMenu();
      closeFlyout();
    }
  };

  document.addEventListener('pointerdown', onDocPointerDown, true);
  document.addEventListener('keydown', onDocKeyDown);

  async function ensureConnectors(): Promise<void> {
    if (connectorsLoaded || !api?.connectorsState) return;
    connectorsLoaded = true;
    try {
      const list = await api.connectorsState();
      if (Array.isArray(list)) {
        connectors = list;
        if (flyoutEl) {
          const anchor = root.querySelector<HTMLElement>('.so-row--plugins');
          if (anchor) openFlyout(anchor);
        }
      }
    } catch {
      connectorsLoaded = false;
    }
  }

  function openFlyout(anchor: HTMLElement): void {
    cancelFlyoutTimer();
    flyoutEl?.remove();
    const pop = el('div', 'so-flyout');
    pop.setAttribute('role', 'menu');
    pop.setAttribute('aria-label', 'Plugins and tools');

    const builtinTools: Array<[string, string, string]> = [
      ['browser', 'Browser', ICONS.browser],
      ['simulator', 'iOS Simulator', ICONS.simulator],
      ['swarm', 'Swarm', ICONS.swarm],
      ['git', 'Git & PRs', ICONS.git],
      ['data', 'Data Explorer', ICONS.data],
      ['compute', 'Compute & Runs', ICONS.compute],
      ['trace', 'Run Trace', ICONS.trace],
      ['journal', 'Lab Journal', ICONS.journal],
    ];

    for (const [paneId, label, svg] of builtinTools) {
      const btn = el('button', 'so-flyout-item');
      btn.type = 'button';
      btn.setAttribute('role', 'menuitem');
      btn.append(iconBox('so-row-icon', svg), el('span', 'so-item-text', label));
      btn.onclick = () => {
        closeFlyout();
        sidePane.show(paneId);
      };
      pop.append(btn);
    }

    pop.append(el('div', 'so-flyout-sep'));

    if (connectors.length) {
      for (const conn of connectors.slice(0, 6)) {
        const btn = el('button', 'so-flyout-item');
        btn.type = 'button';
        btn.setAttribute('role', 'menuitem');
        btn.append(
          iconBox('so-row-icon', ICONS.mcp),
          el('span', 'so-item-text', cleanLabel(conn.name || conn.id, 'MCP Connector')),
          el('span', 'so-flyout-dot'),
        );
        btn.onclick = () => {
          closeFlyout();
          onOpenPlugins?.();
        };
        pop.append(btn);
      }
    }

    const allBtn = el('button', 'so-flyout-item');
    allBtn.type = 'button';
    allBtn.setAttribute('role', 'menuitem');
    allBtn.append(iconBox('so-row-icon', ICONS.plugins), el('span', 'so-item-text', 'All Plugins & MCPs…'));
    allBtn.onclick = () => {
      closeFlyout();
      onOpenPlugins?.();
    };
    pop.append(allBtn);

    pop.onmouseenter = () => cancelFlyoutTimer();
    pop.onmouseleave = () => scheduleCloseFlyout();

    document.body.append(pop);
    flyoutEl = pop;
    anchor.classList.add('is-open');

    const box = anchor.getBoundingClientRect();
    const popBox = pop.getBoundingClientRect();
    const left = Math.max(12, Math.round(box.left - popBox.width - 8));
    const maxTop = Math.max(12, window.innerHeight - popBox.height - 12);
    const top = Math.min(maxTop, Math.max(12, Math.round(box.top - 8)));
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;

    void ensureConnectors();
  }

  function openMenu(anchor: HTMLElement, hasWork: boolean): void {
    closeFlyout();
    if (menuEl) {
      closeMenu();
      return;
    }
    const pop = el('div', 'so-menu');
    pop.setAttribute('role', 'menu');

    const entries: Array<[string, () => void]> = [
      ['Open right panel', () => sidePane.show(hasWork ? 'changes' : 'outline')],
      ['Refresh overview', () => { void refreshGit(); renderNow(); }],
      ['Hide overview card', () => { setHiddenByUser(true); renderNow(); }],
    ];

    for (const [label, run] of entries) {
      const btn = el('button', 'so-menu-item', label);
      btn.type = 'button';
      btn.setAttribute('role', 'menuitem');
      btn.onclick = () => {
        closeMenu();
        run();
      };
      pop.append(btn);
    }

    document.body.append(pop);
    menuEl = pop;
    anchor.setAttribute('aria-expanded', 'true');

    const box = anchor.getBoundingClientRect();
    const popBox = pop.getBoundingClientRect();
    pop.style.top = `${Math.round(box.bottom + 4)}px`;
    pop.style.left = `${Math.max(12, Math.round(box.right - popBox.width))}px`;
  }

  function ensureRestoreButton(showRestore: boolean): void {
    if (!showRestore) {
      if (restoreBtn) restoreBtn.hidden = true;
      return;
    }
    if (!restoreBtn) {
      restoreBtn = el('button', 'so-restore', 'Overview');
      restoreBtn.type = 'button';
      restoreBtn.title = 'Show session overview card';
      restoreBtn.onclick = () => {
        setHiddenByUser(false);
        renderNow();
        void refreshGit();
      };
      document.body.append(restoreBtn);
    }
    restoreBtn.hidden = false;
  }

  function isSectionExpanded(key: string, count: number, hasRunning = false): boolean {
    if (hasRunning) return true;
    const saved = collapsed.get(key);
    if (saved !== undefined) return !saved;
    return count > 0;
  }

  function buildSection<T>({
    key,
    title,
    items,
    limit,
    hasRunning = false,
    renderItem,
    onSeeAll,
  }: {
    key: string;
    title: string;
    items: T[];
    limit: number;
    hasRunning?: boolean;
    renderItem: (item: T) => HTMLButtonElement;
    onSeeAll?: () => void;
  }): HTMLElement {
    const section = el('section', 'so-section');
    const expanded = isSectionExpanded(key, items.length, hasRunning);

    const headBtn = el('button', 'so-sec-head');
    headBtn.type = 'button';
    headBtn.setAttribute('aria-expanded', String(expanded));
    headBtn.append(
      el('span', '', title),
      el('span', 'so-badge', String(items.length)),
      el('span', 'so-sec-chev', '▾'),
    );
    headBtn.onclick = () => {
      collapsed.set(key, expanded);
      renderNow();
    };
    section.append(headBtn);

    const list = el('div', 'so-list');
    list.hidden = !expanded || items.length === 0;
    for (const item of items.slice(0, limit)) {
      list.append(renderItem(item));
    }
    if (onSeeAll && items.length > limit) {
      const more = el('button', 'so-see-all', 'See all');
      more.type = 'button';
      more.onclick = onSeeAll;
      list.append(more);
    }
    section.append(list);
    return section;
  }

  function currentFlags(): OverviewVisibilityFlags {
    const classes = document.documentElement.classList;
    return {
      floating: classes.contains('floating'),
      home: classes.contains('home'),
      paneOpen: classes.contains('pane-open') || Boolean(sidePane.current()),
      boardOpen: BOARD_CLASSES.some(c => classes.contains(c)),
      hiddenByUser,
    };
  }

  function renderNow(): void {
    const flags = currentFlags();
    const eligibleSession = !flags.floating && !flags.home && !flags.paneOpen && !flags.boardOpen;
    const visible = shouldShowOverview(flags);

    document.documentElement.classList.toggle('session-overview-open', visible);
    root.hidden = !visible;
    ensureRestoreButton(eligibleSession && flags.hiddenByUser);

    if (!visible) {
      closeFlyout();
      closeMenu();
      return;
    }

    const snap = getState();
    const nextWorkKey = snap.work ? `${snap.sessionId}:${snap.work.path || snap.work.folder || snap.work.name || ''}` : '';
    if (nextWorkKey !== gitWorkKey) {
      gitWorkKey = nextWorkKey;
      gitStatus = null;
    }

    const head = el('div', 'so-head');
    head.append(el('span', 'so-title', 'Overview'));
    const moreBtn = el('button', 'so-more');
    moreBtn.type = 'button';
    moreBtn.title = 'Overview options';
    moreBtn.setAttribute('aria-label', 'Overview options');
    moreBtn.setAttribute('aria-haspopup', 'menu');
    moreBtn.setAttribute('aria-expanded', 'false');
    moreBtn.innerHTML = ICONS.more;
    moreBtn.onclick = event => {
      event.stopPropagation();
      openMenu(moreBtn, Boolean(snap.work));
    };
    head.append(moreBtn);

    const actions = el('div', 'so-actions');
    const diff = formatDiffCounts(gitStatus);

    const reviewBtn = el('button', 'so-row');
    reviewBtn.type = 'button';
    reviewBtn.append(iconBox('so-row-icon', ICONS.review), el('span', 'so-row-label', 'Review'));
    if (diff.show) {
      const diffSpan = el('span', 'so-diff');
      diffSpan.append(
        el('span', 'so-diff-add', `+${diff.added}`),
        el('span', 'so-diff-del', `-${diff.removed}`),
      );
      reviewBtn.append(diffSpan);
    }
    reviewBtn.onclick = () => sidePane.show(snap.work ? 'changes' : 'git');

    const filesBtn = el('button', 'so-row');
    filesBtn.type = 'button';
    filesBtn.append(iconBox('so-row-icon', ICONS.files), el('span', 'so-row-label', 'Files'));
    filesBtn.onclick = () => sidePane.show('files');

    const termBtn = el('button', 'so-row');
    termBtn.type = 'button';
    termBtn.append(iconBox('so-row-icon', ICONS.terminal), el('span', 'so-row-label', 'Terminal'));
    termBtn.onclick = () => sidePane.show('terminal');

    const pluginsBtn = el('button', 'so-row so-row--plugins');
    pluginsBtn.type = 'button';
    pluginsBtn.setAttribute('aria-haspopup', 'menu');
    pluginsBtn.append(
      iconBox('so-row-icon', ICONS.plugins),
      el('span', 'so-row-label', 'Plugins'),
      el('span', 'so-chev', '›'),
    );
    pluginsBtn.onmouseenter = () => openFlyout(pluginsBtn);
    pluginsBtn.onmouseleave = () => scheduleCloseFlyout();
    pluginsBtn.onclick = () => {
      if (flyoutEl) closeFlyout();
      else openFlyout(pluginsBtn);
    };

    actions.append(reviewBtn, filesBtn, termBtn, pluginsBtn);

    const subagents = extractSessionSubagents({
      swarm: snap.swarm,
      liveRows: snap.liveRows,
      history: snap.history,
    });
    const sideQuestions = [...(snap.sideTurns || [])].reverse();
    const bgTasks = extractBackgroundTasks({
      tasks: snap.tasks,
      liveRows: snap.liveRows,
      history: snap.history,
    });
    const artifacts = sessionArtifacts(snap.artifacts, snap.sessionId);

    const subSection = buildSection({
      key: 'subagents',
      title: 'Subagents',
      items: subagents,
      limit: 8,
      hasRunning: subagents.some(s => s.running),
      renderItem: sub => {
        const btn = el('button', 'so-item');
        btn.type = 'button';
        const tipParts = [sub.role || sub.label];
        if (sub.provider) tipParts.push(providerShortTitle(sub.provider));
        if (sub.model) tipParts.push(sub.model);
        if (sub.round != null) tipParts.push(`Round ${sub.round}`);
        if (sub.score != null) tipParts.push(`${sub.score}/10`);
        btn.title = tipParts.join(' · ');
        btn.append(fourDots(sub.running), el('span', 'so-item-text', sub.label));
        if (sub.provider || sub.score != null) {
          const meta = el('span', 'so-sub-meta');
          if (sub.provider) {
            meta.append(el('span', `so-provider-pill is-${sub.provider}`, providerShortTitle(sub.provider)));
          }
          if (sub.score != null) {
            const passed = sub.score >= (sub.targetScore ?? 7);
            meta.append(el('span', `so-score-pill ${passed ? 'is-pass' : 'is-revise'}`, `${sub.score}`));
          }
          btn.append(meta);
        }
        btn.onclick = () => sidePane.show(sub.targetPane);
        return btn;
      },
      onSeeAll: () => sidePane.show(subagents.some(s => s.targetPane === 'swarm') ? 'swarm' : 'trace'),
    });

    const sideSection = buildSection({
      key: 'side-questions',
      title: 'Side Questions',
      items: sideQuestions,
      limit: 5,
      renderItem: turn => {
        const label = cleanLabel(turn.question || turn.answer, 'Side question');
        const btn = el('button', 'so-item');
        btn.type = 'button';
        btn.title = label;
        btn.append(iconBox('so-item-icon', ICONS.sideChat), el('span', 'so-item-text', label));
        btn.onclick = () => sidePane.show('side-chat');
        return btn;
      },
    });

    const tasksSection = buildSection({
      key: 'background-tasks',
      title: 'Background Tasks',
      items: bgTasks,
      limit: 5,
      hasRunning: bgTasks.some(t => t.running),
      renderItem: task => {
        const btn = el('button', 'so-item');
        btn.type = 'button';
        btn.title = task.label;
        btn.append(
          iconBox(`so-item-icon${task.running ? ' is-running' : ''}`, ICONS.taskCmd),
          el('span', 'so-item-text', task.label),
        );
        btn.onclick = () => sidePane.show(task.targetPane);
        return btn;
      },
      onSeeAll: () => sidePane.show(bgTasks.some(t => t.targetPane === 'tasks') ? 'tasks' : 'trace'),
    });

    const artSection = buildSection({
      key: 'artifacts',
      title: 'Artifacts',
      items: artifacts,
      limit: 8,
      renderItem: item => {
        const label = cleanLabel(item.title, 'Untitled page');
        const btn = el('button', 'so-item');
        btn.type = 'button';
        btn.title = label;
        btn.append(iconBox('so-item-icon', ICONS.artifactCode), el('span', 'so-item-text', label));
        btn.onclick = () =>
          sidePane.show('artifacts', {
            artifact: item.id,
            seq: item.versions?.at(-1)?.seq,
          });
        return btn;
      },
    });

    root.replaceChildren(head, actions, subSection, sideSection, tasksSection, artSection);
  }

  function sync(): void {
    if (syncQueued) return;
    syncQueued = true;
    queueMicrotask(() => {
      syncQueued = false;
      renderNow();
    });
  }

  async function refreshGit(): Promise<void> {
    const snap = getState();
    const flags = currentFlags();
    if (!snap.work || !api?.gitStatus || !shouldShowOverview(flags)) {
      if (!snap.work) {
        gitStatus = null;
        renderNow();
      }
      return;
    }
    if (gitInFlight) return gitInFlight;
    const requestedSession = snap.sessionId;
    gitInFlight = (async () => {
      try {
        const next = await api.gitStatus!();
        if (getState().sessionId === requestedSession) {
          gitStatus = next;
          renderNow();
        }
      } catch {
        // Silently ignore git errors inside overview summary.
      } finally {
        gitInFlight = null;
      }
    })();
    return gitInFlight;
  }

  function destroy(): void {
    closeFlyout();
    closeMenu();
    restoreBtn?.remove();
    restoreBtn = null;
    document.removeEventListener('pointerdown', onDocPointerDown, true);
    document.removeEventListener('keydown', onDocKeyDown);
  }

  return { sync, refreshGit, destroy };
}
