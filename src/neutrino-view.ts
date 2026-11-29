import './neutrino-view.css';
import { renderDiff } from './changes-pane.js';

export type HomeTab = 'overview' | 'repos' | 'prs' | 'ci' | 'server';
export type RepoTab = 'overview' | 'code' | 'branches' | 'work' | 'commits' | 'prs' | 'ci' | 'meta';
type HomePrFilter = 'all' | 'ready' | 'open';
type RepoKind = 'server' | 'workstation';
type RunSeriesKey = 'passing' | 'active' | 'failing';

export interface NeutrinoOpenTarget {
  kind?: 'home' | 'repo' | 'pr' | 'run';
  tab?: HomeTab | RepoTab;
  repo?: string;
  scope?: RepoKind;
  number?: number;
  id?: string | number;
}

type NeutrinoViewState =
  | { kind: 'home'; tab: HomeTab }
  | { kind: 'repo'; repo: string; scope: RepoKind; tab: RepoTab }
  | { kind: 'pr'; repo: string; number: number }
  | { kind: 'run'; repo: string; id: string | number };

interface SplinePoint { x: number; y: number; val: number }
interface RunSeriesBucket { key: string; label: string; total: number; passing: number; active: number; failing: number }
interface RunSeriesLegendItem { key: RunSeriesKey; label: string; color: string }
interface RunSeries { days: RunSeriesBucket[]; legend: RunSeriesLegendItem[]; maxValue: number; totalValue: number }
interface BreakdownItem { label: string; value: number; color: string }

export interface NeutrinoMirror { state: string; url?: string; lastOk?: string }
export interface NeutrinoRepoSummary { id: string; name: string; branch?: string; path?: string; mirror?: NeutrinoMirror | null }
export interface NeutrinoReposResponse { host?: string | null; repos?: NeutrinoRepoSummary[]; total?: number }
export interface NeutrinoRun {
  id: string | number; repo: string; number: number; name?: string; workflow?: string; state: string;
  branch?: string; sha?: string; event?: string; pull?: number; error?: string;
  createdAt?: string; startedAt?: string; finishedAt?: string;
}
export interface NeutrinoJobStep { name: string; state: string; exit_code?: number | null }
export interface NeutrinoJob { id: string | number; name: string; state: string; executor?: string; environment?: string; steps?: NeutrinoJobStep[] }
export interface NeutrinoRunData { run: NeutrinoRun; jobs?: NeutrinoJob[]; warnings?: string[] }
export interface NeutrinoCiLog { jobName?: string; log?: string; note?: string }
export interface NeutrinoWaitingApproval { repo: string; run: string | number; number: number; job: string | number; job_name?: string; run_name?: string; environment?: string; branch?: string }
export interface NeutrinoPrSummary { repo: string; number: number; title: string; source: string; target: string; state?: string; openNotes?: number; checks?: string; updatedAt?: string; updated?: string; bucket?: 'ready' | 'open' }
export interface NeutrinoPrFile { path: string; binary?: boolean; additions?: number; deletions?: number }
export interface NeutrinoPrNote { id: string | number; path: string; line?: number; currentLine?: number; text: string; resolved?: boolean }
export interface NeutrinoPrCheck { id: string | number; name?: string; workflow?: string; state: string }
export interface NeutrinoPrMergeability { clean: boolean; conflicts?: string[]; behind?: number }
export interface NeutrinoPrData {
  repo: string; number: number; title: string; state: string; source: string; target: string; body?: string;
  mergeability?: NeutrinoPrMergeability; checks?: NeutrinoPrCheck[]; files?: NeutrinoPrFile[]; notes?: NeutrinoPrNote[];
}
export interface NeutrinoPrDiff { text?: string }
export interface NeutrinoRule { pattern: string; require_pull?: boolean; block_force?: boolean; block_delete?: boolean; required_checks?: string[] }
export interface NeutrinoEnvironment { name: string; require_approval?: boolean }
export interface NeutrinoSecret { name: string }
export interface NeutrinoVariable { name: string; value: string }
export interface NeutrinoRepoLanguage { name: string; bytes: number }
export interface NeutrinoRepoData {
  id: string; name?: string; branch?: string; branches?: unknown[]; mirror?: NeutrinoMirror | null; path?: string;
  license?: string; readme?: string | null; commits?: number; commitsCapped?: boolean; contributors?: number; files?: number;
  languages?: NeutrinoRepoLanguage[]; allPrs?: NeutrinoPrSummary[]; runs?: NeutrinoRun[]; rules?: NeutrinoRule[];
  environments?: NeutrinoEnvironment[]; workStatus?: any;
}
export interface NeutrinoCommitSummary { sha: string; short?: string; subject?: string; author?: string; date?: string; refs?: string[] }
export interface NeutrinoCommitsData { commits?: NeutrinoCommitSummary[]; more?: boolean }
export interface NeutrinoCommitFile { path: string; added?: number | null; removed?: number | null }
export interface NeutrinoCommitDetail { message?: string; files?: NeutrinoCommitFile[] }
interface ExpandedCommit { detail: NeutrinoCommitDetail; diffs: Map<string, string> }
export interface NeutrinoWorkflow { name?: string; file: string; error?: string; triggers?: string[] }
export interface NeutrinoWorkflowsData { workflows?: NeutrinoWorkflow[] }
export interface NeutrinoRulesData { rules?: NeutrinoRule[]; overrides?: any[] }
export interface NeutrinoVaultData { environments?: NeutrinoEnvironment[]; secrets?: NeutrinoSecret[]; variables?: NeutrinoVariable[] }
export interface NeutrinoStatus {
  connected?: boolean;
  role?: string; host?: string | null; version?: string; protocol?: string | number; repos?: number;
  localEngine?: { version?: string; protocol?: number; role?: string; repos?: number } | null;
  failingMirrors?: unknown[];
  ci?: { graviton?: boolean; running?: number; queued?: number; used_cpus?: number; budget_cpus?: number };
}
export interface NeutrinoInbox { host?: string; waiting?: NeutrinoWaitingApproval[]; ready?: NeutrinoPrSummary[]; open?: NeutrinoPrSummary[]; runs?: NeutrinoRun[] }
export interface NeutrinoCloneResult { clone?: { folder?: string; cloned?: boolean }; [key: string]: unknown }

export interface NeutrinoViewApi {
  neutrinoStatus?: () => Promise<NeutrinoStatus | null>;
  neutrinoInbox?: () => Promise<NeutrinoInbox | null>;
  neutrinoRepos?: (options?: { kind?: string; limit?: number }) => Promise<NeutrinoReposResponse | null>;
  neutrinoRepo?: (repo: string) => Promise<NeutrinoRepoData | null>;
  neutrinoCommits?: (repo: string, options?: { branch?: string; skip?: number; limit?: number }) => Promise<NeutrinoCommitsData | null>;
  neutrinoCommit?: (repo: string, sha: string) => Promise<NeutrinoCommitDetail | null>;
  neutrinoCommitFileDiff?: (repo: string, sha: string, path: string) => Promise<string | null>;
  neutrinoClone?: (repo: string) => Promise<NeutrinoCloneResult | null>;
  neutrinoPr?: (repo: string, number: number) => Promise<NeutrinoPrData | null>;
  neutrinoPrDiff?: (repo: string, number: number, path: string) => Promise<NeutrinoPrDiff | null>;
  neutrinoPrCreate?: (args: { repo: string; title: string; body?: string; source: string; target: string }) => Promise<{ number: number } | null>;
  neutrinoPrUpdate?: (args: { repo: string; number: number; title?: string; body?: string; state?: string }) => Promise<unknown>;
  neutrinoPrNote?: (args: { repo: string; number: number; path: string; side: string; line: number; text: string }) => Promise<unknown>;
  neutrinoPrResolveNote?: (args: { repo: string; number: number; note: string | number; resolved: boolean }) => Promise<unknown>;
  neutrinoPrMerge?: (args: { repo: string; number: number; strategy: string; message?: string; delete_source?: boolean }) => Promise<{ sha?: string } | null>;
  neutrinoRun?: (repo: string, id: string | number) => Promise<NeutrinoRunData | null>;
  neutrinoCiLog?: (repo: string, run: string | number, job: string | number) => Promise<NeutrinoCiLog | null>;
  neutrinoRunStart?: (args: { repo: string; workflow: string; branch: string }) => Promise<{ id: string | number; number: number } | null>;
  neutrinoRunRerun?: (args: { repo: string; id: string | number }) => Promise<{ id: string | number; number: number } | null>;
  neutrinoRunCancel?: (args: { repo: string; id: string | number }) => Promise<unknown>;
  neutrinoJobApprove?: (args: { repo: string; job: string | number; approve: boolean }) => Promise<unknown>;
  neutrinoWorkflows?: (repo: string, branch?: string) => Promise<NeutrinoWorkflowsData | null>;
  neutrinoRules?: (repo: string) => Promise<NeutrinoRulesData | null>;
  neutrinoVault?: (repo: string, environment?: string) => Promise<NeutrinoVaultData | null>;
  neutrinoMirrorNow?: (repo: string) => Promise<unknown>;
  neutrinoCreateRepo?: (args: { name: string; description: string }) => Promise<{ id?: string; cloneUrl?: string } | null>;
  neutrinoBackup?: () => Promise<{ path?: string } | null>;
  neutrinoRead?: (action: string, params?: Record<string, unknown>) => Promise<any>;
  neutrinoWrite?: (action: string, params?: Record<string, unknown>) => Promise<any>;
}

export interface NeutrinoViewOptions {
  api: NeutrinoViewApi | null | undefined;
  root: HTMLElement;
  onOpenWork?: ((next: NeutrinoCloneResult, message: string) => void) | null;
  onDraft?: ((prompt: string) => void) | null;
  onError?: (message: string) => void;
  onShow?: () => void;
  onHide?: () => void;
}

export interface NeutrinoViewController {
  show: () => void;
  hide: () => void;
  toggle: () => void;
  open: (target?: NeutrinoOpenTarget) => void;
  isOpen: () => boolean;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== '') node.textContent = text;
  return node;
};
const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
};
const navSvg = (pathD: string): SVGSVGElement => {
  const s = svgEl('svg', { viewBox: '0 0 16 16', class: 'nv-nav-icon', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  for (const d of pathD.split('|')) s.append(svgEl('path', { d }));
  return s;
};
const NAV_ICONS: Record<string, string> = {
  overview: 'M2.5 2.5h4.5v4.5H2.5z|M9 2.5h4.5v4.5H9z|M2.5 9h4.5v4.5H2.5z|M9 9h4.5v4.5H9z',
  code: 'M5.5 4.5 2 8l3.5 3.5|M10.5 4.5 14 8l-3.5 3.5|M9 3.5 7 12.5',
  work: 'M3 3h10v10H3z|M6 8h4|M8 6v4',
  commits: 'M8 2.5v11|M5.2 8a2.8 2.8 0 1 0 5.6 0 2.8 2.8 0 1 0-5.6 0',
  branches: 'M5 3v10|M11 4v2.5c0 2-6 2-6 4.5|M3.8 3h2.4M9.8 4h2.4M3.8 13h2.4',
  prs: 'M4.5 3.5v9|M11.5 5.5v7|M4.5 5.5c4 0 5.5 1 7 2.5',
  ci: 'M8 1.8a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 1 0 0-12.4|M6.6 5.6 10.6 8l-4 2.4z',
  meta: 'M8 2.5a2 2 0 0 1 2 2v1h1.5a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 12V7a1.5 1.5 0 0 1 1.5-1.5H6v-1a2 2 0 0 1 2-2z',
  server: 'M2.5 4.5h11v3h-11z|M2.5 9.5h11v3h-11z',
};

const cleanErr = (error: unknown): string =>
  String((error as { message?: unknown } | null | undefined)?.message || error || '').replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');

const relativeTime = (iso: string | null | undefined, now = Date.now()): string => {
  const at = Date.parse(iso || '');
  if (!Number.isFinite(at)) return '—';
  const mins = Math.round((now - at) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 14) return `${days}d ago`;
  return new Date(at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: new Date(at).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' });
};

const stateBadgeClass = (state: string | null | undefined): string => {
  const s = String(state || '').toLowerCase();
  if (['success', 'ok', 'clean', 'passing', 'ready', 'open'].includes(s)) return 'is-pass';
  if (['failure', 'failing', 'conflicts', 'closed', 'error', 'cancelled'].includes(s)) return 'is-fail';
  if (['waiting', 'running', 'queued', 'pending'].includes(s)) return 'is-warn';
  if (s === 'merged') return 'is-accent';
  return '';
};
const stateChip = (state = '', label = ''): HTMLSpanElement => {
  const clean = String(state || '').toLowerCase();
  return el('span', `nv-chip ${stateBadgeClass(clean)}`.trim(), label || clean || '—');
};

function renderInlineMd(container: HTMLElement, text: string): void {
  const parts = text.split(/(`[^`]+`)/g);
  for (const part of parts) {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      container.append(el('code', 'nv-inline-code', part.slice(1, -1)));
    } else {
      container.append(document.createTextNode(part));
    }
  }
}

function renderSafeMarkdown(md: string): HTMLElement {
  const box = el('div', 'nv-readme-body');
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      const pre = el('pre', 'nv-md-code');
      pre.append(el('code', '', codeLines.join('\n')));
      box.append(pre);
      continue;
    }
    if (!line.trim()) { i++; continue; }
    if (line.startsWith('# ')) { const h = el('h1', 'nv-md-h1'); renderInlineMd(h, line.slice(2)); box.append(h); i++; continue; }
    if (line.startsWith('## ')) { const h = el('h2', 'nv-md-h2'); renderInlineMd(h, line.slice(3)); box.append(h); i++; continue; }
    if (line.startsWith('### ')) { const h = el('h3', 'nv-md-h3'); renderInlineMd(h, line.slice(4)); box.append(h); i++; continue; }
    if (line.startsWith('> ')) {
      const q = el('blockquote', 'nv-md-quote');
      const qLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('> ')) { qLines.push(lines[i].slice(2)); i++; }
      renderInlineMd(q, qLines.join(' '));
      box.append(q);
      continue;
    }
    if (/^[-*] /.test(line)) {
      const ul = el('ul', 'nv-md-ul');
      while (i < lines.length && /^[-*] /.test(lines[i])) {
        const li = el('li'); renderInlineMd(li, lines[i].slice(2)); ul.append(li); i++;
      }
      box.append(ul);
      continue;
    }
    const pLines: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#|##|###|> |[-*] |```)/.test(lines[i])) {
      pLines.push(lines[i]); i++;
    }
    const p = el('p'); renderInlineMd(p, pLines.join(' ')); box.append(p);
  }
  return box;
}

function monotoneSplinePath(pts: SplinePoint[]): string {
  if (!pts.length) return '';
  if (pts.length === 1) return `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
  const n = pts.length;
  const dx: number[] = [], dy: number[] = [], slope: number[] = [];
  const tangent = new Array<number>(n).fill(0);
  for (let i = 0; i < n - 1; i++) {
    const xStep = Math.max(1e-4, pts[i + 1].x - pts[i].x);
    const yStep = pts[i + 1].y - pts[i].y;
    dx.push(xStep); dy.push(yStep); slope.push(yStep / xStep);
  }
  tangent[0] = slope[0]; tangent[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) tangent[i] = 0;
    else {
      const common = dx[i - 1] + dx[i];
      tangent[i] = (3 * common) / ((common + dx[i]) / slope[i - 1] + (common + dx[i - 1]) / slope[i]);
    }
  }
  let d = `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const step = dx[i] / 3;
    d += ` C${(pts[i].x + step).toFixed(2)},${(pts[i].y + tangent[i] * step).toFixed(2)} ${(pts[i + 1].x - step).toFixed(2)},${(pts[i + 1].y - tangent[i + 1] * step).toFixed(2)} ${pts[i + 1].x.toFixed(2)},${pts[i + 1].y.toFixed(2)}`;
  }
  return d;
}

