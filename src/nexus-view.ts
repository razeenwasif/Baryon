/* ── Nexus View — Full Parity Inside Baryon (Pure-Black Stratus Aesthetic + Signature Fleet/Silicon Cards) ── */
import './nexus-view.css';
import {
  ConsoleTracker,
  FAMILY_NAMES,
  FLAVOUR,
  MODEL_GROUPS,
  buildDonutSvg,
  buildHistorySparkline,
  buildMetricChartSvg,
  buildMiniSpark,
  buildSparkline,
  coreOrder,
  ctxLabel,
  fmtAgo,
  fmtBytes,
  fmtConsoleTs,
  fmtDuration,
  fmtGb,
  fmtRuntime,
  fmtValue,
  groupOfMetric,
  isSystemMetric,
  modelGroup,
  modelLabel,
  num,
  openCodeConfig,
  podAccent,
  type ConsoleSeverity,
} from './nexus-helpers.js';

export type NexusTab =
  | 'fleet'
  | 'mission'
  | 'sweeps'
  | 'compare'
  | 'models'
  | 'inference'
  | 'experiments'
  | 'silicon'
  | 'console'
  | 'health';

export interface NexusOpenTarget {
  tab?: NexusTab | 'jobs' | 'artifacts';
  pod?: string;
}

export interface NexusViewApi {
  nexusRead?: (action: string, params?: Record<string, unknown>) => Promise<any>;
  nexusWrite?: (action: string, params?: Record<string, unknown>) => Promise<any>;
  btw?: (question: string) => Promise<{ text?: string } | string | null>;
}

export interface NexusViewOptions {
  api: NexusViewApi | null | undefined;
  root: HTMLElement;
  onDraft?: ((text: string) => void) | null;
  onError?: (message: string) => void;
  onShow?: () => void;
  onHide?: () => void;
}

export interface NexusViewController {
  show: () => void;
  hide: () => void;
  toggle: () => void;
  open: (target?: NexusOpenTarget) => void;
  isOpen: () => boolean;
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const svgEl = (paths: string[], size = 15, viewBox = '0 0 24 24', className = ''): SVGSVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  if (className) svg.setAttribute('class', className);
  for (const d of paths) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
};

const ICONS: Record<string, string[]> = {
  brand: ['M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M19 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M10.8 7.5 6.3 16.2', 'M13.2 7.5l4.5 8.7', 'M7 18h10'],
  fleet: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  mission: ['M6 4l13 8-13 8z'],
  sweeps: ['M9 3h6M10 3v5.5L5.5 17a2 2 0 0 0 1.7 3h9.6a2 2 0 0 0 1.7-3L14 8.5V3'],
  compare: ['M6 4v12', 'M6 16l-3-3', 'M6 16l3-3', 'M18 20V8', 'M18 8l-3 3', 'M18 8l3 3', 'M9 6h5a4 4 0 0 1 4 4', 'M15 18h-5a4 4 0 0 1-4-4'],
  models: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M12 12l8-4.5', 'M12 12v9', 'M12 12L4 7.5'],
  inference: ['M12 3l2.2 5.4L20 10l-5.8 1.6L12 17l-2.2-5.4L4 10l5.8-1.6z'],
  experiments: ['M4 20h16', 'M7 16v-5', 'M12 16V7', 'M17 16v-8'],
  silicon: ['M6 6h12v12H6z', 'M9 9h6v6H9z', 'M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4'],
  console: ['M4 17l6-6-6-6', 'M12 19h8'],
  health: ['M3 12h4l2.5-6 4 12 2.5-6H21'],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4.2-4.2'],
  bell: ['M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0'],
  sparkle: ['M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z'],
};

const COMPARE_COLORS = ['#B4C6E6', '#E9A15B', '#A99AF5', '#6FD3C1', '#EE8FA8', '#E5C85F', '#7DB7EE', '#F08A6E', '#7FC98F', '#D49BE8'];
const EXP_COLS_KEY = 'baryon.nexus.expCols';

const statusDotClass = (st: string): string => {
  const s = st.toLowerCase();
  if (s === 'completed' || s === 'succeeded' || s === 'online') return 'ok';
  if (s === 'failed' || s === 'offline') return 'err';
  if (s === 'held' || s === 'ticket' || s === 'queued' || s === 'cancelled') return 'warn';
  return 'accent';
};

const runInFlight = (r: any): boolean => {
  const s = String(r?.status || '').toLowerCase();
  return s === 'running' || s === 'starting' || s === 'queued' || s === 'pending' || s === 'held' || s === 'ticket';
};

const configOfRun = (r: any): Record<string, unknown> => ({ ...(r?.trial || {}), ...(r?.config || {}) });
const summaryOfRun = (r: any): Record<string, unknown> => (r?.summary && typeof r.summary === 'object' ? r.summary : {});

