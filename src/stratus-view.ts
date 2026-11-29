/* ── Stratus View — native Google Cloud desktop UI inside Baryon ─────────────── */
import './stratus-view.css';

export type StratusTab =
  | 'overview'
  | 'monitoring'
  | 'logs'
  | 'compute'
  | 'serverless'
  | 'network'
  | 'storage'
  | 'data'
  | 'firebase'
  | 'security';

export interface StratusOpenTarget {
  project?: string;
  tab?: StratusTab;
}

export interface StratusViewApi {
  stratusRead?: (action: string, params?: Record<string, unknown>) => Promise<any>;
  stratusWrite?: (action: string, params?: Record<string, unknown>) => Promise<any>;
  btw?: (question: string) => Promise<{ text?: string } | string | null>;
}

export interface StratusViewOptions {
  api: StratusViewApi | null | undefined;
  root: HTMLElement;
  onDraft?: ((text: string) => void) | null;
  onError?: (message: string) => void;
  onShow?: () => void;
  onHide?: () => void;
}

export interface StratusViewController {
  show: () => void;
  hide: () => void;
  toggle: () => void;
  open: (target?: StratusOpenTarget) => void;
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
  cloud: ['M6.8 17.5h10.8a3.2 3.2 0 0 0 .5-6.3 5.2 5.2 0 0 0-9.9-1.3 3.9 3.9 0 0 0-1.4 7.6Z'],
  overview: ['M3 17l5-5 4 3 7-8', 'M3 20h18'],
  monitoring: ['M3 12h4l2.5-6 4 12 2.5-6H21'],
  logs: ['M4 6h16M4 11h16M4 16h11'],
  compute: ['M6 6h12v12H6z', 'M9 9h6v6H9z', 'M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4'],
  serverless: ['M4 16c2-6 5-6 8 0s6 6 8 0'],
  network: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18'],
  storage: ['M4 8h16v10H4z', 'M7 4h10l3 4H4z'],
  data: ['M5 5h14v5H5z', 'M5 14h14v5H5z'],
  firebase: ['M7 18l3-13 3 5 3-4 2 12-5.5 3z'],
  security: ['M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z'],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4.2-4.2'],
  sparkle: ['M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z'],
};

const SVC_COLORS: Record<string, string> = {
  'Cloud Run': '#7b8cff',
  'Cloud Storage': '#34d399',
  'Compute Engine': '#fb923c',
  'Cloud SQL': '#38bdf8',
  BigQuery: '#f59e0b',
};

const fmtUsd = (n: unknown): string => {
  const v = Number(n);
  return Number.isFinite(v) ? `$${v.toFixed(2)}` : '$0.00';
};

const fmtShortTime = (iso: unknown): string => {
  const s = String(iso || '');
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s.slice(0, 12) || '—';
  return d.toTimeString().slice(0, 12);
};