function buildRunSeries(runs: NeutrinoRun[] = [], daysCount = 14): RunSeries {
  const now = Date.now(), buckets: RunSeriesBucket[] = [], byKey = new Map<string, RunSeriesBucket>();
  const dayKey = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  for (let i = daysCount - 1; i >= 0; i--) {
    const at = new Date(now - i * 86400000), key = dayKey(at.getTime());
    const entry: RunSeriesBucket = { key, label: at.toLocaleDateString('en-US', { day: 'numeric', month: 'short' }), total: 0, passing: 0, active: 0, failing: 0 };
    buckets.push(entry); byKey.set(key, entry);
  }
  for (const r of runs) {
    const ms = Date.parse(r.finishedAt || r.startedAt || r.createdAt || '');
    const b = Number.isFinite(ms) ? byKey.get(dayKey(ms)) : undefined;
    if (!b) continue;
    const st = String(r.state || '').toLowerCase();
    b.total += 1;
    if (st === 'success') b.passing += 1;
    else if (st === 'failure' || st === 'cancelled' || st === 'error') b.failing += 1;
    else b.active += 1;
  }
  const legend: RunSeriesLegendItem[] = [
    { key: 'passing', label: 'Passing', color: '#34d399' },
    { key: 'active', label: 'Active / Waiting', color: '#38bdf8' },
    { key: 'failing', label: 'Failing', color: '#f87171' },
  ];
  let maxValue = 0, totalValue = 0;
  for (const b of buckets) { totalValue += b.total; maxValue = Math.max(maxValue, b.passing, b.active, b.failing); }
  return { days: buckets, legend, maxValue, totalValue };
}