export function nexusView({
  api,
  root,
  onDraft,
  onError,
  onShow,
  onHide,
}: NexusViewOptions): NexusViewController {
  let active = false;
  let activeTab: NexusTab = 'fleet';
  let snapshot: any = null;
  let loading = false;
  let statusBanner: { ok: boolean; text: string } | null = null;
  let pollTimer: number | null = null;
  let utilHistory: number[] = [];

  // Sidebar popovers & command palette
  let notifOpen = false;
  let notifConfirmClear = false;
  let paletteOpen = false;
  let paletteQuery = '';
  let paletteIndex = 0;

  // Fleet flip & pod filter
  const flippedPods = new Set<string>();
  let selectedPodFilter = '';

  // New Job & Sweep composers
  let newJobOpen = false;
  let jobTarget: 'gpu' | 'cpu' = 'gpu';
  let jobPod = '';
  let jobName = '';
  let jobCmd = '';
  let jobGpuMem = '';

  // Mission Workbench state
  let missionFilter: 'all' | 'live' | 'failed' | 'tickets' = 'all';
  let missionSearch = '';
  let selectedRunId = '';
  let missionPicking = false;
  const missionPicked = new Set<string>();
  let missionBulkArmed = false;
  let missionRegisterOpen = false;
  let selectedJobLog: { id: string; text: string; loading?: boolean } | null = null;
  let missionArmedAction: string | null = null;
  const inspectorOpen = new Set<string>(['config', 'summary', 'artifacts']);

  // Tracked metric cache & Artifact files cache
  const trackCache = new Map<string, { loading: boolean; data?: any; fetchedAt: number }>();
  const artifactFilesCache = new Map<string, { loading: boolean; files: any[]; truncated: boolean }>();

  // Sweeps state
  let selectedSweepId = '';
  let sweepMetric = '';
  let sweepArmed: 'stop' | 'delete' | null = null;
  let newSweepOpen = false;
  let swName = '';
  let swCmd = 'python train.py';
  let swAccel: 'any' | 'cuda' | 'appleGPU' | 'cpu' = 'any';
  let swGpuMem = '4';
  let swNode = '';
  let swParamsText = 'lr = 1e-4, 3e-4';

  // Compare state
  let compareIds: string[] = [];
  let compareQuery = '';
  let compareMetricQuery = '';
  let compareSmoothing = 0;
  let compareOnlyDiff = true;

  // Models & Artifacts state
  let modelsSearch = '';
  let modelsPick: { kind: 'artifact'; name: string } | { kind: 'model'; id: string } | null = null;
  let artifactPickedVer: number | null = null;
  let artifactDlStatus: string | null = null;
  let registerFormOpen = false;
  let regTargetModelId = '__new__';
  let regNewName = '';
  let regNotes = '';
  let regTags = '';
  let modelsArmed: string | null = null;

  // Inference state
  let infModelId = '';
  let infCtx = 8192;
  let infDlSource: 'hf' | 'ollama' = 'hf';
  let infDlUrl = '';
  let infDlNode = '';
  let infDlInto: 'checkpoints' | 'loras' | 'vaes' | 'upscalers' = 'checkpoints';
  let infRemoteInput = '';
  let infImgNode = '';
  let infArmed: string | null = null;
  let infBusy: string | null = null;
  let infCopied: string | null = null;
  let infTryPrompt = '';
  let infTryReply: string | null = null;
  let infTryBusy = false;

  // Experiments state
  let expFilter = '';
  let expGroup = 'none';
  let expSort: { col: string; dir: 1 | -1 } = { col: 'created', dir: -1 };
  let expColsOpen = false;
  const expTicked = new Set<string>();
  let expChosenCols: string[] | null = (() => {
    try {
      const raw = localStorage.getItem(EXP_COLS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  // Console state
  const consoleTracker = new ConsoleTracker();
  let consoleSev: 'all' | ConsoleSeverity = 'all';
  let consoleSearch = '';
  let consoleCmdTarget: 'gpu' | 'cpu' = 'gpu';
  let consoleCmdPod = '';
  let consoleCmdText = '';

  // Agent drawer
  let agentOpen = false;
  let agentBusy = false;
  let agentDraft = '';
  let agentMessages: Array<{ role: 'user' | 'assistant'; text: string }> = [];

  const readApi = async (action: string, params: Record<string, unknown> = {}): Promise<any> => {
    if (!api?.nexusRead) throw new Error('Nexus RPC unavailable');
    return api.nexusRead(action, params);
  };

  const writeApi = async (action: string, params: Record<string, unknown> = {}): Promise<any> => {
    if (!api?.nexusWrite) throw new Error('Nexus write RPC unavailable');
    return api.nexusWrite(action, params);
  };

  const copyText = (key: string, text: string): void => {
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => {
      infCopied = key;
      render();
      setTimeout(() => {
        if (infCopied === key) {
          infCopied = null;
          render();
        }
      }, 1500);
    }).catch(() => {});
  };

  const ensureRunTrack = (runId: string): any | null => {
    if (!runId) return null;
    const hit = trackCache.get(runId);
    const stale = hit && !hit.loading && !hit.data?.done && Date.now() - hit.fetchedAt > 8000;
    if (!hit || stale) {
      trackCache.set(runId, { loading: true, data: hit?.data, fetchedAt: Date.now() });
      void readApi('jobTrack', { id: runId })
        .then((data) => {
          trackCache.set(runId, { loading: false, data, fetchedAt: Date.now() });
          if (active) render();
        })
        .catch(() => {
          trackCache.set(runId, { loading: false, data: { series: {}, summary: {}, done: true }, fetchedAt: Date.now() });
          if (active) render();
        });
    }
    return trackCache.get(runId)?.data ?? null;
  };

  const ensureArtifactFiles = (name: string, version: number): { loading: boolean; files: any[]; truncated: boolean } => {
    const key = `${name}~v${version}`;
    const hit = artifactFilesCache.get(key);
    if (!hit) {
      artifactFilesCache.set(key, { loading: true, files: [], truncated: false });
      void readApi('artifactFiles', { name, version })
        .then((d) => {
          artifactFilesCache.set(key, {
            loading: false,
            files: Array.isArray(d?.files) ? d.files : [],
            truncated: Boolean(d?.truncated),
          });
          if (active) render();
        })
        .catch(() => {
          artifactFilesCache.set(key, { loading: false, files: [], truncated: false });
          if (active) render();
        });
    }
    return artifactFilesCache.get(key)!;
  };

  const avgClusterUtil = (pods: any[]): number | null => {
    const vals = pods
      .filter((p) => String(p?.status || '').toLowerCase() !== 'offline' && p?.utilisation?.gpu_util_pct != null)
      .map((p) => num(p.utilisation.gpu_util_pct, 0));
    if (!vals.length) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };

  const refreshSnapshot = async (silent = false): Promise<void> => {
    if (!api?.nexusRead) return;
    if (!silent) {
      loading = true;
      render();
    }
    try {
      const next = await readApi('snapshot');
      snapshot = next;
      const pods: any[] = Array.isArray(next?.pods) ? next.pods : [];
      const runs: any[] = Array.isArray(next?.runs) ? next.runs : [];
      consoleTracker.ingest(pods, runs);

      // Seed utilHistory on first snapshot, then append live sample
      const avg = avgClusterUtil(pods);
      if (utilHistory.length === 0 && pods.length > 0) {
        const len = Math.max(0, ...pods.map((p) => (Array.isArray(p.utilisation_history) ? p.utilisation_history.length : 0)));
        if (len >= 2) {
          const hist: number[] = [];
          for (let i = Math.max(0, len - 24); i < len; i++) {
            const pts = pods
              .map((p) => (Array.isArray(p.utilisation_history) ? p.utilisation_history[i] : undefined))
              .filter((v): v is number => typeof v === 'number');
            if (pts.length) {
              const m = pts.reduce((a, b) => a + (b <= 1.2 ? b * 100 : b), 0) / pts.length;
              hist.push(m);
            }
          }
          utilHistory = hist;
        }
      }
      if (avg !== null) {
        utilHistory = [...utilHistory.slice(-23), avg];
      }
      if (statusBanner && !statusBanner.ok && !loading) statusBanner = null;
    } catch (err) {
      if (!silent) {
        statusBanner = { ok: false, text: err instanceof Error ? err.message : String(err) };
        onError?.(statusBanner.text);
      }
    } finally {
      loading = false;
      render();
    }
  };

  const openRunInMission = (runId: string): void => {
    selectedRunId = runId;
    selectedJobLog = null;
    activeTab = 'mission';
    render();
  };

  /* ── Sidebar (Stratus + Nexus top-row widgets: Search ⌘K, Util Sparkline, Notifications Bell, User Badge) ── */
  const buildSidebar = (): HTMLElement => {
    const side = el('aside', 'nx-sidebar');
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const runs: any[] = Array.isArray(snapshot?.runs) ? snapshot.runs : [];
    const notices: any[] = Array.isArray(snapshot?.notifications) ? snapshot.notifications : [];
    const artifacts: any[] = Array.isArray(snapshot?.artifacts) ? snapshot.artifacts : [];
    const regModels: any[] = Array.isArray(snapshot?.models) ? snapshot.models : [];
    const sweepCount = new Set(runs.map((r) => r.sweep_id).filter(Boolean)).size;
    const unreadCount = notices.filter((n) => !n.read).length;
    const liveRunsCount = runs.filter((r) => runInFlight(r)).length;
    const servingActive = Boolean(snapshot?.inference?.serving && snapshot.inference.serving.status !== 'failed');
    const avg = avgClusterUtil(pods);

    // Brand row
    const brand = el('button', 'nx-brand-btn');
    brand.type = 'button';
    const bl = el('span', 'nx-brand-l');
    bl.append(svgEl(ICONS.brand, 16), el('span', '', 'Nexus'));
    brand.append(bl, el('span', 'nx-kbd', 'Esc'));
    brand.title = 'Close Nexus';
    brand.addEventListener('click', () => hide());
    side.appendChild(brand);

    // Top-row Search / Command Palette trigger
    const jumpBtn = el('button', 'nx-jump');
    jumpBtn.type = 'button';
    jumpBtn.append(svgEl(ICONS.search, 13), el('span', 'nx-jump-text', 'Search runs, pods, commands…'), el('span', 'nx-kbd', '⌘K'));
    jumpBtn.addEventListener('click', () => {
      paletteOpen = true;
      paletteQuery = '';
      paletteIndex = 0;
      render();
      root.querySelector<HTMLInputElement>('.nx-palette-input-wrap input')?.focus();
    });
    side.appendChild(jumpBtn);

    // Top-row Cluster Util Sparkline + Notification Bell
    const utilRow = el('div', 'nx-side-util-row');
    const utilPill = el('button', 'nx-util-pill');
    utilPill.type = 'button';
    utilPill.title = 'Average GPU utilisation across online pods — click for Silicon';
    utilPill.append(
      buildMiniSpark(utilHistory, 62, 16),
      el('span', 'nx-util-pct', avg !== null ? `${Math.round(avg)}% util` : '— util'),
    );
    utilPill.addEventListener('click', () => {
      activeTab = 'silicon';
      render();
    });

    const bellBtn = el('button', `nx-bell-btn${notifOpen ? ' open' : ''}`);
    bellBtn.type = 'button';
    bellBtn.title = unreadCount ? `${unreadCount} unread notifications` : 'Notifications';
    bellBtn.appendChild(svgEl(ICONS.bell, 14));
    if (unreadCount > 0) {
      bellBtn.appendChild(el('span', 'nx-bell-badge', unreadCount > 9 ? '9+' : String(unreadCount)));
    }
    bellBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      notifOpen = !notifOpen;
      notifConfirmClear = false;
      render();
    });
    utilRow.append(utilPill, bellBtn);
    side.appendChild(utilRow);

    // Navigation items
    const scroll = el('div', 'nx-side-scroll');
    const sections: Array<{
      label: string;
      items: Array<{ id: NexusTab; title: string; icon: string; count?: number; liveDot?: boolean }>;
    }> = [
      {
        label: 'OPERATIONS',
        items: [
          { id: 'fleet', title: 'Fleet', icon: 'fleet', count: pods.length || undefined },
          { id: 'mission', title: 'Mission', icon: 'mission', count: liveRunsCount || undefined, liveDot: liveRunsCount > 0 },
          { id: 'sweeps', title: 'Sweeps', icon: 'sweeps', count: sweepCount || undefined },
          { id: 'compare', title: 'Compare', icon: 'compare', count: compareIds.length || undefined },
          { id: 'models', title: 'Models', icon: 'models', count: regModels.length + artifacts.length || undefined },
          { id: 'inference', title: 'Inference', icon: 'inference', liveDot: servingActive },
          { id: 'experiments', title: 'Experiments', icon: 'experiments', count: runs.length || undefined },
          { id: 'silicon', title: 'Silicon', icon: 'silicon' },
          { id: 'console', title: 'Console', icon: 'console' },
        ],
      },
      {
        label: 'SYSTEM',
        items: [{ id: 'health', title: 'Health & Alerts', icon: 'health', count: unreadCount || undefined }],
      },
    ];

    for (const sec of sections) {
      scroll.appendChild(el('div', 'nx-side-sec', sec.label));
      for (const it of sec.items) {
        const b = el('button', `nx-nav-item${activeTab === it.id ? ' active' : ''}`);
        b.type = 'button';
        b.appendChild(svgEl(ICONS[it.icon] || ICONS.brand, 15, '0 0 24 24', 'nx-nav-icon'));
        b.appendChild(el('span', 'nx-nav-label', it.title));
        if (typeof it.count === 'number' && it.count > 0) {
          b.appendChild(el('span', 'nx-nav-count', String(it.count)));
        }
        if (it.liveDot || activeTab === it.id) b.appendChild(el('span', 'nx-nav-dot'));
        b.addEventListener('click', () => {
          activeTab = it.id;
          selectedPodFilter = '';
          notifOpen = false;
          render();
        });
        scroll.appendChild(b);
      }
    }
    side.appendChild(scroll);

    // Footer: Agent + Coordinator + User Badge
    const foot = el('div', 'nx-side-footer');

    const agBtn = el('button', `nx-foot-btn${agentOpen ? ' active' : ''}`);
    agBtn.type = 'button';
    const agL = el('span', 'nx-foot-l');
    agL.append(svgEl(ICONS.sparkle, 14), el('span', '', 'Ask Fairy'));
    agBtn.append(agL, el('span', 'nx-kbd', '⌘J'));
    agBtn.addEventListener('click', () => {
      agentOpen = !agentOpen;
      render();
      if (agentOpen) root.querySelector<HTMLInputElement>('.nx-agent-input')?.focus();
    });
    foot.appendChild(agBtn);

    const onlineCount = pods.filter((p) => String(p.status || '').toLowerCase() !== 'offline').length;
    const coordBtn = el('button', 'nx-foot-btn');
    coordBtn.type = 'button';
    const cl = el('span', 'nx-foot-l');
    cl.appendChild(el('span', `nx-dot${snapshot?.connected ? '' : ' off'}`));
    const cm = el('div', '');
    cm.style.cssText = 'display:flex;flex-direction:column;min-width:0';
    cm.append(
      el('span', '', snapshot?.connected ? 'Coordinator' : 'Offline'),
      el('span', 'nx-foot-sub', `${onlineCount}/${pods.length} online · ${runs.filter((r) => r.status === 'running').length} running`),
    );
    cl.appendChild(cm);
    coordBtn.append(cl, el('span', 'nx-muted', '↻'));
    coordBtn.addEventListener('click', () => void refreshSnapshot());
    foot.appendChild(coordBtn);

    // User / Role Badge (dynamically derived from coordinator auth / OS user)
    const userLabel = String(snapshot?.auth?.user || snapshot?.auth?.email || snapshot?.localUser || 'cluster').trim();
    const roleLabel = String(snapshot?.auth?.role || (snapshot?.connected ? 'admin' : 'guest')).toUpperCase();
    const initials = userLabel
      .split(/[ @._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('') || 'NX';
    const uRow = el('div', 'nx-user-row');
    const av = el('div', 'nx-avatar', initials);
    const um = el('div', 'nx-user-meta');
    um.append(el('span', 'nx-user-name', userLabel), el('span', 'nx-user-role', roleLabel));
    uRow.append(av, um);
    foot.appendChild(uRow);

    side.appendChild(foot);
    return side;
  };

  /* ── Notifications Popover ── */
  const buildNotifPopover = (): HTMLElement => {
    const notices: any[] = Array.isArray(snapshot?.notifications) ? snapshot.notifications : [];
    const unread = notices.filter((n) => !n.read).length;
    const pop = el('div', 'nx-notif-pop');
    pop.addEventListener('click', (e) => e.stopPropagation());

    const head = el('div', 'nx-head');
    const left = el('div', 'nx-actions');
    left.append(el('span', 'nx-row-title', 'Notifications'));
    if (unread > 0) left.append(el('span', 'nx-sub', `${unread} unread`));
    const right = el('div', 'nx-actions');
    if (unread > 0) {
      const mr = el('button', 'nx-btn sm', 'Mark all read');
      mr.type = 'button';
      mr.onclick = async () => {
        await writeApi('markAllRead');
        await refreshSnapshot(true);
      };
      right.appendChild(mr);
    }
    if (notices.length > 0) {
      const clr = el('button', `nx-btn sm${notifConfirmClear ? ' danger' : ''}`, notifConfirmClear ? 'Click to clear all' : 'Clear');
      clr.type = 'button';
      clr.onclick = async () => {
        if (!notifConfirmClear) {
          notifConfirmClear = true;
          render();
          return;
        }
        notifConfirmClear = false;
        await writeApi('clearNotifications');
        await refreshSnapshot(true);
      };
      right.appendChild(clr);
    }
    head.append(left, right);
    pop.appendChild(head);

    const list = el('div', 'nx-notif-list');
    if (notices.length === 0) {
      const empty = el('p', 'nx-sub', 'Nothing yet. Failed jobs, completed sweeps, offline nodes, or alerts show up here.');
      empty.style.padding = '22px 10px';
      list.appendChild(empty);
    } else {
      for (const n of notices) {
        const item = el('button', `nx-notif-item${n.read ? ' read' : ''}`);
        item.type = 'button';
        const dot = el('span', 'nx-notif-dot');
        const lvl = String(n.level || 'info');
        dot.style.background = lvl === 'error' ? 'var(--nx-red)' : lvl === 'warn' ? 'var(--nx-amber)' : lvl === 'success' ? 'var(--nx-green)' : 'var(--nx-accent)';
        const body = el('div', '');
        body.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:0';
        body.append(el('span', '', String(n.title || 'Notice')));
        if (n.body) {
          const b = el('span', 'nx-sub', String(n.body));
          body.append(b);
        }
        const meta = el('span', 'nx-muted', `${fmtAgo(n.created_at || n.created_ms)}${n.node ? ` · ${n.node}` : ''}`);
        meta.style.fontSize = '10.5px';
        body.append(meta);
        item.append(dot, body);
        item.onclick = async () => {
          if (!n.read && n.id) {
            void writeApi('markNoticeRead', { id: n.id }).catch(() => {});
          }
          notifOpen = false;
          if (n.run_id) openRunInMission(String(n.run_id));
          else if (n.sweep_id) {
            selectedSweepId = String(n.sweep_id);
            activeTab = 'sweeps';
            render();
          } else if (n.node) {
            activeTab = 'fleet';
            render();
          } else {
            render();
          }
        };
        list.appendChild(item);
      }
    }
    pop.appendChild(list);
    return pop;
  };

  /* ── Command Palette (⌘K) ── */
  const buildCommandPalette = (): HTMLElement => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const runs: any[] = Array.isArray(snapshot?.runs) ? snapshot.runs : [];
    const models: any[] = Array.isArray(snapshot?.inference?.models) ? snapshot.inference.models : [];

    type PaletteItem = { label: string; sub: string; tag: string; run: () => void };
    const entries: PaletteItem[] = [
      { label: 'New cluster job', sub: 'Open job composer on Fleet', tag: 'Action', run: () => { activeTab = 'fleet'; newJobOpen = true; } },
      { label: 'New hyperparameter sweep', sub: 'Launch parameter grid in Sweeps', tag: 'Action', run: () => { activeTab = 'sweeps'; newSweepOpen = true; } },
      { label: 'Refresh coordinator snapshot', sub: 'Pull latest pods, runs & inference', tag: 'Action', run: () => { void refreshSnapshot(); } },
      { label: 'Ask Fairy about cluster', sub: 'Toggle AI assistant drawer', tag: 'Action', run: () => { agentOpen = !agentOpen; } },
      ...[
        ['fleet', 'Fleet', 'Cluster cards with live vitals'],
        ['mission', 'Mission', 'Training jobs, logs & metrics'],
        ['sweeps', 'Sweeps', 'Sweep trials & best metric'],
        ['compare', 'Compare', 'Overlay multiple run curves'],
        ['models', 'Models', 'Model registry & logged artifacts'],
        ['inference', 'Inference', 'Serve GGUF models & endpoint'],
        ['experiments', 'Experiments', 'Search & filter every run'],
        ['silicon', 'Silicon', 'Per-node GPU, RAM & thermals'],
        ['console', 'Console', 'Live event stream & dispatch'],
        ['health', 'Health & Alerts', 'Diagnostics & notifications'],
      ].map(([id, label, sub]) => ({
        label,
        sub,
        tag: 'Tab',
        run: () => { activeTab = id as NexusTab; },
      })),
      ...pods.map((p) => ({
        label: `${p.display_name || p.pod_id}${p.machine ? ` · ${p.machine}` : ''}`,
        sub: `${p.accelerator?.sku || p.hardware || 'Node'} · ${p.status}`,
        tag: 'Pod',
        run: () => { selectedPodFilter = p.pod_id; activeTab = 'silicon'; },
      })),
      ...runs.slice(0, 25).map((r) => ({
        label: r.spec?.name || r.run_id,
        sub: `${r.pod_id || 'queue'} · ${r.status} · ${fmtAgo(r.finished_at || r.started_at || r.queued_at)}`,
        tag: 'Run',
        run: () => { openRunInMission(r.run_id); },
      })),
      ...models.map((m) => ({
        label: modelLabel(m),
        sub: `${m.quantization || ''} · ${fmtGb(num(m.size_gb))} GB`,
        tag: 'Model',
        run: () => { infModelId = m.id; activeTab = 'inference'; },
      })),
    ];

    const q = paletteQuery.trim().toLowerCase();
    const matched = q
      ? entries.filter((it) => `${it.label} ${it.sub} ${it.tag}`.toLowerCase().includes(q)).slice(0, 18)
      : entries.slice(0, 14);
    if (paletteIndex >= matched.length) paletteIndex = Math.max(0, matched.length - 1);

    const backdrop = el('div', 'nx-palette-backdrop');
    backdrop.addEventListener('click', () => { paletteOpen = false; render(); });
    const modal = el('div', 'nx-palette');
    modal.addEventListener('click', (e) => e.stopPropagation());

    const inWrap = el('div', 'nx-palette-input-wrap');
    inWrap.appendChild(svgEl(ICONS.search, 15));
    const inp = el('input');
    inp.placeholder = 'Search runs, pods, models, commands…';
    inp.value = paletteQuery;
    inp.addEventListener('input', () => {
      paletteQuery = inp.value;
      paletteIndex = 0;
      render();
      root.querySelector<HTMLInputElement>('.nx-palette-input-wrap input')?.focus();
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        paletteIndex = Math.min(matched.length - 1, paletteIndex + 1);
        render();
        root.querySelector<HTMLInputElement>('.nx-palette-input-wrap input')?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        paletteIndex = Math.max(0, paletteIndex - 1);
        render();
        root.querySelector<HTMLInputElement>('.nx-palette-input-wrap input')?.focus();
      } else if (e.key === 'Enter' && matched[paletteIndex]) {
        e.preventDefault();
        const chosen = matched[paletteIndex];
        paletteOpen = false;
        chosen.run();
        render();
      }
    });
    inWrap.append(inp, el('span', 'nx-kbd', 'Esc'));
    modal.appendChild(inWrap);

    const list = el('div', 'nx-palette-list');
    matched.forEach((it, idx) => {
      const btn = el('button', `nx-palette-item${idx === paletteIndex ? ' sel' : ''}`);
      btn.type = 'button';
      const tx = el('div', '');
      tx.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column';
      tx.append(el('span', '', it.label), el('span', 'nx-sub', it.sub));
      btn.append(tx, el('span', 'nx-tag', it.tag));
      btn.addEventListener('click', () => {
        paletteOpen = false;
        it.run();
        render();
      });
      list.appendChild(btn);
    });
    if (!matched.length) list.appendChild(el('div', 'nx-sub', 'No matching runs, pods, or commands.'));
    modal.appendChild(list);
    backdrop.appendChild(modal);
    return backdrop;
  };

  /* ── Inline New Job Composer ── */
  const buildNewJobForm = (): HTMLElement => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const box = el('div', 'nx-inline-form');
    const head = el('div', 'nx-head');
    head.appendChild(el('span', 'nx-row-title', 'Deal a new cluster job'));
    const closeB = el('button', 'nx-btn sm', 'Close');
    closeB.type = 'button';
    closeB.onclick = () => { newJobOpen = false; render(); };
    head.appendChild(closeB);
    box.appendChild(head);

    const grid = el('div', 'nx-form-grid');
    const tSel = el('select', 'nx-select');
    for (const [val, lbl] of [['gpu', 'GPU job'], ['cpu', 'CPU task']] as const) {
      const o = el('option', '', lbl);
      o.value = val;
      if (jobTarget === val) o.selected = true;
      tSel.appendChild(o);
    }
    tSel.onchange = () => { jobTarget = tSel.value === 'cpu' ? 'cpu' : 'gpu'; };

    const pSel = el('select', 'nx-select');
    const anyOpt = el('option', '', 'Auto-place');
    anyOpt.value = '';
    pSel.appendChild(anyOpt);
    for (const p of pods) {
      const o = el('option', '', `${p.pod_id} (${p.accelerator?.sku || p.hardware || 'node'})`);
      o.value = p.pod_id;
      if (jobPod === p.pod_id) o.selected = true;
      pSel.appendChild(o);
    }
    pSel.onchange = () => { jobPod = pSel.value; };

    const nIn = el('input', 'nx-input');
    nIn.placeholder = 'Job name (optional)';
    nIn.value = jobName;
    nIn.oninput = () => { jobName = nIn.value; };

    const gIn = el('input', 'nx-input');
    gIn.placeholder = 'GPU mem GB (e.g. 4)';
    gIn.value = jobGpuMem;
    gIn.oninput = () => { jobGpuMem = gIn.value; };

    const cIn = el('input', 'nx-input');
    cIn.placeholder = 'Command (e.g. python train.py)';
    cIn.value = jobCmd;
    cIn.style.gridColumn = '1 / -1';
    cIn.oninput = () => { jobCmd = cIn.value; };

    grid.append(tSel, pSel, nIn, gIn, cIn);
    box.appendChild(grid);

    const foot = el('div', 'nx-actions');
    const go = el('button', 'nx-btn primary', 'Submit Job');
    go.type = 'button';
    go.onclick = async () => {
      if (!jobCmd.trim()) return;
      try {
        const gpuVal = Number(jobGpuMem);
        await writeApi('submitJob', {
          target: jobTarget,
          pod: jobPod || undefined,
          name: jobName.trim() || undefined,
          gpuMemGb: Number.isFinite(gpuVal) && gpuVal > 0 ? gpuVal : undefined,
          command: jobCmd.trim(),
        });
        statusBanner = { ok: true, text: `Submitted ${jobName.trim() || jobTarget} job to Nexus.` };
        newJobOpen = false;
        jobCmd = '';
        await refreshSnapshot(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        statusBanner = { ok: false, text: msg };
        onError?.(msg);
        render();
      }
    };
    foot.appendChild(go);
    box.appendChild(foot);
    return box;
  };

  /* ── Signature FLEET View — 3D Tilt + Holographic Foil Glare + 3D Flip Backside ── */
  const renderFleet = (main: HTMLElement): void => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const runs: any[] = Array.isArray(snapshot?.runs) ? snapshot.runs : [];
    const sortedPods = [...pods].sort((a, b) => Number(b.role === 'head') - Number(a.role === 'head'));
    const online = pods.filter((p) => String(p.status || '').toLowerCase() !== 'offline').length;
    const running = runs.filter((r) => r.status === 'running').length;
    const queued = runs.filter((r) => ['queued', 'pending', 'held', 'ticket'].includes(String(r.status || '').toLowerCase())).length;

    const head = el('div', 'nx-head');
    const tw = el('div', 'nx-head-titles');
    tw.append(
      el('h2', 'nx-h1', 'Cluster Fleet'),
      el('div', 'nx-sub', `${online} of ${pods.length} online · ${running} running · ${queued} waiting · click any card to flip`),
    );
    const act = el('div', 'nx-actions');
    const newB = el('button', 'nx-btn primary', '+ New job');
    newB.type = 'button';
    newB.onclick = () => { newJobOpen = !newJobOpen; render(); };
    const rfB = el('button', 'nx-btn', loading ? 'Refreshing…' : '↻ Refresh');
    rfB.type = 'button';
    rfB.onclick = () => void refreshSnapshot();
    act.append(newB, rfB);
    head.append(tw, act);
    main.appendChild(head);

    if (statusBanner) {
      main.appendChild(el('div', `nx-banner${statusBanner.ok ? ' ok' : ' err'}`, statusBanner.text));
    }
    if (newJobOpen) main.appendChild(buildNewJobForm());

    const grid = el('div', 'nx-fleet-grid');
    sortedPods.forEach((pod, idx) => {
      const acc = podAccent(pod, idx);
      const isFlipped = flippedPods.has(pod.pod_id);
      const stRaw = String(pod.status || '').toLowerCase();
      const isOff = stRaw === 'offline';
      const activeRun = runs.find((r) => (r.status === 'running' || r.status === 'starting') && r.pod_id === pod.pod_id) || null;
      const isBusy = Boolean(activeRun) || stRaw === 'busy';

      const card = el(
        'div',
        `nx-fleet-card${isBusy ? ' busy' : ''}${isOff ? ' offline' : ''}${isFlipped ? ' flipped' : ''}`,
      );
      card.style.setProperty('--c', acc.rgb);
      card.style.setProperty('--ink', acc.ink);
      card.style.setProperty('--hex', acc.hex);

      const checks: any[] = Array.isArray(pod.health) ? pod.health : [];
      const warns = checks.filter((c) => c.status !== 'pass');
      if (warns.length > 0) {
        const badge = el('span', 'nx-fleet-badge-count', String(warns.length));
        badge.title = warns.map((w) => w.title).join(' · ');
        card.appendChild(badge);
      }

      const inner = el('div', 'nx-fleet-in');
      if (isFlipped) inner.style.transform = 'rotateY(180deg)';

      // ── FRONT FACE ──
      const front = el('div', 'nx-fleet-face nx-fleet-front');
      front.appendChild(el('div', 'nx-fleet-foil'));

      const accInfo = pod.accelerator || {};
      const util = pod.utilisation || {};
      const sys = pod.system || {};
      const hasGpu = accInfo.kind !== 'cpu';
      const gpuLoad = Math.round(num(util.gpu_util_pct, 0));
      const cpuPct = sys.cpu_util_pct != null ? Math.round(num(sys.cpu_util_pct)) : null;
      const vramTotal = num(accInfo.memory_gb, num(pod.ram_gb, 0));
      const schedGb = num(pod.gpu_memory_gb, vramTotal);
      const vramUsed = num(util.vram_used_gb, 0);
      const ramTotal = num(sys.ram_total_gb, num(pod.ram_gb, 0));
      const ramUsed = num(sys.ram_used_gb, 0);
      const tempC = util.temperature_c != null ? `${Math.round(num(util.temperature_c))}` : '—';
      const powerW = util.power_w != null ? `${Math.round(num(util.power_w))}` : '—';
      const stars = hasGpu ? '★'.repeat(schedGb >= 44 ? 4 : schedGb >= 22 ? 3 : schedGb >= 11 ? 2 : 1) : '';
      const accelStr = accInfo.kind === 'cuda' ? 'CUDA' : accInfo.kind === 'mps' ? 'Apple GPU' : 'CPU';

      const top = el('div', 'nx-fleet-top');
      const title = el('div', 'nx-fleet-title');
      title.append(el('span', '', `${pod.display_name || pod.pod_id}${pod.machine ? ` · ${pod.machine}` : ''}`));
      if (stars) title.append(el('span', 'nx-fleet-stars', stars));
      const pill = el('span', `nx-pill-status${isOff ? ' off' : isBusy ? ' live' : ''}`, isOff ? 'Offline' : isBusy ? 'Busy' : 'Online');
      top.append(title, pill);
      front.appendChild(top);

      // Visor + 48-cell core matrix + animated liquid fill
      const visor = el('div', 'nx-fleet-visor');
      visor.appendChild(el('div', 'nx-visor-head', accInfo.device_count > 1 ? `${accInfo.device_count}× GPU` : accelStr));
      if (hasGpu) {
        const leds = el('div', 'nx-led-grid');
        const order = coreOrder(pod.pod_id);
        const lit = Math.round((gpuLoad / 100) * 48);
        for (let k = 0; k < 48; k++) {
          const cell = el('span', `nx-led${order[k] < lit ? ' on' : ''}`);
          cell.style.animationDelay = `${((k * 137) % 100) / 60}s`;
          leds.appendChild(cell);
        }
        visor.appendChild(leds);
      } else {
        const cpuTxt = el('div', 'nx-visor-foot', `no GPU · ${pod.cpu_threads || '?'} threads`);
        cpuTxt.style.margin = 'auto';
        visor.appendChild(cpuTxt);
      }

      const lvlPct = hasGpu && vramTotal > 0 ? Math.min(1, vramUsed / vramTotal) * 100 : ramTotal > 0 ? (ramUsed / ramTotal) * 100 : 0;
      const liquid = el('div', 'nx-fleet-liquid');
      liquid.style.setProperty('--lvl', `${lvlPct}%`);
      const waveSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      waveSvg.setAttribute('viewBox', '0 0 200 10');
      waveSvg.setAttribute('preserveAspectRatio', 'none');
      const wavePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      wavePath.setAttribute('d', 'M0 5 Q 12.5 0 25 5 T 50 5 T 75 5 T 100 5 T 125 5 T 150 5 T 175 5 T 200 5 V10 H0 Z');
      wavePath.setAttribute('fill', `rgba(${acc.rgb},.42)`);
      waveSvg.appendChild(wavePath);
      liquid.appendChild(waveSvg);
      visor.appendChild(liquid);

      const capLabel = hasGpu ? `${vramUsed.toFixed(1)} / ${vramTotal % 1 ? vramTotal.toFixed(1) : vramTotal.toFixed(0)} GB` : `RAM ${ramUsed.toFixed(1)} / ${ramTotal.toFixed(0)} GB`;
      visor.appendChild(el('div', 'nx-visor-foot', capLabel));
      front.appendChild(visor);

      const hwRow = el('div', 'nx-fleet-hw-row');
      hwRow.append(el('span', '', accInfo.sku || pod.hardware || 'Node'), el('span', '', pod.role || 'worker'));
      front.appendChild(hwRow);

      // 2x2 Metrics
      const mGrid = el('div', 'nx-fleet-metrics');
      const mkMetric = (k: string, v: string, u: string, f: number, na = false) => {
        const m = el('div', 'nx-fm');
        m.appendChild(el('span', 'nx-fm-k', k));
        const valEl = el('div', `nx-fm-v${na ? ' na' : ''}`, v);
        if (u) {
          const sm = el('small', '', u);
          valEl.appendChild(sm);
        }
        const tr = el('div', 'nx-fm-track');
        const fl = el('div', 'nx-fm-fill');
        fl.style.width = `${na ? 0 : Math.max(0, Math.min(100, f * 100))}%`;
        tr.appendChild(fl);
        m.append(valEl, tr);
        return m;
      };
      mGrid.append(
        hasGpu
          ? mkMetric('LOAD', pod.utilisation ? String(gpuLoad) : '—', pod.utilisation ? '%' : '', gpuLoad / 100, !pod.utilisation)
          : mkMetric('CPU', cpuPct !== null ? String(cpuPct) : '—', '%', (cpuPct ?? 0) / 100, cpuPct === null),
        mkMetric(
          hasGpu ? 'VRAM' : 'RAM',
          hasGpu ? vramUsed.toFixed(1) : ramUsed.toFixed(1),
          ` /${Math.round(hasGpu ? vramTotal : ramTotal)}`,
          hasGpu ? (vramTotal ? vramUsed / vramTotal : 0) : (ramTotal ? ramUsed / ramTotal : 0),
          hasGpu && !pod.utilisation,
        ),
        mkMetric('HEAT', tempC, util.temperature_c != null ? '°C' : '', num(util.temperature_c) / 95, util.temperature_c == null),
        mkMetric('POWER', powerW, util.power_w != null ? 'W' : '', num(util.power_w) / 700, util.power_w == null),
      );
      front.appendChild(mGrid);

      const ability = el('div', 'nx-fleet-ability');
      if (activeRun) {
        ability.appendChild(el('b', '', activeRun.spec?.name || activeRun.run_id));
        const pb = el('div', 'nx-ability-pb');
        const pbi = el('i');
        pbi.style.width = `${Math.round(num(activeRun.progress, 0) * 100)}%`;
        pb.appendChild(pbi);
        ability.appendChild(pb);
      } else if (isOff) {
        const revRow = el('div', '');
        revRow.style.cssText = 'display:flex;align-items:center;gap:6px;justify-content:space-between';
        revRow.appendChild(el('em', '', `Offline · ${fmtAgo(pod.last_heartbeat)}`));
        const startB = el('button', 'nx-btn sm', 'Start agent');
        startB.type = 'button';
        startB.onclick = async (e) => {
          e.stopPropagation();
          try {
            const res = await writeApi('startNode', { id: pod.pod_id });
            statusBanner = { ok: Boolean(res?.ok !== false), text: res?.message || `Start signal sent to ${pod.pod_id}.` };
            await refreshSnapshot(true);
          } catch (err) {
            statusBanner = { ok: false, text: err instanceof Error ? err.message : String(err) };
            render();
          }
        };
        revRow.appendChild(startB);
        ability.appendChild(revRow);
      } else {
        ability.appendChild(el('em', '', FLAVOUR[pod.pod_id] || 'Ready for jobs.'));
      }
      front.appendChild(ability);
      front.appendChild(el('span', 'nx-fleet-idx', `${String(idx + 1).padStart(2, '0')}/${String(sortedPods.length).padStart(2, '0')}`));

      // ── BACK FACE (SPECS, HEALTH, RECENT, Run here + Mission) ──
      const back = el('div', 'nx-fleet-face nx-fleet-back');
      back.appendChild(el('div', 'nx-fleet-foil'));

      const bh = el('div', 'nx-back-head');
      const bm = el('span', 'nx-back-mark');
      bm.appendChild(svgEl(ICONS.brand, 12));
      bh.append(
        bm,
        el('span', 'nx-back-title', `${pod.display_name || pod.pod_id}${pod.machine ? ` · ${pod.machine}` : ''}`),
        el('span', 'nx-back-tag', String(pod.accent || 'node')),
      );
      back.appendChild(bh);

      back.appendChild(el('div', 'nx-back-sec', 'SPECS'));
      const dl = el('dl', 'nx-back-dl');
      const addSpec = (k: string, v: string) => {
        dl.append(el('dt', '', k), el('dd', '', v));
      };
      addSpec('Hardware', pod.hardware || accInfo.sku || '—');
      addSpec('GPU memory', hasGpu ? `${schedGb.toFixed(1)} GB schedulable` : 'none');
      addSpec('CPU', `${pod.cpu_threads || '?'} threads${cpuPct !== null ? ` · ${cpuPct}% busy` : ''}`);
      addSpec('RAM', `${Math.round(num(pod.ram_gb))} GB`);
      addSpec('Agent', pod.agent_version || '—');
      if (pod.host?.tailscale_ip) addSpec('Tailscale', String(pod.host.tailscale_ip));
      back.appendChild(dl);

      back.appendChild(el('div', 'nx-back-sec', `HEALTH · ${warns.length ? `${warns.length} TO LOOK AT` : 'ALL GOOD'}`));
      const hl = el('div', 'nx-back-hl');
      for (const h of warns.slice(0, 3)) {
        const d = el('div', h.status === 'fail' ? 'f' : 'w');
        d.title = String(h.detail || '');
        d.appendChild(el('span', '', String(h.title || h.id)));
        hl.appendChild(d);
      }
      const passShow = Math.max(1, 3 - warns.length);
      for (const h of checks.filter((c) => c.status === 'pass').slice(0, passShow)) {
        const d = el('div', '');
        d.appendChild(el('span', '', String(h.title || h.id)));
        hl.appendChild(d);
      }
      if (!checks.length) hl.appendChild(el('div', '')).appendChild(el('span', '', 'No checks reported'));
      back.appendChild(hl);

      const recentOnPod = runs
        .filter((r) => r.pod_id === pod.pod_id && r.finished_at)
        .sort((a, b) => num(b.finished_at) - num(a.finished_at))
        .slice(0, 2);
      back.appendChild(el('div', 'nx-back-sec', 'RECENT'));
      const rList = el('div', 'nx-back-hl');
      if (recentOnPod.length) {
        for (const r of recentOnPod) {
          const rd = el('div', r.status === 'failed' ? 'f' : '');
          rd.appendChild(el('span', '', `${r.spec?.name || r.run_id} · ${fmtAgo(r.finished_at || r.started_at)}`));
          rList.appendChild(rd);
        }
      } else {
        const emptyR = el('div', '');
        emptyR.appendChild(el('span', '', 'No jobs yet'));
        rList.appendChild(emptyR);
      }
      back.appendChild(rList);

      const acts = el('div', 'nx-back-acts');
      const runHere = el('button', 'nx-btn primary', 'Run here');
      runHere.type = 'button';
      runHere.disabled = isOff;
      runHere.onclick = (e) => {
        e.stopPropagation();
        jobPod = pod.pod_id;
        jobTarget = hasGpu ? 'gpu' : 'cpu';
        newJobOpen = true;
        render();
      };
      const misBtn = el('button', 'nx-btn', 'Mission');
      misBtn.type = 'button';
      misBtn.onclick = (e) => {
        e.stopPropagation();
        const latest = runs.find((r) => r.pod_id === pod.pod_id);
        if (latest) selectedRunId = latest.run_id;
        missionSearch = latest ? '' : pod.pod_id;
        activeTab = 'mission';
        render();
      };
      acts.append(runHere, misBtn);
      back.appendChild(acts);

      inner.append(front, back);
      card.appendChild(inner);

      // 3D Tilt & Holographic Glare Tracking
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
        const y = Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height)));
        const fNow = flippedPods.has(pod.pod_id);
        card.classList.add('tilting');
        card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
        inner.style.transform = `${fNow ? 'rotateY(180deg) ' : ''}rotateX(${((0.5 - y) * 15).toFixed(2)}deg) rotateY(${((x - 0.5) * (fNow ? -18 : 18)).toFixed(2)}deg) translateZ(10px)`;
      });
      card.addEventListener('pointerleave', () => {
        card.classList.remove('tilting');
        const fNow = flippedPods.has(pod.pod_id);
        inner.style.transform = fNow ? 'rotateY(180deg)' : '';
      });
      card.addEventListener('click', (e) => {
        if ((e.target as HTMLElement)?.closest('button')) return;
        const nextF = !flippedPods.has(pod.pod_id);
        if (nextF) flippedPods.add(pod.pod_id);
        else flippedPods.delete(pod.pod_id);
        card.classList.remove('tilting');
        card.classList.toggle('flipped', nextF);
        inner.style.transform = nextF ? 'rotateY(180deg)' : '';
      });

      grid.appendChild(card);
    });
    main.appendChild(grid);

    // Bottom "Deal a job" dock
    const dock = el('div', 'nx-deal-bar');
    dock.appendChild(el('span', 'nx-sub', 'Deal a job'));
    const cudaPod = pods.find((p) => String(p.accelerator?.kind || '').toLowerCase() === 'cuda')?.pod_id || '';
    const mpsPod = pods.find((p) => String(p.accelerator?.kind || '').toLowerCase() === 'mps')?.pod_id || '';
    for (const deal of [
      { label: 'CUDA job', color: '#E9A15B', target: 'gpu' as const, pod: cudaPod },
      { label: 'Apple GPU job', color: '#A99AF5', target: 'gpu' as const, pod: mpsPod },
      { label: 'Any GPU', color: '#7DB7EE', target: 'gpu' as const, pod: '' },
      { label: 'CPU task', color: '#8DBF6A', target: 'cpu' as const, pod: '' },
    ]) {
      const btn = el('button', 'nx-deal-btn');
      btn.type = 'button';
      const ring = el('span', 'nx-chip-ring');
      ring.style.setProperty('--chip-col', deal.color);
      btn.append(ring, el('span', '', deal.label));
      btn.onclick = () => {
        jobTarget = deal.target;
        jobPod = deal.pod;
        newJobOpen = true;
        render();
      };
      dock.appendChild(btn);
    }
    main.appendChild(dock);
  };

  /* ── MISSION WORKBENCH ── */
  const renderMission = (main: HTMLElement): void => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const runs: any[] = Array.isArray(snapshot?.runs) ? snapshot.runs : [];
    const artifacts: any[] = Array.isArray(snapshot?.artifacts) ? snapshot.artifacts : [];
    const regModels: any[] = Array.isArray(snapshot?.models) ? snapshot.models : [];

    const head = el('div', 'nx-head');
    const tw = el('div', 'nx-head-titles');
    tw.append(el('h2', 'nx-h1', 'Mission Control'), el('div', 'nx-sub', `${runs.length} runs recorded across ${pods.length} nodes`));
    const act = el('div', 'nx-actions');
    const newB = el('button', 'nx-btn primary sm', '+ New job');
    newB.type = 'button';
    newB.onclick = () => { newJobOpen = !newJobOpen; render(); };
    const rfB = el('button', 'nx-btn sm', loading ? 'Refreshing…' : '↻ Refresh');
    rfB.type = 'button';
    rfB.onclick = () => void refreshSnapshot();
    act.append(newB, rfB);
    head.append(tw, act);
    main.appendChild(head);

    if (statusBanner) main.appendChild(el('div', `nx-banner${statusBanner.ok ? ' ok' : ' err'}`, statusBanner.text));
    if (newJobOpen) main.appendChild(buildNewJobForm());

    if (!runs.length) {
      const emp = el('div', 'nx-panel', 'No runs yet. Deal a new job above to start.');
      main.appendChild(emp);
      return;
    }

    const q = missionSearch.trim().toLowerCase();
    const filtered = runs.filter((r) => {
      const st = String(r.status || '').toLowerCase();
      if (missionFilter === 'live' && !runInFlight(r)) return false;
      if (missionFilter === 'failed' && st !== 'failed') return false;
      if (missionFilter === 'tickets' && st !== 'held' && st !== 'ticket') return false;
      if (q && !`${r.spec?.name || ''} ${r.run_id} ${r.pod_id || ''} ${r.command || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const selectedRun = runs.find((r) => r.run_id === selectedRunId) || filtered[0] || runs[0];
    selectedRunId = selectedRun.run_id;
    const track = ensureRunTrack(selectedRun.run_id);

    const grid = el('div', 'nx-work-3col');

    // LEFT COLUMN: Run list
    const leftCol = el('aside', 'nx-col-card');
    const lTop = el('div', 'nx-actions');
    for (const [f, lbl] of [['all', 'All'], ['live', 'Live'], ['failed', 'Failed'], ['tickets', 'Tickets']] as const) {
      const b = el('button', `nx-btn sm${missionFilter === f ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.onclick = () => { missionFilter = f; render(); };
      lTop.appendChild(b);
    }
    const pickB = el('button', `nx-btn sm${missionPicking ? ' active' : ''}`, missionPicking ? 'Done' : 'Select');
    pickB.type = 'button';
    pickB.style.marginLeft = 'auto';
    pickB.onclick = () => { missionPicking = !missionPicking; missionPicked.clear(); missionBulkArmed = false; render(); };
    lTop.appendChild(pickB);
    leftCol.appendChild(lTop);

    const sBox = el('div', 'nx-search');
    sBox.appendChild(svgEl(ICONS.search, 12));
    const sIn = el('input');
    sIn.placeholder = 'Filter runs or pod…';
    sIn.value = missionSearch;
    sIn.oninput = () => { missionSearch = sIn.value; render(); };
    sBox.appendChild(sIn);
    leftCol.appendChild(sBox);

    const lScroll = el('div', 'nx-col-scroll');
    const groups: [string, any[]][] = [
      ['In flight', filtered.filter((r) => runInFlight(r) && !['held', 'ticket'].includes(String(r.status).toLowerCase()))],
      ['Tickets', filtered.filter((r) => ['held', 'ticket'].includes(String(r.status).toLowerCase()))],
      ['Recent', filtered.filter((r) => !runInFlight(r))],
    ];
    for (const [gTitle, items] of groups) {
      if (!items.length) continue;
      lScroll.appendChild(el('div', 'nx-caps', `${gTitle} · ${items.length}`));
      for (const r of items) {
        const isSel = !missionPicking && r.run_id === selectedRun.run_id;
        const isChk = missionPicking && missionPicked.has(r.run_id);
        const item = el('button', `nx-list-item${isSel || isChk ? ' active' : ''}`);
        item.type = 'button';
        const row1 = el('div', '');
        row1.style.cssText = 'display:flex;align-items:center;gap:7px;min-width:0';
        const dot = el('span', 'nx-dot');
        const dst = statusDotClass(String(r.status || ''));
        dot.style.background = dst === 'ok' ? 'var(--nx-green)' : dst === 'err' ? 'var(--nx-red)' : dst === 'warn' ? 'var(--nx-amber)' : 'var(--nx-brand)';
        dot.style.boxShadow = 'none';
        const nm = el('span', '', r.spec?.name || r.run_id);
        nm.style.cssText = 'font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1';
        row1.append(dot, nm, el('span', 'nx-muted nx-mono', String(r.run_id).slice(-4)));
        const row2 = el('div', '');
        row2.style.cssText = 'display:flex;justify-content:space-between;font-size:11px;color:var(--nx-dim);padding-left:14px';
        row2.append(
          el('span', '', `${r.pod_id || 'queue'}${r.sweep_id ? ` · ${String(r.sweep_id).slice(0, 6)}` : ''}`),
          el('span', '', fmtAgo(r.finished_at || r.started_at || r.queued_at)),
        );
        item.append(row1, row2);
        if (runInFlight(r) && r.progress != null) {
          const bar = el('div', 'nx-slash-bar');
          const fill = el('i');
          fill.style.width = `${Math.round(num(r.progress) * 100)}%`;
          bar.appendChild(fill);
          item.appendChild(bar);
        }
        item.onclick = () => {
          if (missionPicking) {
            if (runInFlight(r)) return;
            if (missionPicked.has(r.run_id)) missionPicked.delete(r.run_id);
            else missionPicked.add(r.run_id);
            render();
          } else {
            openRunInMission(r.run_id);
          }
        };
        lScroll.appendChild(item);
      }
    }
    leftCol.appendChild(lScroll);

    if (missionPicking) {
      const bulkBar = el('div', 'nx-actions');
      bulkBar.style.justifyContent = 'space-between';
      bulkBar.appendChild(el('span', 'nx-sub', `${missionPicked.size} selected`));
      const delBulk = el('button', `nx-btn sm danger`, missionBulkArmed ? `Delete ${missionPicked.size}?` : 'Delete');
      delBulk.type = 'button';
      delBulk.disabled = missionPicked.size === 0;
      delBulk.onclick = async () => {
        if (!missionBulkArmed) { missionBulkArmed = true; render(); return; }
        await Promise.allSettled([...missionPicked].map((id) => writeApi('deleteJob', { id })));
        missionPicking = false;
        missionPicked.clear();
        missionBulkArmed = false;
        await refreshSnapshot(true);
      };
      bulkBar.appendChild(delBulk);
      leftCol.appendChild(bulkBar);
    }

    // CENTER COLUMN: Run Canvas
    const center = el('div', 'nx-main-scroll');
    const rSt = String(selectedRun.status || '').toLowerCase();
    const rPod = pods.find((p) => p.pod_id === selectedRun.pod_id);

    const banner = el('div', 'nx-panel');
    banner.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap';
    const bInfo = el('div', '');
    bInfo.style.cssText = 'min-width:0;flex:1';
    bInfo.append(el('h3', 'nx-h1', selectedRun.spec?.name || selectedRun.run_id));
    const bMeta = el('div', 'nx-actions');
    bMeta.style.marginTop = '8px';
    bMeta.append(
      el('span', `nx-tag ${statusDotClass(rSt)}`, rSt),
      el('span', 'nx-tag', selectedRun.run_id),
      el('span', 'nx-sub', `on ${selectedRun.pod_id || 'queue'}${rPod ? ` · ${rPod.accelerator?.sku || ''}` : ''} · ${fmtRuntime(selectedRun)}`),
    );
    bInfo.appendChild(bMeta);

    const bActs = el('div', 'nx-actions');
    if (rSt === 'held' || rSt === 'ticket') {
      const appB = el('button', 'nx-btn green sm', 'Approve');
      appB.type = 'button';
      appB.onclick = async () => { await writeApi('approveTicket', { id: selectedRun.run_id }); await refreshSnapshot(true); };
      const decB = el('button', 'nx-btn danger sm', 'Decline');
      decB.type = 'button';
      decB.onclick = async () => { await writeApi('declineTicket', { id: selectedRun.run_id }); await refreshSnapshot(true); };
      bActs.append(appB, decB);
    } else if (runInFlight(selectedRun)) {
      const stB = el('button', 'nx-btn danger sm', 'Stop');
      stB.type = 'button';
      stB.onclick = async () => { await writeApi('stopJob', { id: selectedRun.run_id }); await refreshSnapshot(true); };
      bActs.append(stB);
    } else {
      if (rSt === 'completed') {
        const regB = el('button', 'nx-btn sm', 'Register model');
        regB.type = 'button';
        regB.onclick = () => {
          missionRegisterOpen = !missionRegisterOpen;
          regNewName = (selectedRun.tracked?.project || selectedRun.spec?.name || 'model').split(' · ')[0];
          render();
        };
        bActs.appendChild(regB);
      }
      const delKey = `del:${selectedRun.run_id}`;
      const delB = el('button', `nx-btn sm${missionArmedAction === delKey ? ' danger' : ''}`, missionArmedAction === delKey ? 'Confirm delete' : 'Delete');
      delB.type = 'button';
      delB.onclick = async () => {
        if (missionArmedAction !== delKey) { missionArmedAction = delKey; render(); return; }
        missionArmedAction = null;
        await writeApi('deleteJob', { id: selectedRun.run_id });
        await refreshSnapshot(true);
      };
      bActs.appendChild(delB);
    }
    banner.append(bInfo, bActs);
    center.appendChild(banner);

    // Inline Register Model sheet for completed run
    if (missionRegisterOpen) {
      const loggedArts = artifacts.flatMap((a) =>
        (a.versions || []).filter((v: any) => v.job_id === selectedRun.run_id).map((v: any) => ({ a, v })),
      );
      const rf = el('div', 'nx-inline-form');
      rf.appendChild(el('span', 'nx-row-title', `Register ${selectedRun.spec?.name || selectedRun.run_id} as model`));
      const fg = el('div', 'nx-form-grid');
      const mSel = el('select', 'nx-select');
      for (const m of regModels) {
        const o = el('option', '', `${m.name} (next v${num(m.latest_version) + 1})`);
        o.value = m.id;
        if (regTargetModelId === m.id) o.selected = true;
        mSel.appendChild(o);
      }
      const newO = el('option', '', 'New model…');
      newO.value = '__new__';
      if (regTargetModelId === '__new__' || !regModels.some((m) => m.id === regTargetModelId)) newO.selected = true;
      mSel.appendChild(newO);
      mSel.onchange = () => { regTargetModelId = mSel.value; render(); };
      const nmIn = el('input', 'nx-input');
      nmIn.placeholder = 'Model name';
      nmIn.value = regNewName;
      nmIn.oninput = () => { regNewName = nmIn.value; };
      const noteIn = el('input', 'nx-input');
      noteIn.placeholder = 'Notes';
      noteIn.value = regNotes;
      noteIn.oninput = () => { regNotes = noteIn.value; };
      fg.append(mSel, nmIn, noteIn);
      rf.appendChild(fg);
      const rActs = el('div', 'nx-actions');
      const saveB = el('button', 'nx-btn primary sm', 'Save Candidate');
      saveB.type = 'button';
      saveB.onclick = async () => {
        const pick = loggedArts[0];
        await writeApi('registerModelVersion', {
          model_id: regTargetModelId === '__new__' ? null : regTargetModelId,
          new_model_name: regNewName.trim() || 'model',
          run_id: selectedRun.run_id,
          pod_id: selectedRun.pod_id || '',
          artifact: pick ? { name: pick.a.name, version: pick.v.version, digest: pick.v.digest, type: pick.a.type, node: pick.v.node } : null,
          summary: summaryOfRun(selectedRun),
          notes: regNotes,
          tags: regTags.split(',').map((t) => t.trim()).filter(Boolean),
        });
        missionRegisterOpen = false;
        statusBanner = { ok: true, text: 'Registered model candidate in Registry.' };
        await refreshSnapshot(true);
      };
      const cancelB = el('button', 'nx-btn sm', 'Cancel');
      cancelB.type = 'button';
      cancelB.onclick = () => { missionRegisterOpen = false; render(); };
      rActs.append(saveB, cancelB);
      rf.appendChild(rActs);
      center.appendChild(rf);
    }

    // 4 KPI Boxes
    const summaryEntries = Object.entries(summaryOfRun(selectedRun))
      .filter((e): e is [string, number] => typeof e[1] === 'number' && !e[0].startsWith('system/'))
      .sort(([a], [b]) => (/loss/i.test(a) ? -1 : /loss/i.test(b) ? 1 : a.localeCompare(b)))
      .slice(0, 3);

    const kpiRow = el('div', 'nx-kpi-4');
    const mkKpi = (lbl: string, val: string, unit = '', sub = '') => {
      const bx = el('div', 'nx-kpi-box');
      bx.appendChild(el('div', 'nx-caps', lbl));
      const v = el('div', 'nx-kpi-val', val);
      if (unit) v.appendChild(el('small', '', unit));
      bx.appendChild(v);
      if (sub) {
        const s = el('div', 'nx-sub', sub);
        s.style.marginTop = '5px';
        bx.appendChild(s);
      }
      return bx;
    };
    const fallbackKpis = [
      mkKpi('Node', selectedRun.pod_id || '—', '', selectedRun.reason || ''),
      mkKpi('Runtime', fmtRuntime(selectedRun)),
      mkKpi('GPU memory', selectedRun.gpu_memory_gb ? String(selectedRun.gpu_memory_gb) : '—', selectedRun.gpu_memory_gb ? 'GB' : ''),
    ];
    summaryEntries.forEach(([k, v]) => kpiRow.appendChild(mkKpi(k, fmtValue(v))));
    for (let i = summaryEntries.length; i < 3; i++) kpiRow.appendChild(fallbackKpis[i]);
    const progFrac = selectedRun.progress != null ? num(selectedRun.progress) : rSt === 'completed' ? 1 : null;
    kpiRow.appendChild(
      mkKpi(
        'Progress',
        progFrac !== null ? (progFrac * 100).toFixed(1) : '—',
        progFrac !== null ? '%' : '',
        selectedRun.finished_at ? `finished ${fmtAgo(selectedRun.finished_at)}` : rSt,
      ),
    );
    center.appendChild(kpiRow);

    // Metric charts (from /v1/jobs/{id}/track or DUET_METRIC)
    const rawSeries: Record<string, { step: number[]; value: number[] }> = {};
    if (track?.series && typeof track.series === 'object') {
      for (const [k, s] of Object.entries<any>(track.series)) {
        if (Array.isArray(s?.step) && Array.isArray(s?.value) && s.step.length) {
          rawSeries[k] = { step: s.step.map(Number), value: s.value.map(Number) };
        }
      }
    }
    if (!Object.keys(rawSeries).length && selectedRun.metric?.values?.length) {
      rawSeries[selectedRun.metric.name || 'metric'] = {
        step: selectedRun.metric.values.map((_: unknown, i: number) => i),
        value: selectedRun.metric.values.map(Number),
      };
    }

    const seriesNames = Object.keys(rawSeries).sort();
    if (seriesNames.length) {
      const byGroup = new Map<string, string[]>();
      for (const n of seriesNames) {
        const g = groupOfMetric(n);
        byGroup.set(g, [...(byGroup.get(g) || []), n]);
      }
      const lineColor = podAccent(rPod).ink;
      for (const [grp, names] of [...byGroup.entries()].sort(([a], [b]) => (a === 'System' ? 1 : b === 'System' ? -1 : a.localeCompare(b)))) {
        center.appendChild(el('div', 'nx-caps', `${grp} · ${names.length}`));
        const cg = el('div', 'nx-charts-grid');
        for (const mName of names) {
          const card = el('div', 'nx-chart-card');
          card.appendChild(el('div', 'nx-row-title', mName));
          card.appendChild(
            buildMetricChartSvg(
              [{ label: mName, color: lineColor, step: rawSeries[mName].step, value: rawSeries[mName].value }],
              { seconds: isSystemMetric(mName), height: 155 },
            ),
          );
          cg.appendChild(card);
        }
        center.appendChild(cg);
      }
    }

    // Logs & Run Events split
    const botGrid = el('div', 'nx-charts-grid');
    const logCard = el('div', 'nx-panel');
    logCard.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    const lHead = el('div', 'nx-head');
    lHead.appendChild(el('span', 'nx-row-title', 'Run Logs'));
    const curLog = selectedJobLog;
    const loadLogB = el('button', 'nx-btn sm', curLog && curLog.id === selectedRun.run_id ? '↻ Refresh logs' : 'Load logs');
    loadLogB.type = 'button';
    loadLogB.onclick = async () => {
      selectedJobLog = { id: selectedRun.run_id, text: 'Fetching logs…', loading: true };
      render();
      try {
        const res = await readApi('jobLogs', { id: selectedRun.run_id });
        selectedJobLog = { id: selectedRun.run_id, text: typeof res === 'string' ? res : res?.output || '(no log output)' };
      } catch (err) {
        selectedJobLog = { id: selectedRun.run_id, text: err instanceof Error ? err.message : String(err) };
      }
      render();
    };
    lHead.appendChild(loadLogB);
    logCard.appendChild(lHead);
    const logBody = curLog && curLog.id === selectedRun.run_id ? curLog.text : 'Click Load logs to stream output from the coordinator.';
    logCard.appendChild(el('pre', 'nx-pre', logBody));

    const evCard = el('div', 'nx-panel');
    evCard.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    evCard.appendChild(el('div', 'nx-row-title', 'Run Events'));
    const runEvs = consoleTracker.events
      .filter((e) => e.message.includes(selectedRun.run_id) || e.message.includes(selectedRun.spec?.name || '') || e.message.includes(selectedRun.run_id.slice(-8)))
      .slice(-20)
      .reverse();
    if (!runEvs.length) {
      evCard.appendChild(el('div', 'nx-sub', 'No delta events recorded for this run since Nexus opened.'));
    } else {
      const evPre = el('div', 'nx-list');
      for (const ev of runEvs) {
        const row = el('div', 'nx-sunk');
        row.style.cssText = 'padding:6px 9px;font-size:11px;font-family:var(--nx-mono);display:flex;gap:8px';
        row.append(el('span', 'nx-muted', fmtConsoleTs(ev.ts)), el('span', '', ev.message));
        evPre.appendChild(row);
      }
      evCard.appendChild(evPre);
    }
    botGrid.append(logCard, evCard);
    center.appendChild(botGrid);

    // RIGHT COLUMN: Configuration Inspector
    const insp = el('aside', 'nx-col-card');
    const iHead = el('div', 'nx-head');
    iHead.append(el('span', 'nx-row-title', 'Configuration'), el('span', 'nx-muted nx-mono', selectedRun.project_name || ''));
    insp.appendChild(iHead);

    const iScroll = el('div', 'nx-col-scroll');
    const addSection = (key: string, title: string, summaryText: string, rows: Array<[string, string]>) => {
      const isO = inspectorOpen.has(key);
      const wrap = el('div', 'nx-sunk');
      wrap.style.padding = '4px 8px';
      const btn = el('button', 'nx-btn sm');
      btn.type = 'button';
      btn.style.cssText = 'width:100%;justify-content:space-between;background:transparent';
      btn.append(el('span', '', `${isO ? '▾' : '▸'} ${title}`), el('span', 'nx-muted nx-mono', summaryText));
      btn.onclick = () => {
        if (isO) inspectorOpen.delete(key);
        else inspectorOpen.add(key);
        render();
      };
      wrap.appendChild(btn);
      if (isO) {
        const dl = el('dl', '');
        dl.style.cssText = 'margin:4px 4px 6px;display:grid;gap:2px';
        if (!rows.length) dl.appendChild(el('div', 'nx-sub', '—'));
        for (const [k, v] of rows) {
          const r = el('div', 'nx-dl-row');
          r.title = `${k}: ${v}`;
          r.append(el('dt', '', k), el('dd', '', v));
          dl.appendChild(r);
        }
        wrap.appendChild(dl);
      }
      iScroll.appendChild(wrap);
    };

    const cfgEntries = Object.entries(configOfRun(selectedRun)).map<[string, string]>(([k, v]) => [
      k,
      typeof v === 'number' ? fmtValue(v) : typeof v === 'object' ? JSON.stringify(v) : String(v),
    ]);
    const sumEntries = Object.entries(summaryOfRun(selectedRun)).map<[string, string]>(([k, v]) => [
      k,
      typeof v === 'number' ? fmtValue(v) : String(v),
    ]);
    addSection('config', 'Config', `${cfgEntries.length} values`, cfgEntries);
    addSection('summary', 'Summary', `${sumEntries.length} values`, sumEntries);
    addSection('resources', 'Resources', `${selectedRun.pod_id || 'auto'}`, [
      ['Node', String(selectedRun.pod_id || 'queue')],
      ['Accelerator', String(selectedRun.accelerator || 'any')],
      ['GPU mem', selectedRun.gpu_memory_gb ? `${selectedRun.gpu_memory_gb} GB` : '—'],
      ['CPUs', String(selectedRun.cpus || '—')],
      ['Project', String(selectedRun.project_name || '—')],
    ]);

    if (selectedRun.command) {
      iScroll.appendChild(el('div', 'nx-caps', 'Command'));
      const cmdPre = el('pre', 'nx-pre', String(selectedRun.command));
      cmdPre.style.maxHeight = '130px';
      iScroll.appendChild(cmdPre);
    }
    insp.appendChild(iScroll);

    const iFoot = el('div', 'nx-actions');
    const cmpB = el('button', 'nx-btn sm', 'Compare');
    cmpB.type = 'button';
    cmpB.style.flex = '1';
    cmpB.style.justifyContent = 'center';
    cmpB.onclick = () => {
      if (!compareIds.includes(selectedRun.run_id) && compareIds.length < 10) {
        compareIds = [...compareIds, selectedRun.run_id];
      }
      activeTab = 'compare';
      render();
    };
    const cpB = el('button', 'nx-btn primary sm', infCopied === 'mcmd' ? 'Copied' : 'Copy cmd');
    cpB.type = 'button';
    cpB.style.flex = '1';
    cpB.style.justifyContent = 'center';
    cpB.disabled = !selectedRun.command;
    cpB.onclick = () => copyText('mcmd', String(selectedRun.command || ''));
    iFoot.append(cmpB, cpB);
    insp.appendChild(iFoot);

    grid.append(leftCol, center, insp);
    main.appendChild(grid);
  };

  /* ── SWEEPS VIEW ── */
  const renderSweeps = (main: HTMLElement): void => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const runs: any[] = Array.isArray(snapshot?.runs) ? snapshot.runs : [];

    // Group runs by sweep_id
    const bySweep = new Map<string, any[]>();
    for (const r of runs) {
      if (r.sweep_id) bySweep.set(r.sweep_id, [...(bySweep.get(r.sweep_id) || []), r]);
    }
    const sweeps = [...bySweep.entries()]
      .map(([id, trials]) => {
        trials.sort((a, b) => num(a.queued_at || a.started_at) - num(b.queued_at || b.started_at));
        const params = [...new Set(trials.flatMap((t) => Object.keys(t.trial || {})))];
        return {
          id,
          name: String(trials[0]?.spec?.name || id).split(' · ')[0],
          trials,
          params,
          done: trials.filter((t) => t.status === 'completed').length,
          failed: trials.filter((t) => t.status === 'failed').length,
          running: trials.filter((t) => t.status === 'running' || t.status === 'starting').length,
          queued: trials.filter((t) => t.status === 'queued' || t.status === 'held').length,
          startedMs: Math.min(...trials.map((t) => num(t.queued_at || t.started_at))),
        };
      })
      .sort((a, b) => b.startedMs - a.startedMs);

    const head = el('div', 'nx-head');
    const tw = el('div', 'nx-head-titles');
    tw.append(el('h2', 'nx-h1', 'Sweeps'), el('div', 'nx-sub', `${sweeps.length} parameter sweeps across the cluster`));
    const act = el('div', 'nx-actions');
    const nsB = el('button', 'nx-btn primary sm', '+ New sweep');
    nsB.type = 'button';
    nsB.onclick = () => { newSweepOpen = !newSweepOpen; render(); };
    act.appendChild(nsB);
    head.append(tw, act);
    main.appendChild(head);

    if (statusBanner) main.appendChild(el('div', `nx-banner${statusBanner.ok ? ' ok' : ' err'}`, statusBanner.text));

    if (newSweepOpen) {
      const form = el('div', 'nx-inline-form');
      form.appendChild(el('span', 'nx-row-title', 'Launch hyperparameter sweep'));
      const fg = el('div', 'nx-form-grid');
      const nIn = el('input', 'nx-input');
      nIn.placeholder = 'Sweep name';
      nIn.value = swName;
      nIn.oninput = () => { swName = nIn.value; };
      const cIn = el('input', 'nx-input');
      cIn.placeholder = 'Base command (e.g. python train.py)';
      cIn.value = swCmd;
      cIn.oninput = () => { swCmd = cIn.value; };
      const aSel = el('select', 'nx-select');
      for (const [k, l] of [['any', 'Any GPU'], ['cuda', 'CUDA'], ['appleGPU', 'Apple GPU'], ['cpu', 'CPU']] as const) {
        const o = el('option', '', l);
        o.value = k;
        if (swAccel === k) o.selected = true;
        aSel.appendChild(o);
      }
      aSel.onchange = () => { swAccel = aSel.value as any; };
      const pSel = el('select', 'nx-select');
      const anyO = el('option', '', 'Auto-place'); anyO.value = ''; pSel.appendChild(anyO);
      for (const p of pods) {
        const o = el('option', '', p.pod_id); o.value = p.pod_id;
        if (swNode === p.pod_id) o.selected = true;
        pSel.appendChild(o);
      }
      pSel.onchange = () => { swNode = pSel.value; };
      fg.append(nIn, cIn, aSel, pSel);
      const pArea = el('textarea', 'nx-textarea');
      pArea.placeholder = 'One parameter per line: lr = 1e-4, 3e-4, 1e-3';
      pArea.value = swParamsText;
      pArea.oninput = () => { swParamsText = pArea.value; };
      form.append(fg, pArea);

      const sActs = el('div', 'nx-actions');
      const go = el('button', 'nx-btn primary sm', 'Launch Sweep');
      go.type = 'button';
      go.onclick = async () => {
        const parsed = swParamsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const [name, rest] = line.split('=');
            return {
              name: (name || '').trim(),
              values: (rest || '').split(',').map((v) => v.trim()).filter(Boolean),
            };
          })
          .filter((p) => p.name && p.values.length);
        try {
          await writeApi('submitSweep', {
            name: swName.trim() || 'sweep',
            command: swCmd.trim(),
            accelerator: swAccel,
            gpu_memory_gb: Number(swGpuMem) || 4,
            node: swNode || undefined,
            sweep: { parameters: parsed, max_concurrent: 1 },
          });
          newSweepOpen = false;
          statusBanner = { ok: true, text: 'Sweep submitted to Nexus coordinator.' };
          await refreshSnapshot(true);
        } catch (err) {
          statusBanner = { ok: false, text: err instanceof Error ? err.message : String(err) };
          render();
        }
      };
      const cancelB = el('button', 'nx-btn sm', 'Cancel');
      cancelB.type = 'button';
      cancelB.onclick = () => { newSweepOpen = false; render(); };
      sActs.append(go, cancelB);
      form.appendChild(sActs);
      main.appendChild(form);
    }

    if (!sweeps.length) {
      const emp = el('div', 'nx-panel');
      emp.style.cssText = 'text-align:center;padding:38px 20px';
      emp.append(
        el('div', 'nx-row-title', 'No sweeps yet'),
        el('div', 'nx-sub', 'Launch a sweep above to run trials across parameter combinations (each trial passes --param value).'),
      );
      main.appendChild(emp);
      return;
    }

    const activeSweep = sweeps.find((x) => x.id === selectedSweepId) || sweeps[0];
    selectedSweepId = activeSweep.id;

    // Gather metrics across trials
    const metricNames = new Set<string>();
    for (const t of activeSweep.trials) {
      for (const [k, v] of Object.entries(summaryOfRun(t))) {
        if (typeof v === 'number' && !k.startsWith('system/')) metricNames.add(k);
      }
      if (t.metric?.name) metricNames.add(t.metric.name);
    }
    const sortedMetrics = [...metricNames].sort((a, b) => Number(!/loss/i.test(a)) - Number(!/loss/i.test(b)) || a.localeCompare(b));
    const metric = sweepMetric && sortedMetrics.includes(sweepMetric) ? sweepMetric : sortedMetrics[0] || '';
    const lowerBetter = !metric || /loss|err|perplex|mse|mae|time/i.test(metric);

    const valOf = (t: any): number | null => {
      if (!metric) return null;
      const sv = summaryOfRun(t)[metric];
      if (typeof sv === 'number') return sv;
      if (t.metric?.name === metric && Array.isArray(t.metric.values) && t.metric.values.length) {
        return Number(t.metric.values[t.metric.values.length - 1]);
      }
      return null;
    };

    const scored = activeSweep.trials.filter((t) => t.status !== 'failed' && valOf(t) !== null);
    const best = scored.reduce<any | null>((b, t) => {
      if (!b) return t;
      const v = valOf(t)!;
      const bv = valOf(b)!;
      return (lowerBetter ? v < bv : v > bv) ? t : b;
    }, null);

    // Preload track curves for top trials
    for (const t of activeSweep.trials.slice(0, 20)) ensureRunTrack(t.run_id);

    const grid = el('div', 'nx-work-2col');

    // Left: Sweep List
    const left = el('aside', 'nx-col-card');
    const lScroll = el('div', 'nx-col-scroll');
    for (const sw of sweeps) {
      const item = el('button', `nx-list-item${sw.id === activeSweep.id ? ' active' : ''}`);
      item.type = 'button';
      const top = el('div', '');
      top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px';
      top.append(el('span', 'nx-row-title', sw.name), el('span', 'nx-muted', fmtAgo(sw.startedMs)));
      const sub = el('div', 'nx-sub', `${sw.done}/${sw.trials.length} done${sw.failed ? ` · ${sw.failed} failed` : ''}`);
      const bar = el('div', 'nx-slash-bar');
      const bi = el('i');
      bi.style.width = `${(sw.done / Math.max(1, sw.trials.length)) * 100}%`;
      bar.appendChild(bi);
      item.append(top, sub, bar);
      item.onclick = () => { selectedSweepId = sw.id; sweepArmed = null; render(); };
      lScroll.appendChild(item);
    }
    left.appendChild(lScroll);

    // Right: Sweep Details
    const right = el('div', 'nx-main-scroll');
    const sumPanel = el('div', 'nx-panel');
    sumPanel.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap';
    const spLeft = el('div', '');
    spLeft.append(
      el('h3', 'nx-h1', activeSweep.name),
      el('div', 'nx-sub', `${activeSweep.trials.length} trials · ${activeSweep.params.join(' × ') || 'params'} · ${activeSweep.done} done`),
    );
    const sBar = el('div', 'nx-slash-bar');
    sBar.style.cssText = 'margin-top:8px;max-width:340px';
    const sBi = el('i');
    sBi.style.width = `${(activeSweep.done / Math.max(1, activeSweep.trials.length)) * 100}%`;
    sBar.appendChild(sBi);
    spLeft.appendChild(sBar);

    const spActs = el('div', 'nx-actions');
    const cmpBtn = el('button', 'nx-btn sm', 'Compare trials');
    cmpBtn.type = 'button';
    cmpBtn.onclick = () => {
      compareIds = activeSweep.trials.slice(0, 10).map((t) => t.run_id);
      activeTab = 'compare';
      render();
    };
    spActs.appendChild(cmpBtn);

    const liveN = activeSweep.running + activeSweep.queued;
    if (liveN > 0) {
      const stopB = el('button', 'nx-btn danger sm', sweepArmed === 'stop' ? `Stop ${liveN}?` : 'Stop the rest');
      stopB.type = 'button';
      stopB.onclick = async () => {
        if (sweepArmed !== 'stop') { sweepArmed = 'stop'; render(); return; }
        sweepArmed = null;
        await Promise.allSettled(activeSweep.trials.filter(runInFlight).map((t) => writeApi('stopJob', { id: t.run_id })));
        await refreshSnapshot(true);
      };
      spActs.appendChild(stopB);
    } else {
      const delB = el('button', `nx-btn sm${sweepArmed === 'delete' ? ' danger' : ''}`, sweepArmed === 'delete' ? `Delete ${activeSweep.trials.length}?` : 'Delete sweep');
      delB.type = 'button';
      delB.onclick = async () => {
        if (sweepArmed !== 'delete') { sweepArmed = 'delete'; render(); return; }
        sweepArmed = null;
        await Promise.allSettled(activeSweep.trials.map((t) => writeApi('deleteJob', { id: t.run_id })));
        await refreshSnapshot(true);
      };
      spActs.appendChild(delB);
    }
    sumPanel.append(spLeft, spActs);
    right.appendChild(sumPanel);

    if (best) {
      const bestCard = el('div', 'nx-panel');
      bestCard.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;background:rgba(143,216,181,.06)';
      const bl = el('div', '');
      bl.append(
        el('div', 'nx-caps', `Best trial · ${lowerBetter ? 'lowest' : 'highest'} ${metric}`),
        el('div', 'nx-row-title nx-mono', Object.entries(best.trial || {}).map(([k, v]) => `${k}=${v}`).join('  ') || best.spec?.name || best.run_id),
      );
      const br = el('div', '');
      br.style.textAlign = 'right';
      br.appendChild(el('div', 'nx-kpi-val', fmtValue(valOf(best)!)));
      const openBest = el('button', 'nx-btn sm', 'Open run');
      openBest.type = 'button';
      openBest.onclick = () => openRunInMission(best.run_id);
      br.appendChild(openBest);
      bestCard.append(bl, br);
      right.appendChild(bestCard);
    }

    if (sortedMetrics.length > 0) {
      const mRow = el('div', 'nx-actions');
      mRow.appendChild(el('span', 'nx-sub', 'Judge trials by'));
      const mSel = el('select', 'nx-select');
      mSel.style.width = 'auto';
      for (const m of sortedMetrics) {
        const o = el('option', '', m); o.value = m;
        if (m === metric) o.selected = true;
        mSel.appendChild(o);
      }
      mSel.onchange = () => { sweepMetric = mSel.value; render(); };
      mRow.append(mSel, el('span', 'nx-muted', lowerBetter ? '(lower is better)' : '(higher is better)'));
      right.appendChild(mRow);
    }

    const tWrap = el('div', 'nx-table-wrap');
    const tbl = el('table', 'nx-table');
    const thead = el('thead');
    const thr = el('tr');
    thr.append(el('th', '', 'Trial'));
    for (const p of activeSweep.params) thr.appendChild(el('th', 'nx-mono', p));
    thr.append(el('th', '', metric || 'Metric'), el('th', '', 'Curve'), el('th', '', 'Node'), el('th', '', 'Time'));
    thead.appendChild(thr);
    tbl.appendChild(thead);

    const tbody = el('tbody');
    activeSweep.trials.forEach((t, i) => {
      const isBest = best?.run_id === t.run_id;
      const tr = el('tr', `clickable${isBest ? ' selected' : ''}`);
      tr.onclick = () => openRunInMission(t.run_id);
      const st = String(t.status || '').toLowerCase();
      const firstCell = el('td', '', `#${i + 1} · ${st}`);
      tr.appendChild(firstCell);
      for (const p of activeSweep.params) {
        tr.appendChild(el('td', 'nx-mono', String(t.trial?.[p] ?? '—')));
      }
      const v = valOf(t);
      const mvTd = el('td', 'nx-mono', v === null ? '—' : fmtValue(v));
      if (isBest) mvTd.style.color = 'var(--nx-green)';
      tr.appendChild(mvTd);

      const trk = trackCache.get(t.run_id)?.data;
      const curveVals: number[] =
        (metric && trk?.series?.[metric]?.value) ||
        (t.metric?.name === metric && Array.isArray(t.metric?.values) ? t.metric.values : []) ||
        [];
      const curveTd = el('td');
      const pAcc = podAccent(pods.find((p) => p.pod_id === t.pod_id));
      curveTd.appendChild(buildSparkline(curveVals.map(Number), isBest ? '#8fd8b5' : pAcc.ink));
      tr.appendChild(curveTd);

      const nodeTd = el('td', '', t.pod_id || 'waiting');
      if (t.pod_id && t.pod_id !== 'queue') nodeTd.style.color = pAcc.ink;
      tr.appendChild(nodeTd);
      tr.appendChild(el('td', 'nx-muted', st === 'queued' ? '—' : fmtRuntime(t)));
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    tWrap.appendChild(tbl);
    right.appendChild(tWrap);

    grid.append(left, right);
    main.appendChild(grid);
  };

  /* ── COMPARE VIEW ── */
  const renderCompare = (main: HTMLElement): void => {
    const runs: any[] = Array.isArray(snapshot?.runs) ? snapshot.runs : [];
    const jobs = runs.filter((r) => (r.kind || 'job') === 'job');

    const head = el('div', 'nx-head');
    const tw = el('div', 'nx-head-titles');
    tw.append(el('h2', 'nx-h1', 'Compare Runs'), el('div', 'nx-sub', 'Overlay tracked curves, config diffs & summary metrics side by side'));
    head.appendChild(tw);
    main.appendChild(head);

    const grid = el('div', 'nx-work-2col');

    // Left Picker
    const left = el('aside', 'nx-col-card');
    const lHead = el('div', 'nx-head');
    lHead.append(el('span', 'nx-row-title', `Runs (${compareIds.length}/10)`));
    if (compareIds.length > 0) {
      const clr = el('button', 'nx-btn sm', 'Clear');
      clr.type = 'button';
      clr.onclick = () => { compareIds = []; render(); };
      lHead.appendChild(clr);
    }
    left.appendChild(lHead);

    const sBox = el('div', 'nx-search');
    sBox.appendChild(svgEl(ICONS.search, 12));
    const sIn = el('input');
    sIn.placeholder = 'Search run, node, sweep…';
    sIn.value = compareQuery;
    sIn.oninput = () => { compareQuery = sIn.value; render(); };
    sBox.appendChild(sIn);
    left.appendChild(sBox);

    const q = compareQuery.trim().toLowerCase();
    const listRuns = jobs.filter((r) => !q || `${r.spec?.name || ''} ${r.run_id} ${r.pod_id || ''} ${r.sweep_id || ''}`.toLowerCase().includes(q));
    const lScroll = el('div', 'nx-col-scroll');
    for (const r of listRuns) {
      const onIdx = compareIds.indexOf(r.run_id);
      const isOn = onIdx !== -1;
      const item = el('button', `nx-list-item${isOn ? ' active' : ''}`);
      item.type = 'button';
      item.disabled = !isOn && compareIds.length >= 10;
      const top = el('div', '');
      top.style.cssText = 'display:flex;align-items:center;gap:8px';
      const sw = el('span', '');
      sw.style.cssText = isOn
        ? `width:10px;height:10px;border-radius:3px;flex:none;background:${COMPARE_COLORS[onIdx % COMPARE_COLORS.length]}`
        : 'width:10px;height:10px;border-radius:3px;flex:none;box-shadow:inset 0 0 0 1.5px var(--nx-muted)';
      const nm = el('span', '', r.spec?.name || r.run_id);
      nm.style.cssText = 'font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1';
      top.append(sw, nm);
      const sub = el('div', 'nx-sub', `${r.pod_id || 'queue'} · ${fmtAgo(r.finished_at || r.started_at || r.queued_at)}`);
      sub.style.paddingLeft = '18px';
      item.append(top, sub);
      item.onclick = () => {
        if (isOn) compareIds = compareIds.filter((x) => x !== r.run_id);
        else if (compareIds.length < 10) compareIds = [...compareIds, r.run_id];
        render();
      };
      lScroll.appendChild(item);
    }
    left.appendChild(lScroll);

    // Right Canvas
    const right = el('div', 'nx-main-scroll');
    const selected = compareIds.map((id) => jobs.find((r) => r.run_id === id)).filter(Boolean);

    if (selected.length < 2) {
      const emp = el('div', 'nx-panel');
      emp.style.cssText = 'text-align:center;padding:42px 20px';
      emp.append(
        el('div', 'nx-row-title', 'Pick two or more runs on the left'),
        el('div', 'nx-sub', 'Their tracked curves overlay here, followed by config diffs and a summary comparison table.'),
      );
      right.appendChild(emp);
      grid.append(left, right);
      main.appendChild(grid);
      return;
    }

    // Fetch track series for each selected run
    const trackMap = new Map<string, any>();
    for (const r of selected) {
      const t = ensureRunTrack(r.run_id);
      if (t) trackMap.set(r.run_id, t);
    }

    const bar = el('div', 'nx-panel');
    bar.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap';
    selected.forEach((r, idx) => {
      const col = COMPARE_COLORS[idx % COMPARE_COLORS.length];
      const chip = el('span', 'nx-tag');
      const dot = el('span', '');
      dot.style.cssText = `width:7px;height:7px;border-radius:50%;background:${col}`;
      const rm = el('button', 'nx-btn sm', '×');
      rm.type = 'button';
      rm.style.cssText = 'padding:0 4px;background:transparent';
      rm.onclick = () => { compareIds = compareIds.filter((x) => x !== r.run_id); render(); };
      chip.append(dot, el('span', '', r.spec?.name || r.run_id), rm);
      bar.appendChild(chip);
    });

    const controls = el('div', 'nx-actions');
    controls.style.marginLeft = 'auto';
    const smLbl = el('span', 'nx-sub', `Smooth ${compareSmoothing.toFixed(2)}`);
    const smRange = el('input');
    smRange.type = 'range';
    smRange.min = '0';
    smRange.max = '0.95';
    smRange.step = '0.05';
    smRange.value = String(compareSmoothing);
    smRange.style.width = '86px';
    smRange.oninput = () => { compareSmoothing = Number(smRange.value); render(); };

    const mqIn = el('input', 'nx-input');
    mqIn.placeholder = 'Filter metrics…';
    mqIn.value = compareMetricQuery;
    mqIn.style.width = '140px';
    mqIn.oninput = () => { compareMetricQuery = mqIn.value; render(); };
    controls.append(smLbl, smRange, mqIn);
    bar.appendChild(controls);
    right.appendChild(bar);

    const seriesOf = (r: any): Record<string, { step: number[]; value: number[] }> => {
      const t = trackMap.get(r.run_id);
      if (t?.series && Object.keys(t.series).length) return t.series;
      if (r.metric?.values?.length) {
        return { [r.metric.name || 'metric']: { step: r.metric.values.map((_: unknown, i: number) => i), value: r.metric.values.map(Number) } };
      }
      return {};
    };

    const allMetricNames = new Set<string>();
    const mq = compareMetricQuery.trim().toLowerCase();
    for (const r of selected) {
      for (const mName of Object.keys(seriesOf(r))) {
        if (!mq || mName.toLowerCase().includes(mq)) allMetricNames.add(mName);
      }
    }
    const metricGroups = new Map<string, string[]>();
    for (const mName of [...allMetricNames].sort()) {
      const g = groupOfMetric(mName);
      metricGroups.set(g, [...(metricGroups.get(g) || []), mName]);
    }
    for (const [grp, names] of [...metricGroups.entries()].sort(([a], [b]) => (a === 'System' ? 1 : b === 'System' ? -1 : a.localeCompare(b)))) {
      right.appendChild(el('div', 'nx-caps', `${grp} · ${names.length}`));
      const cg = el('div', 'nx-charts-grid');
      for (const mName of names) {
        const lines = selected.flatMap((r, idx) => {
          const s = seriesOf(r)[mName];
          return s?.step?.length
            ? [{ label: r.spec?.name || r.run_id, color: COMPARE_COLORS[idx % COMPARE_COLORS.length], step: s.step.map(Number), value: s.value.map(Number) }]
            : [];
        });
        const card = el('div', 'nx-chart-card');
        card.appendChild(el('div', 'nx-row-title', mName));
        card.appendChild(buildMetricChartSvg(lines, { smoothing: isSystemMetric(mName) ? 0 : compareSmoothing, seconds: isSystemMetric(mName), height: 182 }));
        cg.appendChild(card);
      }
      right.appendChild(cg);
    }

    // Config Diff Table
    const showCell = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'number' ? fmtValue(v) : typeof v === 'object' ? JSON.stringify(v) : String(v));
    const cfgKeys = [...new Set(selected.flatMap((r) => Object.keys(configOfRun(r))))].sort();
    const differs = (k: string) => new Set(selected.map((r) => showCell(configOfRun(r)[k]))).size > 1;
    const visCfg = compareOnlyDiff ? cfgKeys.filter(differs) : cfgKeys;

    const cfgCard = el('div', 'nx-table-wrap');
    const cfgHead = el('div', 'nx-head');
    cfgHead.style.padding = '12px 14px 6px';
    cfgHead.append(el('span', 'nx-row-title', 'Config Diff'), el('span', 'nx-sub', `${cfgKeys.filter(differs).length} of ${cfgKeys.length} differ`));
    const diffBtn = el('button', `nx-btn sm${compareOnlyDiff ? ' active' : ''}`, compareOnlyDiff ? 'Only differing ✓' : 'Show all keys');
    diffBtn.type = 'button';
    diffBtn.onclick = () => { compareOnlyDiff = !compareOnlyDiff; render(); };
    cfgHead.appendChild(diffBtn);
    cfgCard.appendChild(cfgHead);

    const cfgTbl = el('table', 'nx-table');
    const ch = el('thead');
    const chr = el('tr');
    chr.appendChild(el('th', '', 'Parameter'));
    selected.forEach((r, idx) => {
      const th = el('th');
      th.style.color = COMPARE_COLORS[idx % COMPARE_COLORS.length];
      th.textContent = r.spec?.name || r.run_id;
      chr.appendChild(th);
    });
    ch.appendChild(chr);
    cfgTbl.appendChild(ch);
    const cb = el('tbody');
    for (const k of visCfg) {
      const tr = el('tr', differs(k) ? 'selected' : '');
      tr.appendChild(el('td', 'nx-mono nx-muted', k));
      for (const r of selected) tr.appendChild(el('td', 'nx-mono', showCell(configOfRun(r)[k])));
      cb.appendChild(tr);
    }
    const rNode = el('tr');
    rNode.appendChild(el('td', 'nx-mono nx-muted', 'node'));
    for (const r of selected) rNode.appendChild(el('td', 'nx-mono', String(r.pod_id || '—')));
    cb.appendChild(rNode);
    const rTime = el('tr');
    rTime.appendChild(el('td', 'nx-mono nx-muted', 'runtime'));
    for (const r of selected) rTime.appendChild(el('td', 'nx-mono', fmtRuntime(r)));
    cb.appendChild(rTime);
    cfgTbl.appendChild(cb);
    cfgCard.appendChild(cfgTbl);
    right.appendChild(cfgCard);

    // Summary Table
    const sumKeys = [...new Set(selected.flatMap((r) => Object.keys(summaryOfRun(r))))].filter((k) => !isSystemMetric(k)).sort();
    if (sumKeys.length) {
      const sCard = el('div', 'nx-table-wrap');
      const sH = el('div', 'nx-row-title', 'Summary');
      sH.style.padding = '12px 14px 6px';
      sCard.appendChild(sH);
      const sTbl = el('table', 'nx-table');
      const sh = el('thead');
      const shr = el('tr');
      shr.appendChild(el('th', '', 'Metric'));
      selected.forEach((r, idx) => {
        const th = el('th');
        th.style.color = COMPARE_COLORS[idx % COMPARE_COLORS.length];
        th.textContent = r.spec?.name || r.run_id;
        shr.appendChild(th);
      });
      sh.appendChild(shr);
      sTbl.appendChild(sh);
      const sb = el('tbody');
      for (const k of sumKeys) {
        const vals = selected.map((r) => summaryOfRun(r)[k]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
        const bestV = vals.length >= 2 ? (/loss|err|perplex|mse|mae/i.test(k) ? Math.min(...vals) : Math.max(...vals)) : null;
        const tr = el('tr');
        tr.appendChild(el('td', 'nx-mono nx-muted', k));
        for (const r of selected) {
          const val = summaryOfRun(r)[k];
          const td = el('td', 'nx-mono', showCell(val));
          if (bestV !== null && val === bestV) td.style.color = 'var(--nx-green)';
          tr.appendChild(td);
        }
        sb.appendChild(tr);
      }
      sTbl.appendChild(sb);
      sCard.appendChild(sTbl);
      right.appendChild(sCard);
    }

    grid.append(left, right);
    main.appendChild(grid);
  };

  /* ── MODELS & ARTIFACTS VIEW (Exact Parity with Screenshot 1) ── */
  const renderModels = (main: HTMLElement): void => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const runs: any[] = Array.isArray(snapshot?.runs) ? snapshot.runs : [];
    const artifacts: any[] = Array.isArray(snapshot?.artifacts) ? snapshot.artifacts : [];
    const models: any[] = Array.isArray(snapshot?.models) ? snapshot.models : [];
    const versions: any[] = Array.isArray(snapshot?.model_versions) ? snapshot.model_versions : [];

    const head = el('div', 'nx-head');
    const tw = el('div', 'nx-head-titles');
    tw.append(el('h2', 'nx-h1', 'Models & Artifacts'), el('div', 'nx-sub', `${models.length} registry models · ${artifacts.length} logged artifacts`));
    head.appendChild(tw);
    main.appendChild(head);

    if (statusBanner) main.appendChild(el('div', `nx-banner${statusBanner.ok ? ' ok' : ' err'}`, statusBanner.text));

    const q = modelsSearch.trim().toLowerCase();
    const shownModels = models.filter((m) => !q || String(m.name || '').toLowerCase().includes(q));
    const shownArtifacts = artifacts.filter((a) => !q || String(a.name || '').toLowerCase().includes(q) || String(a.type || '').toLowerCase().includes(q));

    // Resolve selection
    let current = modelsPick;
    if (current && current.kind === 'model') {
      const mid = current.id;
      if (!models.some((m) => m.id === mid)) current = null;
    }
    if (current && current.kind === 'artifact') {
      const aname = current.name;
      if (!artifacts.some((a) => a.name === aname)) current = null;
    }
    if (!current) {
      if (models[0]) current = { kind: 'model', id: models[0].id };
      else if (artifacts[0]) current = { kind: 'artifact', name: artifacts[0].name };
    }
    modelsPick = current;

    const grid = el('div', 'nx-work-2col');

    // Left sidebar list
    const left = el('aside', 'nx-col-card');
    left.appendChild(el('div', 'nx-row-title', 'Models'));
    const sBox = el('div', 'nx-search');
    sBox.appendChild(svgEl(ICONS.search, 12));
    const sIn = el('input');
    sIn.placeholder = 'Name or type';
    sIn.value = modelsSearch;
    sIn.oninput = () => { modelsSearch = sIn.value; render(); };
    sBox.appendChild(sIn);
    left.appendChild(sBox);

    const lScroll = el('div', 'nx-col-scroll');
    lScroll.appendChild(el('div', 'nx-caps', `Registry · ${shownModels.length}`));
    if (!shownModels.length) {
      const hint = el('div', 'nx-sub', 'Register an artifact to start a model.');
      hint.style.padding = '4px 8px 8px';
      lScroll.appendChild(hint);
    } else {
      for (const m of shownModels) {
        const on = current?.kind === 'model' && current.id === m.id;
        const item = el('button', `nx-list-item${on ? ' active' : ''}`);
        item.type = 'button';
        item.append(
          el('div', 'nx-row-title', m.name),
          el('div', 'nx-sub', `${m.version_count || 0} version${m.version_count === 1 ? '' : 's'}${m.production_version_id ? ' · in production' : ''}`),
        );
        item.onclick = () => { modelsPick = { kind: 'model', id: m.id }; registerFormOpen = false; render(); };
        lScroll.appendChild(item);
      }
    }

    lScroll.appendChild(el('div', 'nx-caps', `Artifacts · ${shownArtifacts.length}`));
    for (const a of shownArtifacts) {
      const on = current?.kind === 'artifact' && current.name === a.name;
      const item = el('button', `nx-list-item${on ? ' active' : ''}`);
      item.type = 'button';
      const top = el('div', '');
      top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
      top.append(el('span', 'nx-row-title', a.name), el('span', 'nx-tag', a.type || 'model'));
      const vers = Array.isArray(a.versions) ? a.versions : [];
      item.append(top, el('div', 'nx-sub', `${vers.length} version${vers.length === 1 ? '' : 's'} · ${fmtAgo(a.updated_at)}`));
      item.onclick = () => {
        modelsPick = { kind: 'artifact', name: a.name };
        artifactPickedVer = null;
        artifactDlStatus = null;
        registerFormOpen = false;
        render();
      };
      lScroll.appendChild(item);
    }
    left.appendChild(lScroll);

    // Right detail pane
    const right = el('div', 'nx-main-scroll');
    if (!current) {
      const emp = el('div', 'nx-panel');
      emp.style.cssText = 'text-align:center;padding:42px 24px';
      emp.append(
        el('div', 'nx-row-title', 'No artifacts or models yet'),
        el('div', 'nx-sub', 'Log artifacts from any training job with nexus_track (wandb.log_artifact) and they appear here with version history & sha256 files.'),
      );
      right.appendChild(emp);
      grid.append(left, right);
      main.appendChild(grid);
      return;
    }

    if (current.kind === 'artifact') {
      const art = artifacts.find((a) => a.name === current!.name);
      const vers: any[] = Array.isArray(art?.versions) ? art.versions : [];
      const activeVer = vers.find((v) => v.version === artifactPickedVer) || vers[0];
      const aliasesEntries = Object.entries(art?.aliases || {});

      const hCard = el('div', 'nx-panel');
      const hTitle = el('div', 'nx-row-title');
      hTitle.append(svgEl(ICONS.models, 17), el('span', '', art.name));
      hTitle.style.fontSize = '18px';
      const aliasStr = aliasesEntries.length ? ` · ${aliasesEntries.map(([al, vn]) => `${al} → v${vn}`).join(', ')}` : '';
      const usedStr = art.used_by?.length ? ` · used by ${art.used_by.length} run${art.used_by.length === 1 ? '' : 's'}` : '';
      hCard.append(hTitle, el('div', 'nx-sub', `${art.type || 'artifact'} · ${vers.length} version${vers.length === 1 ? '' : 's'}${aliasStr}${usedStr}`));
      right.appendChild(hCard);

      // Versions Table
      if (vers.length) {
        const tWrap = el('div', 'nx-table-wrap');
        const tbl = el('table', 'nx-table');
        const thead = el('thead');
        const hr = el('tr');
        for (const h of ['Version', 'Aliases', 'Size', 'Files', 'Made by', 'Node', 'Logged']) hr.appendChild(el('th', '', h));
        thead.appendChild(hr);
        tbl.appendChild(thead);
        const tbody = el('tbody');
        for (const v of vers) {
          const isPicked = activeVer && v.version === activeVer.version;
          const tr = el('tr', `clickable${isPicked ? ' selected' : ''}`);
          tr.onclick = () => { artifactPickedVer = v.version; render(); };
          tr.appendChild(el('td', 'nx-mono', `v${v.version}`));
          const alTd = el('td');
          for (const al of Array.isArray(v.aliases) ? v.aliases : []) alTd.appendChild(el('span', 'nx-tag', String(al)));
          tr.appendChild(alTd);
          tr.append(
            el('td', 'nx-mono', fmtBytes(v.size)),
            el('td', 'nx-mono', String(v.file_count ?? 0)),
            el('td', '', String(v.run_name || v.job_id || '—')),
          );
          const nTd = el('td', 'nx-mono', String(v.node || '—'));
          if (v.node) nTd.style.color = podAccent(pods.find((p) => p.pod_id === v.node)).ink;
          tr.append(nTd, el('td', 'nx-muted', fmtAgo(v.created_at)));
          tbody.appendChild(tr);
        }
        tbl.appendChild(tbody);
        tWrap.appendChild(tbl);
        right.appendChild(tWrap);
      }

      if (activeVer) {
        const vCard = el('div', 'nx-panel');
        vCard.style.cssText = 'display:flex;flex-direction:column;gap:12px';
        const vHead = el('div', 'nx-head');
        const vTitle = el('div', 'nx-actions');
        vTitle.append(
          el('span', 'nx-row-title nx-mono', `${art.name}:v${activeVer.version}`),
          el('span', 'nx-sub', `${fmtBytes(activeVer.size)} · sha ${activeVer.digest || '—'}`),
        );
        const vActs = el('div', 'nx-actions');
        const runRef = runs.find((r) => r.run_id === activeVer.job_id);
        const theRunB = el('button', 'nx-btn sm', 'The run');
        theRunB.type = 'button';
        theRunB.disabled = !runRef;
        theRunB.onclick = () => runRef && openRunInMission(runRef.run_id);

        const dlB = el('button', 'nx-btn sm', 'Download');
        dlB.type = 'button';
        dlB.onclick = async () => {
          artifactDlStatus = 'Downloading archive to ~/Downloads…';
          render();
          try {
            const res = await writeApi('downloadArtifact', { name: art.name, version: activeVer.version });
            artifactDlStatus = `Saved ${fmtBytes(res?.bytes || activeVer.size)} to ${res?.path || '~/Downloads'}`;
          } catch (err) {
            artifactDlStatus = err instanceof Error ? err.message : String(err);
          }
          render();
        };

        const regB = el('button', 'nx-btn primary sm', 'Register as model');
        regB.type = 'button';
        regB.disabled = !runRef;
        regB.onclick = () => {
          registerFormOpen = !registerFormOpen;
          regNewName = art.name;
          render();
        };
        vActs.append(theRunB, dlB, regB);
        vHead.append(vTitle, vActs);
        vCard.appendChild(vHead);

        if (artifactDlStatus) vCard.appendChild(el('div', 'nx-sub', artifactDlStatus));
        if (activeVer.description) vCard.appendChild(el('div', 'nx-sub', String(activeVer.description)));

        if (registerFormOpen && runRef) {
          const rf = el('div', 'nx-inline-form');
          const fg = el('div', 'nx-form-grid');
          const mSel = el('select', 'nx-select');
          for (const m of models) {
            const o = el('option', '', `${m.name} (next v${num(m.latest_version) + 1})`);
            o.value = m.id;
            if (regTargetModelId === m.id) o.selected = true;
            mSel.appendChild(o);
          }
          const newO = el('option', '', 'New model…');
          newO.value = '__new__';
          if (regTargetModelId === '__new__' || !models.some((m) => m.id === regTargetModelId)) newO.selected = true;
          mSel.appendChild(newO);
          mSel.onchange = () => { regTargetModelId = mSel.value; render(); };

          const nIn = el('input', 'nx-input');
          nIn.placeholder = 'Model name';
          nIn.value = regNewName;
          nIn.oninput = () => { regNewName = nIn.value; };
          const ntIn = el('input', 'nx-input');
          ntIn.placeholder = 'Notes';
          ntIn.value = regNotes;
          ntIn.oninput = () => { regNotes = ntIn.value; };
          fg.append(mSel, nIn, ntIn);
          rf.appendChild(fg);
          const ra = el('div', 'nx-actions');
          const sub = el('button', 'nx-btn primary sm', 'Register as candidate');
          sub.type = 'button';
          sub.onclick = async () => {
            await writeApi('registerModelVersion', {
              model_id: regTargetModelId === '__new__' ? null : regTargetModelId,
              new_model_name: regNewName.trim() || art.name,
              run_id: runRef.run_id,
              pod_id: runRef.pod_id || activeVer.node || '',
              artifact: { name: art.name, version: activeVer.version, digest: activeVer.digest, type: art.type, node: activeVer.node },
              summary: summaryOfRun(runRef),
              notes: regNotes,
              tags: [],
            });
            registerFormOpen = false;
            statusBanner = { ok: true, text: `Registered ${art.name}:v${activeVer.version} as model candidate.` };
            await refreshSnapshot(true);
          };
          const can = el('button', 'nx-btn sm', 'Cancel');
          can.type = 'button';
          can.onclick = () => { registerFormOpen = false; render(); };
          ra.append(sub, can);
          rf.appendChild(ra);
          vCard.appendChild(rf);
        }

        // Metadata badges (e.g. r: 8)
        const metaEntries = Object.entries(activeVer.metadata || {});
        if (metaEntries.length) {
          const mRow = el('div', '');
          mRow.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px';
          for (const [k, val] of metaEntries) {
            const tile = el('div', 'nx-sunk');
            tile.style.padding = '8px 11px';
            tile.append(el('div', 'nx-caps', k), el('div', 'nx-row-title nx-mono', typeof val === 'number' ? fmtValue(val) : String(val)));
            mRow.appendChild(tile);
          }
          vCard.appendChild(mRow);
        }

        // Artifact Files Table
        const filesState = ensureArtifactFiles(art.name, activeVer.version);
        const fWrap = el('div', 'nx-sunk');
        fWrap.style.overflowX = 'auto';
        const fTbl = el('table', 'nx-table');
        const fBody = el('tbody');
        if (filesState.loading) {
          const tr = el('tr');
          tr.appendChild(el('td', 'nx-sub', 'Loading artifact files…'));
          fBody.appendChild(tr);
        } else if (!filesState.files.length) {
          const tr = el('tr');
          tr.appendChild(el('td', 'nx-sub', 'No files listed.'));
          fBody.appendChild(tr);
        } else {
          for (const f of filesState.files) {
            const tr = el('tr');
            tr.append(
              el('td', 'nx-mono', String(f.path || '')),
              el('td', 'nx-mono num', fmtBytes(f.size)),
              el('td', 'nx-mono nx-muted num', String(f.sha256 || '').slice(0, 12)),
            );
            fBody.appendChild(tr);
          }
        }
        fTbl.appendChild(fBody);
        fWrap.appendChild(fTbl);
        vCard.appendChild(fWrap);
        right.appendChild(vCard);
      }

      if (Array.isArray(art.used_by) && art.used_by.length) {
        const uCard = el('div', 'nx-panel');
        uCard.appendChild(el('div', 'nx-row-title', 'Used by'));
        const uActs = el('div', 'nx-actions');
        uActs.style.marginTop = '8px';
        for (const u of art.used_by) {
          const r = runs.find((x) => x.run_id === u.job_id);
          const b = el('button', 'nx-btn sm', `${r?.spec?.name || u.job_id} · ${u.alias}`);
          b.type = 'button';
          b.disabled = !r;
          b.onclick = () => r && openRunInMission(u.job_id);
          uActs.appendChild(b);
        }
        uCard.appendChild(uActs);
        right.appendChild(uCard);
      }
    } else {
      // Registry Model Detail
      const mod = models.find((m) => m.id === current!.id);
      const mine = versions.filter((v) => v.model_id === mod.id).sort((a, b) => num(b.version) - num(a.version));
      const hCard = el('div', 'nx-panel');
      hCard.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap';
      const hl = el('div', '');
      hl.append(
        el('div', 'nx-h1', mod.name),
        el('div', 'nx-sub', `${mine.length} version${mine.length === 1 ? '' : 's'} · registered ${fmtAgo(mod.created_at)}`),
      );
      const delMKey = `dm:${mod.id}`;
      const delB = el('button', `nx-btn sm${modelsArmed === delMKey ? ' danger' : ''}`, modelsArmed === delMKey ? 'Confirm delete model' : 'Delete model');
      delB.type = 'button';
      delB.onclick = async () => {
        if (modelsArmed !== delMKey) { modelsArmed = delMKey; render(); return; }
        modelsArmed = null;
        await writeApi('deleteRegistryModel', { id: mod.id });
        modelsPick = null;
        await refreshSnapshot(true);
      };
      hCard.append(hl, delB);
      right.appendChild(hCard);

      const NEXT_STAGES: Record<string, string[]> = {
        candidate: ['staging', 'archived'],
        staging: ['production', 'archived'],
        production: ['archived'],
        archived: ['candidate'],
      };

      for (const v of mine) {
        const vc = el('div', 'nx-panel');
        vc.style.cssText = 'display:flex;flex-direction:column;gap:10px';
        const top = el('div', 'nx-head');
        const tl = el('div', 'nx-actions');
        const stg = String(v.stage || 'candidate');
        tl.append(
          el('span', 'nx-row-title nx-mono', `v${v.version}`),
          el('span', `nx-tag ${stg === 'production' ? 'ok' : stg === 'staging' ? 'warn' : ''}`, stg),
        );
        if (v.artifact?.name) {
          const ab = el('button', 'nx-btn sm', `${v.artifact.name}:v${v.artifact.version}`);
          ab.type = 'button';
          ab.onclick = () => { modelsPick = { kind: 'artifact', name: v.artifact.name }; render(); };
          tl.appendChild(ab);
        }
        tl.appendChild(el('span', 'nx-sub', fmtAgo(v.created_at)));

        const tr = el('div', 'nx-actions');
        for (const nextS of NEXT_STAGES[stg] || []) {
          const sb = el('button', 'nx-btn sm', nextS === 'archived' ? 'Archive' : nextS === 'candidate' ? 'Restore' : `To ${nextS}`);
          sb.type = 'button';
          sb.onclick = async () => {
            await writeApi('setModelStage', { id: v.id, stage: nextS });
            await refreshSnapshot(true);
          };
          tr.appendChild(sb);
        }
        const dvKey = `dv:${v.id}`;
        const dvb = el('button', `nx-btn sm${modelsArmed === dvKey ? ' danger' : ''}`, modelsArmed === dvKey ? 'Delete?' : '×');
        dvb.type = 'button';
        dvb.onclick = async () => {
          if (modelsArmed !== dvKey) { modelsArmed = dvKey; render(); return; }
          modelsArmed = null;
          await writeApi('deleteModelVersion', { id: v.id });
          await refreshSnapshot(true);
        };
        tr.appendChild(dvb);
        top.append(tl, tr);
        vc.appendChild(top);

        const sumTop = Object.entries(v.perf_metrics?.summary || v.summary || {})
          .filter((e): e is [string, number] => typeof e[1] === 'number')
          .slice(0, 4);
        if (sumTop.length) {
          const sg = el('div', '');
          sg.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px';
          for (const [k, val] of sumTop) {
            const tile = el('div', 'nx-sunk');
            tile.style.padding = '8px 10px';
            tile.append(el('div', 'nx-caps', k), el('div', 'nx-row-title', fmtValue(val)));
            sg.appendChild(tile);
          }
          vc.appendChild(sg);
        }

        const runRef = runs.find((r) => r.run_id === v.run_id);
        const fActs = el('div', 'nx-actions');
        const frB = el('button', 'nx-btn sm', `From ${runRef?.spec?.name || v.run_id || 'run'}`);
        frB.type = 'button';
        frB.disabled = !runRef;
        frB.onclick = () => runRef && openRunInMission(runRef.run_id);
        fActs.appendChild(frB);
        if (v.notes) fActs.appendChild(el('span', 'nx-sub', `“${v.notes}”`));
        vc.appendChild(fActs);
        right.appendChild(vc);
      }
    }

    grid.append(left, right);
    main.appendChild(grid);
  };

  /* ── INFERENCE VIEW (Exact Parity with Screenshot 2) ── */
  const renderInference = (main: HTMLElement): void => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const inf: any = snapshot?.inference || {};
    const models: any[] = Array.isArray(inf.models) ? inf.models : [];
    const serving: any = inf.serving || null;
    const gw: any = inf.gateway || null;
    const imgs: any = inf.images || null;
    const tools: Record<string, Record<string, string | null>> = inf.tools || {};
    const downloads: any[] = Object.entries(inf.downloads || {}).flatMap(([node, ds]: [string, any]) =>
      Array.isArray(ds) ? ds.map((d) => ({ node, ...d })) : [],
    );

    const accById = (id: string, idx = 0) => podAccent(pods.find((p) => p.pod_id === id), idx);

    const runInfAction = async (busyKey: string, writeAction: string, params: Record<string, unknown>, okText: string) => {
      infBusy = busyKey;
      render();
      try {
        await writeApi(writeAction, params);
        statusBanner = { ok: true, text: okText };
        await refreshSnapshot(true);
      } catch (err) {
        statusBanner = { ok: false, text: err instanceof Error ? err.message : String(err) };
      } finally {
        infBusy = null;
        render();
      }
    };

    const head = el('div', 'nx-head');
    const tw = el('div', 'nx-head-titles');
    tw.append(el('h2', 'nx-h1', 'Inference'), el('div', 'nx-sub', `${models.length} models across ${pods.length} cluster nodes`));
    const rfB = el('button', 'nx-btn sm', loading ? 'Refreshing…' : '↻ Refresh');
    rfB.type = 'button';
    rfB.onclick = () => void refreshSnapshot();
    head.append(tw, rfB);
    main.appendChild(head);

    if (statusBanner) main.appendChild(el('div', `nx-banner${statusBanner.ok ? ' ok' : ' err'}`, statusBanner.text));

    const model = models.find((m) => m.id === infModelId) || models.find((m) => m.id === serving?.model) || models[0] || null;
    if (model) infModelId = model.id;

    const grid = el('div', 'nx-work-inf');

    // ── LEFT COLUMN: Categorized Models + OpenRouter + Images + Download Form ──
    const leftCol = el('aside', 'nx-col-card');
    const lHead = el('div', 'nx-head');
    lHead.append(el('span', 'nx-row-title', 'Models'), el('span', 'nx-muted nx-mono', `${models.length} on the cluster`));
    leftCol.appendChild(lHead);

    const lScroll = el('div', 'nx-col-scroll');
    if (!models.length) {
      lScroll.appendChild(el('div', 'nx-sub', 'No GGUF models on any node yet. Download one below.'));
    } else {
      for (const grp of MODEL_GROUPS) {
        const ms = models
          .map((m) => ({ m, ...modelGroup(m) }))
          .filter((x) => x.group === grp.id)
          .sort((a, b) => modelLabel(a.m).localeCompare(modelLabel(b.m)));
        if (!ms.length) continue;
        const gRow = el('div', 'nx-head');
        gRow.style.padding = '6px 4px 2px';
        gRow.append(el('span', 'nx-caps', grp.label), el('span', 'nx-muted nx-mono', String(ms.length)));
        lScroll.appendChild(gRow);
        if (grp.note) lScroll.appendChild(el('div', 'nx-sub', grp.note));

        for (const { m, tag } of ms) {
          const isSel = model?.id === m.id;
          const btn = el('button', `nx-list-item${isSel ? ' active' : ''}`);
          btn.type = 'button';
          const top = el('div', '');
          top.style.cssText = 'display:flex;align-items:center;gap:6px';
          const nm = el('span', 'nx-row-title', modelLabel(m));
          nm.style.flex = '1';
          top.appendChild(nm);
          if (tag) top.appendChild(el('span', 'nx-tag', tag));
          if (serving?.model === m.id) {
            const dot = el('span', 'nx-dot');
            top.appendChild(dot);
          }

          const bot = el('div', '');
          bot.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:11px;color:var(--nx-dim)';
          bot.appendChild(el('span', 'nx-mono', `${m.quantization || ''} · ${fmtGb(num(m.size_gb))} GB · ${m.layers || '?'} layers`));
          const dots = el('span', '');
          dots.style.cssText = 'margin-left:auto;display:flex;gap:4px';
          for (const nId of Array.isArray(m.nodes) ? m.nodes : []) {
            const d = el('span', '');
            d.style.cssText = `width:7px;height:7px;border-radius:50%;background:${accById(nId).hex}`;
            d.title = `on ${nId}`;
            dots.appendChild(d);
          }
          bot.appendChild(dots);
          btn.append(top, bot);
          btn.onclick = () => { infModelId = m.id; render(); };
          lScroll.appendChild(btn);
        }
      }
    }

    // Through OpenRouter
    if (gw) {
      lScroll.appendChild(el('div', 'nx-caps', `Through OpenRouter · ${gw.openrouter?.connected ? 'connected' : 'setup needed'}`));
      for (const rm of Array.isArray(gw.remote) ? gw.remote : []) {
        const rRow = el('div', 'nx-list-item');
        rRow.style.cursor = 'default';
        const top = el('div', '');
        top.style.cssText = 'display:flex;align-items:center;gap:6px';
        const rNm = el('span', 'nx-row-title', rm.name || rm.id);
        rNm.style.flex = '1';
        const delB = el('button', 'nx-btn sm', '×');
        delB.type = 'button';
        delB.onclick = () => void runInfAction(`rm:${rm.id}`, 'remoteModel', { action: 'remove', model: rm.id }, `Removed ${rm.name}.`);
        top.append(rNm, delB);
        rRow.append(top, el('div', 'nx-sub', `${rm.context ? `${ctxLabel(rm.context)} ctx` : rm.id} · ${rm.today || 0} today`));
        lScroll.appendChild(rRow);
      }
      const addWrap = el('div', 'nx-actions');
      const rIn = el('input', 'nx-input');
      rIn.placeholder = 'vendor/model:free';
      rIn.value = infRemoteInput;
      rIn.style.flex = '1';
      const addB = el('button', 'nx-btn sm', 'Add');
      addB.type = 'button';
      addB.disabled = !infRemoteInput.includes('/') || infBusy === 'radd';
      rIn.oninput = () => {
        infRemoteInput = rIn.value;
        addB.disabled = !infRemoteInput.includes('/') || infBusy === 'radd';
      };
      addB.onclick = async () => {
        const val = infRemoteInput.trim();
        infRemoteInput = '';
        await runInfAction('radd', 'remoteModel', { action: 'add', model: val }, `Added ${val}.`);
      };
      addWrap.append(rIn, addB);
      lScroll.appendChild(addWrap);
    }

    // Image models (for Diffuse)
    if (imgs?.models && Object.keys(imgs.models).length > 0) {
      lScroll.appendChild(el('div', 'nx-caps', 'Image models · for Diffuse'));
      for (const [nId, m] of Object.entries<any>(imgs.models)) {
        for (const [k, label] of [['checkpoints', 'Checkpoint'], ['loras', 'LoRA'], ['vaes', 'VAE'], ['upscalers', 'Upscaler']] as const) {
          for (const f of Array.isArray(m?.[k]) ? m[k] : []) {
            const row = el('div', 'nx-list-item');
            row.style.cursor = 'default';
            const top = el('div', '');
            top.style.cssText = 'display:flex;align-items:center;gap:6px';
            const nm = el('span', 'nx-row-title', f.name);
            nm.style.flex = '1';
            const dKey = `del:${nId}:${k}:${f.name}`;
            const inUse = Boolean(imgs.serving && imgs.serving.node === nId && imgs.serving.status !== 'failed');
            const delB = el('button', `nx-btn sm${infArmed === dKey ? ' danger' : ''}`, infArmed === dKey ? 'Again' : '×');
            delB.type = 'button';
            delB.disabled = inUse || Boolean(infBusy);
            delB.onclick = () => {
              if (infArmed !== dKey) { infArmed = dKey; render(); return; }
              infArmed = null;
              void runInfAction(dKey, 'deleteModelFile', { node: nId, file: f.name, into: k }, `Deleted ${f.name} from ${nId}.`);
            };
            const nd = el('span', '');
            nd.style.cssText = `width:7px;height:7px;border-radius:50%;background:${accById(nId).hex}`;
            top.append(nm, delB, nd);
            const fam = f.family ? ` · ${FAMILY_NAMES[f.family] || f.family}` : '';
            row.append(top, el('div', 'nx-sub', `${label}${fam} · ${fmtGb(num(f.bytes) / 2 ** 30)} GB`));
            lScroll.appendChild(row);
          }
        }
      }
    }

    // Download a model form
    const dlBox = el('div', 'nx-sunk');
    dlBox.style.cssText = 'padding:10px;display:flex;flex-direction:column;gap:7px;margin-top:4px';
    dlBox.appendChild(el('div', 'nx-caps', 'Download a model'));

    const seg = el('div', 'nx-seg');
    for (const [k, lbl] of [['hf', 'Hugging Face'], ['ollama', 'Ollama']] as const) {
      const b = el('button', infDlSource === k ? 'active' : '', lbl);
      b.type = 'button';
      b.style.flex = '1';
      b.onclick = () => { infDlSource = k; render(); };
      seg.appendChild(b);
    }
    dlBox.appendChild(seg);

    const dlIn = el('input', 'nx-input');
    dlIn.placeholder = infDlSource === 'hf' ? 'https://huggingface.co/.../model-Q4_K_M.gguf' : 'qwen3:8b';
    dlIn.value = infDlUrl;
    dlIn.oninput = () => { infDlUrl = dlIn.value; };
    dlBox.appendChild(dlIn);

    const want = infDlUrl.trim();
    const isImageFile = infDlSource === 'hf' && /^https:\/\/\S+\.(safetensors|ckpt|pth|pt|bin)(\?\S*)?$/i.test(want);
    if (isImageFile) {
      const fRow = el('div', 'nx-actions');
      for (const k of ['checkpoints', 'loras', 'vaes', 'upscalers'] as const) {
        const b = el('button', `nx-btn sm${infDlInto === k ? ' active' : ''}`, k);
        b.type = 'button';
        b.onclick = () => { infDlInto = k; render(); };
        fRow.appendChild(b);
      }
      dlBox.appendChild(fRow);
    }

    const dlTarget = infDlNode || pods.find((p) => String(p.status).toLowerCase() !== 'offline')?.pod_id || '';
    const podChips = el('div', 'nx-actions');
    pods.forEach((p, idx) => {
      const acc = podAccent(p, idx);
      const isOff = String(p.status).toLowerCase() === 'offline';
      const chip = el('button', 'nx-node-chip');
      chip.type = 'button';
      chip.disabled = isOff;
      chip.style.color = acc.ink;
      chip.style.background = dlTarget === p.pod_id ? `rgba(${acc.rgb},.18)` : 'rgba(255,255,255,.03)';
      const dot = el('span', '');
      dot.style.cssText = `width:6px;height:6px;border-radius:50%;background:${acc.hex}`;
      chip.append(dot, el('span', '', p.display_name || p.pod_id));
      chip.onclick = () => { infDlNode = p.pod_id; render(); };
      podChips.appendChild(chip);
    });
    const getB = el('button', 'nx-btn primary sm', infBusy === 'download' ? 'Starting…' : '↓ Get');
    getB.type = 'button';
    getB.style.marginLeft = 'auto';
    getB.disabled = !want || !dlTarget || infBusy === 'download';
    getB.onclick = () => {
      const finalUrl = infDlSource === 'ollama' ? `ollama:${want}` : want;
      infDlUrl = '';
      void runInfAction(
        'download',
        'downloadModel',
        { node: dlTarget, url: finalUrl, ...(isImageFile ? { into: infDlInto } : {}) },
        `Downloading to ${dlTarget}.`,
      );
    };
    podChips.appendChild(getB);
    dlBox.appendChild(podChips);

    for (const d of downloads) {
      const dRow = el('div', 'nx-sub');
      dRow.textContent = `${d.node}: ${d.file} · ${d.state === 'failed' ? 'failed' : d.state === 'done' ? 'done' : `${fmtGb(num(d.done_gb))} GB`}`;
      dlBox.appendChild(dRow);
    }
    dlIn.oninput = () => {
      infDlUrl = dlIn.value;
      const nowWant = infDlUrl.trim();
      getB.disabled = !nowWant || !dlTarget || infBusy === 'download';
      const nowImg = infDlSource === 'hf' && /^https:\/\/\S+\.(safetensors|ckpt|pth|pt|bin)(\?\S*)?$/i.test(nowWant);
      if (nowImg !== isImageFile) render();
    };
    leftCol.append(lScroll, dlBox);

    // ── CENTER COLUMN: Model Header + Placement Plan Cards ──
    const center = el('div', 'nx-main-scroll');
    if (!model) {
      center.appendChild(el('div', 'nx-panel', 'Pick a model on the left, or download one to see placement plans.'));
    } else {
      const contexts = Object.keys(inf.plans?.[model.id] || {}).map(Number).sort((a, b) => a - b);
      const shownCtx = contexts.includes(infCtx) ? infCtx : contexts.filter((c) => c <= infCtx).pop() ?? contexts[0];
      const plans: any[] = shownCtx ? inf.plans?.[model.id]?.[String(shownCtx)] || [] : [];

      const mHead = el('div', 'nx-panel');
      mHead.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap';
      const mhLeft = el('div', '');
      mhLeft.append(
        el('h3', 'nx-h1', modelLabel(model)),
        el('div', 'nx-sub nx-mono', `${model.architecture || 'llm'} · ${model.quantization || ''} · ${fmtGb(num(model.size_gb))} GB · ${model.layers || '?'} layers · up to ${ctxLabel(num(model.context_length, 8192))} context`),
      );
      const delRow = el('div', 'nx-actions');
      delRow.style.marginTop = '8px';
      const inUse = serving?.model === model.id && serving?.status !== 'failed';
      for (const nId of Array.isArray(model.nodes) ? model.nodes : []) {
        const key = `del:${nId}:${model.file}`;
        const db = el('button', `nx-btn sm${infArmed === key ? ' danger' : ''}`, infArmed === key ? `Click again to delete from ${nId}` : `Delete from ${nId}`);
        db.type = 'button';
        db.disabled = inUse || Boolean(infBusy);
        db.onclick = () => {
          if (infArmed !== key) { infArmed = key; render(); return; }
          infArmed = null;
          void runInfAction(key, 'deleteModelFile', { node: nId, file: model.file }, `Deleted ${modelLabel(model)} from ${nId}.`);
        };
        delRow.appendChild(db);
      }
      mhLeft.appendChild(delRow);

      const ctxWrap = el('div', 'nx-actions');
      ctxWrap.appendChild(el('span', 'nx-caps', 'Context'));
      const cSeg = el('div', 'nx-seg');
      for (const c of contexts) {
        const cb = el('button', c === shownCtx ? 'active' : '', ctxLabel(c));
        cb.type = 'button';
        cb.onclick = () => { infCtx = c; render(); };
        cSeg.appendChild(cb);
      }
      ctxWrap.appendChild(cSeg);
      mHead.append(mhLeft, ctxWrap);
      center.appendChild(mHead);

      if (!plans.length) {
        center.appendChild(el('div', 'nx-panel', 'No placement plan available for this model (no GPU node online).'));
      }

      for (const p of plans) {
        const isServingPlan = Boolean(serving && serving.model === model.id && serving.plan_id === p.id);
        const card = el('div', 'nx-panel');
        card.style.cssText = `display:flex;flex-direction:column;gap:12px;${!p.fits ? 'opacity:0.65;' : ''}${isServingPlan ? `box-shadow:inset 0 0 0 1.5px ${accById(p.layers?.[0]?.node_id).ink}` : ''}`;

        const pt = el('div', 'nx-actions');
        pt.append(
          el('span', 'nx-row-title', p.title || p.id),
          el('span', 'nx-tag', p.kind === 'split' ? 'Split across two' : 'One node'),
        );
        if (p.recommended) pt.appendChild(el('span', 'nx-tag ok', 'Recommended'));
        if (!p.fits) pt.appendChild(el('span', 'nx-tag err', "Doesn't fit"));
        if (isServingPlan) pt.appendChild(el('span', 'nx-tag ok', 'Serving'));
        card.appendChild(pt);

        if (p.rationale) card.appendChild(el('div', 'nx-sub', String(p.rationale)));

        // Layer split bar
        const totalLayers = Math.max(1, num(model.layers, 1));
        const lBar = el('div', 'nx-layer-bar');
        const lLabels = el('div', '');
        lLabels.style.cssText = 'display:flex;justify-content:space-between;margin-top:4px;font-size:11px;font-family:var(--nx-mono)';
        for (const l of Array.isArray(p.layers) ? p.layers : []) {
          const a = accById(l.node_id);
          const span = Math.max(1, num(l.last) - num(l.first) + 1);
          const segDiv = el('div');
          segDiv.style.cssText = `width:${(span / totalLayers) * 100}%;background:linear-gradient(90deg,${a.hex}bb,${a.ink})`;
          segDiv.title = `${l.node_id}: layers ${l.first}–${l.last}`;
          lBar.appendChild(segDiv);
          const lbl = el('span', '', `${l.node_id} · layers ${l.first}–${l.last}`);
          lbl.style.color = a.ink;
          lLabels.appendChild(lbl);
        }
        const lWrap = el('div');
        lWrap.append(lBar, lLabels);
        card.appendChild(lWrap);

        // Per-node memory math bars
        const memWrap = el('div', '');
        memWrap.style.cssText = 'display:grid;gap:7px';
        for (const m of Array.isArray(p.memory) ? p.memory : []) {
          const a = accById(m.node_id);
          const cap = Math.max(0.1, num(m.capacity_gb, 1));
          const wGb = num(m.weights_gb);
          const kvGb = num(m.kv_cache_gb);
          const over = wGb + kvGb > cap;
          const mItem = el('div');
          const mTop = el('div', '');
          mTop.style.cssText = 'display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:3px';
          const nSp = el('span', '', m.node_id);
          nSp.style.color = a.ink;
          const rSp = el('span', 'nx-mono', `${fmtGb(wGb)} weights + ${fmtGb(kvGb)} cache / ${fmtGb(cap)} GB`);
          rSp.style.color = over ? 'var(--nx-red)' : 'var(--nx-dim)';
          mTop.append(nSp, rSp);
          const mBar = el('div', 'nx-mem-bar');
          const wFill = el('i');
          wFill.style.cssText = `width:${Math.min(100, (wGb / cap) * 100)}%;background:${a.hex}`;
          const kvFill = el('i');
          kvFill.style.cssText = `width:${Math.max(0, Math.min(100 - (wGb / cap) * 100, (kvGb / cap) * 100))}%;background:${a.hex}66`;
          mBar.append(wFill, kvFill);
          mItem.append(mTop, mBar);
          memWrap.appendChild(mItem);
        }
        card.appendChild(memWrap);

        // Speed / TTFT / Serve button
        const pFoot = el('div', 'nx-head');
        const stats = el('div', 'nx-actions');
        stats.style.gap = '20px';
        const mkEst = (k: string, v: string, u: string) => {
          const bx = el('div');
          bx.append(el('div', 'nx-caps', k), (() => {
            const x = el('div', 'nx-kpi-val', v);
            x.appendChild(el('small', '', u));
            return x;
          })());
          return bx;
        };
        stats.append(
          mkEst('Speed (estimate)', num(p.tokens_per_second).toFixed(0), 'tok/s'),
          mkEst('First token', num(p.time_to_first_token_s).toFixed(1), 's'),
        );
        const serveBlocked = Boolean(serving && serving.status !== 'failed') || !p.fits || (Array.isArray(p.missing_tools) && p.missing_tools.length > 0);
        const serveB = el('button', 'nx-btn primary pill', infBusy === `serve:${p.id}` ? 'Starting…' : '▷ Serve');
        serveB.type = 'button';
        serveB.disabled = serveBlocked || Boolean(infBusy);
        if (p.missing_tools?.length) serveB.title = `Missing: ${p.missing_tools.join(', ')}`;
        serveB.onclick = () => void runInfAction(`serve:${p.id}`, 'serveModel', { model: model.id, plan: p.id, context: shownCtx }, `Serving ${modelLabel(model)}.`);
        pFoot.append(stats, serveB);
        card.appendChild(pFoot);

        center.appendChild(card);
      }
    }

    // ── RIGHT COLUMN: Serving, Images (Diffuse), One Endpoint, llama.cpp tools ──
    const rightCol = el('aside', 'nx-col-card');
    const rScroll = el('div', 'nx-col-scroll');
    rScroll.style.gap = '12px';

    // Serving block
    const svHead = el('div', 'nx-head');
    svHead.appendChild(el('span', 'nx-row-title', 'Serving'));
    if (serving) svHead.appendChild(el('span', `nx-tag ${serving.status === 'ready' ? 'ok' : serving.status === 'failed' ? 'err' : 'warn'}`, serving.status));
    rScroll.appendChild(svHead);

    const mkCopyBox = (key: string, label: string | null, val: string, mask = false) => {
      const box = el('div', 'nx-copy-row');
      if (label) box.appendChild(el('span', 'nx-caps', label));
      box.appendChild(el('span', 'nx-copy-val', mask ? `${val.slice(0, 5)}${'•'.repeat(12)}` : val));
      const cb = el('button', 'nx-btn sm', infCopied === key ? '✓' : 'Copy');
      cb.type = 'button';
      cb.onclick = () => copyText(key, val);
      box.appendChild(cb);
      return box;
    };

    if (!serving) {
      rScroll.appendChild(el('div', 'nx-sub', 'Nothing is being served. Pick a plan and press Serve. The model gets an OpenAI-compatible endpoint on your network.'));
    } else {
      const sm = models.find((m) => m.id === serving.model);
      rScroll.append(
        el('div', 'nx-row-title', sm ? modelLabel(sm) : serving.model),
        el('div', 'nx-sub', `${serving.plan_id} · ${ctxLabel(num(serving.context, 8192))} context`),
      );
      if (serving.detail) rScroll.appendChild(el('div', 'nx-sub', String(serving.detail)));
      if (serving.endpoint) rScroll.appendChild(mkCopyBox('ep', null, serving.endpoint));
      if (serving.endpoint_tailscale) rScroll.appendChild(mkCopyBox('ts', 'Tailscale', serving.endpoint_tailscale));
      if (serving.api_key) rScroll.appendChild(mkCopyBox('key', 'Key', serving.api_key, true));

      if (serving.status === 'ready' && serving.endpoint) {
        const tryBox = el('div', 'nx-actions');
        const tIn = el('input', 'nx-input');
        tIn.placeholder = 'Try a quick prompt…';
        tIn.value = infTryPrompt;
        tIn.style.flex = '1';
        const sendB = el('button', 'nx-btn sm primary', infTryBusy ? '…' : 'Send');
        sendB.type = 'button';
        sendB.disabled = infTryBusy || !infTryPrompt.trim();
        tIn.oninput = () => {
          infTryPrompt = tIn.value;
          sendB.disabled = infTryBusy || !infTryPrompt.trim();
        };
        sendB.onclick = async () => {
          infTryBusy = true;
          infTryReply = null;
          render();
          try {
            const res = await readApi('chatCompletion', {
              endpoint: serving.endpoint,
              model: serving.model,
              apiKey: serving.api_key,
              prompt: infTryPrompt.trim(),
            });
            infTryReply = res?.choices?.[0]?.message?.content || res?.text || JSON.stringify(res).slice(0, 300);
          } catch (err) {
            infTryReply = err instanceof Error ? err.message : String(err);
          } finally {
            infTryBusy = false;
            render();
          }
        };
        tryBox.append(tIn, sendB);
        rScroll.appendChild(tryBox);
        if (infTryReply !== null) rScroll.appendChild(el('pre', 'nx-pre', infTryReply));
      }

      const stopB = el('button', 'nx-btn danger sm', infBusy === 'stop' ? 'Stopping…' : 'Stop serving');
      stopB.type = 'button';
      stopB.style.width = 'max-content';
      stopB.onclick = () => void runInfAction('stop', 'stopServing', {}, 'Stopped serving.');
      rScroll.appendChild(stopB);
    }

    // Images (Diffuse) block
    if (imgs && (Array.isArray(imgs.nodes) && imgs.nodes.length > 0 || imgs.serving)) {
      const iDiv = el('div');
      iDiv.style.cssText = 'border-top:1px solid rgba(255,255,255,.06);padding-top:10px;display:flex;flex-direction:column;gap:8px';
      const ih = el('div', 'nx-head');
      ih.appendChild(el('span', 'nx-row-title', 'Images'));
      if (imgs.serving) ih.appendChild(el('span', `nx-tag ${imgs.serving.status === 'ready' ? 'ok' : ''}`, imgs.serving.status));
      iDiv.append(
        ih,
        el('div', 'nx-sub', imgs.serving?.detail || "Diffuse's image server runs Proton's node graphs with diffusers."),
      );
      if (imgs.serving && imgs.serving.status !== 'failed') {
        const istop = el('button', 'nx-btn danger sm', 'Stop images');
        istop.type = 'button';
        istop.onclick = () => void runInfAction('istop', 'stopImages', {}, 'Stopped image server.');
        iDiv.appendChild(istop);
      } else {
        const imgTarget = infImgNode || imgs.nodes.find((n: string) => String(pods.find((p) => p.pod_id === n)?.status).toLowerCase() !== 'offline') || imgs.nodes[0];
        const iRow = el('div', 'nx-actions');
        for (const n of imgs.nodes) {
          const a = accById(n);
          const chip = el('button', 'nx-node-chip');
          chip.type = 'button';
          chip.style.color = a.ink;
          chip.style.background = imgTarget === n ? `rgba(${a.rgb},.18)` : 'rgba(255,255,255,.03)';
          const d = el('span');
          d.style.cssText = `width:6px;height:6px;border-radius:50%;background:${a.hex}`;
          chip.append(d, el('span', '', n));
          chip.onclick = () => { infImgNode = n; render(); };
          iRow.appendChild(chip);
        }
        const iServe = el('button', 'nx-btn sm', '▷ Serve images');
        iServe.type = 'button';
        iServe.style.marginLeft = 'auto';
        iServe.disabled = !imgTarget;
        iServe.onclick = () => imgTarget && void runInfAction('iserve', 'serveImages', { node: imgTarget }, `Starting image server on ${imgTarget}.`);
        iRow.appendChild(iServe);
        iDiv.appendChild(iRow);
      }
      rScroll.appendChild(iDiv);
    }

    // One Endpoint block
    if (gw?.endpoint) {
      const gwDiv = el('div');
      gwDiv.style.cssText = 'border-top:1px solid rgba(255,255,255,.06);padding-top:10px;display:flex;flex-direction:column;gap:7px';
      const gwh = el('div', 'nx-head');
      gwh.append(
        el('span', 'nx-row-title', 'One endpoint'),
        el('span', 'nx-sub', `${(gw.cluster_model ? 1 : 0) + (gw.remote?.length || 0)} models`),
      );
      gwDiv.append(
        gwh,
        el('div', 'nx-sub', 'Cluster model and OpenRouter models at one address with one key.'),
        mkCopyBox('gw', null, gw.endpoint),
      );
      if (gw.endpoint_tailscale) gwDiv.appendChild(mkCopyBox('gwts', 'Tailscale', gw.endpoint_tailscale));
      if (gw.key) gwDiv.appendChild(mkCopyBox('gwkey', 'Key', gw.key, true));

      const ocBtn = el('button', 'nx-btn sm', infCopied === 'oc' ? '✓ Copied OpenCode config' : 'Copy OpenCode config');
      ocBtn.type = 'button';
      ocBtn.style.width = 'max-content';
      ocBtn.onclick = () => copyText('oc', openCodeConfig(gw, gw.endpoint));
      gwDiv.append(ocBtn, el('div', 'nx-sub', 'For ~/.config/opencode/opencode.json under a "nexus" provider.'));
      rScroll.appendChild(gwDiv);
    }

    // llama.cpp on each node
    const toolsDiv = el('div');
    toolsDiv.style.cssText = 'border-top:1px solid rgba(255,255,255,.06);padding-top:10px;display:flex;flex-direction:column;gap:5px';
    toolsDiv.appendChild(el('div', 'nx-caps', 'llama.cpp on each node'));
    pods.forEach((p, idx) => {
      const t = tools[p.pod_id] || {};
      const row = el('div', '');
      row.style.cssText = 'display:flex;justify-content:space-between;font-size:11.5px';
      const nSp = el('span', '', p.display_name || p.pod_id);
      nSp.style.color = podAccent(p, idx).ink;
      const stSp = el('span', 'nx-mono nx-muted', `llama ${t['llama-server'] ? '✓' : '—'} · rpc ${t['rpc-server'] ? '✓' : '—'}`);
      row.append(nSp, stSp);
      toolsDiv.appendChild(row);
    });
    rScroll.appendChild(toolsDiv);

    rightCol.appendChild(rScroll);
    grid.append(leftCol, center, rightCol);
    main.appendChild(grid);
  };

  /* ── EXPERIMENTS VIEW ── */
  const renderExperiments = (main: HTMLElement): void => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const runs: any[] = Array.isArray(snapshot?.runs) ? snapshot.runs : [];
    const jobs = runs.filter((r) => (r.kind || 'job') === 'job');

    type Col = { key: string; id: string; label: string; kind: 'config' | 'summary' };
    const colCount = new Map<string, { col: Col; n: number }>();
    for (const r of jobs) {
      for (const k of Object.keys(configOfRun(r))) {
        const key = `config:${k}`;
        colCount.set(key, { col: { key, id: k, label: k, kind: 'config' }, n: (colCount.get(key)?.n ?? 0) + 1 });
      }
      for (const k of Object.keys(summaryOfRun(r))) {
        if (k.startsWith('system/')) continue;
        const key = `summary:${k}`;
        colCount.set(key, { col: { key, id: k, label: k, kind: 'summary' }, n: (colCount.get(key)?.n ?? 0) + 1 });
      }
    }
    const allCols = [...colCount.entries()]
      .sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))
      .map(([, v]) => v.col);

    const visibleCols = expChosenCols
      ? allCols.filter((c) => expChosenCols!.includes(c.key))
      : [...allCols.filter((c) => c.kind === 'config').slice(0, 4), ...allCols.filter((c) => c.kind === 'summary').slice(0, 4)];

    const showVal = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'number' ? fmtValue(v) : typeof v === 'object' ? JSON.stringify(v) : String(v));
    const asNum = (v: unknown): number | null => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

    const matchesFilter = (r: any): boolean => {
      for (const tok of expFilter.trim().split(/\s+/).filter(Boolean)) {
        const field = tok.match(/^(tag|status|node|project|sweep):(.+)$/i);
        if (field) {
          const want = field[2].toLowerCase();
          const k = field[1].toLowerCase();
          const have = k === 'tag'
            ? (r.tracked?.tags || [])
            : k === 'status'
              ? [String(r.status || '')]
              : k === 'node'
                ? [String(r.pod_id || '')]
                : k === 'project'
                  ? [String(r.tracked?.project || '')]
                  : [String(r.sweep_id || '')];
          if (!have.some((h: string) => h.toLowerCase().includes(want))) return false;
          continue;
        }
        const cmp = tok.match(/^([\w./-]+)(<=|>=|!=|=|<|>)(.+)$/);
        if (cmp) {
          const [, key, op, raw] = cmp;
          const v = configOfRun(r)[key] ?? summaryOfRun(r)[key];
          const a = asNum(v);
          const b = asNum(raw);
          if (a !== null && b !== null) {
            const ok = op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : op === '!=' ? a !== b : a === b;
            if (!ok) return false;
          } else {
            const s = showVal(v).toLowerCase();
            const t = raw.toLowerCase();
            if (op === '!=' ? s === t : op === '=' ? !s.includes(t) : true) return false;
          }
          continue;
        }
        const hay = `${r.spec?.name || ''} ${r.run_id} ${r.pod_id || ''} ${r.sweep_id || ''} ${r.tracked?.project || ''} ${(r.tracked?.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(tok.toLowerCase())) return false;
      }
      return true;
    };

    const rows = jobs.filter(matchesFilter).sort((a, b) => {
      const keyVal = (r: any): number | string => {
        if (expSort.col === 'created') return num(r.queued_at || r.started_at);
        if (expSort.col === 'name') return String(r.spec?.name || r.run_id).toLowerCase();
        if (expSort.col === 'runtime') return (num(r.finished_at) || Number.MAX_SAFE_INTEGER) - num(r.started_at || r.queued_at);
        const col = allCols.find((c) => c.key === expSort.col);
        if (!col) return '';
        const v = col.kind === 'config' ? configOfRun(r)[col.id] : summaryOfRun(r)[col.id];
        return asNum(v) ?? showVal(v);
      };
      const x = keyVal(a);
      const y = keyVal(b);
      if (x === '' && y !== '') return 1;
      if (y === '' && x !== '') return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * expSort.dir;
    });

    // Toolbar
    const bar = el('div', 'nx-panel');
    bar.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;position:relative';
    bar.append(el('span', 'nx-row-title', 'Experiments'), el('span', 'nx-sub', `${rows.length} of ${jobs.length} runs`));

    const fBox = el('div', 'nx-search');
    fBox.style.cssText = 'flex:1;min-width:200px;max-width:420px;background:#040406';
    fBox.appendChild(svgEl(ICONS.search, 12));
    const fIn = el('input');
    fIn.placeholder = 'lr<1e-3  status:failed  node:…  or words';
    fIn.value = expFilter;
    fIn.oninput = () => { expFilter = fIn.value; render(); };
    fBox.appendChild(fIn);
    bar.appendChild(fBox);

    const gSel = el('select', 'nx-select');
    gSel.style.width = 'auto';
    for (const g of ['none', 'sweep', 'project', 'node', 'tag', 'status']) {
      const o = el('option', '', `Group: ${g}`);
      o.value = g;
      if (expGroup === g) o.selected = true;
      gSel.appendChild(o);
    }
    gSel.onchange = () => { expGroup = gSel.value; render(); };
    bar.appendChild(gSel);

    const colWrap = el('div');
    colWrap.style.position = 'relative';
    const colBtn = el('button', `nx-btn sm${expColsOpen ? ' active' : ''}`, `Columns (${visibleCols.length})`);
    colBtn.type = 'button';
    colBtn.onclick = () => { expColsOpen = !expColsOpen; render(); };
    colWrap.appendChild(colBtn);
    if (expColsOpen) {
      const pop = el('div', 'nx-cols-pop');
      for (const kind of ['config', 'summary'] as const) {
        pop.appendChild(el('div', 'nx-caps', kind));
        for (const c of allCols.filter((x) => x.kind === kind)) {
          const isVis = visibleCols.some((v) => v.key === c.key);
          const cb = el('button', `nx-btn sm${isVis ? ' active' : ''}`, `${isVis ? '✓ ' : ''}${c.label}`);
          cb.type = 'button';
          cb.style.justifyContent = 'flex-start';
          cb.onclick = () => {
            const cur = visibleCols.map((v) => v.key);
            expChosenCols = isVis ? cur.filter((k) => k !== c.key) : [...cur, c.key];
            try { localStorage.setItem(EXP_COLS_KEY, JSON.stringify(expChosenCols)); } catch {}
            render();
          };
          pop.appendChild(cb);
        }
      }
      colWrap.appendChild(pop);
    }
    bar.appendChild(colWrap);

    const cmpB = el('button', 'nx-btn primary sm', `Compare${expTicked.size ? ` ${expTicked.size}` : ''}`);
    cmpB.type = 'button';
    cmpB.disabled = expTicked.size < 2;
    cmpB.onclick = () => {
      compareIds = [...expTicked].slice(0, 10);
      activeTab = 'compare';
      render();
    };
    bar.appendChild(cmpB);
    main.appendChild(bar);

    // Table
    const tWrap = el('div', 'nx-table-wrap');
    tWrap.style.flex = '1';
    const tbl = el('table', 'nx-table');
    const thead = el('thead');
    const hr = el('tr');
    hr.appendChild(el('th', '', ''));
    const mkSortTh = (id: string, lbl: string, isNum = false) => {
      const arrow = expSort.col === id ? (expSort.dir === 1 ? ' ↑' : ' ↓') : '';
      const th = el('th', `sortable${isNum ? ' num' : ''}`, `${lbl}${arrow}`);
      th.onclick = () => {
        expSort = { col: id, dir: expSort.col === id ? (-expSort.dir as 1 | -1) : id === 'name' ? 1 : -1 };
        render();
      };
      return th;
    };
    hr.append(mkSortTh('name', 'Run'), el('th', '', 'Node'), mkSortTh('created', 'Created'), mkSortTh('runtime', 'Runtime'), el('th', '', 'Tags'));
    for (const c of visibleCols) hr.appendChild(mkSortTh(c.key, c.label, true));
    thead.appendChild(hr);
    tbl.appendChild(thead);

    const groupVal = (r: any): string => {
      if (expGroup === 'sweep') return r.sweep_id || 'no sweep';
      if (expGroup === 'project') return r.tracked?.project || 'no project';
      if (expGroup === 'node') return r.pod_id || 'queue';
      if (expGroup === 'tag') return (r.tracked?.tags || [])[0] || 'no tags';
      if (expGroup === 'status') return String(r.status || 'unknown');
      return '';
    };

    const grouped = new Map<string, any[]>();
    for (const r of rows) {
      const g = groupVal(r);
      grouped.set(g, [...(grouped.get(g) || []), r]);
    }

    const tbody = el('tbody');
    for (const [gLabel, gRuns] of grouped.entries()) {
      if (expGroup !== 'none') {
        const gtr = el('tr');
        const gtd = el('td', '', `${gLabel} · ${gRuns.length}`);
        gtd.colSpan = 6 + visibleCols.length;
        gtd.style.cssText = 'background:rgba(255,255,255,.03);font-weight:600';
        gtr.appendChild(gtd);
        tbody.appendChild(gtr);
      }
      for (const r of gRuns) {
        const isTick = expTicked.has(r.run_id);
        const tr = el('tr', isTick ? 'selected' : '');
        const chkTd = el('td');
        const chkBtn = el('button', `nx-btn sm${isTick ? ' primary' : ''}`, isTick ? '✓' : ' ');
        chkBtn.type = 'button';
        chkBtn.style.cssText = 'width:22px;height:22px;padding:0;justify-content:center';
        chkBtn.onclick = () => {
          if (isTick) expTicked.delete(r.run_id);
          else if (expTicked.size < 10) expTicked.add(r.run_id);
          render();
        };
        chkTd.appendChild(chkBtn);
        tr.appendChild(chkTd);

        const nmTd = el('td');
        const nmBtn = el('button', 'nx-btn sm', r.spec?.name || r.run_id);
        nmBtn.type = 'button';
        nmBtn.style.background = 'transparent';
        nmBtn.onclick = () => openRunInMission(r.run_id);
        nmTd.appendChild(nmBtn);
        tr.appendChild(nmTd);

        const pAcc = podAccent(pods.find((p) => p.pod_id === r.pod_id));
        const nTd = el('td', 'nx-mono', r.pod_id || 'waiting');
        if (r.pod_id && r.pod_id !== 'queue') nTd.style.color = pAcc.ink;
        tr.append(
          nTd,
          el('td', 'nx-muted', fmtAgo(r.queued_at || r.started_at)),
          el('td', 'nx-muted', r.status === 'queued' ? '—' : fmtRuntime(r)),
        );
        const tagTd = el('td');
        for (const t of (r.tracked?.tags || []).slice(0, 3)) tagTd.appendChild(el('span', 'nx-tag', String(t)));
        tr.appendChild(tagTd);

        for (const c of visibleCols) {
          const val = c.kind === 'config' ? configOfRun(r)[c.id] : summaryOfRun(r)[c.id];
          tr.appendChild(el('td', 'nx-mono num', showVal(val) || '—'));
        }
        tbody.appendChild(tr);
      }
    }
    tbl.appendChild(tbody);
    tWrap.appendChild(tbl);
    main.appendChild(tWrap);
  };

  /* ── Signature SILICON View ── */
  const renderSilicon = (main: HTMLElement): void => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const runs: any[] = Array.isArray(snapshot?.runs) ? snapshot.runs : [];
    const running = runs.filter((r) => r.status === 'running').length;
    const queued = runs.filter((r) => ['queued', 'pending', 'held', 'ticket'].includes(String(r.status || '').toLowerCase())).length;

    const avgLoad = pods.length ? Math.round(pods.reduce((s, p) => s + num(p.utilisation?.gpu_util_pct), 0) / pods.length) : 0;
    const usedVram = pods.reduce((s, p) => s + num(p.utilisation?.vram_used_gb), 0);
    const totalVram = pods.reduce((s, p) => s + num(p.accelerator?.memory_gb, num(p.ram_gb)), 0);
    const hotPod = pods.filter((p) => p.utilisation?.temperature_c != null).sort((a, b) => num(b.utilisation?.temperature_c) - num(a.utilisation?.temperature_c))[0];
    const reportingPower = pods.filter((p) => p.utilisation?.power_w != null);
    const totalWatts = reportingPower.reduce((s, p) => s + num(p.utilisation?.power_w), 0);

    const head = el('div', 'nx-head');
    const tw = el('div', 'nx-head-titles');
    tw.append(el('h2', 'nx-h1', 'Silicon Telemetry'), el('div', 'nx-sub', selectedPodFilter ? `Filtered to ${selectedPodFilter}` : 'Per-node GPU, CPU, RAM, thermals & hourly load sparklines'));
    const act = el('div', 'nx-actions');
    if (selectedPodFilter) {
      const clr = el('button', 'nx-btn sm', 'Show all nodes');
      clr.type = 'button';
      clr.onclick = () => { selectedPodFilter = ''; render(); };
      act.appendChild(clr);
    }
    const rfB = el('button', 'nx-btn', loading ? 'Refreshing…' : '↻ Refresh');
    rfB.type = 'button';
    rfB.onclick = () => void refreshSnapshot();
    act.appendChild(rfB);
    head.append(tw, act);
    main.appendChild(head);

    const sum = el('div', 'nx-silicon-summary');
    const mkS = (k: string, val: string, sub: string) => {
      const c = el('div', 'nx-ss-cell');
      c.appendChild(el('span', 'nx-ss-k', k));
      const v = el('div', 'nx-ss-v', val);
      v.appendChild(el('span', '', ` ${sub}`));
      c.appendChild(v);
      return c;
    };
    sum.append(
      mkS('Cluster GPU load', `${avgLoad}%`, `· ${pods.length} GPU nodes`),
      mkS('GPU memory', usedVram.toFixed(1), `/ ${totalVram.toFixed(1)} GB schedulable`),
      mkS('Jobs', String(running), `running · ${queued} queued`),
      mkS('Hottest', hotPod ? `${Math.round(num(hotPod.utilisation.temperature_c))}°C` : '—', hotPod ? `· ${hotPod.pod_id}` : '· no sensor'),
      mkS('Power', totalWatts > 0 ? `${Math.round(totalWatts)}W` : '—', reportingPower.length ? `· ${reportingPower.length} of ${pods.length} report` : '· no sensor'),
    );
    main.appendChild(sum);

    const grid = el('div', 'nx-silicon-grid');
    const visiblePods = selectedPodFilter ? pods.filter((p) => p.pod_id === selectedPodFilter) : pods;
    visiblePods.forEach((pod, idx) => {
      const color = podAccent(pod, idx).hex;
      const card = el('div', 'nx-silicon-card');
      const isOnline = String(pod.status || '').toLowerCase() !== 'offline';
      const acc = pod.accelerator || {};
      const util = pod.utilisation || {};
      const sys = pod.system || {};
      const gpuLoad = num(util.gpu_util_pct, 0);
      const vramUsed = num(util.vram_used_gb, 0);
      const vramTotal = num(acc.memory_gb, num(pod.ram_gb, 0));
      const cpuPct = num(sys.cpu_util_pct, 0);
      const ramUsed = num(sys.ram_used_gb, 0);
      const ramTotal = num(sys.ram_total_gb, num(pod.ram_gb, 0));

      const sHead = el('div', 'nx-sil-head');
      const tLeft = el('div', '');
      const tRow = el('div', 'nx-sil-title');
      const dot = el('span', 'nx-dot');
      dot.style.cssText = `background:${color};box-shadow:0 0 8px ${color}`;
      tRow.append(dot, el('span', '', `${pod.display_name || pod.pod_id}${pod.machine ? ` · ${pod.machine}` : ''}`));
      tLeft.append(tRow, el('div', 'nx-sil-hw', pod.hardware || acc.sku || 'Node'));
      sHead.append(tLeft, el('span', `nx-pill-status${isOnline ? '' : ' off'}`, isOnline ? 'Online' : 'Offline'));
      card.appendChild(sHead);

      const body = el('div', 'nx-sil-body');
      body.appendChild(buildDonutSvg(gpuLoad, color));
      const bars = el('div', 'nx-sil-bars');
      const mkBar = (lbl: string, mainV: string, subV: string, pct: number, barCol: string) => {
        const r = el('div', 'nx-sb-row');
        const t = el('div', 'nx-sb-top');
        const vl = el('span', 'nx-sb-val', mainV);
        if (subV) vl.appendChild(el('span', '', subV));
        t.append(el('span', '', lbl), vl);
        const tr = el('div', 'nx-sb-track');
        const fl = el('div', 'nx-sb-fill');
        fl.style.cssText = `width:${Math.max(0, Math.min(100, pct))}%;background:${barCol}`;
        tr.appendChild(fl);
        r.append(t, tr);
        return r;
      };
      const thermText = [
        util.temperature_c != null ? `${Math.round(num(util.temperature_c))}°C` : null,
        util.power_w != null ? `${Math.round(num(util.power_w))}W` : null,
      ].filter(Boolean).join(' · ') || '—';
      bars.append(
        mkBar('GPU memory', vramUsed.toFixed(1), ` / ${Math.round(vramTotal)} GB`, vramTotal > 0 ? (vramUsed / vramTotal) * 100 : 0, color),
        mkBar('CPU', `${Math.round(cpuPct)}%`, ` · ${pod.cpu_threads || '?'} thr`, cpuPct, '#7DB7EE'),
        mkBar('RAM', ramUsed.toFixed(1), ` / ${Math.round(ramTotal)} GB`, ramTotal > 0 ? (ramUsed / ramTotal) * 100 : 0, '#9AA8BD'),
        mkBar('Temp · power', thermText, '', util.temperature_c != null ? (num(util.temperature_c) / 95) * 100 : 0, color),
      );
      body.appendChild(bars);
      card.appendChild(body);

      const { svg: sparkSvg, peakPct } = buildHistorySparkline(pod.utilisation_history, color);
      const spHead = el('div', 'nx-sil-spark-head');
      spHead.append(el('span', '', 'GPU load · last hour'), el('span', '', `peak ${peakPct}%`));
      card.append(spHead, sparkSvg);

      const lastRun = runs.find((r) => r.pod_id === pod.pod_id);
      const footText = lastRun
        ? `${lastRun.status === 'running' ? 'Running' : 'Last'}  ${lastRun.spec?.name || lastRun.run_id} · ${fmtAgo(lastRun.finished_at || lastRun.started_at || lastRun.queued_at)}`
        : 'Nothing running';
      card.appendChild(el('div', 'nx-sil-foot', footText));
      grid.appendChild(card);
    });
    main.appendChild(grid);
  };

  /* ── CONSOLE VIEW ── */
  const renderConsole = (main: HTMLElement): void => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const head = el('div', 'nx-head');
    const tw = el('div', 'nx-head-titles');
    tw.append(el('h2', 'nx-h1', 'Console'), el('div', 'nx-sub', 'Live fleet event stream & ad-hoc job dispatch'));
    const act = el('div', 'nx-actions');
    for (const s of ['all', 'info', 'success', 'warn', 'error'] as const) {
      const b = el('button', `nx-btn sm${consoleSev === s ? ' active' : ''}`, s[0].toUpperCase() + s.slice(1));
      b.type = 'button';
      b.onclick = () => { consoleSev = s; render(); };
      act.appendChild(b);
    }
    const sBox = el('div', 'nx-search');
    sBox.appendChild(svgEl(ICONS.search, 12));
    const sIn = el('input');
    sIn.placeholder = 'Filter events…';
    sIn.value = consoleSearch;
    sIn.oninput = () => { consoleSearch = sIn.value; render(); };
    sBox.appendChild(sIn);
    const clrB = el('button', 'nx-btn sm', 'Clear');
    clrB.type = 'button';
    clrB.onclick = () => { consoleTracker.clear(); render(); };
    act.append(sBox, clrB);
    head.append(tw, act);
    main.appendChild(head);

    if (statusBanner) main.appendChild(el('div', `nx-banner${statusBanner.ok ? ' ok' : ' err'}`, statusBanner.text));

    const q = consoleSearch.trim().toLowerCase();
    const visible = consoleTracker.events.filter((ev) => {
      if (consoleSev !== 'all' && ev.severity !== consoleSev) return false;
      if (q && !`${ev.source} ${ev.message}`.toLowerCase().includes(q)) return false;
      return true;
    }).slice().reverse();

    const logPanel = el('div', 'nx-panel');
    logPanel.style.cssText = 'flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:4px;font-family:var(--nx-mono);font-size:11.5px';
    for (const ev of visible) {
      const line = el('div', '');
      line.style.cssText = 'display:grid;grid-template-columns:64px 56px minmax(0,1fr);gap:8px;padding:3px 6px;border-radius:6px';
      const ts = el('span', 'nx-muted', fmtConsoleTs(ev.ts));
      const src = el('span', 'nx-muted', `[${ev.source}]`);
      const msg = el('span', '', ev.message);
      if (ev.severity === 'error') msg.style.color = 'var(--nx-red)';
      else if (ev.severity === 'warn') msg.style.color = 'var(--nx-amber)';
      else if (ev.severity === 'success') msg.style.color = 'var(--nx-green)';
      line.append(ts, src, msg);
      logPanel.appendChild(line);
    }
    main.appendChild(logPanel);

    // Quick command dispatch bar
    const dispatch = el('form', 'nx-panel');
    dispatch.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap';
    const tSel = el('select', 'nx-select');
    tSel.style.width = 'auto';
    for (const [k, l] of [['gpu', 'GPU'], ['cpu', 'CPU']] as const) {
      const o = el('option', '', l); o.value = k;
      if (consoleCmdTarget === k) o.selected = true;
      tSel.appendChild(o);
    }
    tSel.onchange = () => { consoleCmdTarget = tSel.value === 'cpu' ? 'cpu' : 'gpu'; };

    const pSel = el('select', 'nx-select');
    pSel.style.width = 'auto';
    const ao = el('option', '', 'Auto'); ao.value = ''; pSel.appendChild(ao);
    for (const p of pods) {
      const o = el('option', '', p.pod_id); o.value = p.pod_id;
      if (consoleCmdPod === p.pod_id) o.selected = true;
      pSel.appendChild(o);
    }
    pSel.onchange = () => { consoleCmdPod = pSel.value; };

    const cIn = el('input', 'nx-input');
    cIn.style.flex = '1';
    cIn.placeholder = 'Dispatch shell command to cluster (e.g. nvidia-smi or python train.py)…';
    cIn.value = consoleCmdText;
    cIn.oninput = () => { consoleCmdText = cIn.value; };

    const go = el('button', 'nx-btn primary sm', 'Run');
    go.type = 'submit';
    dispatch.onsubmit = async (e) => {
      e.preventDefault();
      if (!consoleCmdText.trim()) return;
      try {
        await writeApi('submitJob', {
          target: consoleCmdTarget,
          pod: consoleCmdPod || undefined,
          command: consoleCmdText.trim(),
        });
        consoleCmdText = '';
        statusBanner = { ok: true, text: 'Dispatched command to Nexus queue.' };
        await refreshSnapshot(true);
      } catch (err) {
        statusBanner = { ok: false, text: err instanceof Error ? err.message : String(err) };
        render();
      }
    };
    dispatch.append(tSel, pSel, cIn, go);
    main.appendChild(dispatch);
  };

  /* ── HEALTH & ALERTS VIEW ── */
  const renderHealth = (main: HTMLElement): void => {
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const notices: any[] = Array.isArray(snapshot?.notifications) ? snapshot.notifications : [];
    const head = el('div', 'nx-head');
    const tw = el('div', 'nx-head-titles');
    tw.append(el('h2', 'nx-h1', 'Health & Alerts'), el('div', 'nx-sub', `${pods.length} nodes checked · ${notices.length} notifications`));
    const act = el('div', 'nx-actions');
    if (notices.length > 0) {
      const mr = el('button', 'nx-btn sm', 'Mark All Read');
      mr.type = 'button';
      mr.onclick = async () => { await writeApi('markAllRead'); await refreshSnapshot(true); };
      act.appendChild(mr);
    }
    head.append(tw, act);
    main.appendChild(head);

    const list = el('div', 'nx-list');
    for (const p of pods) {
      const checks: any[] = Array.isArray(p.health) ? p.health : [];
      const row = el('div', 'nx-row');
      const m = el('div', 'nx-row-main');
      const passes = checks.filter((c) => c.status === 'pass').length;
      m.append(
        el('div', 'nx-row-title', `${p.pod_id} (${p.machine || ''}) · ${passes}/${checks.length} checks passing`),
        el('div', 'nx-row-sub', checks.map((c) => `${c.title}: ${c.detail || c.status}`).join(' | ')),
      );
      row.appendChild(m);
      list.appendChild(row);
    }
    main.appendChild(list);
  };

  /* ── Agent / Ask Fairy Right Drawer ── */
  const buildAgentDrawer = (): HTMLElement => {
    const drawer = el('aside', 'nx-agent-drawer');
    const pods: any[] = Array.isArray(snapshot?.pods) ? snapshot.pods : [];
    const runs: any[] = Array.isArray(snapshot?.runs) ? snapshot.runs : [];

    const sendQ = async (rawQ: string): Promise<void> => {
      const q = rawQ.trim();
      if (!q || agentBusy) return;
      agentMessages = [...agentMessages, { role: 'user', text: q }];
      agentDraft = '';
      agentBusy = true;
      render();
      const ctx = `Nexus Cluster: ${pods.length} pods (${pods.map((p) => `${p.pod_id}:${p.accelerator?.sku || ''}:${num(p.utilisation?.gpu_util_pct)}%`).join(', ')}), ${runs.length} runs`;
      try {
        if (!api?.btw) {
          onDraft?.(`${q}\n\n[Nexus Context: ${ctx}]`);
          agentBusy = false;
          return;
        }
        const reply = await api.btw(`Context: ${ctx}\n\nQuestion: ${q}`);
        const text = typeof reply === 'string' ? reply : String(reply?.text || 'No response.');
        agentMessages = [...agentMessages, { role: 'assistant', text }];
      } catch (err) {
        agentMessages = [...agentMessages, { role: 'assistant', text: err instanceof Error ? err.message : String(err) }];
      } finally {
        agentBusy = false;
        render();
      }
    };

    const head = el('div', 'nx-head');
    head.append(el('span', 'nx-sub', 'AGENT'), (() => {
      const b = el('button', 'nx-btn sm', '✕');
      b.type = 'button';
      b.onclick = () => { agentOpen = false; render(); };
      return b;
    })());
    drawer.appendChild(head);

    const msgs = el('div', 'nx-agent-msgs');
    if (agentMessages.length === 0) {
      msgs.append(el('div', 'nx-row-title', 'Ask Fairy'), el('div', 'nx-sub', 'Runs locally via Baryon with Nexus cluster context.'));
      for (const s of [
        'Which pod has the most free VRAM right now?',
        'Summarize recent job status across Fleet nodes',
        'Check node health and thermals',
      ]) {
        const b = el('button', 'nx-btn sm', `✦ ${s}`);
        b.type = 'button';
        b.style.justifyContent = 'flex-start';
        b.onclick = () => void sendQ(s);
        msgs.appendChild(b);
      }
    } else {
      for (const m of agentMessages) msgs.appendChild(el('div', `nx-msg ${m.role}`, m.text));
      if (agentBusy) msgs.appendChild(el('div', 'nx-msg assistant', 'Thinking…'));
    }
    drawer.appendChild(msgs);

    const form = el('form', 'nx-actions');
    const inp = el('input', 'nx-input nx-agent-input');
    inp.style.flex = '1';
    inp.placeholder = 'Ask Fairy about Nexus...';
    inp.value = agentDraft;
    inp.disabled = agentBusy;
    inp.oninput = () => { agentDraft = inp.value; };
    const go = el('button', 'nx-btn primary sm', '↑');
    go.type = 'submit';
    go.disabled = agentBusy;
    form.onsubmit = (e) => { e.preventDefault(); void sendQ(agentDraft); };
    form.append(inp, go);
    drawer.appendChild(form);
    return drawer;
  };

  const render = (): void => {
    if (!active) return;
    // Preserve focus on text input if re-rendering during typing
    const focused = document.activeElement as HTMLInputElement | null;
    const focusSel = focused?.tagName === 'INPUT' ? focused.placeholder : null;
    const focusPos = focused?.selectionStart ?? null;

    root.innerHTML = '';
    const shell = el('div', 'nx-shell');
    shell.addEventListener('click', () => {
      if (notifOpen) { notifOpen = false; render(); }
    });
    shell.appendChild(buildSidebar());
    if (notifOpen) shell.appendChild(buildNotifPopover());

    const main = el('section', 'nx-main');
    if (activeTab === 'fleet') renderFleet(main);
    else if (activeTab === 'mission') renderMission(main);
    else if (activeTab === 'sweeps') renderSweeps(main);
    else if (activeTab === 'compare') renderCompare(main);
    else if (activeTab === 'models') renderModels(main);
    else if (activeTab === 'inference') renderInference(main);
    else if (activeTab === 'experiments') renderExperiments(main);
    else if (activeTab === 'silicon') renderSilicon(main);
    else if (activeTab === 'console') renderConsole(main);
    else renderHealth(main);

    shell.appendChild(main);
    if (agentOpen) shell.appendChild(buildAgentDrawer());
    if (paletteOpen) shell.appendChild(buildCommandPalette());
    root.appendChild(shell);

    if (focusSel) {
      const nextInp = [...root.querySelectorAll<HTMLInputElement>('input')].find((i) => i.placeholder === focusSel);
      if (nextInp) {
        nextInp.focus();
        if (focusPos !== null) try { nextInp.setSelectionRange(focusPos, focusPos); } catch {}
      }
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (!active) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      e.stopPropagation();
      paletteOpen = !paletteOpen;
      paletteQuery = '';
      paletteIndex = 0;
      render();
      if (paletteOpen) root.querySelector<HTMLInputElement>('.nx-palette-input-wrap input')?.focus();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
      e.preventDefault();
      agentOpen = !agentOpen;
      render();
      if (agentOpen) root.querySelector<HTMLInputElement>('.nx-agent-input')?.focus();
    } else if (e.key === 'Escape' && (paletteOpen || notifOpen)) {
      e.preventDefault();
      e.stopPropagation();
      paletteOpen = false;
      notifOpen = false;
      render();
    }
  };

  const show = (): void => {
    active = true;
    root.hidden = false;
    document.documentElement.classList.add('nexus-open');
    window.addEventListener('keydown', onKeyDown, true);
    onShow?.();
    render();
    void refreshSnapshot();
    if (pollTimer !== null) clearInterval(pollTimer);
    pollTimer = window.setInterval(() => { if (active) void refreshSnapshot(true); }, 10_000);
  };

  const hide = (): void => {
    if (!active) return;
    active = false;
    window.removeEventListener('keydown', onKeyDown, true);
    if (pollTimer !== null) { clearInterval(pollTimer); pollTimer = null; }
    root.hidden = true;
    document.documentElement.classList.remove('nexus-open');
    onHide?.();
  };

  const toggle = (): void => {
    if (active) hide();
    else show();
  };

  const open = (target?: NexusOpenTarget): void => {
    if (target?.tab) {
      activeTab = target.tab === 'jobs' ? 'mission' : target.tab === 'artifacts' ? 'models' : target.tab;
    }
    if (target?.pod) selectedPodFilter = target.pod;
    show();
  };

  return { show, hide, toggle, open, isOpen: () => active };
}