export function stratusView({
  api,
  root,
  onDraft,
  onError,
  onShow,
  onHide,
}: StratusViewOptions): StratusViewController {
  let active = false;
  let demoMode = false;
  let statusData: any = null;
  let projects: any[] = [];
  let selectedProject = '';
  let activeTab: StratusTab = 'overview';
  let projMenuOpen = false;
  let connModalOpen = false;
  let billingTableDraft = '';
  try { billingTableDraft = localStorage.getItem('stratus.billingTable') || ''; } catch {}
  let jumpQuery = '';
  let loading = false;
  let statusBanner = '';

  // Cached per-project views
  let overviewData: any = null;
  let monitorMetric: 'computeCPU' | 'cloudRunRequests' | 'sqlCPU' | 'sqlMemory' = 'computeCPU';
  let monitorWindow: '1h' | '6h' | '24h' = '24h';
  let monitorData: any = null;
  let logsSeverity: 'ALL' | 'ERROR' | 'WARNING' | 'INFO' | 'DEBUG' = 'ALL';
  let logsQuery = '';
  let logsData: any = null;
  let computeSub: 'vms' | 'gke' = 'vms';
  let computeFilter: 'all' | 'running' | 'stopped' = 'all';
  let computeSearch = '';
  let vmsData: any = null;
  let gkeData: any = null;
  let serverlessSub: 'run' | 'functions' = 'run';
  let serverlessFilter = '';
  let cloudRunData: any = null;
  let functionsData: any = null;
  let networkSub: 'vpc' | 'artifacts' | 'ci' = 'vpc';
  let networkFilter = '';
  let networkData: any = null;
  let artifactsData: any = null;
  let buildsData: any = null;
  let schedulerData: any = null;
  let bucketsData: any = null;
  let selectedBucket = '';
  let bucketPrefix = '';
  let objectsData: any = null;
  let objectFilter = '';
  let objectPreview: { path: string; text: string } | null = null;
  let dataSub: 'bq' | 'sql' | 'firestore' | 'spanner' | 'redis' | 'pubsub' = 'bq';
  let bqDatasets: any = null;
  let bqTables: any = null;
  let selectedDataset = '';
  let bqSql = `SELECT\n  service.description AS service_name,\n  location.region AS region,\n  COUNT(*) AS line_items,\n  ROUND(SUM(cost), 2) AS cost_usd\nFROM \`billing_export.gcp_billing_export_v1\`\nGROUP BY 1, 2\nORDER BY cost_usd DESC\nLIMIT 25;`;
  let bqResult: any = null;
  let sqlData: any = null;
  let firestoreData: any = null;
  let spannerData: any = null;
  let redisData: any = null;
  let pubsubData: any = null;
  let firebaseSub: 'project' | 'apps' | 'auth' | 'hosting' | 'rules' | 'remote-config' | 'rtdb' = 'project';
  let firebaseData: any = null;
  let securitySub: 'iam' | 'apis' | 'secrets' = 'iam';
  let securitySearch = '';
  let iamData: any = null;
  let apisData: any = null;
  let secretsData: any = null;
  let secretPreview: { name: string; value: string } | null = null;
  let lastError: string | null = null;

  // Agent / Ask Fairy right drawer
  let agentOpen = false;
  let agentBusy = false;
  let agentDraft = '';
  let agentMessages: Array<{ role: 'user' | 'assistant'; text: string }> = [];

  const readApi = async (action: string, params: Record<string, unknown> = {}): Promise<any> => {
    if (!api?.stratusRead) throw new Error('Stratus RPC unavailable');
    return api.stratusRead(action, {
      ...(selectedProject ? { project: selectedProject } : {}),
      ...(demoMode ? { demo: true } : {}),
      ...params,
    });
  };

  const writeApi = async (action: string, params: Record<string, unknown> = {}): Promise<any> => {
    if (!api?.stratusWrite) throw new Error('Stratus write RPC unavailable');
    return api.stratusWrite(action, {
      ...(selectedProject ? { project: selectedProject } : {}),
      ...(demoMode ? { demo: true } : {}),
      ...params,
    });
  };

  const projectDisplay = (): { name: string; id: string } => {
    const p = projects.find(x => x.projectId === selectedProject || x.name === selectedProject);
    return {
      name: p?.name || selectedProject || statusData?.defaultProjectId || 'Select project',
      id: p?.projectId || selectedProject || statusData?.defaultProjectId || '',
    };
  };

  const clearProjectCache = (): void => {
    overviewData = null; monitorData = null; logsData = null;
    vmsData = null; gkeData = null; cloudRunData = null; functionsData = null;
    networkData = null; artifactsData = null; buildsData = null; schedulerData = null;
    bucketsData = null; selectedBucket = ''; bucketPrefix = ''; objectsData = null; objectPreview = null;
    bqDatasets = null; bqTables = null; selectedDataset = ''; bqResult = null;
    sqlData = null; firestoreData = null; spannerData = null; redisData = null; pubsubData = null;
    firebaseData = null; iamData = null; apisData = null; secretsData = null; secretPreview = null;
    lastError = null;
  };

  const loadTabData = async (force = false): Promise<void> => {
    if (!api?.stratusRead || !selectedProject) return;
    loading = true;
    lastError = null;
    render();
    try {
      if (activeTab === 'overview') {
        if (force || !overviewData) overviewData = await readApi('overview');
      } else if (activeTab === 'monitoring') {
        if (force || !monitorData) monitorData = await readApi('monitoring', { metric: monitorMetric });
      } else if (activeTab === 'logs') {
        if (force || !logsData) {
          const sevFilter = logsSeverity === 'ALL' ? '' : logsSeverity === 'ERROR' ? 'severity>=ERROR' : `severity>=${logsSeverity}`;
          const combined = [sevFilter, logsQuery.trim()].filter(Boolean).join(' AND ');
          logsData = await readApi('logs', { filter: combined, limit: 80 });
        }
      } else if (activeTab === 'compute') {
        if (computeSub === 'vms' && (force || !vmsData)) vmsData = await readApi('vms');
        if (computeSub === 'gke' && (force || !gkeData)) gkeData = await readApi('gke');
      } else if (activeTab === 'serverless') {
        if (serverlessSub === 'run' && (force || !cloudRunData)) cloudRunData = await readApi('cloudRun');
        if (serverlessSub === 'functions' && (force || !functionsData)) functionsData = await readApi('functions');
      } else if (activeTab === 'network') {
        if (networkSub === 'vpc' && (force || !networkData)) networkData = await readApi('network');
        if (networkSub === 'artifacts' && (force || !artifactsData)) artifactsData = await readApi('artifacts');
        if (networkSub === 'ci' && (force || !buildsData || !schedulerData)) {
          const [b, s] = await Promise.all([readApi('builds').catch(() => ({})), readApi('scheduler').catch(() => ({}))]);
          buildsData = b;
          schedulerData = s;
        }
      } else if (activeTab === 'storage') {
        if (force || !bucketsData) bucketsData = await readApi('buckets');
      } else if (activeTab === 'data') {
        if (dataSub === 'bq' && (force || !bqDatasets)) bqDatasets = await readApi('bqDatasets');
        else if (dataSub === 'sql' && (force || !sqlData)) sqlData = await readApi('sqlList');
        else if (dataSub === 'firestore' && (force || !firestoreData)) firestoreData = await readApi('dbFirestore');
        else if (dataSub === 'spanner' && (force || !spannerData)) spannerData = await readApi('dbSpanner');
        else if (dataSub === 'redis' && (force || !redisData)) redisData = await readApi('dbRedis');
        else if (dataSub === 'pubsub' && (force || !pubsubData)) pubsubData = await readApi('pubsub');
      } else if (activeTab === 'firebase') {
        if (force || !firebaseData) firebaseData = await readApi('firebase', { sub: firebaseSub });
      } else if (activeTab === 'security') {
        if (securitySub === 'iam' && (force || !iamData)) iamData = await readApi('iam');
        if (securitySub === 'apis' && (force || !apisData)) apisData = await readApi('apis');
        if (securitySub === 'secrets' && (force || !secretsData)) secretsData = await readApi('secrets');
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      loading = false;
      render();
    }
  };

  const bootstrap = async (): Promise<void> => {
    if (!api?.stratusRead) return;
    loading = true;
    render();
    try {
      const [st, pr] = await Promise.all([
        readApi('status').catch(() => null),
        readApi('projects').catch(() => null),
      ]);
      statusData = st;
      projects = Array.isArray(pr?.projects) ? pr.projects : [];
      if (!selectedProject || !projects.some(p => p.projectId === selectedProject)) {
        selectedProject = st?.defaultProjectId || projects[0]?.projectId || '';
      }
      if (selectedProject) await loadTabData(true);
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      onError?.(lastError);
    } finally {
      loading = false;
      render();
    }
  };

  /* ── Sidebar ── */
  const buildSidebar = (): HTMLElement => {
    const side = el('aside', 'st-sidebar');
    const disp = projectDisplay();

    // Project selector
    const projWrap = el('div', 'st-proj-wrap');
    const projBtn = el('button', 'st-proj-btn');
    projBtn.type = 'button';
    const pl = el('span', 'st-proj-l');
    pl.append(svgEl(ICONS.cloud, 16), el('span', 'st-proj-name', disp.name));
    projBtn.append(pl, el('span', 'st-muted', '⌄'));
    projBtn.addEventListener('click', e => { e.stopPropagation(); projMenuOpen = !projMenuOpen; render(); });
    projWrap.appendChild(projBtn);

    const pMenu = el('div', 'st-proj-menu');
    pMenu.hidden = !projMenuOpen;
    for (const p of projects) {
      const opt = el('button', `st-proj-opt${p.projectId === selectedProject ? ' active' : ''}`);
      opt.type = 'button';
      opt.append(el('span', '', p.name || p.projectId), el('span', 'st-proj-opt-id', p.projectId));
      opt.addEventListener('click', ev => {
        ev.stopPropagation();
        projMenuOpen = false;
        if (selectedProject !== p.projectId) {
          selectedProject = p.projectId;
          clearProjectCache();
          void loadTabData(true);
        } else {
          render();
        }
      });
      pMenu.appendChild(opt);
    }
    projWrap.appendChild(pMenu);
    side.appendChild(projWrap);

    // Quick jump
    const jWrap = el('div', 'st-jump');
    jWrap.appendChild(svgEl(ICONS.search, 13));
    const jIn = el('input');
    jIn.type = 'search';
    jIn.placeholder = 'Jump to resource...';
    jIn.value = jumpQuery;
    jIn.addEventListener('input', () => {
      jumpQuery = jIn.value;
      const q = jumpQuery.trim().toLowerCase();
      if (!q) return;
      const map: Array<[string[], StratusTab]> = [
        [['overview', 'cost', 'billing'], 'overview'],
        [['monitoring', 'metrics', 'cpu'], 'monitoring'],
        [['logs', 'audit'], 'logs'],
        [['compute', 'vm', 'gke', 'kubernetes'], 'compute'],
        [['serverless', 'cloud run', 'functions'], 'serverless'],
        [['network', 'vpc', 'artifact', 'build', 'scheduler'], 'network'],
        [['storage', 'bucket', 'gcs'], 'storage'],
        [['data', 'bigquery', 'sql', 'firestore', 'spanner', 'redis', 'pubsub'], 'data'],
        [['firebase', 'hosting', 'auth', 'rtdb'], 'firebase'],
        [['security', 'iam', 'secret', 'api'], 'security'],
      ];
      for (const [keys, tab] of map) {
        if (keys.some(k => k.includes(q))) {
          activeTab = tab;
          void loadTabData();
          return;
        }
      }
    });
    jWrap.append(jIn, el('span', 'st-kbd', '⌘K'));
    side.appendChild(jWrap);

    // Sections & nav items
    const scroll = el('div', 'st-side-scroll');
    const sections: Array<{ label: string; items: Array<{ id: StratusTab; title: string; icon: string }> }> = [
      { label: 'MONITOR', items: [
        { id: 'overview', title: 'Overview', icon: 'overview' },
        { id: 'monitoring', title: 'Monitoring', icon: 'monitoring' },
        { id: 'logs', title: 'Logs', icon: 'logs' },
      ] },
      { label: 'INFRASTRUCTURE', items: [
        { id: 'compute', title: 'Compute & GKE', icon: 'compute' },
        { id: 'serverless', title: 'Serverless', icon: 'serverless' },
        { id: 'network', title: 'Network & CI', icon: 'network' },
      ] },
      { label: 'DATA & MESSAGING', items: [
        { id: 'storage', title: 'Storage', icon: 'storage' },
        { id: 'data', title: 'Data & Pub/Sub', icon: 'data' },
        { id: 'firebase', title: 'Firebase', icon: 'firebase' },
      ] },
      { label: 'SECURITY', items: [
        { id: 'security', title: 'Security & IAM', icon: 'security' },
      ] },
    ];
    for (const sec of sections) {
      scroll.appendChild(el('div', 'st-side-sec', sec.label));
      for (const it of sec.items) {
        const b = el('button', `st-nav-item${activeTab === it.id ? ' active' : ''}`);
        b.type = 'button';
        b.appendChild(svgEl(ICONS[it.icon] || ICONS.cloud, 15, '0 0 24 24', 'st-nav-icon'));
        b.appendChild(el('span', 'st-nav-label', it.title));
        if (activeTab === it.id) b.appendChild(el('span', 'st-nav-dot'));
        b.addEventListener('click', () => {
          activeTab = it.id;
          void loadTabData();
        });
        scroll.appendChild(b);
      }
    }
    side.appendChild(scroll);

    // Bottom Agent & Connection footer
    const foot = el('div', 'st-side-footer');
    const agBtn = el('button', `st-foot-btn${agentOpen ? ' active' : ''}`);
    agBtn.type = 'button';
    const agL = el('span', 'st-foot-l');
    agL.append(svgEl(ICONS.sparkle, 14), el('span', '', 'Agent'));
    agBtn.append(agL, el('span', 'st-kbd', '⌘J'));
    agBtn.addEventListener('click', () => {
      agentOpen = !agentOpen;
      render();
      if (agentOpen) root.querySelector<HTMLInputElement>('.st-agent-input')?.focus();
    });
    foot.appendChild(agBtn);

    const connBtn = el('button', 'st-foot-btn');
    connBtn.type = 'button';
    const cL = el('span', 'st-foot-l');
    const cDot = el('span', `st-dot${demoMode ? ' warn' : statusData ? '' : ' off'}`);
    const cMeta = el('div', '');
    cMeta.style.display = 'flex';
    cMeta.style.flexDirection = 'column';
    cMeta.append(
      el('span', '', demoMode ? 'Demo Mode' : (statusData?.modeDisplay || 'gcloud CLI')),
      el('span', 'st-foot-sub', demoMode ? 'offline sample' : (statusData?.email || 'not connected')),
    );
    cL.append(cDot, cMeta);
    connBtn.append(cL, el('span', 'st-muted', '≡'));
    connBtn.addEventListener('click', () => { connModalOpen = true; render(); });
    foot.appendChild(connBtn);

    side.appendChild(foot);
    return side;
  };

  /* ── Spline Cost SVG Chart ── */
  const buildCostSpline = (totalUsd: number, services: any[]): HTMLElement => {
    const box = el('div', 'st-chart-box');
    const head = el('div', 'st-chart-head');
    head.appendChild(el('span', 'st-sub', 'Daily cost'));
    const leg = el('div', 'st-legend');
    for (const [lbl, col] of [['Run', '#7b8cff'], ['Storage', '#34d399'], ['Compute', '#fb923c'], ['SQL', '#38bdf8']] as const) {
      const it = el('span', 'st-legend-item');
      const dot = el('i', '');
      dot.style.cssText = `width:6px;height:6px;border-radius:50%;background:${col};display:inline-block`;
      it.append(dot, el('span', '', lbl));
      leg.appendChild(it);
    }
    const rf = el('button', 'st-btn sm', loading ? '…' : '↻');
    rf.type = 'button';
    rf.addEventListener('click', () => void loadTabData(true));
    leg.appendChild(rf);
    head.appendChild(leg);
    box.appendChild(head);

    const w = 520;
    const h = 155;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('class', 'st-svg');

    const dailyBase = Math.max(0.02, totalUsd / 30);
    const runShare = (services.find(s => s.name === 'Cloud Run')?.sharePercent ?? 80) / 100;
    const storShare = Math.max(0.05, 1 - runShare);
    const yMax = Math.max(0.2, Math.ceil(dailyBase * 1.4 * 20) / 20);

    for (let i = 0; i <= 4; i++) {
      const y = 14 + ((h - 34) * i) / 4;
      const val = yMax * (1 - i / 4);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', '42'); line.setAttribute('x2', String(w - 8));
      line.setAttribute('y1', String(y)); line.setAttribute('y2', String(y));
      line.setAttribute('stroke', 'rgba(255,255,255,0.06)');
      svg.appendChild(line);
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('x', '36'); t.setAttribute('y', String(y + 3));
      t.setAttribute('text-anchor', 'end'); t.setAttribute('fill', '#5c6170');
      t.setAttribute('font-size', '9.5'); t.setAttribute('font-family', 'SF Mono, Menlo, monospace');
      t.textContent = `$${val.toFixed(2)}`;
      svg.appendChild(t);
    }

    const mkWave = (scale: number, color: string, fillOpacity: string): void => {
      const pts: Array<[number, number]> = [];
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const x = 44 + ((w - 54) * i) / steps;
        const v = dailyBase * scale * (0.72 + 0.35 * Math.sin(i * 0.48));
        const y = 14 + (h - 34) * (1 - Math.min(1, v / yMax));
        pts.push([x, y]);
      }
      const d = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      const area = `${d} L${pts[pts.length - 1][0].toFixed(1)},${h - 20} L${pts[0][0].toFixed(1)},${h - 20} Z`;
      const fill = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      fill.setAttribute('d', area); fill.setAttribute('fill', color); fill.setAttribute('fill-opacity', fillOpacity);
      const stroke = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      stroke.setAttribute('d', d); stroke.setAttribute('fill', 'none'); stroke.setAttribute('stroke', color); stroke.setAttribute('stroke-width', '1.6');
      svg.append(fill, stroke);
    };

    mkWave(runShare, '#7b8cff', '0.16');
    mkWave(storShare * 0.35, '#34d399', '0.10');

    box.appendChild(svg);
    return box;
  };

  /* ── Page Renderers ── */

  const renderOverview = (main: HTMLElement): void => {
    const ov = overviewData || {};
    const services: any[] = Array.isArray(ov.services) ? ov.services : [];
    const topRes: any[] = Array.isArray(ov.topResources) ? ov.topResources : [];
    const total = Number(ov.totalSpendUsd || 0);

    if (lastError && !overviewData) {
      main.appendChild(el('div', 'st-empty-sub', lastError));
    }

    const hero = el('div', 'st-hero');
    const left = el('div', 'st-spend-col');
    left.appendChild(el('div', 'st-spend-val', fmtUsd(total)));
    left.appendChild(el('div', 'st-sub', ov.periodSubtitle || `${selectedProject || 'No project'} · API estimate`));

    const svcList = el('div', 'st-svc-list');
    const tabForService: Record<string, StratusTab> = {
      'Cloud Run': 'serverless',
      'Cloud Storage': 'storage',
      'Compute Engine': 'compute',
      'Cloud SQL': 'data',
      BigQuery: 'data',
    };
    for (const s of services) {
      const btn = el('button', 'st-svc-row');
      btn.type = 'button';
      const l = el('div', 'st-svc-left');
      const t = el('div', 'st-svc-title');
      const dot = el('i', '');
      dot.style.cssText = `width:7px;height:7px;border-radius:50%;background:${SVC_COLORS[s.name] || '#7b8cff'};display:inline-block`;
      t.append(dot, el('span', '', s.name), el('span', 'st-sub', `${s.count ?? 0}`));
      l.append(t, el('span', 'st-svc-sub', `${Math.round(Number(s.sharePercent || 0))}% of cost`));
      btn.append(l, el('span', 'st-svc-cost', fmtUsd(s.costUsd)));
      btn.addEventListener('click', () => {
        activeTab = tabForService[s.name] || 'overview';
        void loadTabData();
      });
      svcList.appendChild(btn);
    }
    left.appendChild(svcList);
    hero.append(left, buildCostSpline(total, services));
    main.appendChild(hero);

    // Totals
    main.appendChild(el('div', 'st-sub', 'Totals'));
    const totals = el('div', 'st-totals-grid');
    const getCount = (name: string) => Number(services.find(s => s.name === name)?.count || 0);
    const mkTot = (k: string, v: string, sub: string) => {
      const c = el('div', 'st-kpi');
      c.append(el('span', 'st-kpi-k', k), el('span', 'st-kpi-v', v), el('span', 'st-kpi-sub', sub));
      return c;
    };
    totals.append(
      mkTot('Active VMs', `${getCount('Compute Engine')}`, 'Compute Engine'),
      mkTot('Cloud Run', String(getCount('Cloud Run')), 'services'),
      mkTot('Buckets', String(getCount('Cloud Storage')), 'Cloud Storage'),
      mkTot('SQL & BQ', String(getCount('Cloud SQL') + getCount('BigQuery')), 'data stores'),
      mkTot('Est. Monthly', fmtUsd(total), ov.isEstimate ? 'run-rate' : 'exact'),
    );
    main.appendChild(totals);

    // Stacked Cost Bars
    const bars = el('div', 'st-bars-2');
    const computeUsd = Number(services.find(s => s.name === 'Cloud Run')?.costUsd || 0) + Number(services.find(s => s.name === 'Compute Engine')?.costUsd || 0);
    const dataUsd = Number(services.find(s => s.name === 'Cloud SQL')?.costUsd || 0) + Number(services.find(s => s.name === 'BigQuery')?.costUsd || 0) + Number(services.find(s => s.name === 'Cloud Storage')?.costUsd || 0);
    const catCard = el('div', 'st-bar-card');
    catCard.appendChild(el('span', 'st-row-title', 'Cost by category'));
    const catTrack = el('div', 'st-bar-track');
    for (const [usd, col] of [[computeUsd, '#fb923c'], [dataUsd, '#7b8cff']] as const) {
      const seg = el('div', '');
      seg.style.cssText = `background:${col};flex:${Math.max(0.01, usd)}`;
      catTrack.appendChild(seg);
    }
    catCard.append(catTrack, el('div', 'st-sub', `Compute ${fmtUsd(computeUsd)} · Data & Storage ${fmtUsd(dataUsd)}`));

    const svcCard = el('div', 'st-bar-card');
    svcCard.appendChild(el('span', 'st-row-title', 'Cost by service'));
    const svcTrack = el('div', 'st-bar-track');
    for (const s of services) {
      const seg = el('div', '');
      seg.style.cssText = `background:${SVC_COLORS[s.name] || '#7b8cff'};flex:${Math.max(0.01, Number(s.costUsd || 0))}`;
      svcTrack.appendChild(seg);
    }
    svcCard.append(svcTrack, el('div', 'st-sub', services.map(s => `${s.name} ${fmtUsd(s.costUsd)}`).join(' · ') || '—'));
    bars.append(catCard, svcCard);
    main.appendChild(bars);

    // Top resources
    main.appendChild(el('div', 'st-row-title', 'Top resources'));
    const rList = el('div', 'st-list');
    if (topRes.length === 0) {
      rList.appendChild(el('div', 'st-empty-sub', loading ? 'Loading project summary…' : 'No billed resources found in this project.'));
    } else {
      for (const r of topRes) {
        const row = el('div', 'st-row clickable');
        const m = el('div', 'st-row-main');
        m.appendChild(el('div', 'st-row-title', r.name));
        const sub = el('div', 'st-row-sub');
        sub.append(el('span', 'st-tag', r.category || 'GCP'), document.createTextNode(` ${r.meta || ''}`));
        m.appendChild(sub);
        row.append(m, el('span', 'st-svc-cost', fmtUsd(r.costUsd)));
        row.addEventListener('click', () => {
          activeTab = tabForService[r.category] || 'serverless';
          void loadTabData();
        });
        rList.appendChild(row);
      }
    }
    main.appendChild(rList);
  };

  const renderMonitoring = (main: HTMLElement): void => {
    const head = el('div', 'st-head');
    const tw = el('div', 'st-head-titles');
    tw.append(el('h2', 'st-h1', 'Cloud Monitoring'), el('div', 'st-sub', `${monitorMetric} · ${selectedProject}`));
    const act = el('div', 'st-actions');
    for (const w of ['1h', '6h', '24h'] as const) {
      const b = el('button', `st-btn sm${monitorWindow === w ? ' active' : ''}`, w);
      b.type = 'button';
      b.addEventListener('click', () => { monitorWindow = w; render(); });
      act.appendChild(b);
    }
    const rf = el('button', 'st-btn', loading ? 'Loading…' : '↻ Refresh');
    rf.type = 'button';
    rf.addEventListener('click', () => void loadTabData(true));
    act.appendChild(rf);
    head.append(tw, act);
    main.appendChild(head);

    const tabs = el('div', 'st-actions');
    for (const [id, lbl] of [
      ['computeCPU', 'Compute CPU'],
      ['cloudRunRequests', 'Cloud Run Requests'],
      ['sqlCPU', 'Cloud SQL CPU'],
      ['sqlMemory', 'Cloud SQL Memory'],
    ] as const) {
      const b = el('button', `st-btn${monitorMetric === id ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.addEventListener('click', () => { monitorMetric = id; void loadTabData(true); });
      tabs.appendChild(b);
    }
    main.appendChild(tabs);

    const series: any[] = Array.isArray(monitorData?.series) ? monitorData.series : Array.isArray(monitorData?.points) ? monitorData.points : [];
    const kpis = el('div', 'st-kpi-strip');
    const mk = (k: string, v: string) => { const c = el('div', 'st-kpi'); c.append(el('span', 'st-kpi-k', k), el('span', 'st-kpi-v', v)); return c; };
    kpis.append(
      mk('Peak', monitorData?.peak != null ? String(monitorData.peak) : '0.0 %'),
      mk('Average', monitorData?.average != null ? String(monitorData.average) : '0.0 %'),
      mk('Active Series', String(monitorData?.activeSeries ?? series.length)),
      mk('Window', monitorWindow === '24h' ? '24 hours' : monitorWindow),
    );
    main.appendChild(kpis);

    if (series.length === 0) {
      const empty = el('div', 'st-empty');
      empty.append(el('div', 'st-empty-title', 'No metric points'), el('div', 'st-empty-sub', lastError || 'No time-series data recorded in the selected window.'));
      main.appendChild(empty);
    } else {
      main.appendChild(el('pre', 'st-pre', JSON.stringify(monitorData, null, 2)));
    }
  };

  const renderLogs = (main: HTMLElement): void => {
    const entries: any[] = Array.isArray(logsData?.entries) ? logsData.entries : [];
    const head = el('div', 'st-head');
    const tw = el('div', 'st-head-titles');
    tw.append(el('h2', 'st-h1', 'Cloud Logging'), el('div', 'st-sub', `${entries.length} entries · ${selectedProject}`));
    const act = el('div', 'st-actions');
    for (const [id, lbl] of [['ALL', 'All'], ['ERROR', 'Error+'], ['WARNING', 'Warning'], ['INFO', 'Info'], ['DEBUG', 'Debug']] as const) {
      const b = el('button', `st-btn sm${logsSeverity === id ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.addEventListener('click', () => { logsSeverity = id; void loadTabData(true); });
      act.appendChild(b);
    }
    const sBox = el('div', 'st-search');
    sBox.appendChild(svgEl(ICONS.search, 13));
    const sIn = el('input');
    sIn.placeholder = 'Filter message or resource...';
    sIn.value = logsQuery;
    sIn.addEventListener('input', () => { logsQuery = sIn.value; render(); });
    sBox.appendChild(sIn);
    const qBtn = el('button', 'st-btn', loading ? 'Querying…' : '↻ Query');
    qBtn.type = 'button';
    qBtn.addEventListener('click', () => void loadTabData(true));
    act.append(sBox, qBtn);
    head.append(tw, act);
    main.appendChild(head);

    if (lastError) main.appendChild(el('div', 'st-banner', lastError));

    const q = logsQuery.trim().toLowerCase();
    const visible = entries.filter(e => !q || `${e.message || ''} ${e.resourceType || ''} ${e.logName || ''}`.toLowerCase().includes(q));
    if (visible.length === 0) {
      const empty = el('div', 'st-empty');
      empty.append(el('div', 'st-empty-title', 'No log entries'), el('div', 'st-empty-sub', 'Adjust severity or search filter, then press Query.'));
      main.appendChild(empty);
      return;
    }

    const list = el('div', 'st-list');
    for (const e of visible) {
      const row = el('div', 'st-log-line');
      const sev = String(e.severity || 'INFO').toUpperCase();
      const shortSev = sev.startsWith('ERR') || sev === 'CRITICAL' ? 'ERR' : sev.startsWith('WARN') ? 'WRN' : sev.startsWith('NOTICE') ? 'NTC' : 'INF';
      const sevClass = shortSev === 'ERR' ? 'err' : shortSev === 'WRN' ? 'warn' : 'info';
      row.append(
        el('span', 'st-muted', fmtShortTime(e.timestamp)),
        el('span', `st-tag ${sevClass}`, shortSev),
        el('span', 'st-muted', String(e.resourceType || 'project')),
        el('span', 'st-log-msg', String(e.message || e.textPayload || '(empty payload)')),
      );
      list.appendChild(row);
    }
    main.appendChild(list);
  };

  const renderCompute = (main: HTMLElement): void => {
    const vms: any[] = Array.isArray(vmsData?.instances || vmsData?.vms) ? (vmsData.instances || vmsData.vms) : [];
    const clusters: any[] = Array.isArray(gkeData?.clusters) ? gkeData.clusters : [];
    const head = el('div', 'st-head');
    const tw = el('div', 'st-head-titles');
    tw.append(el('h2', 'st-h1', 'Compute & GKE'), el('div', 'st-sub', `${computeSub === 'vms' ? `${vms.length} virtual machines` : `${clusters.length} GKE clusters`} · ${selectedProject}`));
    const act = el('div', 'st-actions');
    const vmTab = el('button', `st-btn${computeSub === 'vms' ? ' active' : ''}`, 'Compute Engine');
    vmTab.type = 'button';
    vmTab.addEventListener('click', () => { computeSub = 'vms'; void loadTabData(); });
    const gkeTab = el('button', `st-btn${computeSub === 'gke' ? ' active' : ''}`, 'GKE Clusters');
    gkeTab.type = 'button';
    gkeTab.addEventListener('click', () => { computeSub = 'gke'; void loadTabData(); });
    act.append(vmTab, gkeTab);
    if (computeSub === 'vms') {
      for (const f of ['all', 'running', 'stopped'] as const) {
        const fb = el('button', `st-btn sm${computeFilter === f ? ' active' : ''}`, f[0].toUpperCase() + f.slice(1));
        fb.type = 'button';
        fb.addEventListener('click', () => { computeFilter = f; render(); });
        act.appendChild(fb);
      }
    }
    const sBox = el('div', 'st-search');
    sBox.appendChild(svgEl(ICONS.search, 13));
    const sIn = el('input');
    sIn.placeholder = 'Filter VMs, zones, IPs...';
    sIn.value = computeSearch;
    sIn.addEventListener('input', () => { computeSearch = sIn.value; render(); });
    sBox.appendChild(sIn);
    const rf = el('button', 'st-btn', loading ? 'Loading…' : '↻ Refresh');
    rf.type = 'button';
    rf.addEventListener('click', () => void loadTabData(true));
    act.append(sBox, rf);
    head.append(tw, act);
    main.appendChild(head);

    if (lastError) {
      const empty = el('div', 'st-empty');
      empty.append(el('div', 'st-empty-title', computeSub === 'vms' ? 'Compute Engine unavailable' : 'GKE unavailable'), el('div', 'st-empty-sub', lastError));
      const retry = el('button', 'st-btn', '↻ Retry');
      retry.type = 'button';
      retry.addEventListener('click', () => void loadTabData(true));
      empty.appendChild(retry);
      main.appendChild(empty);
      return;
    }

    if (computeSub === 'gke') {
      if (clusters.length === 0) {
        const empty = el('div', 'st-empty');
        empty.append(el('div', 'st-empty-title', 'No GKE clusters'), el('div', 'st-empty-sub', 'No Kubernetes clusters found in this project.'));
        main.appendChild(empty);
      } else {
        main.appendChild(el('pre', 'st-pre', JSON.stringify(clusters, null, 2)));
      }
      return;
    }

    const q = computeSearch.trim().toLowerCase();
    const filtered = vms.filter(v => {
      const st = String(v.status || '').toLowerCase();
      if (computeFilter === 'running' && !st.includes('running')) return false;
      if (computeFilter === 'stopped' && st.includes('running')) return false;
      if (q && !`${v.name || ''} ${v.zone || ''} ${v.externalIp || ''} ${v.internalIp || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (filtered.length === 0) {
      const empty = el('div', 'st-empty');
      empty.append(el('div', 'st-empty-title', 'No Compute Engine VMs'), el('div', 'st-empty-sub', 'No VM instances match the current filter.'));
      main.appendChild(empty);
      return;
    }

    const list = el('div', 'st-list');
    for (const v of filtered) {
      const row = el('div', 'st-row');
      const m = el('div', 'st-row-main');
      const up = String(v.status || '').toUpperCase() === 'RUNNING';
      m.append(
        el('div', 'st-row-title', `${v.name} · ${v.zone || ''} · ${v.status || ''}`),
        el('div', 'st-row-sub', `${v.machineType || ''} · ${v.internalIp || ''} ${v.externalIp ? `· ext ${v.externalIp}` : ''}`),
      );
      const btns = el('div', 'st-actions');
      const actBtn = el('button', `st-btn sm ${up ? 'danger' : 'green'}`, up ? 'Stop' : 'Start');
      actBtn.type = 'button';
      actBtn.addEventListener('click', async () => {
        try {
          await writeApi('vmAction', { name: v.name, zone: v.zone, op: up ? 'stop' : 'start' });
          await loadTabData(true);
        } catch (err) {
          onError?.(err instanceof Error ? err.message : String(err));
        }
      });
      btns.appendChild(actBtn);
      row.append(m, btns);
      list.appendChild(row);
    }
    main.appendChild(list);
  };

  const renderServerless = (main: HTMLElement): void => {
    const svcs: any[] = Array.isArray(cloudRunData?.services) ? cloudRunData.services : [];
    const fns: any[] = Array.isArray(functionsData?.functions) ? functionsData.functions : [];
    const head = el('div', 'st-head');
    const tw = el('div', 'st-head-titles');
    tw.append(el('h2', 'st-h1', 'Serverless'), el('div', 'st-sub', `${serverlessSub === 'run' ? `${svcs.length} Cloud Run services` : `${fns.length} Cloud Functions`} · ${selectedProject}`));
    const act = el('div', 'st-actions');
    const rTab = el('button', `st-btn${serverlessSub === 'run' ? ' active' : ''}`, 'Cloud Run');
    rTab.type = 'button';
    rTab.addEventListener('click', () => { serverlessSub = 'run'; void loadTabData(); });
    const fTab = el('button', `st-btn${serverlessSub === 'functions' ? ' active' : ''}`, 'Cloud Functions');
    fTab.type = 'button';
    fTab.addEventListener('click', () => { serverlessSub = 'functions'; void loadTabData(); });
    const sBox = el('div', 'st-search');
    sBox.appendChild(svgEl(ICONS.search, 13));
    const sIn = el('input');
    sIn.placeholder = 'Filter services or regions...';
    sIn.value = serverlessFilter;
    sIn.addEventListener('input', () => { serverlessFilter = sIn.value; render(); });
    sBox.appendChild(sIn);
    const rf = el('button', 'st-btn', loading ? 'Loading…' : '↻ Refresh');
    rf.type = 'button';
    rf.addEventListener('click', () => void loadTabData(true));
    act.append(rTab, fTab, sBox, rf);
    head.append(tw, act);
    main.appendChild(head);

    if (lastError) main.appendChild(el('div', 'st-banner', lastError));

    const q = serverlessFilter.trim().toLowerCase();
    const listItems = (serverlessSub === 'run' ? svcs : fns).filter(x => !q || `${x.name || ''} ${x.region || ''}`.toLowerCase().includes(q));
    if (listItems.length === 0) {
      const empty = el('div', 'st-empty');
      empty.append(el('div', 'st-empty-title', serverlessSub === 'run' ? 'No Cloud Run services' : 'No Cloud Functions'));
      main.appendChild(empty);
      return;
    }
    const list = el('div', 'st-list');
    for (const s of listItems) {
      const row = el('div', 'st-row');
      const m = el('div', 'st-row-main');
      const t = el('div', 'st-row-title');
      const dot = el('span', `st-dot${s.ready === false ? ' off' : ''}`);
      t.append(dot, el('span', '', s.name), el('span', 'st-tag', s.region || 'us-central1'));
      if (s.cpu || s.memory) t.appendChild(el('span', 'st-tag', `${s.cpu || '1'} · ${s.memory || ''}`));
      m.append(t, el('div', 'st-row-sub', `${s.uri || ''} ${s.latestReadyRevision ? `· rev ${s.latestReadyRevision}` : ''}`));
      row.append(m, el('span', 'st-tag accent', s.ready ? 'Ready' : 'Deploying / Idle'));
      list.appendChild(row);
    }
    main.appendChild(list);
  };

  const renderNetwork = (main: HTMLElement): void => {
    const head = el('div', 'st-head');
    const tw = el('div', 'st-head-titles');
    tw.append(el('h2', 'st-h1', 'Network & CI'), el('div', 'st-sub', `${selectedProject} · VPC, Artifact Registry, Cloud Build & Scheduler`));
    const act = el('div', 'st-actions');
    for (const [id, lbl] of [['vpc', 'VPC & Firewalls'], ['artifacts', 'Artifact Registry'], ['ci', 'Build & Scheduler']] as const) {
      const b = el('button', `st-btn${networkSub === id ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.addEventListener('click', () => { networkSub = id; void loadTabData(); });
      act.appendChild(b);
    }
    const rf = el('button', 'st-btn', loading ? 'Loading…' : '↻ Refresh');
    rf.type = 'button';
    rf.addEventListener('click', () => void loadTabData(true));
    act.appendChild(rf);
    head.append(tw, act);
    main.appendChild(head);

    if (lastError) {
      const empty = el('div', 'st-empty');
      empty.append(el('div', 'st-empty-title', 'Networking unavailable'), el('div', 'st-empty-sub', lastError));
      const retry = el('button', 'st-btn', '↻ Retry');
      retry.type = 'button';
      retry.addEventListener('click', () => void loadTabData(true));
      empty.appendChild(retry);
      main.appendChild(empty);
      return;
    }

    const payload = networkSub === 'vpc' ? networkData : networkSub === 'artifacts' ? artifactsData : { builds: buildsData, scheduler: schedulerData };
    main.appendChild(el('pre', 'st-pre', JSON.stringify(payload || {}, null, 2)));
  };

  const renderStorage = (main: HTMLElement): void => {
    const buckets: any[] = Array.isArray(bucketsData?.buckets) ? bucketsData.buckets : [];
    const objs: any[] = Array.isArray(objectsData?.objects) ? objectsData.objects : Array.isArray(objectsData?.items) ? objectsData.items : [];
    const prefixes: string[] = Array.isArray(objectsData?.prefixes) ? objectsData.prefixes : [];

    const head = el('div', 'st-head');
    const tw = el('div', 'st-head-titles');
    tw.append(el('h2', 'st-h1', 'Cloud Storage'), el('div', 'st-sub', `${buckets.length} buckets · ${selectedProject}`));
    const act = el('div', 'st-actions');
    const sBox = el('div', 'st-search');
    sBox.appendChild(svgEl(ICONS.search, 13));
    const sIn = el('input');
    sIn.placeholder = 'Filter objects...';
    sIn.value = objectFilter;
    sIn.addEventListener('input', () => { objectFilter = sIn.value; render(); });
    sBox.appendChild(sIn);
    const rf = el('button', 'st-btn', loading ? 'Loading…' : '↻ Refresh');
    rf.type = 'button';
    rf.addEventListener('click', () => void loadTabData(true));
    act.append(sBox, rf);
    head.append(tw, act);
    main.appendChild(head);

    const split = el('div', 'st-split');
    const left = el('div', 'st-list');
    left.appendChild(el('div', 'st-side-sec', 'BUCKETS'));
    for (const b of buckets) {
      const row = el('div', `st-row clickable`);
      const m = el('div', 'st-row-main');
      m.append(el('div', 'st-row-title', b.name), el('div', 'st-row-sub', `${b.location || ''} ${b.storageClass || ''}`));
      if (selectedBucket === b.name) row.style.background = 'rgba(123,140,255,.13)';
      row.appendChild(m);
      row.addEventListener('click', async () => {
        selectedBucket = b.name;
        bucketPrefix = '';
        objectPreview = null;
        try {
          objectsData = await readApi('objects', { bucket: b.name });
        } catch (err) {
          onError?.(err instanceof Error ? err.message : String(err));
        }
        render();
      });
      left.appendChild(row);
    }

    const right = el('div', 'st-list');
    if (!selectedBucket) {
      const empty = el('div', 'st-empty');
      empty.append(el('div', 'st-empty-title', 'Select a bucket'), el('div', 'st-empty-sub', 'Choose a Cloud Storage bucket on the left to browse folders and objects.'));
      right.appendChild(empty);
    } else if (objectPreview) {
      const pBar = el('div', 'st-head');
      pBar.appendChild(el('span', 'st-row-title', `${selectedBucket}/${objectPreview.path}`));
      const bk = el('button', 'st-btn sm', '← Back to objects');
      bk.type = 'button';
      bk.addEventListener('click', () => { objectPreview = null; render(); });
      pBar.appendChild(bk);
      right.append(pBar, el('pre', 'st-pre', objectPreview.text));
    } else {
      const navBar = el('div', 'st-head');
      navBar.appendChild(el('span', 'st-row-title', `${selectedBucket}/${bucketPrefix}`));
      if (bucketPrefix) {
        const up = el('button', 'st-btn sm', '← Up');
        up.type = 'button';
        up.addEventListener('click', async () => {
          const segs = bucketPrefix.replace(/\/+$/, '').split('/').filter(Boolean);
          segs.pop();
          bucketPrefix = segs.length ? `${segs.join('/')}/` : '';
          objectsData = await readApi('objects', { bucket: selectedBucket, prefix: bucketPrefix }).catch(() => objectsData);
          render();
        });
        navBar.appendChild(up);
      }
      right.appendChild(navBar);

      const q = objectFilter.trim().toLowerCase();
      for (const pf of prefixes.filter(p => !q || p.toLowerCase().includes(q))) {
        const row = el('div', 'st-row clickable');
        row.append(el('span', 'st-row-title', `▸ ${pf}`), el('span', 'st-tag', 'folder'));
        row.addEventListener('click', async () => {
          bucketPrefix = pf;
          objectsData = await readApi('objects', { bucket: selectedBucket, prefix: bucketPrefix }).catch(() => objectsData);
          render();
        });
        right.appendChild(row);
      }
      for (const o of objs.filter(x => !q || String(x.name || '').toLowerCase().includes(q))) {
        const row = el('div', 'st-row clickable');
        row.append(el('span', 'st-row-title', o.name), el('span', 'st-row-sub', `${o.size ?? ''} B`));
        row.addEventListener('click', async () => {
          try {
            const res = await readApi('readObject', { bucket: selectedBucket, object: o.name });
            objectPreview = { path: o.name, text: typeof res === 'string' ? res : res?.content || res?.text || JSON.stringify(res, null, 2) };
            render();
          } catch (err) {
            onError?.(err instanceof Error ? err.message : String(err));
          }
        });
        right.appendChild(row);
      }
      if (prefixes.length + objs.length === 0) {
        right.appendChild(el('div', 'st-empty-sub', 'Bucket/prefix is empty.'));
      }
    }

    split.append(left, right);
    main.appendChild(split);
  };

  const renderData = (main: HTMLElement): void => {
    const head = el('div', 'st-head');
    const tw = el('div', 'st-head-titles');
    tw.append(el('h2', 'st-h1', 'Data & Messaging'), el('div', 'st-sub', `${selectedProject} · BigQuery, SQL, Firestore, Spanner, Memorystore & Pub/Sub`));
    const act = el('div', 'st-actions');
    for (const [id, lbl] of [
      ['bq', 'BigQuery'],
      ['sql', 'Cloud SQL'],
      ['firestore', 'Firestore'],
      ['spanner', 'Spanner'],
      ['redis', 'Memorystore'],
      ['pubsub', 'Pub/Sub'],
    ] as const) {
      const b = el('button', `st-btn${dataSub === id ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.addEventListener('click', () => { dataSub = id; void loadTabData(); });
      act.appendChild(b);
    }
    const rf = el('button', 'st-btn', loading ? 'Loading…' : '↻ Refresh');
    rf.type = 'button';
    rf.addEventListener('click', () => void loadTabData(true));
    act.appendChild(rf);
    head.append(tw, act);
    main.appendChild(head);

    if (lastError) main.appendChild(el('div', 'st-banner', lastError));

    if (dataSub === 'bq') {
      const split = el('div', 'st-split');
      const left = el('div', 'st-list');
      left.appendChild(el('div', 'st-side-sec', 'DATASETS'));
      const datasets: any[] = Array.isArray(bqDatasets?.datasets) ? bqDatasets.datasets : [];
      for (const ds of datasets) {
        const id = ds.datasetId || ds.id;
        const row = el('div', 'st-row clickable');
        row.append(el('span', 'st-row-title', id), el('span', 'st-tag', ds.location || 'US'));
        if (selectedDataset === id) row.style.background = 'rgba(123,140,255,.13)';
        row.addEventListener('click', async () => {
          selectedDataset = id;
          bqTables = await readApi('bqTables', { datasetId: id }).catch(() => null);
          render();
        });
        left.appendChild(row);
      }
      if (datasets.length === 0) left.appendChild(el('div', 'st-empty-sub', 'No datasets'));
      if (bqTables && selectedDataset) {
        left.appendChild(el('div', 'st-side-sec', `TABLES · ${selectedDataset}`));
        const tbls: any[] = Array.isArray(bqTables?.tables) ? bqTables.tables : [];
        for (const t of tbls) left.appendChild(el('div', 'st-row-sub', `• ${t.tableId || t.id || t.name}`));
      }

      const right = el('div', 'st-list');
      const ed = el('textarea', 'st-sql-editor');
      ed.value = bqSql;
      ed.addEventListener('input', () => { bqSql = ed.value; });
      const runRow = el('div', 'st-actions');
      const runBtn = el('button', 'st-btn green', '▶ Run Query');
      runBtn.type = 'button';
      runBtn.addEventListener('click', async () => {
        try {
          bqResult = await readApi('bqQuery', { sql: bqSql });
          render();
        } catch (err) {
          onError?.(err instanceof Error ? err.message : String(err));
        }
      });
      runRow.appendChild(runBtn);
      right.append(ed, runRow);
      if (bqResult) right.appendChild(el('pre', 'st-pre', JSON.stringify(bqResult, null, 2)));
      else {
        const empty = el('div', 'st-empty');
        empty.append(el('div', 'st-empty-title', 'BigQuery SQL Workspace'), el('div', 'st-empty-sub', 'Select a table on the left or write Standard SQL above and press Run Query.'));
        right.appendChild(empty);
      }
      split.append(left, right);
      main.appendChild(split);
      return;
    }

    const payload = dataSub === 'sql' ? sqlData : dataSub === 'firestore' ? firestoreData : dataSub === 'spanner' ? spannerData : dataSub === 'redis' ? redisData : pubsubData;
    main.appendChild(el('pre', 'st-pre', JSON.stringify(payload || {}, null, 2)));
  };

  const renderFirebase = (main: HTMLElement): void => {
    const head = el('div', 'st-head');
    const tw = el('div', 'st-head-titles');
    tw.append(el('h2', 'st-h1', 'Firebase'), el('div', 'st-sub', `${selectedProject} · Apps, Auth, Hosting, Rules, Remote Config & RTDB`));
    const act = el('div', 'st-actions');
    for (const [id, lbl] of [
      ['project', 'Project & Apps'],
      ['auth', 'Authentication'],
      ['hosting', 'Hosting'],
      ['rules', 'Security Rules'],
      ['remote-config', 'Remote Config'],
      ['rtdb', 'Realtime DB'],
    ] as const) {
      const b = el('button', `st-btn${firebaseSub === id ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.addEventListener('click', () => { firebaseSub = id; void loadTabData(true); });
      act.appendChild(b);
    }
    const rf = el('button', 'st-btn', loading ? 'Loading…' : '↻ Refresh');
    rf.type = 'button';
    rf.addEventListener('click', () => void loadTabData(true));
    act.appendChild(rf);
    head.append(tw, act);
    main.appendChild(head);

    if (lastError) main.appendChild(el('div', 'st-banner', lastError));
    main.appendChild(el('pre', 'st-pre', JSON.stringify(firebaseData || {}, null, 2)));
  };

  const renderSecurity = (main: HTMLElement): void => {
    const head = el('div', 'st-head');
    const tw = el('div', 'st-head-titles');
    tw.append(el('h2', 'st-h1', 'Security & IAM'), el('div', 'st-sub', `${selectedProject} · IAM Policy, Service Usage & Secret Manager`));
    const act = el('div', 'st-actions');
    for (const [id, lbl] of [['iam', 'IAM Principals'], ['apis', 'Enabled APIs'], ['secrets', 'Secret Manager']] as const) {
      const b = el('button', `st-btn${securitySub === id ? ' active' : ''}`, lbl);
      b.type = 'button';
      b.addEventListener('click', () => { securitySub = id; void loadTabData(); });
      act.appendChild(b);
    }
    const sBox = el('div', 'st-search');
    sBox.appendChild(svgEl(ICONS.search, 13));
    const sIn = el('input');
    sIn.placeholder = 'Filter roles or principals...';
    sIn.value = securitySearch;
    sIn.addEventListener('input', () => { securitySearch = sIn.value; render(); });
    sBox.appendChild(sIn);
    const rf = el('button', 'st-btn', loading ? 'Loading…' : '↻ Refresh');
    rf.type = 'button';
    rf.addEventListener('click', () => void loadTabData(true));
    act.append(sBox, rf);
    head.append(tw, act);
    main.appendChild(head);

    if (lastError) main.appendChild(el('div', 'st-banner', lastError));

    const q = securitySearch.trim().toLowerCase();
    if (securitySub === 'iam') {
      const bindings: any[] = Array.isArray(iamData?.bindings) ? iamData.bindings : [];
      const list = el('div', 'st-list');
      for (const b of bindings.filter(x => !q || `${x.role || ''} ${(x.members || []).join(' ')}`.toLowerCase().includes(q))) {
        const row = el('div', 'st-row');
        const m = el('div', 'st-row-main');
        const members: string[] = Array.isArray(b.members) ? b.members : [];
        m.appendChild(el('div', 'st-row-title', `• ${b.role} (${members.length} principal${members.length === 1 ? '' : 's'})`));
        for (const mem of members) {
          m.appendChild(el('div', 'st-row-sub', mem));
        }
        row.appendChild(m);
        list.appendChild(row);
      }
      if (bindings.length === 0) list.appendChild(el('div', 'st-empty-sub', 'No IAM bindings returned.'));
      main.appendChild(list);
    } else if (securitySub === 'apis') {
      const apis: any[] = Array.isArray(apisData?.services) ? apisData.services : Array.isArray(apisData?.apis) ? apisData.apis : [];
      const list = el('div', 'st-list');
      for (const a of apis.filter(x => !q || `${x.name || ''} ${x.title || ''}`.toLowerCase().includes(q))) {
        const row = el('div', 'st-row');
        const m = el('div', 'st-row-main');
        m.append(el('div', 'st-row-title', a.title || a.name), el('div', 'st-row-sub', a.name));
        const b = el('button', 'st-btn sm', a.state === 'ENABLED' ? 'Disable' : 'Enable');
        b.type = 'button';
        b.addEventListener('click', async () => {
          try {
            await writeApi('toggleApi', { service: a.name, op: a.state === 'ENABLED' ? 'disable' : 'enable' });
            await loadTabData(true);
          } catch (err) {
            onError?.(err instanceof Error ? err.message : String(err));
          }
        });
        row.append(m, b);
        list.appendChild(row);
      }
      main.appendChild(list);
    } else {
      if (secretPreview) {
        const bar = el('div', 'st-head');
        bar.appendChild(el('span', 'st-row-title', secretPreview.name));
        const bk = el('button', 'st-btn sm', 'Hide');
        bk.type = 'button';
        bk.addEventListener('click', () => { secretPreview = null; render(); });
        bar.appendChild(bk);
        main.append(bar, el('pre', 'st-pre', secretPreview.value));
      }
      const secrets: any[] = Array.isArray(secretsData?.secrets) ? secretsData.secrets : [];
      const list = el('div', 'st-list');
      for (const s of secrets.filter(x => !q || String(x.name || '').toLowerCase().includes(q))) {
        const row = el('div', 'st-row');
        row.appendChild(el('span', 'st-row-title', s.name));
        const rev = el('button', 'st-btn sm', 'Reveal Latest');
        rev.type = 'button';
        rev.addEventListener('click', async () => {
          try {
            const res = await writeApi('secretReveal', { name: s.name });
            secretPreview = { name: s.name, value: typeof res === 'string' ? res : res?.payload || res?.value || JSON.stringify(res, null, 2) };
            render();
          } catch (err) {
            onError?.(err instanceof Error ? err.message : String(err));
          }
        });
        row.appendChild(rev);
        list.appendChild(row);
      }
      main.appendChild(list);
    }
  };

  /* ── Agent / Ask Fairy Drawer ── */
  const buildAgentDrawer = (): HTMLElement => {
    const drawer = el('aside', 'st-agent-drawer');
    const proj = projectDisplay();

    const sendQ = async (rawQ: string): Promise<void> => {
      const q = rawQ.trim();
      if (!q || agentBusy) return;
      agentMessages = [...agentMessages, { role: 'user', text: q }];
      agentDraft = '';
      agentBusy = true;
      render();
      const ctx = `Google Cloud project: ${proj.name} (${proj.id || 'none'}), tab=${activeTab}, mode=${demoMode ? 'Demo Mode' : (statusData?.modeDisplay || 'gcloud CLI')}`;
      try {
        if (!api?.btw) {
          onDraft?.(`${q}\n\n[Stratus Context: ${ctx}]`);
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

    const head = el('div', 'st-head');
    const title = el('div', 'st-actions');
    title.append(el('span', 'st-sub', 'AGENT'), el('span', 'st-tag accent', proj.id || 'GCP'));
    const closeB = el('button', 'st-btn sm', '✕');
    closeB.type = 'button';
    closeB.addEventListener('click', () => { agentOpen = false; render(); });
    head.append(title, closeB);
    drawer.appendChild(head);

    const msgs = el('div', 'st-agent-msgs');
    if (agentMessages.length === 0) {
      msgs.append(
        el('div', 'st-row-title', 'Ask Fairy'),
        el('div', 'st-sub', 'Runs locally via Baryon with Stratus MCP tools and active project context.'),
        el('div', 'st-side-sec', 'SUGGESTIONS'),
      );
      for (const s of [
        'Summarize my GCP spend & top resources',
        'Check recent ERROR logs in this project',
        'List Compute Engine VMs and highlight stopped ones',
        'Check Cloud Run service health & revisions',
      ]) {
        const b = el('button', 'st-svc-row');
        b.type = 'button';
        b.appendChild(el('span', 'st-sub', `✦  ${s}`));
        b.addEventListener('click', () => void sendQ(s));
        msgs.appendChild(b);
      }
    } else {
      for (const m of agentMessages) msgs.appendChild(el('div', `st-msg ${m.role}`, m.text));
      if (agentBusy) msgs.appendChild(el('div', 'st-msg assistant', 'Thinking…'));
    }
    drawer.appendChild(msgs);

    const form = el('form', 'st-actions');
    const inp = el('input', 'st-input st-agent-input');
    inp.placeholder = 'Ask Fairy about GCP...';
    inp.value = agentDraft;
    inp.disabled = agentBusy;
    inp.addEventListener('input', () => { agentDraft = inp.value; });
    const go = el('button', 'st-btn primary sm', '↑');
    go.type = 'submit';
    go.disabled = agentBusy;
    form.addEventListener('submit', e => { e.preventDefault(); void sendQ(agentDraft); });
    form.append(inp, go);
    drawer.appendChild(form);
    return drawer;
  };

  /* ── Google Cloud Connection Modal ── */
  const buildConnectionModal = (): HTMLElement => {
    const bd = el('div', 'st-modal-backdrop');
    bd.addEventListener('click', e => { if (e.target === bd) { connModalOpen = false; render(); } });
    const modal = el('div', 'st-modal');

    const head = el('div', 'st-head');
    const tw = el('div', 'st-head-titles');
    tw.append(el('h3', 'st-h1', 'Google Cloud Connection'), el('div', 'st-sub', 'Authenticate via local gcloud CLI or explore in Demo Mode.'));
    const xBtn = el('button', 'st-btn sm', '✕');
    xBtn.type = 'button';
    xBtn.addEventListener('click', () => { connModalOpen = false; render(); });
    head.append(tw, xBtn);
    modal.appendChild(head);

    const modes = el('div', 'st-actions');
    const gBtn = el('button', `st-btn${!demoMode ? ' active' : ''}`, 'gcloud CLI');
    gBtn.type = 'button';
    gBtn.addEventListener('click', () => { demoMode = false; clearProjectCache(); connModalOpen = false; void bootstrap(); });
    const dBtn = el('button', `st-btn${demoMode ? ' active' : ''}`, 'Demo Mode');
    dBtn.type = 'button';
    dBtn.addEventListener('click', () => { demoMode = true; clearProjectCache(); connModalOpen = false; void bootstrap(); });
    modes.append(gBtn, dBtn);
    modal.appendChild(modes);

    const info = el('div', 'st-chart-box');
    info.append(
      el('div', 'st-sub', 'Auto-detects your local Google Cloud SDK session (gcloud auth print-access-token and Application Default Credentials).'),
      el('div', 'st-row-sub', `CLI Binary: ${statusData?.gcloudPath || '/opt/homebrew/bin/gcloud'}`),
    );
    modal.appendChild(info);

    const bqLabel = el('div', 'st-side-sec', 'BIGQUERY BILLING EXPORT TABLE (OPTIONAL)');
    const bqIn = el('input', 'st-input');
    bqIn.placeholder = 'my-billing-project.billing_export.gcp_billing_export_v1_XXXXXX';
    bqIn.value = billingTableDraft;
    bqIn.addEventListener('input', () => {
      billingTableDraft = bqIn.value;
      try { localStorage.setItem('stratus.billingTable', billingTableDraft); } catch {}
    });
    modal.append(bqLabel, bqIn);

    const foot = el('div', 'st-head');
    foot.appendChild(el('span', 'st-sub', demoMode ? '● Demo Mode active' : `● Active: ${statusData?.modeDisplay || 'gcloud CLI'} (${statusData?.email || 'ADC'})`));
    const doneB = el('button', 'st-btn active', 'Done');
    doneB.type = 'button';
    doneB.addEventListener('click', () => { connModalOpen = false; render(); });
    foot.appendChild(doneB);
    modal.appendChild(foot);

    bd.appendChild(modal);
    return bd;
  };

  /* ── Main Render ── */
  const render = (): void => {
    if (!active) return;
    root.innerHTML = '';
    const shell = el('div', 'st-shell');
    shell.addEventListener('click', () => {
      if (projMenuOpen) { projMenuOpen = false; render(); }
    });
    shell.appendChild(buildSidebar());

    const main = el('section', 'st-main');
    if (statusBanner) main.appendChild(el('div', 'st-banner', statusBanner));
    if (activeTab === 'overview') renderOverview(main);
    else if (activeTab === 'monitoring') renderMonitoring(main);
    else if (activeTab === 'logs') renderLogs(main);
    else if (activeTab === 'compute') renderCompute(main);
    else if (activeTab === 'serverless') renderServerless(main);
    else if (activeTab === 'network') renderNetwork(main);
    else if (activeTab === 'storage') renderStorage(main);
    else if (activeTab === 'data') renderData(main);
    else if (activeTab === 'firebase') renderFirebase(main);
    else renderSecurity(main);

    shell.appendChild(main);
    if (agentOpen) shell.appendChild(buildAgentDrawer());
    if (connModalOpen) shell.appendChild(buildConnectionModal());
    root.appendChild(shell);
  };

  const show = (): void => {
    active = true;
    root.hidden = false;
    document.documentElement.classList.add('stratus-open');
    onShow?.();
    render();
    void bootstrap();
  };

  const hide = (): void => {
    if (!active) return;
    active = false;
    root.hidden = true;
    document.documentElement.classList.remove('stratus-open');
    onHide?.();
  };

  const toggle = (): void => {
    if (active) hide();
    else show();
  };

  const open = (target?: StratusOpenTarget): void => {
    if (target?.project) { selectedProject = target.project; clearProjectCache(); }
    if (target?.tab) activeTab = target.tab;
    show();
  };

  return { show, hide, toggle, open, isOpen: () => active };
}