/** Integrated full-screen Neutrino workspace styled like the native macOS Neutrino app. */
export function neutrinoView({
  api,
  root,
  onOpenWork = null,
  onDraft = null,
  onError = () => {},
  onShow = () => {},
  onHide = () => {},
}: NeutrinoViewOptions): NeutrinoViewController {
  let view: NeutrinoViewState = { kind: 'home', tab: 'overview' };
  let selectedRepo: { id: string; name: string; scope: RepoKind } | null = null;
  let status: NeutrinoStatus | null = null;
  let inbox: NeutrinoInbox | null = null;
  let repos: NeutrinoReposResponse | null = null;
  let workstationRepos: NeutrinoReposResponse | null = null;
  let repoData: NeutrinoRepoData | null = null;
  let commitsData: NeutrinoCommitsData | null = null;
  let readmeText: string | null = null;
  let readmePath: string | null = null;
  let prData: NeutrinoPrData | null = null;
  let runData: NeutrinoRunData | null = null;
  let ciLog: NeutrinoCiLog | null = null;
  let workflowsData: NeutrinoWorkflowsData | null = null;
  let rulesData: NeutrinoRulesData | null = null;
  let vaultData: NeutrinoVaultData | null = null;
  let backupsData: any = null;
  let devicesData: any[] | null = null;
  let globalVaultData: NeutrinoVaultData | null = null;

  let loading = false;
  let notice = '';
  let noticeTone: 'done' | 'info' = 'done';
  let sideFilter = '';
  let fileFilter = '';
  let homePrQuery = '';
  let homePrFilter: HomePrFilter = 'all';
  let showNewRepo = false;
  let showImportRepo = false;
  let showTrackRepo = false;
  let showNewPr = false;
  let showDispatch = false;
  let showEditPr = false;
  let showFullPrDiff = false;
  let prFullDiff: NeutrinoPrDiff | null = null;
  let selectedJob: string | number | null = null;
  let expandedCommits = new Map<string, ExpandedCommit>();
  let expandedPrFiles = new Map<string, string>();
  let treeData: { repo: string; commit: string; path: string; entries: Array<{ name: string; path: string; kind: string; size?: number | null; lastCommit?: { sha: string; short: string; subject: string; date: string | null } | null }> } | null = null;
  let blobData: { commit: string; path: string; size: number; binary: boolean; too_large: boolean; text?: string | null; lines: number } | null = null;
  let codeRev = '';
  let codePath = '';
  let filesCardCollapsed = false;
  let compareBase = '';
  let compareHead = '';
  let compareData: any = null;
  let compareDiffs = new Map<string, string>();
  let workStatusData: any = null;
  let workRemotes: Array<{ name: string; url: string }> = [];
  let workDiffs = new Map<string, string>();
  let workBranches: any[] = [];
  let stacksData: any[] | null = null;
  let branchStacksData: any[] | null = null;
  let ciSettingsData: { repo?: string; memoize?: boolean } | null = null;
  let provenanceData: any[] | null = null;
  let provenanceVerifyData: any = null;
  let runArtifacts: Array<{ run: number; job: string; path: string; size: number }> | null = null;
  let openArtifact: any = null;
  let frozenAttachment: any = null;
  let versionDiffData: any = null;
  let versionDiffExpanded = new Map<string, string>();
  let gradSeed = 0;

  const isOpen = (): boolean => !root.hidden;
  const branchNameOf = (b: unknown): string => (typeof b === 'string' ? b : String((b as { name?: string } | null)?.name || ''));
  const serverHostName = (): string => inbox?.host || status?.host || repos?.host || 'server';

  const guard = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    try { return await fn(); }
    catch (error) { onError(`Neutrino: ${cleanErr(error)}`); return null; }
  };

  function matchingServerRepo(repoIdOrName: string): NeutrinoRepoSummary | undefined {
    const needle = String(repoIdOrName || '').toLowerCase();
    return (repos?.repos || []).find(r => r.id.toLowerCase() === needle || r.name.toLowerCase() === needle);
  }

  function matchingWorkRepo(repoIdOrName: string): NeutrinoRepoSummary | undefined {
    const needle = String(repoIdOrName || '').toLowerCase();
    return (workstationRepos?.repos || []).find(r => r.id.toLowerCase() === needle || r.name.toLowerCase() === needle);
  }

  function resetSub({ keepNotice = false } = {}): void {
    repoData = null; commitsData = null; readmeText = null; readmePath = null;
    prData = null; runData = null; ciLog = null; workflowsData = null;
    rulesData = null; vaultData = null;
    showNewRepo = false; showImportRepo = false; showTrackRepo = false;
    showNewPr = false; showDispatch = false; showEditPr = false; showFullPrDiff = false;
    prFullDiff = null; selectedJob = null;
    expandedCommits = new Map(); expandedPrFiles = new Map();
    treeData = null; blobData = null; codeRev = ''; codePath = ''; fileFilter = ''; filesCardCollapsed = false;
    compareBase = ''; compareHead = ''; compareData = null; compareDiffs = new Map();
    workStatusData = null; workRemotes = []; workDiffs = new Map(); workBranches = [];
    stacksData = null; branchStacksData = null; ciSettingsData = null;
    provenanceData = null; provenanceVerifyData = null;
    runArtifacts = null; openArtifact = null; frozenAttachment = null;
    versionDiffData = null; versionDiffExpanded = new Map();
    if (!keepNotice) notice = '';
  }

  function invalidateHome(): void {
    status = null; inbox = null; repos = null; workstationRepos = null;
    backupsData = null; devicesData = null; globalVaultData = null;
  }

  async function ensureHomeLists(): Promise<void> {
    if (!api) return;
    const [st, inb, rp, ws] = await Promise.all([
      !status && api.neutrinoStatus ? api.neutrinoStatus().catch(() => null) : Promise.resolve(status),
      !inbox && api.neutrinoInbox ? api.neutrinoInbox().catch(() => null) : Promise.resolve(inbox),
      !repos && api.neutrinoRepos ? api.neutrinoRepos({ kind: 'server', limit: 150 }).catch(() => null) : Promise.resolve(repos),
      !workstationRepos && api.neutrinoRepos ? api.neutrinoRepos({ kind: 'workstation', limit: 150 }).catch(() => null) : Promise.resolve(workstationRepos),
    ]);
    status = st; inbox = inb; repos = rp; workstationRepos = ws;
  }

  async function ensureHomeServer(): Promise<void> {
    if (!api) return;
    const [bkp, dev, gv] = await Promise.all([
      api.neutrinoRead ? api.neutrinoRead('listBackups', {}).catch(() => null) : Promise.resolve(null),
      api.neutrinoRead ? api.neutrinoRead('listDevices', {}).catch(() => null) : Promise.resolve(null),
      api.neutrinoVault ? api.neutrinoVault('', '').catch(() => null) : Promise.resolve(null),
    ]);
    backupsData = bkp; devicesData = Array.isArray(dev) ? dev : []; globalVaultData = gv;
  }

  async function ensureCodeBrowser(repoId: string, scope: 'server' | 'local'): Promise<void> {
    if (!api?.neutrinoRead) return;
    const rev = codeRev || repoData?.branch || 'HEAD';
    treeData = await guard(() => api.neutrinoRead!('tree', { repo: repoId, rev, path: codePath, scope }));
    blobData = null;
  }

  async function ensureWorkCopy(repoId: string): Promise<void> {
    if (!api?.neutrinoRead) return;
    const [st, br, rem] = await Promise.all([
      guard(() => api.neutrinoRead!('workStatus', { repo: repoId })),
      api.neutrinoRead('branches', { repo: repoId, scope: 'local' }).catch(() => null),
      api.neutrinoRead('remotes', { repo: repoId }).catch(() => []),
    ]);
    workStatusData = st;
    workBranches = Array.isArray(br?.branches) ? br.branches : (Array.isArray(br) ? br : []);
    workRemotes = Array.isArray(rem) ? rem : [];
  }

  async function ensureRepoMeta(repoId: string): Promise<void> {
    const [rules, vault] = await Promise.all([
      !rulesData && api?.neutrinoRules ? guard(() => api.neutrinoRules!(repoId)) : Promise.resolve(rulesData),
      !vaultData && api?.neutrinoVault ? guard(() => api.neutrinoVault!(repoId, '')) : Promise.resolve(vaultData),
    ]);
    rulesData = rules; vaultData = vault;
  }

  function selectRepo(id: string, name: string, scope: RepoKind, tab: RepoTab = 'code'): void {
    resetSub({ keepNotice: true });
    selectedRepo = { id, name, scope };
    view = { kind: 'repo', repo: id, scope, tab };
    void loadCurrent();
  }

  async function loadCurrent({ force = false, silentRepoFallback = false, autoPickRepo = false } = {}): Promise<void> {
    if (!api || loading || root.hidden) return;
    loading = true;
    render();
    try {
      if (force) {
        invalidateHome();
        if (view.kind === 'repo') {
          repoData = null; commitsData = null; readmeText = null; readmePath = null;
          rulesData = null; vaultData = null; expandedCommits = new Map();
          treeData = null; blobData = null; workStatusData = null;
          stacksData = null; branchStacksData = null; ciSettingsData = null;
        } else if (view.kind === 'pr') {
          prData = null; prFullDiff = null; expandedPrFiles = new Map(); versionDiffData = null;
        } else if (view.kind === 'run') {
          runData = null; ciLog = null; runArtifacts = null; openArtifact = null;
        }
      }

      await ensureHomeLists();

      if (autoPickRepo && !selectedRepo && view.kind === 'home' && view.tab === 'overview') {
        const ws0 = workstationRepos?.repos?.[0];
        const sv0 = repos?.repos?.[0];
        if (ws0) {
          selectedRepo = { id: ws0.id, name: ws0.name || ws0.id, scope: 'workstation' };
          view = { kind: 'repo', repo: ws0.id, scope: 'workstation', tab: 'code' };
        } else if (sv0) {
          selectedRepo = { id: sv0.id, name: sv0.name || sv0.id, scope: 'server' };
          view = { kind: 'repo', repo: sv0.id, scope: 'server', tab: 'code' };
        }
      }

      if (view.kind === 'home') {
        if (view.tab === 'server') await ensureHomeServer();
      } else if (view.kind === 'repo') {
        const target = view.repo;
        const scope = view.scope;
        if (scope === 'workstation') {
          const [wOv, wCm] = await Promise.all([
            api.neutrinoRead ? api.neutrinoRead('workOverview', { repo: target }).catch(() => null) : Promise.resolve(null),
            api.neutrinoRead ? api.neutrinoRead('workCommits', { repo: target, limit: 60 }).catch(() => null) : Promise.resolve(null),
          ]);
          const srv = matchingServerRepo(wOv?.name || target);
          const srvOv = srv && api.neutrinoRepo ? await api.neutrinoRepo(srv.id).catch(() => null) : null;
          repoData = {
            ...(wOv || { id: target, name: target }),
            allPrs: srvOv?.allPrs || [],
            runs: srvOv?.runs || [],
            rules: srvOv?.rules || [],
            environments: srvOv?.environments || [],
            mirror: srvOv?.mirror || null,
          };
          commitsData = wCm;
          if (!codeRev && repoData?.branch) codeRev = repoData.branch;
          if (!treeData && (view.tab === 'code' || view.tab === 'overview')) {
            await ensureCodeBrowser(target, 'local');
          }
          if (!readmeText && repoData?.readme && api.neutrinoRead) {
            const b = await api.neutrinoRead('blob', { repo: target, rev: codeRev || repoData.branch || 'HEAD', path: repoData.readme, scope: 'local' }).catch(() => null);
            if (b?.text) { readmeText = b.text; readmePath = repoData.readme; }
          }
          if (view.tab === 'work' || view.tab === 'branches') await ensureWorkCopy(target);
          if (srv && view.tab === 'meta') await ensureRepoMeta(srv.id);
          if (srv && view.tab === 'prs' && api.neutrinoRead) stacksData = await api.neutrinoRead('listStacks', { repo: srv.id }).catch(() => []);
          if (srv && view.tab === 'ci' && api.neutrinoRead) {
            const [bs, cs] = await Promise.all([
              api.neutrinoRead('branchStacks', { repo: srv.id }).catch(() => []),
              api.neutrinoRead('getCiSettings', { repo: srv.id }).catch(() => null),
            ]);
            branchStacksData = bs; ciSettingsData = cs;
          }
        } else {
          try {
            const [ov, cm] = await Promise.all([
              api.neutrinoRepo ? api.neutrinoRepo(target) : Promise.resolve(null),
              api.neutrinoCommits ? api.neutrinoCommits(target, { limit: 60 }) : Promise.resolve(null),
            ]);
            repoData = ov; commitsData = cm;
            if (ov?.id) { view.repo = ov.id; selectedRepo = { id: ov.id, name: ov.name || ov.id, scope: 'server' }; }
            if (!codeRev && ov?.branch) codeRev = ov.branch;
            if (!treeData && (view.tab === 'code' || view.tab === 'overview')) {
              await ensureCodeBrowser(view.repo, 'server');
            }
            if (!readmeText && ov?.readme && api.neutrinoRead) {
              const b = await api.neutrinoRead('blob', { repo: view.repo, rev: codeRev || ov.branch || 'HEAD', path: ov.readme, scope: 'server' }).catch(() => null);
              if (b?.text) { readmeText = b.text; readmePath = ov.readme; }
            }
            if (view.tab === 'meta') await ensureRepoMeta(view.repo);
            else if (view.tab === 'prs' && api.neutrinoRead) stacksData = await api.neutrinoRead('listStacks', { repo: view.repo }).catch(() => []);
            else if (view.tab === 'ci' && api.neutrinoRead) {
              const [bs, cs] = await Promise.all([
                api.neutrinoRead('branchStacks', { repo: view.repo }).catch(() => []),
                api.neutrinoRead('getCiSettings', { repo: view.repo }).catch(() => null),
              ]);
              branchStacksData = bs; ciSettingsData = cs;
            }
          } catch (err) {
            if (silentRepoFallback) {
              const tail = String(target || '').split('/').pop()?.replace(/\.git$/i, '').toLowerCase() ?? '';
              const match = (repos?.repos || []).find(r => r.id.toLowerCase() === tail || r.name.toLowerCase() === tail);
              if (match && api.neutrinoRepo) {
                view.repo = match.id;
                selectedRepo = { id: match.id, name: match.name || match.id, scope: 'server' };
                const [ov, cm] = await Promise.all([api.neutrinoRepo(match.id), api.neutrinoCommits ? api.neutrinoCommits(match.id, { limit: 60 }) : Promise.resolve(null)]);
                repoData = ov; commitsData = cm;
              } else {
                view = { kind: 'home', tab: 'overview' };
                notice = `“${target}” isn’t hosted on Neutrino yet — showing Neutrino Overview.`;
                noticeTone = 'info';
              }
            } else {
              onError(`Neutrino: ${cleanErr(err)}`);
            }
          }
        }
      } else if (view.kind === 'pr') {
        if (!prData && api.neutrinoPr) prData = await api.neutrinoPr(view.repo, view.number);
      } else if (view.kind === 'run') {
        if (!runData && api.neutrinoRun) runData = await api.neutrinoRun(view.repo, view.id);
        if (runData?.run && !runArtifacts && api.neutrinoRead) {
          const artRes = await api.neutrinoRead('listArtifacts', { repo: view.repo, run: runData.run.id }).catch(() => null);
          runArtifacts = artRes?.artifacts || [];
        }
        if (runData?.jobs?.length && !ciLog && api.neutrinoCiLog) {
          const picked = runData.jobs.find(j => j.id === selectedJob) || runData.jobs.find(j => j.state === 'failure') || runData.jobs.find(j => j.state === 'waiting') || runData.jobs[0];
          if (picked) {
            selectedJob = picked.id;
            ciLog = await api.neutrinoCiLog(view.repo, runData.run.id, picked.id).catch(() => null);
          }
        }
      }
    } catch (err) {
      onError(`Neutrino: ${cleanErr(err)}`);
    } finally {
      loading = false;
      render();
    }
  }

  function renderNoticeBanner(): HTMLDivElement | null {
    if (!notice) return null;
    const banner = el('div', `nv-notice${noticeTone === 'info' ? ' is-info' : ''}`);
    banner.append(el('span', '', notice));
    const dismiss = el('button', 'nv-btn', 'Dismiss'); dismiss.type = 'button';
    dismiss.onclick = () => { notice = ''; render(); };
    banner.append(dismiss);
    return banner;
  }

  function renderSidebar(): HTMLElement {
    const side = el('aside', 'nv-sidebar');
    const brandRow = el('div', 'nv-brand-row');
    const brandBtn = el('button', 'nv-brand-btn'); brandBtn.type = 'button';
    const curLabel = view.kind === 'repo' ? (repoData?.name || view.repo) : (selectedRepo?.name || 'Neutrino');
    brandBtn.append(navSvg(NAV_ICONS.branches), el('span', 'nv-brand-name', curLabel));
    brandBtn.onclick = () => {
      view = { kind: 'home', tab: 'overview' };
      void loadCurrent();
    };
    brandRow.append(brandBtn);
    side.append(brandRow);

    const jump = el('input', 'nv-side-jump');
    jump.type = 'search';
    jump.placeholder = 'Filter repos…';
    jump.value = sideFilter;
    jump.oninput = () => {
      sideFilter = jump.value;
      render();
      const nx = root.querySelector<HTMLInputElement>('.nv-side-jump');
      nx?.focus();
      if (nx) nx.setSelectionRange(nx.value.length, nx.value.length);
    };
    side.append(jump);

    const makeNavItem = (id: string, label: string, iconKey: string, isActive: boolean, badge: string | number | null, onClick: () => void) => {
      const btn = el('button', `nv-nav-item${isActive ? ' is-active' : ''}`);
      btn.type = 'button';
      const left = el('div', 'nv-nav-left');
      left.append(navSvg(NAV_ICONS[iconKey] || NAV_ICONS.code), el('span', '', label));
      btn.append(left);
      if (isActive) btn.append(el('span', 'nv-nav-dot'));
      else if (badge != null && badge !== '') btn.append(el('span', 'nv-nav-count', String(badge)));
      btn.onclick = onClick;
      return btn;
    };

    const targetRepo = view.kind === 'repo' ? view.repo : (view.kind === 'pr' || view.kind === 'run' ? view.repo : selectedRepo?.id || '');
    const targetScope: RepoKind = view.kind === 'repo' ? view.scope : (selectedRepo?.scope || 'server');
    const activeTabId = view.kind === 'home' ? `home:${view.tab}` : view.kind === 'repo' ? `repo:${view.tab}` : view.kind === 'pr' ? 'repo:prs' : 'repo:ci';

    const openRepoTab = (tab: RepoTab, preferScope?: RepoKind) => {
      if (!targetRepo) {
        view = { kind: 'home', tab: tab === 'prs' ? 'prs' : tab === 'ci' ? 'ci' : tab === 'meta' ? 'server' : 'overview' };
        void loadCurrent();
        return;
      }
      const nextScope = preferScope || targetScope;
      let nextRepo = targetRepo;
      if (preferScope === 'workstation' && targetScope !== 'workstation') {
        const ws = matchingWorkRepo(repoData?.name || targetRepo);
        if (ws) nextRepo = ws.id;
      }
      view = { kind: 'repo', repo: nextRepo, scope: nextScope, tab };
      void loadCurrent();
    };

    side.append(el('div', 'nv-side-group-head', 'Workspace'));
    const wsNav = el('div', 'nv-nav-list');
    wsNav.append(
      makeNavItem('overview', 'Overview', 'overview', activeTabId === 'home:overview', null, () => { view = { kind: 'home', tab: 'overview' }; void loadCurrent(); }),
      makeNavItem('code', 'Code', 'code', activeTabId === 'repo:code', null, () => openRepoTab('code')),
      makeNavItem('work', 'Changes', 'work', activeTabId === 'repo:work', null, () => openRepoTab('work')),
      makeNavItem('commits', 'History', 'commits', activeTabId === 'repo:commits', null, () => openRepoTab('commits')),
      makeNavItem('branches', 'Branches', 'branches', activeTabId === 'repo:branches', repoData?.branches?.length ?? null, () => openRepoTab('branches')),
    );
    side.append(wsNav);

    side.append(el('div', 'nv-side-group-head', 'Forge'));
    const fgNav = el('div', 'nv-nav-list');
    fgNav.append(
      makeNavItem('prs', 'Pull requests', 'prs', activeTabId === 'repo:prs' || activeTabId === 'home:prs', repoData?.allPrs?.filter(p => p.state === 'open').length || (inbox ? (inbox.ready?.length || 0) + (inbox.open?.length || 0) : null), () => {
        if (targetRepo && (targetScope === 'server' || matchingServerRepo(repoData?.name || targetRepo))) openRepoTab('prs');
        else { view = { kind: 'home', tab: 'prs' }; void loadCurrent(); }
      }),
      makeNavItem('ci', 'Runs', 'ci', activeTabId === 'repo:ci' || activeTabId === 'home:ci', inbox?.waiting?.length ? `${inbox.waiting.length} wait` : null, () => {
        if (targetRepo && (targetScope === 'server' || matchingServerRepo(repoData?.name || targetRepo))) openRepoTab('ci');
        else { view = { kind: 'home', tab: 'ci' }; void loadCurrent(); }
      }),
      makeNavItem('meta', 'Secrets', 'meta', activeTabId === 'repo:meta', null, () => {
        if (targetRepo && (targetScope === 'server' || matchingServerRepo(repoData?.name || targetRepo))) openRepoTab('meta');
        else { view = { kind: 'home', tab: 'server' }; void loadCurrent(); }
      }),
      makeNavItem('server', 'Server', 'server', activeTabId === 'home:server' || activeTabId === 'home:repos', repos?.total ?? repos?.repos?.length ?? null, () => { view = { kind: 'home', tab: 'server' }; void loadCurrent(); }),
    );
    side.append(fgNav);

    const repoScroll = el('div', 'nv-side-repos');
    const q = sideFilter.trim().toLowerCase();
    const wsList = (workstationRepos?.repos || []).filter(r => !q || `${r.name} ${r.id} ${r.branch || ''}`.toLowerCase().includes(q));
    const svList = (repos?.repos || []).filter(r => !q || `${r.name} ${r.id} ${r.branch || ''}`.toLowerCase().includes(q));

    if (wsList.length || !q) {
      const rHead = el('div', 'nv-side-group-head');
      rHead.append(el('span', '', 'Recent'));
      if (api?.neutrinoWrite) {
        const addBtn = el('button', 'nv-muted', '+');
        addBtn.type = 'button';
        addBtn.title = 'Track a local workstation folder in Neutrino';
        addBtn.onclick = () => { view = { kind: 'home', tab: 'repos' }; showTrackRepo = true; render(); };
        rHead.append(addBtn);
      }
      repoScroll.append(rHead);
      for (const r of wsList) {
        const isCur = view.kind === 'repo' && view.repo === r.id && view.scope === 'workstation';
        const row = el('button', `nv-repo-row${isCur ? ' is-active' : ''}`); row.type = 'button';
        row.append(el('span', 'nv-repo-name', r.name || r.id), el('span', 'nv-repo-branch', r.branch || ''));
        row.onclick = () => selectRepo(r.id, r.name || r.id, 'workstation', 'code');
        repoScroll.append(row);
      }
    }

    const sHead = el('div', 'nv-side-group-head');
    sHead.append(el('span', '', `On ${serverHostName()}`));
    if (api?.neutrinoCreateRepo) {
      const addS = el('button', 'nv-muted', '+'); addS.type = 'button'; addS.title = 'New hosted repository';
      addS.onclick = () => { view = { kind: 'home', tab: 'repos' }; showNewRepo = true; render(); };
      sHead.append(addS);
    }
    repoScroll.append(sHead);
    for (const r of svList) {
      const isCur = view.kind === 'repo' && view.repo === r.id && view.scope === 'server';
      const row = el('button', `nv-repo-row${isCur ? ' is-active' : ''}`); row.type = 'button';
      row.append(el('span', 'nv-repo-name', r.name || r.id), el('span', 'nv-repo-branch', r.branch || ''));
      row.onclick = () => selectRepo(r.id, r.name || r.id, 'server', 'code');
      repoScroll.append(row);
    }
    side.append(repoScroll);

    // Bottom status card matching Screenshot 1
    const footer = el('div', 'nv-side-footer');
    const loc = status?.localEngine;
    const row1 = el('div', 'nv-side-foot-row');
    const id1 = el('div', 'nv-side-foot-id');
    const d1 = el('i', 'nv-dot'); d1.style.background = loc || status?.version ? '#34d399' : '#52525b';
    id1.append(d1, el('span', '', `neutrinod ${loc?.version || status?.version || '—'}`));
    row1.append(id1, el('span', 'nv-muted nv-mono', `${workstationRepos?.repos?.length ?? loc?.repos ?? 0} local`));

    const row2 = el('div', 'nv-side-foot-row');
    const id2 = el('div', 'nv-side-foot-id');
    const d2 = el('i', 'nv-dot'); d2.style.background = status?.connected ? '#7b8cff' : '#52525b';
    id2.append(d2, el('span', '', serverHostName()));
    row2.append(id2, el('span', 'nv-muted nv-mono', `${repos?.total ?? repos?.repos?.length ?? status?.repos ?? 0} hosted`));
    footer.append(row1, row2);
    side.append(footer);

    return side;
  }

  function renderHeaderBar(): HTMLElement {
    const bar = el('header', 'nv-headerbar');
    const left = el('div', 'nv-header-left');
    const cur = view;
    if (cur.kind === 'repo') {
      const o = repoData;
      left.append(
        el('span', '', o?.name || cur.repo),
        stateChip(cur.scope === 'workstation' ? 'success' : 'accent', cur.scope === 'workstation' ? 'local' : serverHostName()),
        el('span', 'nv-pill nv-mono', `⑂ ${codeRev || o?.branch || 'main'}`),
      );
    } else if (cur.kind === 'pr') {
      const prRepo = cur.repo;
      const back = el('button', 'nv-crumb is-clickable is-muted', prRepo); back.type = 'button';
      back.onclick = () => selectRepo(prRepo, prRepo, 'server', 'prs');
      left.append(back, el('span', 'nv-crumb-sep', '/'), el('span', '', `PR #${cur.number}`));
    } else if (cur.kind === 'run') {
      const runRepo = cur.repo;
      const back = el('button', 'nv-crumb is-clickable is-muted', runRepo); back.type = 'button';
      back.onclick = () => selectRepo(runRepo, runRepo, 'server', 'ci');
      left.append(back, el('span', 'nv-crumb-sep', '/'), el('span', '', `Run #${runData?.run?.number || cur.id}`));
    } else {
      left.append(el('span', '', 'Neutrino'), stateChip(status?.connected ? 'success' : 'error', serverHostName()));
    }

    const right = el('div', 'nv-actions');
    if (cur.kind === 'repo' && cur.scope === 'workstation' && api?.neutrinoWrite) {
      const targetRepo = cur.repo;
      const fetchBtn = el('button', 'nv-btn', 'Fetch'); fetchBtn.type = 'button';
      fetchBtn.onclick = async () => {
        fetchBtn.disabled = true;
        const res = await guard(() => api.neutrinoWrite!('fetch', { repo: targetRepo }));
        fetchBtn.disabled = false;
        if (res) { notice = res.output || 'Fetched remotes.'; noticeTone = 'done'; void loadCurrent({ force: true }); }
      };
      const pushBtn = el('button', 'nv-btn', 'Push'); pushBtn.type = 'button';
      pushBtn.onclick = async () => {
        if (!confirm(`Push current branch in ${repoData?.name || targetRepo}?`)) return;
        pushBtn.disabled = true;
        const res = await guard(() => api.neutrinoWrite!('push', { repo: targetRepo }));
        pushBtn.disabled = false;
        if (res) { notice = res.output || 'Pushed branch.'; noticeTone = 'done'; void loadCurrent({ force: true }); }
      };
      right.append(fetchBtn, pushBtn);
    } else if (cur.kind === 'repo' && cur.scope === 'server') {
      const targetRepo = cur.repo;
      if (repoData?.mirror && api?.neutrinoMirrorNow) {
        const sBtn = el('button', 'nv-btn', 'Sync mirror'); sBtn.type = 'button';
        sBtn.onclick = async () => {
          const res = await guard(() => api.neutrinoMirrorNow!(targetRepo));
          if (res) { notice = `Synced mirror for ${targetRepo}.`; noticeTone = 'done'; void loadCurrent({ force: true }); }
        };
        right.append(sBtn);
      }
      if (onOpenWork && api?.neutrinoClone) {
        const cBtn = el('button', 'nv-btn is-primary', '</> Clone & work'); cBtn.type = 'button';
        cBtn.onclick = async () => {
          const next = await guard(() => api.neutrinoClone!(targetRepo));
          if (next) onOpenWork(next, next.clone?.folder ? `Opened ${next.clone.folder}` : '');
        };
        right.append(cBtn);
      }
    }

    const refBtn = el('button', 'nv-btn', loading ? 'Refreshing…' : 'Refresh'); refBtn.type = 'button'; refBtn.disabled = loading;
    refBtn.onclick = () => void loadCurrent({ force: true });
    const closeBtn = el('button', 'nv-btn nv-close', '×'); closeBtn.type = 'button'; closeBtn.title = 'Close Neutrino (Esc)';
    closeBtn.onclick = () => hide();

    right.append(refBtn, closeBtn);
    bar.append(left, right);
    return bar;
  }

  /* ── Shared Spline Chart & Overview Dashboard (preserved as dedicated Overview view!) ── */
  function renderSplineChart(series: RunSeries): HTMLElement {
    const col = el('section', 'nv-chart-col');
    const head = el('div', 'nv-chart-head');
    head.append(el('h2', 'nv-chart-title', 'Recent CI activity'));
    const leg = el('div', 'nv-legend');
    for (const item of series.legend) {
      const pill = el('span', 'nv-legend-item'); const dot = el('i', 'nv-dot'); dot.style.background = item.color;
      pill.append(dot, el('span', '', item.label)); leg.append(pill);
    }
    head.append(leg); col.append(head);
    if (series.totalValue <= 0) {
      const empty = el('div', 'nv-empty');
      empty.append(el('p', 'nv-empty-title', 'No recent CI runs recorded'), el('p', 'nv-empty-sub', 'Dispatch a workflow or push a branch to see Graviton CI activity here.'));
      col.append(empty); return col;
    }
    const wrap = el('div', 'nv-chart-wrap');
    const W = 680, H = 220, padL = 40, padR = 14, padT = 14, padB = 26, plotW = W - padL - padR, plotH = H - padT - padB, baseY = padT + plotH;
    const niceMax = Math.max(series.maxValue * 1.18, 4);
    const svg = svgEl('svg', { class: 'nv-svg', viewBox: `0 0 ${W} ${H}` });
    for (let g = 0; g <= 4; g++) {
      const r = g / 4, y = padT + plotH * (1 - r);
      svg.append(svgEl('line', { x1: padL, x2: W - padR, y1: y.toFixed(1), y2: y.toFixed(1), class: g === 0 ? 'nv-axis-line' : 'nv-grid-line' }));
      const lbl = svgEl('text', { x: padL - 8, y: (y + 3.5).toFixed(1), class: 'nv-y-label' }); lbl.textContent = String(Math.round(niceMax * r)); svg.append(lbl);
    }
    const defs = svgEl('defs'); svg.append(defs);
    const days = series.days, n = days.length, stepX = n > 1 ? plotW / (n - 1) : 0;
    const xOf = (i: number) => (n > 1 ? padL + i * stepX : padL + plotW / 2);
    const yOf = (v: number) => padT + plotH * (1 - Math.max(0, Math.min(1, v / niceMax)));
    for (const sMeta of series.legend) {
      const pts: SplinePoint[] = days.map((d, idx) => ({ x: xOf(idx), y: yOf(d[sMeta.key] || 0), val: d[sMeta.key] || 0 }));
      if (!pts.some(p => p.val > 0)) continue;
      const gid = `nv-grad-${++gradSeed}`;
      const grad = svgEl('linearGradient', { id: gid, x1: '0', y1: '0', x2: '0', y2: '1' });
      grad.append(svgEl('stop', { offset: '0%', 'stop-color': sMeta.color, 'stop-opacity': '0.26' }), svgEl('stop', { offset: '100%', 'stop-color': sMeta.color, 'stop-opacity': '0.01' }));
      defs.append(grad);
      const strokeD = monotoneSplinePath(pts);
      svg.append(svgEl('path', { d: `${strokeD} L${pts.at(-1)!.x.toFixed(2)},${baseY.toFixed(2)} L${pts[0].x.toFixed(2)},${baseY.toFixed(2)} Z`, fill: `url(#${gid})` }), svgEl('path', { d: strokeD, fill: 'none', stroke: sMeta.color, 'stroke-width': '1.8', 'stroke-linecap': 'round' }));
    }
    wrap.append(svg); col.append(wrap); return col;
  }

  function renderBreakdownCard(title: string, items: BreakdownItem[]): HTMLDivElement {
    const card = el('div', 'nv-break-card');
    card.append(el('span', 'nv-break-title', title));
    const total = items.reduce((s, i) => s + Math.max(0, i.value || 0), 0);
    const track = el('div', 'nv-stack-track');
    const pos = items.filter(i => i.value > 0);
    if (!pos.length || total <= 0) track.append(el('div', 'nv-stack-empty'));
    else for (const seg of pos) { const part = el('div', 'nv-stack-seg'); part.style.width = `${Math.max(2, (seg.value / total) * 100).toFixed(2)}%`; part.style.background = seg.color; track.append(part); }
    card.append(track);
    const leg = el('div', 'nv-break-legend');
    for (const seg of items) {
      const it = el('div', 'nv-break-item'); const sw = el('i', 'nv-swatch'); sw.style.background = seg.color;
      it.append(sw, el('span', '', seg.label), el('span', 'nv-break-val nv-mono', String(seg.value))); leg.append(it);
    }
    card.append(leg); return card;
  }

  function renderHomeStage(stage: HTMLElement, homeView: Extract<NeutrinoViewState, { kind: 'home' }>): void {
    const tab = homeView.tab || 'overview';
    const repoList = repos?.repos || [];
    const wsList = workstationRepos?.repos || [];
    const repoTotal = repos?.total ?? repoList.length ?? status?.repos ?? 0;
    const waiting = inbox?.waiting || [];
    const readyPrs = (inbox?.ready || []).map(p => ({ ...p, bucket: 'ready' as const }));
    const openPrs = (inbox?.open || []).map(p => ({ ...p, bucket: 'open' as const }));
    const allPrs = [...readyPrs, ...openPrs];
    const recentRuns = inbox?.runs || [];
    const failingMirrors = repoList.filter(r => r.mirror?.state === 'failing').length;
    const healthyMirrors = repoList.filter(r => r.mirror && r.mirror.state !== 'failing').length;
    const unmirrored = repoList.filter(r => !r.mirror).length;
    const ci = status?.ci;

    if (showNewRepo) {
      const form = el('div', 'nv-inline-form');
      const nameIn = el('input', 'nv-input'); nameIn.placeholder = 'New hosted repository name';
      const descIn = el('input', 'nv-input'); descIn.placeholder = 'Description (optional)';
      const createBtn = el('button', 'nv-btn is-primary', 'Create'); createBtn.type = 'button';
      createBtn.onclick = async () => {
        if (!nameIn.value.trim()) return;
        const done = await guard(() => api!.neutrinoCreateRepo!({ name: nameIn.value.trim(), description: descIn.value.trim() }));
        if (done) { showNewRepo = false; notice = `Created ${done.id || nameIn.value.trim()}.`; noticeTone = 'done'; void loadCurrent({ force: true }); }
      };
      const cancelBtn = el('button', 'nv-btn', 'Cancel'); cancelBtn.type = 'button'; cancelBtn.onclick = () => { showNewRepo = false; render(); };
      form.append(nameIn, descIn, createBtn, cancelBtn);
      stage.append(form);
    }
    if (showTrackRepo) {
      const form = el('div', 'nv-inline-form');
      const pathIn = el('input', 'nv-input'); pathIn.placeholder = '/path/to/local/repository';
      const addBtn = el('button', 'nv-btn is-primary', 'Track local repo'); addBtn.type = 'button';
      addBtn.onclick = async () => {
        if (!pathIn.value.trim()) return;
        const res = await guard(() => api!.neutrinoWrite!('addRepo', { path: pathIn.value.trim() }));
        if (res) { showTrackRepo = false; notice = `Tracked ${pathIn.value.trim()}.`; noticeTone = 'done'; void loadCurrent({ force: true }); }
      };
      const cBtn = el('button', 'nv-btn', 'Cancel'); cBtn.type = 'button'; cBtn.onclick = () => { showTrackRepo = false; render(); };
      form.append(pathIn, addBtn, cBtn);
      stage.append(form);
    }

    if (tab === 'overview') {
      const heroGrid = el('div', 'nv-hero-grid');
      const leftCol = el('div', 'nv-stat-col');
      const heroStat = el('div', 'nv-hero-stat');
      heroStat.append(el('div', 'nv-hero-value', `${repoTotal.toLocaleString()} hosted · ${wsList.length} local`));
      const sub = el('div', 'nv-hero-sub');
      sub.append(stateChip(ci?.graviton ? 'success' : 'failing', ci?.graviton ? 'Graviton online' : 'Graviton offline'), el('span', '', status?.version ? `v${status.version} · proto ${status.protocol ?? '—'}` : 'Connected'));
      heroStat.append(sub); leftCol.append(heroStat);

      const statList = el('div', 'nv-stat-list');
      for (const hr of [
        { label: 'Deploy approvals', color: '#f59e0b', count: String(waiting.length), sub: waiting.length ? `${waiting.length} waiting` : 'None waiting', onClick: () => { homeView.tab = 'ci'; render(); } },
        { label: 'Open pull requests', color: '#34d399', count: String(allPrs.length), sub: `${readyPrs.length} ready · ${openPrs.length} active`, onClick: () => { homeView.tab = 'prs'; render(); } },
        { label: 'Recent CI runs', color: '#38bdf8', count: String(recentRuns.length), sub: ci ? `${ci.running ?? 0} running · ${ci.queued ?? 0} queued` : 'Idle', onClick: () => { homeView.tab = 'ci'; render(); } },
        { label: 'Mirror health', color: failingMirrors ? '#f87171' : '#818cf8', count: failingMirrors ? `${failingMirrors} failing` : 'Healthy', sub: `${healthyMirrors} synced · ${unmirrored} local-only`, onClick: () => { homeView.tab = 'server'; render(); } },
      ]) {
        const btn = el('button', 'nv-stat-row'); btn.type = 'button'; btn.onclick = hr.onClick;
        const l1 = el('div', 'nv-stat-top'); const id = el('div', 'nv-stat-id'); const dot = el('i', 'nv-dot'); dot.style.background = hr.color;
        id.append(dot, el('span', '', hr.label)); l1.append(id, el('span', 'nv-stat-count', hr.count));
        btn.append(l1, el('div', 'nv-stat-sub', hr.sub)); statList.append(btn);
      }
      leftCol.append(statList);
      heroGrid.append(leftCol, renderSplineChart(buildRunSeries(recentRuns, 14)));
      stage.append(heroGrid);

      const totalsSec = el('section', 'nv-totals-sec');
      totalsSec.append(el('h3', 'nv-sec-title', 'Server totals'));
      const totalsGrid = el('div', 'nv-totals-grid');
      for (const [lbl, val] of [
        ['Hosted repos', String(repoTotal)],
        ['Graviton CPUs', ci ? `${ci.used_cpus ?? 0}/${ci.budget_cpus ?? 0}` : '—'],
        ['Open PRs', String(allPrs.length)],
        ['Waiting deploys', String(waiting.length)],
        ['Failing mirrors', String(failingMirrors)],
      ] as Array<[string, string]>) {
        const it = el('div', 'nv-total-item'); it.append(el('span', 'nv-total-lbl', lbl), el('span', 'nv-total-val', val)); totalsGrid.append(it);
      }
      totalsSec.append(totalsGrid); stage.append(totalsSec);

      const runPass = recentRuns.filter(r => r.state === 'success').length;
      const runFail = recentRuns.filter(r => ['failure', 'cancelled', 'error'].includes(r.state)).length;
      const breakGrid = el('section', 'nv-break-grid');
      breakGrid.append(
        renderBreakdownCard('CI run outcomes', [{ label: 'Passing', value: runPass, color: '#34d399' }, { label: 'Active', value: recentRuns.length - runPass - runFail, color: '#38bdf8' }, { label: 'Failing', value: runFail, color: '#f87171' }]),
        renderBreakdownCard('Repository mirrors', [{ label: 'Synced', value: healthyMirrors, color: '#818cf8' }, { label: 'Failing', value: failingMirrors, color: '#f87171' }, { label: 'Neutrino only', value: unmirrored, color: '#52525b' }]),
      );
      stage.append(breakGrid);
    }

    if ((tab === 'overview' || tab === 'ci') && waiting.length) {
      const sec = el('section', 'nv-sec');
      sec.append(el('h3', 'nv-sec-title', `Deploy approvals waiting (${waiting.length})`));
      const list = el('div', 'nv-rows');
      for (const w of waiting) {
        const row = el('div', 'nv-row is-clickable');
        row.onclick = () => { resetSub({ keepNotice: true }); view = { kind: 'run', repo: w.repo, id: w.run }; void loadCurrent(); };
        const main = el('div', 'nv-row-main');
        const t = el('div', 'nv-row-title'); t.append(el('span', 'nv-pill nv-mono', `${w.repo} #${w.number}`), el('span', 'nv-row-title-text', w.job_name || w.run_name || 'Deploy job'));
        const sub = el('div', 'nv-row-sub'); if (w.environment) sub.append(stateChip('waiting', w.environment)); if (w.branch) sub.append(el('span', 'nv-mono', w.branch));
        main.append(t, sub);
        const right = el('div', 'nv-row-right');
        const aBtn = el('button', 'nv-btn is-primary', 'Approve'); aBtn.type = 'button';
        aBtn.onclick = async e => { e.stopPropagation(); if (!confirm(`Approve ${w.job_name}?`)) return; await guard(() => api!.neutrinoJobApprove!({ repo: w.repo, job: w.job, approve: true })); void loadCurrent({ force: true }); };
        const rBtn = el('button', 'nv-btn is-danger', 'Reject'); rBtn.type = 'button';
        rBtn.onclick = async e => { e.stopPropagation(); if (!confirm(`Reject ${w.job_name}?`)) return; await guard(() => api!.neutrinoJobApprove!({ repo: w.repo, job: w.job, approve: false })); void loadCurrent({ force: true }); };
        right.append(aBtn, rBtn); row.append(main, right); list.append(row);
      }
      sec.append(list); stage.append(sec);
    }

    if (tab === 'overview' || tab === 'prs') {
      const sec = el('section', 'nv-sec');
      const head = el('div', 'nv-sec-head');
      head.append(el('h3', 'nv-sec-title', `Pull requests (${allPrs.length})`));
      const ctl = el('div', 'nv-sec-controls');
      const prSearch = el('input', 'nv-search nv-pr-search'); prSearch.type = 'search'; prSearch.placeholder = 'Filter PRs…'; prSearch.value = homePrQuery;
      prSearch.oninput = () => { homePrQuery = prSearch.value; render(); root.querySelector<HTMLInputElement>('.nv-pr-search')?.focus(); };
      const fSeg = el('div', 'nv-seg');
      for (const [fk, fl] of [['all', 'All'], ['ready', `Ready (${readyPrs.length})`], ['open', `Open (${openPrs.length})`]] as Array<[HomePrFilter, string]>) {
        const fb = el('button', `nv-seg-btn${homePrFilter === fk ? ' is-active' : ''}`, fl); fb.type = 'button';
        fb.onclick = () => { homePrFilter = fk; render(); }; fSeg.append(fb);
      }
      ctl.append(fSeg, prSearch); head.append(ctl); sec.append(head);
      const q = homePrQuery.trim().toLowerCase();
      const filteredPrs = allPrs.filter(p => (homePrFilter === 'all' || p.bucket === homePrFilter) && (!q || `${p.repo}#${p.number} ${p.title} ${p.source} ${p.target}`.toLowerCase().includes(q)));
      if (!filteredPrs.length) sec.append(el('p', 'nv-muted', 'No matching pull requests.'));
      else {
        const list = el('div', 'nv-rows');
        for (const pr of filteredPrs) {
          const row = el('div', 'nv-row is-clickable');
          row.onclick = () => { resetSub({ keepNotice: true }); view = { kind: 'pr', repo: pr.repo, number: pr.number }; void loadCurrent(); };
          const main = el('div', 'nv-row-main');
          const title = el('div', 'nv-row-title'); title.append(el('span', 'nv-pill nv-mono', `${pr.repo}#${pr.number}`), el('span', 'nv-row-title-text', pr.title));
          const sub = el('div', 'nv-row-sub'); sub.append(el('span', 'nv-mono', `${pr.source} → ${pr.target}`), stateChip(pr.bucket === 'ready' ? 'passing' : 'open', pr.bucket === 'ready' ? 'ready' : `${pr.openNotes || 0} notes`));
          main.append(title, sub); row.append(main, el('span', 'nv-dim nv-mono', relativeTime(pr.updatedAt || pr.updated))); list.append(row);
        }
        sec.append(list);
      }
      stage.append(sec);
    }

    if (tab === 'overview' || tab === 'ci') {
      const sec = el('section', 'nv-sec');
      sec.append(el('h3', 'nv-sec-title', `Recent CI runs (${recentRuns.length})`));
      if (!recentRuns.length) sec.append(el('p', 'nv-muted', 'No recent CI runs recorded.'));
      else {
        const list = el('div', 'nv-rows');
        for (const r of (tab === 'ci' ? recentRuns : recentRuns.slice(0, 10))) {
          const row = el('div', 'nv-row is-clickable');
          row.onclick = () => { resetSub({ keepNotice: true }); view = { kind: 'run', repo: r.repo, id: r.id }; void loadCurrent(); };
          const main = el('div', 'nv-row-main');
          const title = el('div', 'nv-row-title'); title.append(el('span', 'nv-pill nv-mono', `${r.repo} #${r.number}`), el('span', 'nv-row-title-text', r.name || r.workflow));
          const sub = el('div', 'nv-row-sub'); sub.append(stateChip(r.state, r.state), el('span', 'nv-mono', r.branch || String(r.sha || '').slice(0, 7)));
          main.append(title, sub); row.append(main, el('span', 'nv-dim nv-mono', relativeTime(r.finishedAt || r.startedAt || r.createdAt))); list.append(row);
        }
        sec.append(list);
      }
      stage.append(sec);
    }

    if (tab === 'server' || tab === 'repos') {
      const actSec = el('div', 'nv-inline-form');
      if (api?.neutrinoCreateRepo) { const b = el('button', 'nv-btn is-primary', '+ New hosted repo'); b.type = 'button'; b.onclick = () => { showNewRepo = !showNewRepo; render(); }; actSec.append(b); }
      if (api?.neutrinoWrite) {
        const b2 = el('button', 'nv-btn', '+ Import GitHub'); b2.type = 'button'; b2.onclick = () => { showImportRepo = !showImportRepo; render(); };
        const b3 = el('button', 'nv-btn', '+ Track local path'); b3.type = 'button'; b3.onclick = () => { showTrackRepo = !showTrackRepo; render(); };
        const b4 = el('button', 'nv-btn', 'Compact all repos'); b4.type = 'button'; b4.onclick = async () => { if (confirm('Compact all hosted repos?')) { await guard(() => api.neutrinoWrite!('compact', { repo: '' })); notice = 'Compacted hosted repos.'; noticeTone = 'done'; render(); } };
        actSec.append(b2, b3, b4);
      }
      stage.append(actSec);

      if (showImportRepo) {
        const form = el('div', 'nv-inline-form');
        const uIn = el('input', 'nv-input'); uIn.placeholder = 'GitHub / Git URL';
        const nIn = el('input', 'nv-input'); nIn.placeholder = 'Hosted name';
        const mLbl = el('label', 'nv-check'); const mChk = el('input'); mChk.type = 'checkbox'; mChk.checked = true; mLbl.append(mChk, el('span', '', 'Mirror'));
        const go = el('button', 'nv-btn is-primary', 'Import'); go.type = 'button';
        go.onclick = async () => {
          const url = uIn.value.trim(), name = nIn.value.trim() || url.split('/').pop()?.replace(/\.git$/i, '') || '';
          if (!url || !name) return;
          const res = await guard(() => api!.neutrinoWrite!('importHosted', { name, url, mirror: mChk.checked }));
          if (res) { showImportRepo = false; notice = `Imported ${name}.`; noticeTone = 'done'; void loadCurrent({ force: true }); }
        };
        form.append(uIn, nIn, mLbl, go); stage.append(form);
      }

      const split = el('div', 'nv-split-2');
      const bkpSec = el('section', 'nv-sec');
      const bkpHead = el('div', 'nv-sec-head');
      bkpHead.append(el('h3', 'nv-sec-title', 'Database backups'));
      if (api?.neutrinoBackup) {
        const sb = el('button', 'nv-btn is-primary', 'Snapshot now'); sb.type = 'button';
        sb.onclick = async () => { const d = await guard(() => api.neutrinoBackup!()); if (d) { notice = d.path ? `Saved ${d.path}` : 'Snapshot complete.'; noticeTone = 'done'; await ensureHomeServer(); render(); } };
        bkpHead.append(sb);
      }
      bkpSec.append(bkpHead);
      const bList = el('div', 'nv-rows');
      for (const f of (backupsData?.files || []).slice(0, 12)) {
        const row = el('div', 'nv-row'); const main = el('div', 'nv-row-main');
        main.append(el('div', 'nv-row-title nv-mono', f.name), el('div', 'nv-row-sub', `${f.size ? `${Math.round(f.size / 1024)} KB` : '—'} · ${relativeTime(f.modifiedIso)}`));
        row.append(main); bList.append(row);
      }
      bkpSec.append(bList.children.length ? bList : el('p', 'nv-muted', 'No snapshots found.'));

      const devSec = el('section', 'nv-sec');
      devSec.append(el('h3', 'nv-sec-title', `Paired devices (${devicesData?.length || 0})`));
      const dList = el('div', 'nv-rows');
      for (const d of devicesData || []) {
        const row = el('div', 'nv-row'); const main = el('div', 'nv-row-main');
        main.append(el('div', 'nv-row-title', d.name || d.id), el('div', 'nv-row-sub nv-mono', d.id)); row.append(main);
        if (api?.neutrinoWrite) {
          const rb = el('button', 'nv-btn is-danger', 'Revoke'); rb.type = 'button';
          rb.onclick = async () => { if (!confirm(`Revoke ${d.name || d.id}?`)) return; await guard(() => api.neutrinoWrite!('revokeDevice', { id: d.id })); await ensureHomeServer(); render(); };
          row.append(rb);
        }
        dList.append(row);
      }
      devSec.append(dList.children.length ? dList : el('p', 'nv-muted', 'No paired devices.'));
      split.append(bkpSec, devSec); stage.append(split);

      const gvSec = el('section', 'nv-sec');
      gvSec.append(el('h3', 'nv-sec-title', 'Global Vault (shared across all repositories)'));
      const gList = el('div', 'nv-rows');
      for (const s of globalVaultData?.secrets || []) {
        const row = el('div', 'nv-row'); row.append(el('div', 'nv-row-main nv-mono', `${s.name} (secret)`));
        if (api?.neutrinoWrite) { const db = el('button', 'nv-btn is-danger', 'Delete'); db.type = 'button'; db.onclick = async () => { await guard(() => api.neutrinoWrite!('deleteSecret', { name: s.name })); await ensureHomeServer(); render(); }; row.append(db); }
        gList.append(row);
      }
      for (const v of globalVaultData?.variables || []) {
        const row = el('div', 'nv-row'); row.append(el('div', 'nv-row-main nv-mono', `${v.name} = ${v.value}`));
        if (api?.neutrinoWrite) { const db = el('button', 'nv-btn is-danger', 'Delete'); db.type = 'button'; db.onclick = async () => { await guard(() => api.neutrinoWrite!('deleteVariable', { name: v.name })); await ensureHomeServer(); render(); }; row.append(db); }
        gList.append(row);
      }
      if (gList.children.length) gvSec.append(gList);
      if (api?.neutrinoWrite) {
        const sf = el('div', 'nv-inline-form');
        const sn = el('input', 'nv-input'); sn.placeholder = 'Global secret name';
        const sv = el('input', 'nv-input'); sv.type = 'password'; sv.placeholder = 'Secret value';
        const sb = el('button', 'nv-btn is-primary', 'Set secret'); sb.type = 'button';
        sb.onclick = async () => { if (sn.value.trim() && sv.value) { await guard(() => api.neutrinoWrite!('setSecret', { name: sn.value.trim(), value: sv.value })); sn.value = ''; sv.value = ''; await ensureHomeServer(); render(); } };
        sf.append(sn, sv, sb); gvSec.append(sf);
      }
      stage.append(gvSec);
    }
  }

  function renderFileTreeCard(repoId: string, scope: 'server' | 'local', defaultBranch: string): HTMLElement {
    const rev = codeRev || defaultBranch || 'HEAD';
    const card = el('div', 'nv-code-card');
    const bar = el('div', 'nv-code-bar');
    const crumbs = el('div', 'nv-breadcrumbs');
    const goUp = async (): Promise<void> => {
      if (blobData) {
        blobData = null;
        render();
        return;
      }
      if (!codePath) return;
      const segs = codePath.split('/').filter(Boolean);
      segs.pop();
      codePath = segs.join('/');
      blobData = null;
      filesCardCollapsed = false;
      await ensureCodeBrowser(repoId, scope);
      render();
    };
    const rootB = el('button', 'nv-crumb is-clickable', repoId); rootB.type = 'button';
    rootB.onclick = () => { codePath = ''; blobData = null; filesCardCollapsed = false; void ensureCodeBrowser(repoId, scope).then(() => render()); };
    crumbs.append(rootB);
    const parts = (blobData ? blobData.path : codePath).split('/').filter(Boolean);
    parts.forEach((seg, idx) => {
      crumbs.append(el('span', 'nv-crumb-sep', '/'));
      const prefix = parts.slice(0, idx + 1).join('/');
      if (idx === parts.length - 1 && blobData) crumbs.append(el('span', 'nv-crumb', seg));
      else { const b = el('button', 'nv-crumb is-clickable', seg); b.type = 'button'; b.onclick = () => { codePath = prefix; blobData = null; filesCardCollapsed = false; void ensureCodeBrowser(repoId, scope).then(() => render()); }; crumbs.append(b); }
    });
    const q = fileFilter.trim().toLowerCase();
    const entries = (treeData?.entries || []).filter(e => !q || e.name.toLowerCase().includes(q));
    const ctl = el('div', 'nv-actions');
    if (blobData || codePath) {
      const upBtn = el('button', 'nv-btn', blobData ? '← Back' : '← Up');
      upBtn.type = 'button';
      upBtn.onclick = () => { void goUp(); };
      ctl.append(upBtn);
    }
    if (codePath) {
      const topBtn = el('button', 'nv-btn', 'Root');
      topBtn.type = 'button';
      topBtn.onclick = () => { codePath = ''; blobData = null; filesCardCollapsed = false; void ensureCodeBrowser(repoId, scope).then(() => render()); };
      ctl.append(topBtn);
    }
    if (!blobData) {
      const togBtn = el('button', 'nv-btn', filesCardCollapsed ? `▸ Show (${entries.length})` : '▾ Hide');
      togBtn.type = 'button';
      togBtn.onclick = () => { filesCardCollapsed = !filesCardCollapsed; render(); };
      ctl.append(togBtn);
    }
    bar.append(crumbs, ctl); card.append(bar);
    if (blobData) {
      if (blobData.binary || blobData.too_large || blobData.text == null) {
        card.append(el('p', 'nv-muted', blobData.binary ? `Binary (${blobData.size} B)` : 'Unable to display file.'));
      } else {
        const pre = el('div', 'nv-blob');
        blobData.text.split('\n').slice(0, 1000).forEach((ln, idx) => {
          const r = el('div', 'nv-blob-line'); r.append(el('span', 'nv-blob-ln', String(idx + 1)), el('span', 'nv-blob-code', ln || ' ')); pre.append(r);
        });
        card.append(pre);
      }
      return card;
    }
    if (filesCardCollapsed) return card;
    if (codePath) {
      const upRow = el('div', 'nv-tree-row');
      upRow.append(
        el('span', 'nv-mono', '↰ ..'),
        el('span', 'nv-dim', 'Parent directory'),
        el('span', 'nv-dim nv-mono', ''),
        el('span', 'nv-dim nv-mono', 'dir'),
      );
      upRow.onclick = () => { void goUp(); };
      card.append(upRow);
    }
    if (!entries.length) {
      card.append(el('p', 'nv-muted', treeData ? 'No matching files.' : 'Loading files…'));
      return card;
    }
    for (const ent of entries) {
      const row = el('div', 'nv-tree-row');
      row.append(
        el('span', ent.kind === 'dir' ? 'nv-mono' : '', `${ent.kind === 'dir' ? '▸ ' : ''}${ent.name}${ent.kind === 'dir' ? '/' : ''}`),
        el('span', 'nv-dim', ent.lastCommit?.subject || ''),
        el('span', 'nv-dim nv-mono', ent.lastCommit?.date ? relativeTime(ent.lastCommit.date) : ''),
        el('span', 'nv-dim nv-mono', ent.size != null ? `${ent.size} B` : ent.kind),
      );
      row.onclick = async () => {
        if (ent.kind === 'dir') { codePath = ent.path; blobData = null; filesCardCollapsed = false; await ensureCodeBrowser(repoId, scope); render(); }
        else if (api?.neutrinoRead) {
          const b = await guard(() => api.neutrinoRead!('blob', { repo: repoId, rev, path: ent.path, scope }));
          if (b) { blobData = b; render(); }
        }
      };
      card.append(row);
    }
    return card;
  }

  function renderCodeStage(stage: HTMLElement, repoView: Extract<NeutrinoViewState, { kind: 'repo' }>, o: NeutrinoRepoData): void {
    const scopeRpc: 'server' | 'local' = repoView.scope === 'workstation' ? 'local' : 'server';
    const layout = el('div', 'nv-code-layout');
    const center = el('div', 'nv-code-main');

    // Title + branch picker + filter files + Open CTA
    const tBar = el('div', 'nv-repo-title-bar');
    const tLeft = el('div', 'nv-repo-title-left');
    tLeft.append(el('h1', 'nv-repo-h1', o.name || o.id));
    const brNames = (o.branches || []).map(branchNameOf).filter(Boolean);
    const brSel = el('select', 'nv-select');
    for (const b of (brNames.length ? brNames : [o.branch || 'main'])) {
      const opt = el('option', '', b); opt.value = b;
      if (b === (codeRev || o.branch || 'main')) opt.selected = true;
      brSel.append(opt);
    }
    brSel.onchange = () => {
      codeRev = brSel.value; blobData = null;
      void ensureCodeBrowser(repoView.repo, scopeRpc).then(() => render());
    };
    tLeft.append(brSel, el('span', 'nv-dim', `${brNames.length || 1} branch${(brNames.length || 1) === 1 ? '' : 'es'}`), el('span', 'nv-dim', '0 tags'));

    const tRight = el('div', 'nv-actions');
    const fIn = el('input', 'nv-search nv-code-filter'); fIn.type = 'search'; fIn.placeholder = 'Filter files…'; fIn.value = fileFilter;
    fIn.oninput = () => { fileFilter = fIn.value; filesCardCollapsed = false; render(); root.querySelector<HTMLInputElement>('.nv-code-filter')?.focus(); };
    tRight.append(fIn);
    if (onOpenWork && api?.neutrinoClone && (matchingServerRepo(o.name || o.id) || repoView.scope === 'server')) {
      const srvId = matchingServerRepo(o.name || o.id)?.id || o.id;
      const openBtn = el('button', 'nv-btn is-primary', '</> Open'); openBtn.type = 'button';
      openBtn.onclick = async () => {
        const next = await guard(() => api.neutrinoClone!(srvId));
        if (next) onOpenWork(next, next.clone?.folder ? `Opened ${next.clone.folder}` : '');
      };
      tRight.append(openBtn);
    }
    tBar.append(tLeft, tRight);
    center.append(tBar);

    // 4-stat strip matching Screenshot 1
    const primaryLang = o.languages?.[0]?.name || '—';
    const strip = el('div', 'nv-stats-strip');
    for (const [k, v, s] of [
      ['Commits', String(o.commitsCapped ? `${o.commits}+` : o.commits ?? commitsData?.commits?.length ?? 0), o.branch || 'main'],
      ['Branches', String(brNames.length || 1), '0 tags'],
      ['Files', String(o.files ?? treeData?.entries?.length ?? 0), primaryLang],
      ['Contributors', String(o.contributors ?? 1), o.license || ''],
    ]) {
      const cell = el('div', 'nv-stat-cell');
      cell.append(el('span', 'nv-stat-k', k), el('span', 'nv-stat-v', v));
      if (s) cell.append(el('span', 'nv-stat-sub', s));
      strip.append(cell);
    }
    center.append(strip);

    // Latest commit bar
    const latest = commitsData?.commits?.[0];
    if (latest) {
      const bar = el('div', 'nv-latest-bar');
      const left = el('div', 'nv-actions');
      const initials = (latest.author || '?').split(/\s+/).map(p => p[0] || '').join('').slice(0, 2).toUpperCase() || 'NR';
      left.append(el('span', 'nv-dim', '›'), el('span', 'nv-avatar', initials), el('strong', '', latest.author || 'Unknown'), el('span', 'nv-dim', latest.subject || ''));
      const right = el('div', 'nv-actions');
      right.append(stateChip('accent', latest.short || latest.sha.slice(0, 7)), el('span', 'nv-dim nv-mono', relativeTime(latest.date)));
      bar.append(left, right);
      bar.onclick = () => { repoView.tab = 'commits'; render(); };
      center.append(bar);
    }

    // Interactive File Tree / Blob card
    center.append(renderFileTreeCard(repoView.repo, scopeRpc, o.branch || 'main'));

    // README preview card when at root without an open blob
    if (!blobData && !codePath && readmeText) {
      const rCard = el('div', 'nv-readme-card');
      const rHead = el('div', 'nv-readme-head');
      rHead.append(el('span', '', `📄 ${readmePath || 'README.md'}`));
      rCard.append(rHead, renderSafeMarkdown(readmeText));
      center.append(rCard);
    }

    // Right Inspector Column matching Screenshot 1
    const insp = el('aside', 'nv-inspector');
    const about = el('div', 'nv-insp-sec');
    about.append(el('div', 'nv-insp-title', 'About'), el('strong', '', o.name || o.id));
    const locLine = el('div', 'nv-insp-row');
    const dot = el('i', 'nv-dot'); dot.style.background = repoView.scope === 'workstation' ? '#34d399' : '#7b8cff';
    locLine.append(dot, el('span', '', repoView.scope === 'workstation' ? 'Working copy on this Mac' : `Hosted on ${serverHostName()}`));
    about.append(locLine);
    if (o.path) about.append(el('span', 'nv-dim nv-mono', o.path));
    insp.append(about);

    const ovSec = el('div', 'nv-insp-sec');
    ovSec.append(el('div', 'nv-insp-title', 'Overview'));
    const ovList = el('div', 'nv-insp-list');
    for (const line of [
      `${o.commits ?? commitsData?.commits?.length ?? 0} commits`,
      `${brNames.length || 1} branches`,
      '0 tags',
      `${o.contributors ?? 1} contributor${(o.contributors ?? 1) === 1 ? '' : 's'}`,
      `${o.files ?? 0} files`,
    ]) ovList.append(el('div', 'nv-insp-row', line));
    ovSec.append(ovList); insp.append(ovSec);

    if (o.languages?.length) {
      const total = o.languages.reduce((s, l) => s + (l.bytes || 0), 0);
      if (total > 0) {
        const lSec = el('div', 'nv-insp-sec');
        lSec.append(el('div', 'nv-insp-title', 'Languages'));
        const bar = el('div', 'nv-lang-bar');
        const leg = el('div', 'nv-lang-legend');
        const colors = ['#7b8cff', '#38bdf8', '#34d399', '#a78bfa', '#f59e0b', '#71717a'];
        o.languages.slice(0, 6).forEach((l, idx) => {
          const pct = (l.bytes / total) * 100;
          const c = colors[idx % colors.length];
          const seg = el('div'); seg.style.width = `${Math.max(2, pct).toFixed(1)}%`; seg.style.background = c; bar.append(seg);
          const it = el('span', 'nv-lang-item'); const d = el('i', 'nv-dot'); d.style.background = c;
          it.append(d, el('span', '', `${l.name} ${pct.toFixed(1)}%`)); leg.append(it);
        });
        lSec.append(bar, leg); insp.append(lSec);
      }
    }

    const srvMatch = repoView.scope === 'server' ? o : matchingServerRepo(o.name || o.id);
    if (srvMatch) {
      const onSec = el('div', 'nv-insp-sec');
      onSec.append(el('div', 'nv-insp-title', `On ${serverHostName()}`));
      const openPrCount = o.allPrs?.filter(p => p.state === 'open').length ?? 0;
      const prBtn = el('button', 'nv-insp-row nv-dim', `${openPrCount} open pull request${openPrCount === 1 ? '' : 's'}`);
      prBtn.type = 'button';
      prBtn.onclick = () => { repoView.tab = 'prs'; render(); };
      onSec.append(prBtn);
      if (o.mirror?.url) onSec.append(stateChip(o.mirror.state, `mirror ${o.mirror.state}`));
      insp.append(onSec);
    }

    layout.append(center, insp);
    stage.append(layout);
  }

  function renderWorkTab(sec: HTMLElement, repo: string): void {
    const st = workStatusData;
    const wHead = el('div', 'nv-sec-head');
    wHead.append(el('h3', 'nv-sec-title', `Working copy · ${st?.head?.name || 'HEAD'}${st?.ahead ? ` (+${st.ahead})` : ''}${st?.behind ? ` (-${st.behind})` : ''}`));
    sec.append(wHead);
    if (!st) { sec.append(el('p', 'nv-muted', 'Loading working tree status…')); return; }

    const renderGroup = (title: string, items: any[], area: 'staged' | 'unstaged' | 'untracked') => {
      if (!items?.length) return;
      const gHead = el('div', 'nv-sec-head'); gHead.append(el('span', 'nv-sec-title', `${title} (${items.length})`));
      if (api?.neutrinoWrite) {
        const b = el('button', 'nv-btn', area === 'staged' ? 'Unstage all' : 'Stage all'); b.type = 'button';
        b.onclick = async () => { await guard(() => api.neutrinoWrite!(area === 'staged' ? 'unstage' : 'stage', { repo, paths: items.map((f: any) => f.path) })); await ensureWorkCopy(repo); render(); };
        gHead.append(b);
      }
      sec.append(gHead);
      const list = el('div', 'nv-rows');
      for (const f of items) {
        const row = el('div', 'nv-row is-clickable');
        const main = el('div', 'nv-row-main');
        const t = el('div', 'nv-row-title'); t.append(el('span', 'nv-pill nv-mono', f.status || area), el('span', 'nv-mono', f.path)); main.append(t);
        const right = el('div', 'nv-row-right');
        if (api?.neutrinoWrite) {
          if (area === 'staged') {
            const u = el('button', 'nv-btn', 'Unstage'); u.type = 'button'; u.onclick = async e => { e.stopPropagation(); await guard(() => api.neutrinoWrite!('unstage', { repo, paths: [f.path] })); await ensureWorkCopy(repo); render(); }; right.append(u);
          } else {
            const s = el('button', 'nv-btn', 'Stage'); s.type = 'button'; s.onclick = async e => { e.stopPropagation(); await guard(() => api.neutrinoWrite!('stage', { repo, paths: [f.path] })); await ensureWorkCopy(repo); render(); };
            const d = el('button', 'nv-btn is-danger', 'Discard'); d.type = 'button'; d.onclick = async e => { e.stopPropagation(); if (!confirm(`Discard changes to ${f.path}?`)) return; await guard(() => api.neutrinoWrite!('discard', { repo, paths: [f.path] })); await ensureWorkCopy(repo); render(); };
            right.append(s, d);
          }
        }
        row.append(main, right);
        const diffKey = `${area}:${f.path}`;
        row.onclick = async () => {
          if (workDiffs.has(diffKey)) { workDiffs.delete(diffKey); render(); return; }
          if (!api?.neutrinoRead) return;
          const d = await guard(() => api.neutrinoRead!('workDiff', { repo, path: f.path, area: area === 'staged' ? 'staged' : 'unstaged' }));
          if (d != null) { workDiffs.set(diffKey, String(d)); render(); }
        };
        list.append(row);
        if (workDiffs.has(diffKey)) {
          const dw = el('div', 'nv-diff-wrap'); const txt = workDiffs.get(diffKey) || '';
          dw.append(txt.trim() ? renderDiff(txt, f.path) : el('p', 'nv-muted', 'No textual diff.')); list.append(dw);
        }
      }
      sec.append(list);
    };
    renderGroup('Staged changes', st.staged, 'staged');
    renderGroup('Modified / unstaged', st.unstaged, 'unstaged');
    renderGroup('Untracked files', st.untracked, 'untracked');
    if (!st.staged?.length && !st.unstaged?.length && !st.untracked?.length) sec.append(el('p', 'nv-muted', 'Working tree is clean.'));

    if (api?.neutrinoWrite) {
      const cForm = el('div', 'nv-inline-form');
      const msgIn = el('input', 'nv-input'); msgIn.placeholder = 'Commit message…';
      const amendLbl = el('label', 'nv-check'); const amendChk = el('input'); amendChk.type = 'checkbox'; amendLbl.append(amendChk, el('span', '', 'Amend'));
      const cBtn = el('button', 'nv-btn is-primary', 'Commit staged'); cBtn.type = 'button';
      cBtn.onclick = async () => {
        if (!msgIn.value.trim()) return;
        const res = await guard(() => api.neutrinoWrite!('commitChanges', { repo, message: msgIn.value.trim(), amend: amendChk.checked }));
        if (res) { msgIn.value = ''; notice = `Committed ${String(res.sha || '').slice(0, 7)}.`; noticeTone = 'done'; await ensureWorkCopy(repo); render(); }
      };
      cForm.append(msgIn, amendLbl, cBtn); sec.append(cForm);
    }
  }

  function renderCommitList(commits: NeutrinoCommitSummary[], repoId: string, scope: RepoKind, { more = false }: { more?: boolean } = {}): HTMLElement {
    if (!commits?.length) return el('p', 'nv-muted', 'No commits yet on this branch.');
    const srvId = scope === 'server' ? repoId : (matchingServerRepo(repoData?.name || repoId)?.id || '');
    const wrap = el('div', 'nv-sec'); const list = el('div', 'nv-rows');
    for (const c of commits) {
      const itemWrap = el('div'); const expanded = expandedCommits.get(c.sha);
      const row = el('div', `nv-row is-clickable${expanded ? ' is-selected' : ''}`);
      const main = el('div', 'nv-row-main'); const titleRow = el('div', 'nv-row-title');
      titleRow.append(el('span', 'nv-row-title-text', c.subject || '(no subject)'));
      for (const ref of c.refs || []) titleRow.append(el('span', 'nv-pill', ref));
      const sub = el('div', 'nv-row-sub'); sub.append(el('span', '', c.author || 'Unknown'), el('span', '', relativeTime(c.date)));
      main.append(titleRow, sub); row.append(main, el('span', 'nv-pill nv-mono', c.short || c.sha.slice(0, 7)));
      row.onclick = async () => {
        if (expandedCommits.has(c.sha)) { expandedCommits.delete(c.sha); render(); return; }
        if (!srvId || !api?.neutrinoCommit) return;
        const detail = await guard(() => api.neutrinoCommit!(srvId, c.sha));
        if (detail) { expandedCommits.set(c.sha, { detail, diffs: new Map() }); render(); }
      };
      itemWrap.append(row);
      if (expanded) {
        const box = el('div', 'nv-commit-expand');
        for (const f of expanded.detail.files || []) {
          const dTxt = expanded.diffs.get(f.path);
          const fb = el('button', 'nv-file-btn'); fb.type = 'button';
          fb.append(el('span', 'nv-file-path', f.path), el('span', 'nv-add', f.added == null ? 'bin' : `+${f.added}`), el('span', 'nv-del', f.removed == null ? '' : `−${f.removed}`));
          fb.onclick = async () => {
            if (expanded.diffs.has(f.path)) { expanded.diffs.delete(f.path); render(); return; }
            const txt = srvId && api?.neutrinoCommitFileDiff ? await guard(() => api.neutrinoCommitFileDiff!(srvId, c.sha, f.path)) : '';
            if (txt != null) { expanded.diffs.set(f.path, txt); render(); }
          };
          box.append(fb);
          if (dTxt != null) { const dw = el('div', 'nv-diff-wrap'); dw.append(dTxt.trim() ? renderDiff(dTxt, f.path) : el('p', 'nv-muted', 'No diff.')); box.append(dw); }
        }
        itemWrap.append(box);
      }
      list.append(itemWrap);
    }
    wrap.append(list);
    if (more && (scope === 'server' ? api?.neutrinoCommits : api?.neutrinoRead)) {
      const btn = el('button', 'nv-btn', 'Load older commits'); btn.type = 'button';
      btn.onclick = async () => {
        const older = scope === 'server'
          ? await guard(() => api!.neutrinoCommits!(repoId, { skip: commits.length, limit: 60 }))
          : await guard(() => api!.neutrinoRead!('workCommits', { repo: repoId, skip: commits.length, limit: 60 }));
        if (older?.commits?.length) { commitsData = { more: Boolean(older.more), commits: [...commits, ...older.commits] }; render(); }
      };
      wrap.append(btn);
    }
    return wrap;
  }

  function renderRepoStage(stage: HTMLElement, repoView: Extract<NeutrinoViewState, { kind: 'repo' }>): void {
    const o = repoData;
    if (!o) { stage.append(el('p', 'nv-dim', loading ? `Loading ${repoView.repo}…` : `Select a repository from the sidebar.`)); return; }
    const tab = repoView.tab === 'overview' ? 'code' : repoView.tab;
    const srvId = repoView.scope === 'server' ? o.id : (matchingServerRepo(o.name || o.id)?.id || '');

    if (tab === 'code') { renderCodeStage(stage, repoView, o); return; }

    if (tab === 'work') {
      const ws = repoView.scope === 'workstation' ? repoView.repo : matchingWorkRepo(o.name || o.id)?.id;
      if (!ws) {
        const empty = el('div', 'nv-empty');
        empty.append(el('p', 'nv-empty-title', 'No local working copy linked on this Mac'), el('p', 'nv-empty-sub', 'Clone this repository locally or track an existing folder to inspect and stage working-tree changes.'));
        stage.append(empty); return;
      }
      const wSec = el('section', 'nv-sec'); renderWorkTab(wSec, ws); stage.append(wSec); return;
    }

    if (tab === 'commits') {
      const sec = el('section', 'nv-sec');
      sec.append(el('h3', 'nv-sec-title', `Commit history · ${o.branch || 'HEAD'}`));
      sec.append(renderCommitList(commitsData?.commits || [], o.id, repoView.scope, { more: commitsData?.more }));
      stage.append(sec); return;
    }

    if (tab === 'branches') {
      const brNames = (o.branches || []).map(branchNameOf).filter(Boolean);
      const bSec = el('section', 'nv-sec');
      bSec.append(el('h3', 'nv-sec-title', `Branches (${o.branches?.length || 0})`));
      if (repoView.scope === 'workstation' && api?.neutrinoWrite) {
        const cf = el('div', 'nv-inline-form');
        const ni = el('input', 'nv-input'); ni.placeholder = 'New branch name';
        const cb = el('button', 'nv-btn is-primary', 'Create & checkout'); cb.type = 'button';
        cb.onclick = async () => { if (!ni.value.trim()) return; await guard(() => api.neutrinoWrite!('createBranch', { repo: o.id, name: ni.value.trim(), checkout: true, scope: 'local' })); ni.value = ''; void loadCurrent({ force: true }); };
        cf.append(ni, cb); bSec.append(cf);
      }
      const list = el('div', 'nv-rows');
      for (const br of o.branches || []) {
        const name = branchNameOf(br), isHead = Boolean(typeof br !== 'string' && (br as any).is_head);
        const row = el('div', 'nv-row is-clickable');
        const main = el('div', 'nv-row-main');
        const t = el('div', 'nv-row-title'); t.append(el('span', 'nv-mono', name)); if (isHead || name === o.branch) t.append(stateChip('success', 'current'));
        main.append(t, el('div', 'nv-row-sub', typeof br !== 'string' ? ((br as any).subject || '') : ''));
        const right = el('div', 'nv-row-right');
        if (repoView.scope === 'workstation' && !isHead && api?.neutrinoWrite) {
          const co = el('button', 'nv-btn', 'Checkout'); co.type = 'button'; co.onclick = async e => { e.stopPropagation(); await guard(() => api.neutrinoWrite!('checkout', { repo: o.id, branch: name, scope: 'local' })); void loadCurrent({ force: true }); };
          const dl = el('button', 'nv-btn is-danger', 'Delete'); dl.type = 'button'; dl.onclick = async e => { e.stopPropagation(); if (confirm(`Delete ${name}?`)) { await guard(() => api.neutrinoWrite!('deleteBranch', { repo: o.id, name, scope: 'local' })); void loadCurrent({ force: true }); } };
          right.append(co, dl);
        }
        row.append(main, right);
        row.onclick = () => { codeRev = name; codePath = ''; blobData = null; repoView.tab = 'code'; void ensureCodeBrowser(o.id, repoView.scope === 'workstation' ? 'local' : 'server').then(() => render()); };
        list.append(row);
      }
      bSec.append(list);
      if (srvId && api?.neutrinoRead && brNames.length) {
        bSec.append(el('h3', 'nv-sec-title', 'Compare branches'));
        const f = el('div', 'nv-inline-form');
        const bi = el('input', 'nv-input'); bi.value = compareBase || o.branch || brNames[0];
        const hi = el('input', 'nv-input'); hi.value = compareHead || brNames.find(x => x !== bi.value) || 'HEAD';
        const go = el('button', 'nv-btn is-primary', 'Compare'); go.type = 'button';
        go.onclick = async () => { compareBase = bi.value.trim(); compareHead = hi.value.trim(); compareDiffs = new Map(); compareData = await guard(() => api.neutrinoRead!('compare', { repo: srvId, base: compareBase, head: compareHead })); render(); };
        f.append(bi, hi, go); bSec.append(f);
        if (compareData?.files?.length) {
          const fl = el('div', 'nv-files');
          for (const fItem of compareData.files) {
            const dt = compareDiffs.get(fItem.path);
            const fb = el('button', 'nv-file-btn'); fb.type = 'button'; fb.append(el('span', 'nv-file-path', fItem.path), el('span', 'nv-add', `+${fItem.additions}`), el('span', 'nv-del', `−${fItem.deletions}`));
            fb.onclick = async () => { if (compareDiffs.has(fItem.path)) { compareDiffs.delete(fItem.path); render(); return; } compareDiffs.set(fItem.path, String((await guard(() => api.neutrinoRead!('compareDiff', { repo: srvId, base: compareData.base, head: compareData.head, path: fItem.path }))) || '')); render(); };
            fl.append(fb);
            if (dt != null) { const dw = el('div', 'nv-diff-wrap'); dw.append(dt.trim() ? renderDiff(dt, fItem.path) : el('p', 'nv-muted', 'No diff.')); fl.append(dw); }
          }
          bSec.append(fl);
        }
      }
      stage.append(bSec); return;
    }

    if (tab === 'prs') {
      const targetSrv = srvId || o.id;
      const head = el('div', 'nv-sec-head');
      head.append(el('h3', 'nv-sec-title', `Pull requests (${o.allPrs?.length || 0})`));
      if (api?.neutrinoPrCreate) {
        const nb = el('button', `nv-btn${showNewPr ? ' is-active' : ' is-primary'}`, showNewPr ? 'Cancel' : '+ New pull request'); nb.type = 'button';
        nb.onclick = () => { showNewPr = !showNewPr; render(); }; head.append(nb);
      }
      stage.append(head);
      if (showNewPr && api?.neutrinoPrCreate) {
        const box = el('div', 'nv-sec'); const r1 = el('div', 'nv-inline-form');
        const ti = el('input', 'nv-input'); ti.placeholder = 'PR title';
        const si = el('input', 'nv-input'); si.placeholder = 'Source branch';
        const di = el('input', 'nv-input'); di.value = o.branch || 'main';
        const go = el('button', 'nv-btn is-primary', 'Create PR'); go.type = 'button';
        const bi = el('textarea', 'nv-textarea'); bi.placeholder = 'Description…';
        go.onclick = async () => {
          if (!ti.value.trim() || !si.value.trim() || !di.value.trim()) return;
          const created = await guard(() => api.neutrinoPrCreate!({ repo: targetSrv, title: ti.value.trim(), body: bi.value.trim(), source: si.value.trim(), target: di.value.trim() }));
          if (created) { resetSub(); view = { kind: 'pr', repo: targetSrv, number: created.number }; void loadCurrent({ force: true }); }
        };
        r1.append(ti, si, di, go); box.append(r1, bi); stage.append(box);
      }
      if (o.allPrs?.length) {
        const list = el('div', 'nv-rows');
        for (const pr of o.allPrs) {
          const row = el('div', 'nv-row is-clickable');
          row.onclick = () => { resetSub({ keepNotice: true }); view = { kind: 'pr', repo: targetSrv, number: pr.number }; void loadCurrent(); };
          const main = el('div', 'nv-row-main'); const t = el('div', 'nv-row-title');
          t.append(el('span', 'nv-pill nv-mono', `#${pr.number}`), el('span', 'nv-row-title-text', pr.title));
          main.append(t, el('div', 'nv-row-sub', `${pr.source} → ${pr.target}`));
          row.append(main, stateChip(pr.state, pr.state), el('span', 'nv-dim nv-mono', relativeTime(pr.updatedAt)));
          list.append(row);
        }
        stage.append(list);
      } else stage.append(el('p', 'nv-muted', 'No pull requests yet.'));
      if (stacksData?.length) {
        stage.append(el('h3', 'nv-sec-title', `PR Stacks (${stacksData.length})`));
        const sl = el('div', 'nv-rows');
        for (const st of stacksData) {
          const row = el('div', 'nv-row'); const main = el('div', 'nv-row-main');
          main.append(el('div', 'nv-row-title nv-mono', `${st.stack_id} (${st.members?.length || 0} PRs)`)); row.append(main);
          if (st.members?.[0] && api?.neutrinoWrite) {
            const sb = el('button', 'nv-btn', 'Sync stack'); sb.type = 'button';
            sb.onclick = async () => { await guard(() => api.neutrinoWrite!('syncStack', { repo: targetSrv, pull: st.members[0].number })); void loadCurrent({ force: true }); };
            row.append(sb);
          }
          sl.append(row);
        }
        stage.append(sl);
      }
      return;
    }

    if (tab === 'ci') {
      const targetSrv = srvId || o.id;
      const head = el('div', 'nv-sec-head');
      head.append(el('h3', 'nv-sec-title', `CI Runs (${o.runs?.length || 0})`));
      const ctl = el('div', 'nv-actions');
      if (api?.neutrinoWrite && ciSettingsData) {
        const mb = el('button', `nv-btn${ciSettingsData.memoize ? ' is-active' : ''}`, `Memoize: ${ciSettingsData.memoize ? 'On' : 'Off'}`); mb.type = 'button';
        mb.onclick = async () => { ciSettingsData = await guard(() => api.neutrinoWrite!('setCiSettings', { repo: targetSrv, memoize: !ciSettingsData!.memoize })); render(); };
        ctl.append(mb);
      }
      if (api?.neutrinoRunStart) {
        const db = el('button', `nv-btn${showDispatch ? ' is-active' : ' is-primary'}`, showDispatch ? 'Cancel' : 'Run workflow'); db.type = 'button';
        db.onclick = async () => { showDispatch = !showDispatch; if (showDispatch && !workflowsData && api.neutrinoWorkflows) workflowsData = await guard(() => api.neutrinoWorkflows!(targetSrv, o.branch || 'main')); render(); };
        ctl.append(db);
      }
      head.append(ctl); stage.append(head);
      if (showDispatch && api?.neutrinoRunStart) {
        const f = el('div', 'nv-inline-form');
        const wi = el('input', 'nv-input'); wi.placeholder = 'Workflow file (e.g. ci.yml)'; wi.value = workflowsData?.workflows?.[0]?.file || '';
        const bi = el('input', 'nv-input'); bi.value = o.branch || 'main';
        const go = el('button', 'nv-btn is-primary', 'Dispatch'); go.type = 'button';
        go.onclick = async () => { if (!wi.value.trim() || !bi.value.trim()) return; const r = await guard(() => api.neutrinoRunStart!({ repo: targetSrv, workflow: wi.value.trim(), branch: bi.value.trim() })); if (r) { resetSub(); view = { kind: 'run', repo: targetSrv, id: r.id }; void loadCurrent({ force: true }); } };
        f.append(wi, bi, go); stage.append(f);
      }
      if (o.runs?.length) {
        const list = el('div', 'nv-rows');
        for (const r of o.runs) {
          const row = el('div', 'nv-row is-clickable');
          row.onclick = () => { resetSub({ keepNotice: true }); view = { kind: 'run', repo: targetSrv, id: r.id }; void loadCurrent(); };
          const main = el('div', 'nv-row-main'); const t = el('div', 'nv-row-title');
          t.append(el('span', 'nv-pill nv-mono', `#${r.number}`), el('span', 'nv-row-title-text', r.name || r.workflow));
          main.append(t, el('div', 'nv-row-sub', r.branch || '—')); row.append(main, stateChip(r.state, r.state), el('span', 'nv-dim nv-mono', relativeTime(r.finishedAt || r.createdAt)));
          list.append(row);
        }
        stage.append(list);
      } else stage.append(el('p', 'nv-muted', 'No CI runs yet.'));

      if (branchStacksData?.length) {
        stage.append(el('h3', 'nv-sec-title', 'Branch Stack Checkpoints'));
        const bl = el('div', 'nv-rows');
        for (const bs of branchStacksData) {
          const row = el('div', 'nv-row'); const main = el('div', 'nv-row-main');
          main.append(el('div', 'nv-row-title nv-mono', `${bs.branch} · ${bs.project}`)); row.append(main, stateChip(bs.running ? 'running' : 'waiting', bs.running ? 'running' : 'hibernated'));
          if (api?.neutrinoWrite) {
            const hb = el('button', 'nv-btn', 'Hibernate'); hb.type = 'button'; hb.onclick = async () => { await guard(() => api.neutrinoWrite!('hibernateBranchStack', { repo: targetSrv, branch: bs.branch })); void loadCurrent({ force: true }); };
            const tb = el('button', 'nv-btn is-primary', 'Thaw'); tb.type = 'button'; tb.onclick = async () => { await guard(() => api.neutrinoWrite!('thawBranchStack', { repo: targetSrv, branch: bs.branch })); void loadCurrent({ force: true }); };
            row.append(hb, tb);
          }
          bl.append(row);
        }
        stage.append(bl);
      }
      if (api?.neutrinoRead) {
        const pf = el('div', 'nv-inline-form');
        const ri = el('input', 'nv-input'); ri.value = o.branch || 'HEAD';
        const pb = el('button', 'nv-btn', 'Check SLSA provenance'); pb.type = 'button';
        pb.onclick = async () => {
          provenanceData = await guard(() => api.neutrinoRead!('provenance', { repo: targetSrv, rev: ri.value.trim() || 'HEAD' }));
          provenanceVerifyData = await api.neutrinoRead!('verifyProvenance', { repo: targetSrv, rev: ri.value.trim() || 'HEAD' }).catch(() => null);
          render();
        };
        pf.append(ri, pb); stage.append(pf);
        if (provenanceData) stage.append(el('pre', 'nv-prose', JSON.stringify({ verified: provenanceVerifyData, records: provenanceData }, null, 2)));
      }
      return;
    }

    if (tab === 'meta') {
      const targetSrv = srvId || o.id;
      const rules = rulesData?.rules || o.rules || [];
      stage.append(el('h3', 'nv-sec-title', 'Branch protection rules'));
      const rList = el('div', 'nv-rows');
      for (const r of rules) {
        const row = el('div', 'nv-row'); const main = el('div', 'nv-row-main');
        main.append(el('div', 'nv-row-title nv-mono', r.pattern), el('div', 'nv-row-sub', [r.require_pull ? 'PR required' : '', r.block_force ? 'no force' : '', r.block_delete ? 'no delete' : ''].filter(Boolean).join(' · ') || 'default'));
        row.append(main);
        if (api?.neutrinoWrite) {
          const db = el('button', 'nv-btn is-danger', 'Delete'); db.type = 'button';
          db.onclick = async () => { await guard(() => api.neutrinoWrite!('deleteRule', { repo: targetSrv, pattern: r.pattern })); rulesData = null; await ensureRepoMeta(targetSrv); render(); };
          row.append(db);
        }
        rList.append(row);
      }
      stage.append(rList.children.length ? rList : el('p', 'nv-muted', 'No branch protection rules.'));
      if (api?.neutrinoWrite) {
        const rf = el('div', 'nv-inline-form');
        const pi = el('input', 'nv-input'); pi.placeholder = 'Pattern (e.g. main)';
        const prC = el('input'); prC.type = 'checkbox'; prC.checked = true;
        const sb = el('button', 'nv-btn is-primary', 'Save rule'); sb.type = 'button';
        sb.onclick = async () => { if (!pi.value.trim()) return; await guard(() => api.neutrinoWrite!('setRule', { repo: targetSrv, pattern: pi.value.trim(), requirePull: prC.checked, blockForce: true, blockDelete: true })); pi.value = ''; rulesData = null; await ensureRepoMeta(targetSrv); render(); };
        rf.append(pi, el('label', 'nv-check', ''), sb); (rf.children[1] as HTMLLabelElement).append(prC, el('span', '', 'Require PR')); stage.append(rf);
      }

      stage.append(el('h3', 'nv-sec-title', 'Environments & Vault'));
      const vList = el('div', 'nv-rows');
      for (const e of vaultData?.environments || o.environments || []) {
        const row = el('div', 'nv-row'); row.append(el('div', 'nv-row-main', e.name), stateChip(e.require_approval ? 'waiting' : 'success', e.require_approval ? 'approval gate' : 'open'));
        if (api?.neutrinoWrite) { const db = el('button', 'nv-btn is-danger', 'Delete'); db.type = 'button'; db.onclick = async () => { await guard(() => api.neutrinoWrite!('deleteEnvironment', { repo: targetSrv, name: e.name })); vaultData = null; await ensureRepoMeta(targetSrv); render(); }; row.append(db); }
        vList.append(row);
      }
      for (const s of vaultData?.secrets || []) {
        const row = el('div', 'nv-row'); row.append(el('div', 'nv-row-main nv-mono', `${s.name} (secret)`));
        if (api?.neutrinoWrite) { const db = el('button', 'nv-btn is-danger', 'Delete'); db.type = 'button'; db.onclick = async () => { await guard(() => api.neutrinoWrite!('deleteSecret', { repo: targetSrv, name: s.name })); vaultData = null; await ensureRepoMeta(targetSrv); render(); }; row.append(db); }
        vList.append(row);
      }
      for (const v of vaultData?.variables || []) {
        const row = el('div', 'nv-row'); row.append(el('div', 'nv-row-main nv-mono', `${v.name} = ${v.value}`));
        if (api?.neutrinoWrite) { const db = el('button', 'nv-btn is-danger', 'Delete'); db.type = 'button'; db.onclick = async () => { await guard(() => api.neutrinoWrite!('deleteVariable', { repo: targetSrv, name: v.name })); vaultData = null; await ensureRepoMeta(targetSrv); render(); }; row.append(db); }
        vList.append(row);
      }
      if (vList.children.length) stage.append(vList);
      if (api?.neutrinoWrite) {
        const sf = el('div', 'nv-inline-form');
        const sn = el('input', 'nv-input'); sn.placeholder = 'Secret name'; const sv = el('input', 'nv-input'); sv.type = 'password'; sv.placeholder = 'Secret value';
        const sb = el('button', 'nv-btn is-primary', 'Set secret'); sb.type = 'button';
        sb.onclick = async () => { if (sn.value.trim() && sv.value) { await guard(() => api.neutrinoWrite!('setSecret', { repo: targetSrv, name: sn.value.trim(), value: sv.value })); sn.value = ''; sv.value = ''; vaultData = null; await ensureRepoMeta(targetSrv); render(); } };
        sf.append(sn, sv, sb); stage.append(sf);

        const mf = el('div', 'nv-inline-form');
        const mi = el('input', 'nv-input'); mi.value = o.mirror?.url || ''; mi.placeholder = 'Mirror URL';
        const mb = el('button', 'nv-btn', 'Save mirror'); mb.type = 'button';
        mb.onclick = async () => { await guard(() => api.neutrinoWrite!('setMirror', { repo: targetSrv, url: mi.value.trim() || null })); void loadCurrent({ force: true }); };
        const cb = el('button', 'nv-btn', 'Compact'); cb.type = 'button'; cb.onclick = async () => { await guard(() => api.neutrinoWrite!('compact', { repo: targetSrv, pruneNow: true })); notice = `Compacted ${targetSrv}.`; noticeTone = 'done'; render(); };
        mf.append(mi, mb, cb); stage.append(mf);
      }
    }
  }

  function renderPrStage(stage: HTMLElement, prView: Extract<NeutrinoViewState, { kind: 'pr' }>): void {
    const p = prData;
    if (!p) { stage.append(el('p', 'nv-dim', loading ? `Loading ${prView.repo}#${prView.number}…` : 'PR not found.')); return; }
    const head = el('div', 'nv-detail-header');
    const tw = el('div', 'nv-detail-title-wrap');
    const h1 = el('h1', 'nv-detail-h1'); h1.append(el('span', '', p.title), stateChip(p.state, p.state));
    const meta = el('div', 'nv-detail-meta'); meta.append(el('span', 'nv-pill nv-mono', `${p.source} → ${p.target}`));
    if (p.mergeability) meta.append(stateChip(p.mergeability.clean ? 'success' : 'failure', p.mergeability.clean ? 'merges cleanly' : 'conflicts'));
    tw.append(h1, meta);

    const acts = el('div', 'nv-actions');
    if (api?.neutrinoPrUpdate) {
      const eb = el('button', 'nv-btn', showEditPr ? 'Cancel edit' : 'Edit'); eb.type = 'button'; eb.onclick = () => { showEditPr = !showEditPr; render(); }; acts.append(eb);
    }
    if (p.state === 'open' && api?.neutrinoPrMerge) {
      const strat = el('select', 'nv-select');
      for (const s of ['merge', 'squash', 'rebase', 'fast_forward']) { const o = el('option', '', s); o.value = s; strat.append(o); }
      const delLbl = el('label', 'nv-check'); const delChk = el('input'); delChk.type = 'checkbox'; delLbl.append(delChk, el('span', '', 'Delete source'));
      const mb = el('button', 'nv-btn is-primary', 'Merge PR'); mb.type = 'button';
      mb.onclick = async () => { if (!confirm(`Merge #${p.number}?`)) return; await guard(() => api.neutrinoPrMerge!({ repo: p.repo, number: p.number, strategy: strat.value, delete_source: delChk.checked })); void loadCurrent({ force: true }); };
      acts.append(strat, delLbl, mb);
    }
    if (onDraft) {
      const ab = el('button', 'nv-btn', 'Ask Fairy'); ab.type = 'button';
      ab.onclick = () => onDraft(`Inspect Neutrino PR ${p.repo}#${p.number} (“${p.title}”).`); acts.append(ab);
    }
    head.append(tw, acts); stage.append(head);

    if (showEditPr && api?.neutrinoPrUpdate) {
      const ef = el('div', 'nv-sec'); const ti = el('input', 'nv-input'); ti.value = p.title; const bi = el('textarea', 'nv-textarea'); bi.value = p.body || '';
      const sv = el('button', 'nv-btn is-primary', 'Save'); sv.type = 'button';
      sv.onclick = async () => { await guard(() => api.neutrinoPrUpdate!({ repo: p.repo, number: p.number, title: ti.value.trim(), body: bi.value })); showEditPr = false; void loadCurrent({ force: true }); };
      ef.append(ti, bi, sv); stage.append(ef);
    }
    if (p.body) stage.append(el('pre', 'nv-prose', p.body));
    if (p.files?.length) {
      const sec = el('section', 'nv-sec');
      const fh = el('div', 'nv-sec-head'); fh.append(el('h3', 'nv-sec-title', `Changed files (${p.files.length})`));
      if (api?.neutrinoPrDiff) {
        const fb = el('button', 'nv-btn', showFullPrDiff ? 'Hide full diff' : 'Full diff'); fb.type = 'button';
        fb.onclick = async () => { showFullPrDiff = !showFullPrDiff; if (showFullPrDiff && !prFullDiff) prFullDiff = await guard(() => api.neutrinoPrDiff!(p.repo, p.number, '')); render(); };
        fh.append(fb);
      }
      sec.append(fh);
      if (showFullPrDiff && prFullDiff?.text) sec.append(renderDiff(prFullDiff.text));
      const fl = el('div', 'nv-files');
      for (const f of p.files) {
        const dt = expandedPrFiles.get(f.path);
        const fb = el('button', 'nv-file-btn'); fb.type = 'button'; fb.append(el('span', 'nv-file-path', f.path), el('span', 'nv-add', `+${f.additions ?? 0}`), el('span', 'nv-del', `−${f.deletions ?? 0}`));
        fb.onclick = async () => { if (expandedPrFiles.has(f.path)) { expandedPrFiles.delete(f.path); render(); return; } const r = await guard(() => api!.neutrinoPrDiff!(p.repo, p.number, f.path)); expandedPrFiles.set(f.path, r?.text || ''); render(); };
        fl.append(fb);
        if (dt != null) { const dw = el('div', 'nv-diff-wrap'); dw.append(dt.trim() ? renderDiff(dt, f.path) : el('p', 'nv-muted', 'No diff.')); fl.append(dw); }
      }
      sec.append(fl); stage.append(sec);
    }
    const nSec = el('section', 'nv-sec'); nSec.append(el('h3', 'nv-sec-title', `Review notes (${p.notes?.length || 0})`));
    if (p.notes?.length) {
      const nl = el('div', 'nv-rows');
      for (const n of p.notes) {
        const row = el('div', 'nv-row'); const main = el('div', 'nv-row-main');
        main.append(el('div', 'nv-row-title nv-mono', `${n.path}:${n.currentLine ?? n.line}`), el('div', 'nv-row-sub', n.text));
        row.append(main);
        if (api?.neutrinoPrResolveNote) { const rb = el('button', 'nv-btn', n.resolved ? 'Reopen' : 'Resolve'); rb.type = 'button'; rb.onclick = async () => { await guard(() => api.neutrinoPrResolveNote!({ repo: p.repo, number: p.number, note: n.id, resolved: !n.resolved })); void loadCurrent({ force: true }); }; row.append(rb); }
        nl.append(row);
      }
      nSec.append(nl);
    }
    if (p.files?.length && api?.neutrinoPrNote) {
      const nf = el('div', 'nv-inline-form');
      const fs = el('select', 'nv-select'); for (const f of p.files) { const o = el('option', '', f.path); o.value = f.path; fs.append(o); }
      const li = el('input', 'nv-input is-num'); li.type = 'number'; li.value = '1';
      const ti = el('input', 'nv-input'); ti.placeholder = 'Write a review note…';
      const pb = el('button', 'nv-btn is-primary', 'Add note'); pb.type = 'button';
      pb.onclick = async () => { if (!ti.value.trim()) return; await guard(() => api.neutrinoPrNote!({ repo: p.repo, number: p.number, path: fs.value, side: 'new', line: Number(li.value) || 1, text: ti.value.trim() })); ti.value = ''; void loadCurrent({ force: true }); };
      nf.append(fs, li, ti, pb); nSec.append(nf);
    }
    stage.append(nSec);
  }

  function renderRunStage(stage: HTMLElement, runView: Extract<NeutrinoViewState, { kind: 'run' }>): void {
    const d = runData;
    if (!d?.run) { stage.append(el('p', 'nv-dim', loading ? `Loading run #${runView.id}…` : 'Run not found.')); return; }
    const { run, jobs } = d;
    const split = el('div', 'nv-run-split');
    const jobsCol = el('div', 'nv-jobs-col');
    jobsCol.append(el('h3', 'nv-sec-title', `Jobs (${jobs?.length || 0})`));
    for (const j of jobs || []) {
      const row = el('div', `nv-row is-clickable${selectedJob === j.id ? ' is-selected' : ''}`);
      row.onclick = async () => { selectedJob = j.id; ciLog = api?.neutrinoCiLog ? await guard(() => api.neutrinoCiLog!(runView.repo, run.id, j.id)) : null; render(); };
      const main = el('div', 'nv-row-main');
      const t = el('div', 'nv-row-title'); t.append(el('span', 'nv-row-title-text', j.name), stateChip(j.state, j.state));
      main.append(t); row.append(main);
      if (j.state === 'waiting' && api?.neutrinoJobApprove) {
        const ab = el('button', 'nv-btn is-primary', 'Approve'); ab.type = 'button';
        ab.onclick = async e => { e.stopPropagation(); await guard(() => api.neutrinoJobApprove!({ repo: runView.repo, job: j.id, approve: true })); void loadCurrent({ force: true }); };
        row.append(ab);
      } else if (j.state === 'failure' && api?.neutrinoWrite) {
        const fb = el('button', 'nv-btn', 'Debug VM'); fb.type = 'button';
        fb.onclick = async e => { e.stopPropagation(); frozenAttachment = await guard(() => api.neutrinoWrite!('attachFrozenJob', { repo: runView.repo, job: j.id })); render(); };
        row.append(fb);
      }
      jobsCol.append(row);
    }
    const logCol = el('div', 'nv-log-panel');
    logCol.append(el('h3', 'nv-sec-title', `Console output${ciLog?.jobName ? ` · ${ciLog.jobName}` : ''}`));
    logCol.append(el('pre', 'nv-log-box', ciLog?.log || ciLog?.note || '(Select a job to read its log.)'));
    split.append(jobsCol, logCol); stage.append(split);
    if (frozenAttachment) stage.append(el('pre', 'nv-prose', `${frozenAttachment.container_name}: ${frozenAttachment.cli_command}`));
    if (runArtifacts?.length) {
      stage.append(el('h3', 'nv-sec-title', `Artifacts (${runArtifacts.length})`));
      const al = el('div', 'nv-rows');
      for (const a of runArtifacts) {
        const row = el('div', 'nv-row is-clickable'); row.append(el('div', 'nv-row-main nv-mono', a.path), el('span', 'nv-dim nv-mono', `${a.size} B`));
        row.onclick = async () => { openArtifact = await guard(() => api!.neutrinoRead!('artifactData', { repo: runView.repo, run: run.id, path: a.path })); render(); };
        al.append(row);
      }
      stage.append(al);
      if (openArtifact) stage.append(el('pre', 'nv-prose', openArtifact.binary ? 'Binary artifact.' : (openArtifact.text || 'Empty.')));
    }
  }

  function render(): void {
    if (root.hidden) return;
    const shell = el('div', 'nv-shell');
    shell.append(renderSidebar());
    const main = el('div', 'nv-main');
    main.append(renderHeaderBar());
    const stage = el('div', 'nv-stage');
    const b = renderNoticeBanner();
    if (b) stage.append(b);
    if (view.kind === 'pr') renderPrStage(stage, view);
    else if (view.kind === 'run') renderRunStage(stage, view);
    else if (view.kind === 'repo') renderRepoStage(stage, view);
    else renderHomeStage(stage, view);
    main.append(stage);
    shell.append(main);
    root.replaceChildren(shell);
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || root.hidden || document.querySelector('dialog[open]')) return;
    if ((event.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault(); hide();
  }

  function show(): void {
    if (!root.hidden) return;
    root.hidden = false;
    document.documentElement.classList.add('neutrino-open');
    document.addEventListener('keydown', onKeyDown);
    render();
    onShow();
    if (!status && !repos && !workstationRepos) void loadCurrent({ autoPickRepo: view.kind === 'home' && view.tab === 'overview' && !selectedRepo });
  }

  function hide(): void {
    if (root.hidden) return;
    root.hidden = true;
    document.documentElement.classList.remove('neutrino-open');
    document.removeEventListener('keydown', onKeyDown);
    onHide();
  }

  function open(target: NeutrinoOpenTarget = {}): void {
    const kind = target?.kind || 'home';
    resetSub();
    if (kind === 'pr' && target.repo && target.number) {
      view = { kind: 'pr', repo: target.repo, number: target.number };
    } else if (kind === 'run' && target.repo && target.id) {
      view = { kind: 'run', repo: target.repo, id: target.id };
    } else if (kind === 'repo' && target.repo) {
      const sc = target.scope || 'server';
      selectedRepo = { id: target.repo, name: target.repo, scope: sc };
      view = { kind: 'repo', repo: target.repo, scope: sc, tab: (target.tab as RepoTab) || 'code' };
    } else {
      view = { kind: 'home', tab: (target.tab as HomeTab) || 'overview' };
    }
    show();
    void loadCurrent({ silentRepoFallback: kind === 'repo', autoPickRepo: !target.kind && !target.tab });
  }

  function toggle(): void {
    if (isOpen()) hide();
    else open({});
  }

  return { show, hide, toggle, open, isOpen };
}
