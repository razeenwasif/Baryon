/* ── Graviton View — native macOS Containers UI inside Baryon ───────────────── */
import './graviton-view.css';

export type GravitonTab = 'overview' | 'containers' | 'images' | 'volumes' | 'networks' | 'system';
export type ContainerSubTab = 'inspect' | 'logs' | 'exec' | 'stats' | 'files' | 'xray';
type ContainerFilter = 'all' | 'running' | 'stopped' | 'paused';

export interface GravitonOpenTarget {
  host?: string;
  tab?: GravitonTab;
  containerId?: string;
  subTab?: ContainerSubTab;
}

export interface GravitonHostInfo {
  name: string;
  label: string;
  local: boolean;
  address?: string;
  hostName?: string;
  isDefault?: boolean;
}

export interface GravitonViewApi {
  gravitonHosts?: () => Promise<{ defaultHost?: string; hosts?: GravitonHostInfo[] } | null>;
  gravitonRead?: (host: string, action: string, params?: Record<string, unknown>) => Promise<any>;
  gravitonWrite?: (host: string, action: string, params?: Record<string, unknown>) => Promise<any>;
  gravitonCompose?: (host: string, action: string, params?: Record<string, unknown>) => Promise<any>;
  btw?: (question: string) => Promise<{ text?: string } | string | null>;
}

export interface GravitonViewOptions {
  api: GravitonViewApi | null | undefined;
  root: HTMLElement;
  onOpenTerminal?: ((command: string) => void) | null;
  onDraft?: ((text: string) => void) | null;
  onError?: (message: string) => void;
  onShow?: () => void;
  onHide?: () => void;
}

export interface GravitonViewController {
  show: () => void;
  hide: () => void;
  toggle: () => void;
  open: (target?: GravitonOpenTarget) => void;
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

const svgIcon = (paths: string[], size = 15, viewBox = '0 0 24 24', className = ''): SVGSVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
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

const ICON_PATHS: Record<string, string[]> = {
  brand: ['M12 2.5L20 7v10l-8 4.5L4 17V7z', 'M12 12l8-5', 'M12 12v9.5', 'M12 12L4 7'],
  overview: ['M3 3h8v8H3z', 'M13 3h8v5h-8z', 'M13 10h8v11h-8z', 'M3 13h8v8H3z'],
  containers: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M12 12l8-4.5', 'M12 12v9', 'M12 12L4 7.5'],
  images: ['M12 3l9 4.5-9 4.5-9-4.5z', 'M3 12l9 4.5 9-4.5', 'M3 16.5l9 4.5 9-4.5'],
  volumes: ['M12 3c4.97 0 9 1.57 9 3.5S16.97 10 12 10 3 8.43 3 6.5 7.03 3 12 3z', 'M3 6.5v5c0 1.93 4.03 3.5 9 3.5s9-1.57 9-3.5v-5', 'M3 11.5v5c0 1.93 4.03 3.5 9 3.5s9-1.57 9-3.5v-5'],
  networks: ['M12 5a2 2 0 100 4 2 2 0 000-4z', 'M5 15a2 2 0 100 4 2 2 0 000-4z', 'M19 15a2 2 0 100 4 2 2 0 000-4z', 'M10.8 8.7L6.2 15.3', 'M13.2 8.7l4.6 6.6'],
  system: ['M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z', 'M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1.08-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1.08 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.6.78 1 1.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z'],
  search: ['M11 4a7 7 0 100 14 7 7 0 000-14z', 'M20 20l-4.2-4.2'],
  refresh: ['M21 4v6h-6', 'M3 20v-6h6', 'M20.49 9A9 9 0 005.64 5.64L3 8', 'M3.51 15a9 9 0 0014.85 3.36L21 16'],
  sparkle: ['M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z'],
};

const fmtBytes = (n: number): string => {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = n;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx <= 1 ? val.toFixed(val >= 100 || idx === 0 ? 0 : 1) : val.toFixed(1)} ${units[idx]}`;
};

const fmtTime = (raw: string | number | undefined): string => {
  if (raw == null || raw === '') return '—';
  const ms = typeof raw === 'number'
    ? (raw < 1e12 ? raw * 1000 : raw)
    : /^\d+(\.\d+)?$/.test(String(raw).trim())
      ? (Number(raw) < 1e12 ? Number(raw) * 1000 : Number(raw))
      : Date.parse(raw);
  if (!Number.isFinite(ms)) return String(raw);
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

const statusClass = (raw: unknown): 'running' | 'paused' | 'stopped' => {
  const s = String(raw || '').toLowerCase();
  if (s.includes('running')) return 'running';
  if (s.includes('paused')) return 'paused';
  return 'stopped';
};

export function gravitonView({
  api,
  root,
  onOpenTerminal,
  onDraft,
  onError,
  onShow,
  onHide,
}: GravitonViewOptions): GravitonViewController {
  let active = false;
  let hosts: GravitonHostInfo[] = [];
  let selectedHost = '';
  let activeTab: GravitonTab = 'containers';
  let containerFilter: ContainerFilter = 'all';
  let searchQuery = '';
  let sideJumpQuery = '';
  let hostMenuOpen = false;
  let overview: any = null;
  let loading = false;
  let statusMessage = '';
  let pollTimer: number | null = null;

  // Container sub-views
  let selectedContainerId = '';
  let containerSubTab: ContainerSubTab = 'inspect';
  let containerDetailData: any = null;
  let containerLogs = '';
  let containerStats: any = null;
  let containerProcesses: any[] = [];
  let containerDiff: any[] = [];
  let containerFilesPath = '/';
  let containerFiles: any[] = [];
  let containerXray: any = null;
  let containerPolicy: any = null;
  let execInput = 'uname -a && ps aux';
  let execOutput = '';
  let runOpen = false;
  let composeOpen = false;
  let askOpen = false;
  let askBusy = false;
  let askDraft = '';
  let askMessages: Array<{ role: 'user' | 'assistant'; text: string }> = [];

  // Forms
  let runImage = '';
  let runName = '';
  let runPorts = '';
  let runCmd = '';
  let runEnv = '';
  let composeDir = '';
  let composeOutput = '';
  let pullImageRef = '';
  let createVolumeName = '';
  let createNetworkName = '';
  let createNetworkSubnet = '';

  const reportError = (err: unknown): void => {
    const msg = err instanceof Error ? err.message : String(err || 'Graviton request failed');
    statusMessage = msg;
    onError?.(msg);
  };

  const readApi = async (action: string, params: Record<string, unknown> = {}): Promise<any> => {
    if (!api?.gravitonRead) throw new Error('Graviton RPC is unavailable');
    return await api.gravitonRead(selectedHost || 'local', action, params);
  };

  const writeApi = async (action: string, params: Record<string, unknown> = {}): Promise<any> => {
    if (!api?.gravitonWrite) throw new Error('Graviton write RPC is unavailable');
    return await api.gravitonWrite(selectedHost || 'local', action, params);
  };

  const loadHosts = async (): Promise<void> => {
    if (!api?.gravitonHosts) {
      hosts = [{ name: 'local', label: 'This Mac', local: true, address: 'unix socket', isDefault: true }];
      selectedHost = 'local';
      return;
    }
    const res = await api.gravitonHosts().catch(() => null);
    hosts = Array.isArray(res?.hosts) && res.hosts.length
      ? res.hosts
      : [{ name: 'local', label: 'This Mac', local: true, address: 'unix socket', isDefault: true }];
    if (!selectedHost || !hosts.some(h => h.name === selectedHost)) {
      selectedHost = res?.defaultHost || hosts[0]?.name || 'local';
    }
  };

  const refreshOverview = async (silent = false): Promise<void> => {
    if (!api?.gravitonRead) return;
    if (!silent) {
      loading = true;
      render();
    }
    try {
      const next = await readApi('overview');
      overview = next;
      if (next?.error) statusMessage = String(next.error);
      else if (statusMessage && !loading) statusMessage = '';
      if (selectedContainerId) {
        const stillExists = (next?.containers || []).some((c: any) => c.id === selectedContainerId || c.name === selectedContainerId);
        if (!stillExists) selectedContainerId = '';
      }
    } catch (err) {
      if (!silent) reportError(err);
    } finally {
      loading = false;
      render();
    }
  };

  const loadContainerDetails = async (id: string, subTab: ContainerSubTab = containerSubTab): Promise<void> => {
    if (!id) return;
    selectedContainerId = id;
    containerSubTab = subTab;
    render();
    try {
      if (subTab === 'inspect') {
        containerDetailData = await readApi('inspect', { id });
      } else if (subTab === 'logs') {
        const res = await readApi('logs', { id, tail: 250 });
        containerLogs = typeof res === 'string' ? res : String(res?.logs || res?.output || '');
      } else if (subTab === 'stats') {
        const st = await readApi('stats', { id }).catch(() => null);
        containerStats = st;
        containerProcesses = Array.isArray(st?.processes) ? st.processes : [];
      } else if (subTab === 'files') {
        const [files, diff] = await Promise.all([
          readApi('listFiles', { id, path: containerFilesPath }).catch(() => null),
          readApi('diff', { id }).catch(() => null),
        ]);
        containerFiles = Array.isArray(files?.entries) ? files.entries : Array.isArray(files) ? files : [];
        containerDiff = Array.isArray(diff?.changes) ? diff.changes : Array.isArray(diff) ? diff : [];
      } else if (subTab === 'xray') {
        const [xr, pol] = await Promise.all([
          readApi('xray', { id }).catch(() => null),
          readApi('getNetworkPolicy', { id }).catch(() => null),
        ]);
        containerXray = xr;
        containerPolicy = pol;
      }
    } catch (err) {
      reportError(err);
    }
    render();
  };

  const runAction = async (label: string, fn: () => Promise<any>): Promise<void> => {
    statusMessage = `${label}...`;
    render();
    try {
      await fn();
      statusMessage = `${label} complete`;
      await refreshOverview(true);
    } catch (err) {
      reportError(err);
      render();
    }
  };

  const openShellFor = (id: string): void => {
    const safeId = id.replace(/[^a-zA-Z0-9_.-]/g, '');
    if (!safeId) return;
    const h = hosts.find(x => x.name === selectedHost);
    const cmd = h && !h.local
      ? `grav --host ${h.name} exec -it ${safeId} /bin/sh`
      : `grav exec -it ${safeId} /bin/sh`;
    onOpenTerminal?.(cmd);
  };

  /* ── Render Sections ── */

  const buildSidebar = (): HTMLElement => {
    const side = el('aside', 'gv-sidebar');
    const containers = Array.isArray(overview?.containers) ? overview.containers : [];
    const images = Array.isArray(overview?.images) ? overview.images : [];
    const volumes = Array.isArray(overview?.volumes) ? overview.volumes : [];
    const netCount = Array.isArray(overview?.network?.networks) && overview.network.networks.length
      ? overview.network.networks.length
      : (overview?.network?.name ? 1 : 0);

    // Brand header
    const brandRow = el('div', 'gv-brand-row');
    const brand = el('div', 'gv-brand');
    const bIcon = el('div', 'gv-brand-icon');
    bIcon.appendChild(svgIcon(ICON_PATHS.brand, 15));
    const bText = el('div', 'gv-brand-text');
    bText.appendChild(el('span', 'gv-brand-name', 'Graviton'));
    bText.appendChild(el('span', 'gv-brand-sub', 'Containers on your Macs'));
    brand.append(bIcon, bText);
    const closeIcon = el('button', 'gv-side-close-icon', '✕');
    closeIcon.type = 'button';
    closeIcon.title = 'Close Graviton';
    closeIcon.addEventListener('click', () => hide());
    brandRow.append(brand, closeIcon);
    side.appendChild(brandRow);

    // Host switcher card
    const currentHost = hosts.find(h => h.name === selectedHost) || hosts[0] || {
      name: 'local',
      label: 'This Mac',
      local: true,
      address: 'unix socket',
    };
    const hostCard = el('div', 'gv-host-card');
    hostCard.setAttribute('role', 'button');
    hostCard.tabIndex = 0;
    const dot = el('span', `gv-host-dot${overview && overview.connected === false ? ' off' : ''}`);
    const hMeta = el('div', 'gv-host-meta');
    hMeta.appendChild(el('span', 'gv-host-name', currentHost.label || currentHost.name));
    hMeta.appendChild(el('span', 'gv-host-addr', currentHost.address || (currentHost.local ? 'local socket' : currentHost.name)));
    const chev = el('span', 'gv-host-chev', '⌄');
    hostCard.append(dot, hMeta, chev);
    hostCard.addEventListener('click', e => {
      e.stopPropagation();
      hostMenuOpen = !hostMenuOpen;
      render();
    });

    if (hosts.length > 0) {
      const menu = el('div', 'gv-host-menu');
      menu.hidden = !hostMenuOpen;
      for (const h of hosts) {
        const opt = el('button', `gv-host-opt${h.name === selectedHost ? ' active' : ''}`);
        opt.type = 'button';
        opt.appendChild(el('span', '', h.label || h.name));
        opt.appendChild(el('span', 'gv-host-opt-addr', h.address || (h.local ? 'local' : h.name)));
        opt.addEventListener('click', ev => {
          ev.stopPropagation();
          selectedHost = h.name;
          selectedContainerId = '';
          hostMenuOpen = false;
          void refreshOverview();
        });
        menu.appendChild(opt);
      }
      hostCard.appendChild(menu);
    }
    side.appendChild(hostCard);

    // Quick jump input
    const jumpWrap = el('div', 'gv-side-jump');
    jumpWrap.appendChild(svgIcon(ICON_PATHS.search, 13));
    const jumpInput = el('input');
    jumpInput.type = 'search';
    jumpInput.placeholder = 'Quick jump...';
    jumpInput.value = sideJumpQuery;
    jumpInput.addEventListener('input', () => {
      sideJumpQuery = jumpInput.value;
      const q = sideJumpQuery.trim().toLowerCase();
      if (!q) return;
      if ('overview'.includes(q)) { activeTab = 'overview'; render(); }
      else if ('containers'.includes(q)) { activeTab = 'containers'; render(); }
      else if ('images'.includes(q)) { activeTab = 'images'; render(); }
      else if ('volumes'.includes(q)) { activeTab = 'volumes'; render(); }
      else if ('networks'.includes(q)) { activeTab = 'networks'; render(); }
      else if ('settings'.includes(q) || 'system'.includes(q)) { activeTab = 'system'; render(); }
      else {
        const match = containers.find((c: any) => `${c.name || ''} ${c.image || ''}`.toLowerCase().includes(q));
        if (match) {
          activeTab = 'containers';
          searchQuery = sideJumpQuery;
          render();
        }
      }
    });
    jumpWrap.appendChild(jumpInput);
    jumpWrap.appendChild(el('span', 'gv-kbd', '⌘K'));
    side.appendChild(jumpWrap);

    // Workspace Navigation
    side.appendChild(el('div', 'gv-side-section', 'WORKSPACE'));
    const nav = el('nav', 'gv-nav');
    const items: Array<{ id: GravitonTab; label: string; icon: string; count?: number }> = [
      { id: 'overview', label: 'Overview', icon: 'overview' },
      { id: 'containers', label: 'Containers', icon: 'containers', count: containers.length || undefined },
      { id: 'images', label: 'Images', icon: 'images', count: images.length || undefined },
      { id: 'volumes', label: 'Volumes', icon: 'volumes', count: volumes.length || undefined },
      { id: 'networks', label: 'Networks', icon: 'networks', count: netCount || undefined },
      { id: 'system', label: 'Settings', icon: 'system' },
    ];
    for (const item of items) {
      const btn = el('button', `gv-nav-item${activeTab === item.id ? ' active' : ''}`);
      btn.type = 'button';
      btn.appendChild(svgIcon(ICON_PATHS[item.icon] || ICON_PATHS.containers, 15, '0 0 24 24', 'gv-nav-icon'));
      btn.appendChild(el('span', 'gv-nav-label', item.label));
      if (typeof item.count === 'number' && item.count > 0) {
        btn.appendChild(el('span', 'gv-nav-count', String(item.count)));
      }
      if (activeTab === item.id) btn.appendChild(el('span', 'gv-nav-dot'));
      btn.addEventListener('click', () => {
        activeTab = item.id;
        if (item.id !== 'containers') selectedContainerId = '';
        render();
      });
      nav.appendChild(btn);
    }
    side.appendChild(nav);

    // Bottom Ask Fairy + Connected Engine Card
    const footer = el('div', 'gv-side-footer');
    const askBtn = el('button', `gv-ask-btn${askOpen ? ' active' : ''}`);
    askBtn.type = 'button';
    const askL = el('span', 'gv-ask-btn-l');
    askL.appendChild(svgIcon(ICON_PATHS.sparkle, 14));
    askL.appendChild(el('span', '', 'Ask Fairy'));
    askBtn.append(askL, el('span', 'gv-kbd', '⌘I'));
    askBtn.addEventListener('click', () => {
      askOpen = !askOpen;
      render();
      if (askOpen) {
        root.querySelector<HTMLInputElement>('.gv-ask-input')?.focus();
      }
    });
    footer.appendChild(askBtn);

    const eng = overview?.engine || {};
    const totalMem = Number(eng.memory_bytes || 0);
    const vmMem = containers.reduce((sum: number, c: any) => sum + Number(c.memory_bytes || 0), 0);
    const hostUsedMem = Number(eng.host_memory_used_bytes || eng.memory_used_bytes || 0);
    const macUsedMem = Math.max(0, hostUsedMem - vmMem);
    const usedTotal = Math.min(totalMem || (vmMem + macUsedMem), vmMem + macUsedMem);
    const vmPct = totalMem > 0 ? Math.min(100, (vmMem / totalMem) * 100) : 0;
    const hostPct = totalMem > 0 ? Math.min(100 - vmPct, (macUsedMem / totalMem) * 100) : 0;

    const card = el('div', 'gv-engine-card');
    const top = el('div', 'gv-engine-top');
    const st = el('div', 'gv-engine-state');
    const connected = overview ? overview.connected !== false : true;
    st.appendChild(el('span', `gv-host-dot${connected ? '' : ' off'}`));
    st.appendChild(el('span', '', connected ? 'Connected' : 'Disconnected'));
    top.append(st, el('span', 'gv-engine-cpus', eng.cpus ? `${eng.cpus}c` : '—'));
    card.appendChild(top);

    const memRow = el('div', 'gv-engine-mem-row');
    memRow.appendChild(el('span', '', 'Memory'));
    memRow.appendChild(el('span', 'gv-engine-mem-val', totalMem > 0 ? `${fmtBytes(usedTotal)} / ${fmtBytes(totalMem)}` : '—'));
    card.appendChild(memRow);

    const bar = el('div', 'gv-mem-bar');
    const segVm = el('div', 'gv-mem-seg-vm');
    segVm.style.width = `${vmPct.toFixed(1)}%`;
    const segHost = el('div', 'gv-mem-seg-host');
    segHost.style.width = `${hostPct.toFixed(1)}%`;
    bar.append(segVm, segHost);
    card.appendChild(bar);

    const legend = el('div', 'gv-engine-legend');
    const vmLeg = el('span', 'gv-legend-item');
    const vmDot = el('span', 'gv-legend-dot');
    vmDot.style.background = '#7b8cff';
    vmLeg.append(vmDot, el('span', '', `VMs ${fmtBytes(vmMem)}`));
    const hostLeg = el('span', 'gv-legend-item');
    const hostDot = el('span', 'gv-legend-dot');
    hostDot.style.background = '#7c8294';
    hostLeg.append(hostDot, el('span', '', `macOS ${fmtBytes(macUsedMem)}`));
    legend.append(vmLeg, hostLeg);
    card.appendChild(legend);

    const kernelText = [eng.kernel || 'Linux', eng.arch].filter(Boolean).join(' · ');
    card.appendChild(el('div', 'gv-engine-kernel', kernelText || 'gravitond'));
    footer.appendChild(card);

    side.appendChild(footer);
    return side;
  };

  const renderContainerDetail = (container: any): HTMLElement => {
    const wrap = el('div', 'gv-detail-card');
    const head = el('div', 'gv-detail-head');
    const left = el('div', 'gv-row-main');
    const st = statusClass(container.status);
    left.appendChild(el('span', `gv-state-dot ${st}`));
    const titles = el('div', 'gv-brand-text');
    titles.appendChild(el('span', 'gv-row-title', container.name || container.id));
    titles.appendChild(el('span', 'gv-row-sub', `${container.image || ''} · ${container.id?.slice(0, 12) || ''}`));
    left.appendChild(titles);

    const right = el('div', 'gv-page-actions');
    const backBtn = el('button', 'gv-btn sm', '← All containers');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => { selectedContainerId = ''; render(); });
    right.appendChild(backBtn);

    if (st === 'running') {
      const pauseBtn = el('button', 'gv-btn sm', 'Pause');
      pauseBtn.type = 'button';
      pauseBtn.addEventListener('click', () => void runAction('Pause container', () => writeApi('pause', { id: container.id })));
      const stopBtn = el('button', 'gv-btn sm', 'Stop');
      stopBtn.type = 'button';
      stopBtn.addEventListener('click', () => void runAction('Stop container', () => writeApi('stop', { id: container.id })));
      right.append(pauseBtn, stopBtn);
    } else if (st === 'paused') {
      const resumeBtn = el('button', 'gv-btn sm primary', 'Unpause');
      resumeBtn.type = 'button';
      resumeBtn.addEventListener('click', () => void runAction('Unpause container', () => writeApi('unpause', { id: container.id })));
      right.appendChild(resumeBtn);
    } else {
      const startBtn = el('button', 'gv-btn sm primary', 'Start');
      startBtn.type = 'button';
      startBtn.addEventListener('click', () => void runAction('Start container', () => writeApi('start', { id: container.id })));
      right.appendChild(startBtn);
    }

    const shellBtn = el('button', 'gv-btn sm', 'Open Shell');
    shellBtn.type = 'button';
    shellBtn.addEventListener('click', () => openShellFor(container.name || container.id));

    const forkBtn = el('button', 'gv-btn sm', 'Fork');
    forkBtn.type = 'button';
    forkBtn.addEventListener('click', () => {
      const target = `${container.name || container.id.slice(0, 8)}-fork`;
      void runAction(`Fork ${target}`, () => writeApi('fork', { id: container.id, name: target }));
    });

    const delBtn = el('button', 'gv-btn sm danger', 'Remove');
    delBtn.type = 'button';
    delBtn.addEventListener('click', () => {
      void runAction('Remove container', () => writeApi('remove', { id: container.id, force: true }));
      selectedContainerId = '';
    });
    right.append(shellBtn, forkBtn, delBtn);
    head.append(left, right);
    wrap.appendChild(head);

    const tabsBar = el('div', 'gv-detail-tabs');
    const subTabs: Array<{ id: ContainerSubTab; label: string }> = [
      { id: 'inspect', label: 'Inspect' },
      { id: 'logs', label: 'Logs' },
      { id: 'exec', label: 'Exec' },
      { id: 'stats', label: 'Stats & Processes' },
      { id: 'files', label: 'Files & Diff' },
      { id: 'xray', label: 'X-Ray & Policy' },
    ];
    for (const stTab of subTabs) {
      const b = el('button', `gv-subtab${containerSubTab === stTab.id ? ' active' : ''}`, stTab.label);
      b.type = 'button';
      b.addEventListener('click', () => void loadContainerDetails(container.id, stTab.id));
      tabsBar.appendChild(b);
    }
    wrap.appendChild(tabsBar);

    const body = el('div', 'gv-detail-body');
    if (containerSubTab === 'inspect') {
      const grid = el('div', 'gv-kv-grid');
      const pairs: Array<[string, string]> = [
        ['Status', String(container.status || 'unknown')],
        ['IP Address', String(container.ip_address || '—')],
        ['CPU', `${Number(container.cpu_percent || 0).toFixed(1)}%`],
        ['Memory', `${fmtBytes(Number(container.memory_bytes || 0))} / ${fmtBytes(Number(container.memory_limit_bytes || 0))}`],
        ['Created', fmtTime(container.created_at)],
        ['Ports', Array.isArray(container.ports) && container.ports.length
          ? container.ports.map((p: any) => `${p.host_port}→${p.container_port}/${p.protocol || 'tcp'}`).join(', ')
          : 'none'],
      ];
      for (const [k, v] of pairs) {
        const kv = el('div', 'gv-kv');
        kv.appendChild(el('span', 'gv-kv-k', k));
        kv.appendChild(el('span', 'gv-kv-v', v));
        grid.appendChild(kv);
      }
      body.appendChild(grid);
      body.appendChild(el('pre', 'gv-pre', JSON.stringify(containerDetailData || container, null, 2)));
    } else if (containerSubTab === 'logs') {
      const bar = el('div', 'gv-filter-row');
      bar.appendChild(el('span', 'gv-page-sub', 'Last 250 lines from VM console'));
      const rf = el('button', 'gv-btn sm', 'Reload Logs');
      rf.type = 'button';
      rf.addEventListener('click', () => void loadContainerDetails(container.id, 'logs'));
      bar.appendChild(rf);
      body.appendChild(bar);
      body.appendChild(el('pre', 'gv-pre', containerLogs || '(no log output)'));
    } else if (containerSubTab === 'exec') {
      const row = el('div', 'gv-filter-row');
      const cmdIn = el('input', 'gv-input');
      cmdIn.style.flex = '1';
      cmdIn.value = execInput;
      cmdIn.placeholder = 'Command to execute inside VM...';
      cmdIn.addEventListener('input', () => { execInput = cmdIn.value; });
      const runB = el('button', 'gv-btn primary sm', 'Run Command');
      runB.type = 'button';
      runB.addEventListener('click', async () => {
        try {
          const res = await writeApi('exec', { id: container.id, command: execInput });
          execOutput = typeof res === 'string' ? res : String(res?.output || res?.stdout || JSON.stringify(res, null, 2));
        } catch (err) {
          execOutput = err instanceof Error ? err.message : String(err);
        }
        render();
      });
      row.append(cmdIn, runB);
      body.appendChild(row);
      body.appendChild(el('pre', 'gv-pre', execOutput || 'Enter a command above and click Run Command.'));
    } else if (containerSubTab === 'stats') {
      body.appendChild(el('pre', 'gv-pre', JSON.stringify({ stats: containerStats, processes: containerProcesses }, null, 2)));
    } else if (containerSubTab === 'files') {
      const row = el('div', 'gv-filter-row');
      const pIn = el('input', 'gv-input');
      pIn.style.flex = '1';
      pIn.value = containerFilesPath;
      pIn.addEventListener('input', () => { containerFilesPath = pIn.value; });
      const lsBtn = el('button', 'gv-btn sm', 'List Path');
      lsBtn.type = 'button';
      lsBtn.addEventListener('click', () => void loadContainerDetails(container.id, 'files'));
      row.append(pIn, lsBtn);
      body.appendChild(row);
      body.appendChild(el('pre', 'gv-pre', JSON.stringify({ files: containerFiles, diff: containerDiff }, null, 2)));
    } else {
      body.appendChild(el('pre', 'gv-pre', JSON.stringify({ xray: containerXray, policy: containerPolicy }, null, 2)));
    }

    wrap.appendChild(body);
    return wrap;
  };

  const renderContainersPage = (main: HTMLElement): void => {
    const containers: any[] = Array.isArray(overview?.containers) ? overview.containers : [];
    const eng = overview?.engine || {};
    const running = containers.filter(c => statusClass(c.status) === 'running');
    const paused = containers.filter(c => statusClass(c.status) === 'paused');
    const stopped = containers.filter(c => statusClass(c.status) === 'stopped');
    const totalCpu = running.reduce((s, c) => s + Number(c.cpu_percent || 0), 0);
    const totalMem = running.reduce((s, c) => s + Number(c.memory_bytes || 0), 0);
    const totalPorts = containers.reduce((s, c) => s + (Array.isArray(c.ports) ? c.ports.length : 0), 0);

    // Header row matching screenshot 2
    const head = el('div', 'gv-page-head');
    const titleWrap = el('div', 'gv-page-title-wrap');
    titleWrap.appendChild(el('h2', 'gv-page-title', 'Containers'));
    titleWrap.appendChild(el('div', 'gv-page-sub', `${running.length} running · ${stopped.length} stopped${paused.length ? ` · ${paused.length} paused` : ''}`));

    const actions = el('div', 'gv-page-actions');
    const sPill = el('div', 'gv-search-pill');
    sPill.appendChild(svgIcon(ICON_PATHS.search, 14));
    const sIn = el('input');
    sIn.type = 'search';
    sIn.placeholder = 'Search containers';
    sIn.value = searchQuery;
    sIn.addEventListener('input', () => { searchQuery = sIn.value; render(); });
    sPill.appendChild(sIn);
    actions.appendChild(sPill);

    const runBtn = el('button', 'gv-btn primary', '+ Run container');
    runBtn.type = 'button';
    runBtn.addEventListener('click', () => { runOpen = !runOpen; composeOpen = false; render(); });
    actions.appendChild(runBtn);

    const compBtn = el('button', 'gv-btn', 'Compose');
    compBtn.type = 'button';
    compBtn.addEventListener('click', () => { composeOpen = !composeOpen; runOpen = false; render(); });
    actions.appendChild(compBtn);

    const refBtn = el('button', 'gv-btn icon');
    refBtn.type = 'button';
    refBtn.title = 'Refresh';
    refBtn.appendChild(svgIcon(ICON_PATHS.refresh, 14));
    refBtn.addEventListener('click', () => void refreshOverview());
    actions.appendChild(refBtn);

    head.append(titleWrap, actions);
    main.appendChild(head);

    if (statusMessage) main.appendChild(el('div', 'gv-status-banner', statusMessage));

    // Inline Run Container Form
    if (runOpen) {
      const panel = el('div', 'gv-inline-panel');
      const pHead = el('div', 'gv-inline-head');
      pHead.appendChild(el('span', 'gv-inline-title', 'Run a new container VM'));
      const pClose = el('button', 'gv-btn sm', 'Close');
      pClose.type = 'button';
      pClose.addEventListener('click', () => { runOpen = false; render(); });
      pHead.appendChild(pClose);
      panel.appendChild(pHead);

      const grid = el('div', 'gv-form-grid');
      const mkField = (label: string, val: string, ph: string, onSet: (v: string) => void): HTMLElement => {
        const f = el('div', 'gv-field');
        f.appendChild(el('label', '', label));
        const inp = el('input', 'gv-input');
        inp.value = val;
        inp.placeholder = ph;
        inp.addEventListener('input', () => onSet(inp.value));
        f.appendChild(inp);
        return f;
      };
      grid.append(
        mkField('Image', runImage, 'alpine:latest or ubuntu:24.04', v => { runImage = v; }),
        mkField('Name (optional)', runName, 'my-worker', v => { runName = v; }),
        mkField('Ports', runPorts, '8080:80, 9000:9000', v => { runPorts = v; }),
        mkField('Command', runCmd, '/bin/sh -c "sleep infinity"', v => { runCmd = v; }),
        mkField('Env (KEY=VAL,...)', runEnv, 'NODE_ENV=dev', v => { runEnv = v; }),
      );
      panel.appendChild(grid);

      const foot = el('div', 'gv-page-actions');
      const submit = el('button', 'gv-btn primary', 'Launch Container');
      submit.type = 'button';
      submit.addEventListener('click', () => {
        if (!runImage.trim()) return;
        const ports = runPorts.split(',').map(s => s.trim()).filter(Boolean);
        const env = runEnv.split(',').map(s => s.trim()).filter(Boolean);
        void runAction(`Run ${runImage.trim()}`, () => writeApi('run', {
          image: runImage.trim(),
          name: runName.trim() || undefined,
          ports: ports.length ? ports : undefined,
          env: env.length ? env : undefined,
          command: runCmd.trim() || undefined,
          detach: true,
        }));
        runOpen = false;
      });
      foot.appendChild(submit);
      panel.appendChild(foot);
      main.appendChild(panel);
    }

    // Inline Compose Drawer
    if (composeOpen) {
      const panel = el('div', 'gv-inline-panel');
      const pHead = el('div', 'gv-inline-head');
      pHead.appendChild(el('span', 'gv-inline-title', 'Compose Stack Folder'));
      const pClose = el('button', 'gv-btn sm', 'Close');
      pClose.type = 'button';
      pClose.addEventListener('click', () => { composeOpen = false; render(); });
      pHead.appendChild(pClose);
      panel.appendChild(pHead);

      const dField = el('div', 'gv-field');
      dField.appendChild(el('label', '', 'Folder Path (containing compose.yml or docker-compose.yml)'));
      const dIn = el('input', 'gv-input');
      dIn.placeholder = '/absolute/path/to/project';
      dIn.value = composeDir;
      dIn.addEventListener('input', () => { composeDir = dIn.value; });
      dField.appendChild(dIn);
      panel.appendChild(dField);

      const foot = el('div', 'gv-page-actions');
      for (const act of [
        { id: 'up', label: 'Compose Up', cls: 'primary' },
        { id: 'ps', label: 'Status', cls: '' },
        { id: 'logs', label: 'Logs', cls: '' },
        { id: 'down', label: 'Compose Down', cls: 'danger' },
      ]) {
        const b = el('button', `gv-btn${act.cls ? ` ${act.cls}` : ''}`, act.label);
        b.type = 'button';
        b.addEventListener('click', async () => {
          if (!api?.gravitonCompose || !composeDir.trim()) return;
          try {
            const res = await api.gravitonCompose(selectedHost || 'local', act.id, { dir: composeDir.trim() });
            composeOutput = res?.output || `${act.label} completed.`;
            await refreshOverview(true);
          } catch (err) {
            reportError(err);
          }
          render();
        });
        foot.appendChild(b);
      }
      panel.appendChild(foot);
      if (composeOutput) panel.appendChild(el('pre', 'gv-pre', composeOutput));
      main.appendChild(panel);
    }

    // Selected container detail view if active
    const selectedContainer = selectedContainerId
      ? containers.find(c => c.id === selectedContainerId || c.name === selectedContainerId)
      : null;
    if (selectedContainer) {
      main.appendChild(renderContainerDetail(selectedContainer));
      return;
    }

    // 4-column KPI strip matching Screenshot 2
    const kpi = el('div', 'gv-kpi-card');
    const mkKpi = (label: string, value: string, sub: string, valClass = ''): HTMLElement => {
      const cell = el('div', 'gv-kpi-cell');
      cell.appendChild(el('span', 'gv-kpi-label', label));
      cell.appendChild(el('span', `gv-kpi-value${valClass ? ` ${valClass}` : ''}`, value));
      cell.appendChild(el('span', 'gv-kpi-sub', sub));
      return cell;
    };
    kpi.append(
      mkKpi('RUNNING', String(running.length), `of ${containers.length} containers`),
      mkKpi('CPU', `${totalCpu.toFixed(1)}%`, 'aggregate load', 'cpu'),
      mkKpi('MEMORY', fmtBytes(totalMem), eng.memory_bytes ? `of ${fmtBytes(Number(eng.memory_bytes))}` : 'allocated', 'mem'),
      mkKpi('PUBLISHED PORTS', String(totalPorts), 'forwarded TCP/UDP', 'ports'),
    );
    main.appendChild(kpi);

    // Filter pills row
    const fRow = el('div', 'gv-filter-row');
    const pills = el('div', 'gv-filter-pills');
    const filters: Array<{ id: ContainerFilter; label: string; count: number; show?: boolean }> = [
      { id: 'all', label: 'All', count: containers.length, show: true },
      { id: 'running', label: 'Running', count: running.length, show: true },
      { id: 'stopped', label: 'Stopped', count: stopped.length, show: true },
      { id: 'paused', label: 'Paused', count: paused.length, show: paused.length > 0 },
    ];
    for (const f of filters) {
      if (!f.show) continue;
      const pill = el('button', `gv-filter-pill${containerFilter === f.id ? ' active' : ''}`);
      pill.type = 'button';
      pill.appendChild(document.createTextNode(`${f.label} `));
      pill.appendChild(el('span', '', String(f.count)));
      pill.addEventListener('click', () => { containerFilter = f.id; render(); });
      pills.appendChild(pill);
    }
    fRow.appendChild(pills);
    main.appendChild(fRow);

    // Stage Card
    const stage = el('div', 'gv-stage-card');
    const q = searchQuery.trim().toLowerCase();
    const visible = containers.filter(c => {
      const sc = statusClass(c.status);
      if (containerFilter !== 'all' && sc !== containerFilter) return false;
      if (q && !`${c.name || ''} ${c.image || ''} ${c.project || ''} ${c.id || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (visible.length === 0) {
      const empty = el('div', 'gv-empty-center');
      const cube = el('div', 'gv-empty-cube');
      cube.appendChild(svgIcon(ICON_PATHS.containers, 22));
      empty.appendChild(cube);
      if (containers.length === 0) {
        empty.appendChild(el('div', 'gv-empty-title', loading ? 'Connecting to Graviton engine...' : 'No containers yet'));
        empty.appendChild(el('div', 'gv-empty-sub', 'Run one from an image: it boots in its own small VM in a second or two.'));
        const cta = el('button', 'gv-btn primary', 'Run a container');
        cta.type = 'button';
        cta.addEventListener('click', () => { runOpen = true; render(); });
        empty.appendChild(cta);
      } else {
        empty.appendChild(el('div', 'gv-empty-title', 'No matching containers'));
        empty.appendChild(el('div', 'gv-empty-sub', 'Try clearing the search query or switching status filter.'));
        const clearBtn = el('button', 'gv-btn', 'Show all');
        clearBtn.type = 'button';
        clearBtn.addEventListener('click', () => { searchQuery = ''; containerFilter = 'all'; render(); });
        empty.appendChild(clearBtn);
      }
      stage.appendChild(empty);
      main.appendChild(stage);
      return;
    }

    // Group Compose stacks & standalone containers
    const groups = new Map<string, any[]>();
    for (const c of visible) {
      const key = String(c.project || '');
      const list = groups.get(key) || [];
      list.push(c);
      groups.set(key, list);
    }

    for (const [project, list] of groups.entries()) {
      if (project) {
        const gHead = el('div', 'gv-group-head');
        gHead.appendChild(el('span', '', `Stack · ${project} (${list.length})`));
        stage.appendChild(gHead);
      }
      for (const c of list) {
        const row = el('div', 'gv-row');
        const st = statusClass(c.status);
        const colMain = el('div', 'gv-row-main');
        colMain.appendChild(el('span', `gv-state-dot ${st}`));
        const txt = el('div', 'gv-brand-text');
        txt.appendChild(el('span', 'gv-row-title', c.name || c.id?.slice(0, 12)));
        txt.appendChild(el('span', 'gv-row-sub', c.image || '—'));
        colMain.appendChild(txt);

        const colState = el('div', '');
        const b = el('span', `gv-badge ${st === 'running' ? 'running' : st === 'paused' ? 'paused' : ''}`, String(c.status || st));
        colState.appendChild(b);

        const colRes = el('div', 'gv-brand-text');
        colRes.appendChild(el('span', 'gv-row-sub', `${Number(c.cpu_percent || 0).toFixed(1)}% CPU`));
        colRes.appendChild(el('span', 'gv-row-sub', fmtBytes(Number(c.memory_bytes || 0))));

        const portsStr = Array.isArray(c.ports) && c.ports.length
          ? c.ports.map((p: any) => `${p.host_port}:${p.container_port}`).join(' ')
          : (c.ip_address || '—');
        const colNet = el('div', 'gv-row-sub', portsStr);

        const colAct = el('div', 'gv-row-actions');
        if (st === 'running') {
          const stopB = el('button', 'gv-btn sm', 'Stop');
          stopB.type = 'button';
          stopB.addEventListener('click', e => {
            e.stopPropagation();
            void runAction(`Stop ${c.name || c.id}`, () => writeApi('stop', { id: c.id }));
          });
          const shB = el('button', 'gv-btn sm', 'Shell');
          shB.type = 'button';
          shB.addEventListener('click', e => { e.stopPropagation(); openShellFor(c.name || c.id); });
          colAct.append(stopB, shB);
        } else {
          const startB = el('button', 'gv-btn sm primary', st === 'paused' ? 'Unpause' : 'Start');
          startB.type = 'button';
          startB.addEventListener('click', e => {
            e.stopPropagation();
            void runAction(`${st === 'paused' ? 'Unpause' : 'Start'} ${c.name || c.id}`, () =>
              writeApi(st === 'paused' ? 'unpause' : 'start', { id: c.id }));
          });
          colAct.appendChild(startB);
        }
        const rmB = el('button', 'gv-btn sm danger', '✕');
        rmB.type = 'button';
        rmB.title = 'Remove';
        rmB.addEventListener('click', e => {
          e.stopPropagation();
          void runAction(`Remove ${c.name || c.id}`, () => writeApi('remove', { id: c.id, force: true }));
        });
        colAct.appendChild(rmB);

        row.append(colMain, colState, colRes, colNet, colAct);
        row.addEventListener('click', () => void loadContainerDetails(c.id, 'inspect'));
        stage.appendChild(row);
      }
    }

    main.appendChild(stage);
  };

  const renderOverviewPage = (main: HTMLElement): void => {
    const head = el('div', 'gv-page-head');
    const tw = el('div', 'gv-page-title-wrap');
    tw.appendChild(el('h2', 'gv-page-title', 'Overview'));
    tw.appendChild(el('div', 'gv-page-sub', 'Engine health, storage telemetry, power policy, and recent daemon activity'));
    const act = el('div', 'gv-page-actions');
    const rf = el('button', 'gv-btn', 'Refresh');
    rf.type = 'button';
    rf.addEventListener('click', () => void refreshOverview());
    act.appendChild(rf);
    head.append(tw, act);
    main.appendChild(head);

    if (statusMessage) main.appendChild(el('div', 'gv-status-banner', statusMessage));

    const eng = overview?.engine || {};
    const disk = overview?.disk || {};
    const containers: any[] = Array.isArray(overview?.containers) ? overview.containers : [];
    const images: any[] = Array.isArray(overview?.images) ? overview.images : [];
    const volumes: any[] = Array.isArray(overview?.volumes) ? overview.volumes : [];
    const events: any[] = Array.isArray(overview?.events) ? overview.events : [];
    const power = overview?.power || {};

    const kpi = el('div', 'gv-kpi-card');
    const mk = (l: string, v: string, s: string, cls = ''): HTMLElement => {
      const c = el('div', 'gv-kpi-cell');
      c.append(el('span', 'gv-kpi-label', l), el('span', `gv-kpi-value${cls ? ` ${cls}` : ''}`, v), el('span', 'gv-kpi-sub', s));
      return c;
    };
    const runningCount = containers.filter(c => statusClass(c.status) === 'running').length;
    kpi.append(
      mk('ENGINE', eng.version ? `v${eng.version}` : '—', `${eng.kernel || 'Linux'} · ${eng.arch || 'arm64'}`),
      mk('CONTAINERS', String(containers.length), `${runningCount} running · ${images.length} images`, 'cpu'),
      mk('DISK USED', fmtBytes(Number(disk.total_bytes || eng.disk_used_bytes || 0)), `${volumes.length} volumes tracked`, 'mem'),
      mk('OFFLOAD POWER', String(power.power || power.mode || 'normal'), String(power.policy || 'adaptive'), 'ports'),
    );
    main.appendChild(kpi);

    const grid = el('div', 'gv-grid-2');

    // Disk & Storage card
    const dCard = el('div', 'gv-card');
    const dHead = el('div', 'gv-card-title');
    dHead.appendChild(el('span', '', 'Storage Breakdown'));
    const pruneBtn = el('button', 'gv-btn sm', 'Prune Unused');
    pruneBtn.type = 'button';
    pruneBtn.addEventListener('click', () => void runAction('System prune', () => writeApi('prune', { images: true, containers: true })));
    dHead.appendChild(pruneBtn);
    dCard.appendChild(dHead);
    const kvD = el('div', 'gv-kv-grid');
    for (const [k, v] of [
      ['Images', fmtBytes(Number(disk.images_bytes || 0))],
      ['Containers', fmtBytes(Number(disk.containers_bytes || 0))],
      ['Volumes', fmtBytes(Number(disk.volumes_bytes || 0))],
      ['Snapshots', fmtBytes(Number(disk.snapshots_bytes || 0))],
    ] as const) {
      const kv = el('div', 'gv-kv');
      kv.append(el('span', 'gv-kv-k', k), el('span', 'gv-kv-v', v));
      kvD.appendChild(kv);
    }
    dCard.appendChild(kvD);
    grid.appendChild(dCard);

    // Recent Events card
    const eCard = el('div', 'gv-card');
    eCard.appendChild(el('div', 'gv-card-title', 'Recent Events'));
    if (events.length === 0) {
      eCard.appendChild(el('div', 'gv-empty-sub', 'No recent engine events reported.'));
    } else {
      for (const ev of events.slice(0, 8)) {
        const row = el('div', 'gv-table-row');
        const txt = el('div', 'gv-brand-text');
        txt.append(
          el('span', 'gv-row-title', `${ev.type || 'event'} · ${ev.action || ''}`),
          el('span', 'gv-row-sub', ev.actor || ev.id || ev.message || '—'),
        );
        row.append(txt, el('span', 'gv-row-sub', fmtTime(ev.timestamp || ev.time)));
        eCard.appendChild(row);
      }
    }
    grid.appendChild(eCard);
    main.appendChild(grid);
  };

  const renderImagesPage = (main: HTMLElement): void => {
    const images: any[] = Array.isArray(overview?.images) ? overview.images : [];
    const head = el('div', 'gv-page-head');
    const tw = el('div', 'gv-page-title-wrap');
    tw.append(el('h2', 'gv-page-title', 'Images'), el('div', 'gv-page-sub', `${images.length} cached OCI rootfs images on ${selectedHost}`));
    const act = el('div', 'gv-page-actions');
    const pullIn = el('input', 'gv-input');
    pullIn.placeholder = 'Pull image (e.g. ubuntu:24.04)';
    pullIn.value = pullImageRef;
    pullIn.addEventListener('input', () => { pullImageRef = pullIn.value; });
    const pullBtn = el('button', 'gv-btn primary', 'Pull Image');
    pullBtn.type = 'button';
    pullBtn.addEventListener('click', () => {
      if (!pullImageRef.trim()) return;
      const ref = pullImageRef.trim();
      pullImageRef = '';
      void runAction(`Pull ${ref}`, () => writeApi('pull', { reference: ref }));
    });
    act.append(pullIn, pullBtn);
    head.append(tw, act);
    main.appendChild(head);

    if (statusMessage) main.appendChild(el('div', 'gv-status-banner', statusMessage));

    const card = el('div', 'gv-stage-card auto');
    if (images.length === 0) {
      const empty = el('div', 'gv-empty-center');
      empty.append(el('div', 'gv-empty-title', 'No cached images'), el('div', 'gv-empty-sub', 'Pull an OCI image above to run a container.'));
      card.appendChild(empty);
    } else {
      for (const img of images) {
        const row = el('div', 'gv-table-row');
        const txt = el('div', 'gv-brand-text');
        const ref = img.reference || `${img.repository || '<none>'}:${img.tag || 'latest'}`;
        txt.append(el('span', 'gv-row-title', ref), el('span', 'gv-row-sub', `${String(img.id || '').slice(0, 16)} · ${fmtBytes(Number(img.size_bytes || 0))} · ${fmtTime(img.created_at)}`));
        const btns = el('div', 'gv-row-actions');
        const runB = el('button', 'gv-btn sm primary', 'Run');
        runB.type = 'button';
        runB.addEventListener('click', () => {
          runImage = ref;
          runOpen = true;
          activeTab = 'containers';
          render();
        });
        const delB = el('button', 'gv-btn sm danger', 'Remove');
        delB.type = 'button';
        delB.addEventListener('click', () => void runAction(`Remove ${ref}`, () => writeApi('removeImage', { reference: ref })));
        btns.append(runB, delB);
        row.append(txt, btns);
        card.appendChild(row);
      }
    }
    main.appendChild(card);
  };

  const renderVolumesPage = (main: HTMLElement): void => {
    const volumes: any[] = Array.isArray(overview?.volumes) ? overview.volumes : [];
    const head = el('div', 'gv-page-head');
    const tw = el('div', 'gv-page-title-wrap');
    tw.append(el('h2', 'gv-page-title', 'Volumes'), el('div', 'gv-page-sub', `${volumes.length} persistent ext4 disk images`));
    const act = el('div', 'gv-page-actions');
    const nameIn = el('input', 'gv-input');
    nameIn.placeholder = 'Volume name';
    nameIn.value = createVolumeName;
    nameIn.addEventListener('input', () => { createVolumeName = nameIn.value; });
    const createBtn = el('button', 'gv-btn primary', '+ Create Volume');
    createBtn.type = 'button';
    createBtn.addEventListener('click', () => {
      if (!createVolumeName.trim()) return;
      const name = createVolumeName.trim();
      createVolumeName = '';
      void runAction(`Create volume ${name}`, () => writeApi('createVolume', { name }));
    });
    act.append(nameIn, createBtn);
    head.append(tw, act);
    main.appendChild(head);

    if (statusMessage) main.appendChild(el('div', 'gv-status-banner', statusMessage));

    const card = el('div', 'gv-stage-card auto');
    if (volumes.length === 0) {
      const empty = el('div', 'gv-empty-center');
      empty.append(el('div', 'gv-empty-title', 'No volumes yet'), el('div', 'gv-empty-sub', 'Create a volume above to persist files across container runs.'));
      card.appendChild(empty);
    } else {
      for (const vol of volumes) {
        const row = el('div', 'gv-table-row');
        const txt = el('div', 'gv-brand-text');
        txt.append(el('span', 'gv-row-title', vol.name), el('span', 'gv-row-sub', `${vol.mountpoint || vol.path || 'ext4'} · ${fmtBytes(Number(vol.size_bytes || 0))}`));
        const delB = el('button', 'gv-btn sm danger', 'Delete');
        delB.type = 'button';
        delB.addEventListener('click', () => void runAction(`Remove volume ${vol.name}`, () => writeApi('removeVolume', { name: vol.name })));
        row.append(txt, delB);
        card.appendChild(row);
      }
    }
    main.appendChild(card);
  };

  const renderNetworksPage = (main: HTMLElement): void => {
    const net = overview?.network || {};
    const networks: any[] = Array.isArray(net.networks) ? net.networks : [];
    const endpoints: any[] = Array.isArray(net.endpoints) ? net.endpoints : [];

    const head = el('div', 'gv-page-head');
    const tw = el('div', 'gv-page-title-wrap');
    tw.append(el('h2', 'gv-page-title', 'Networks'), el('div', 'gv-page-sub', 'Virtual L2 switch, DNS resolver, and isolated container subnets'));
    const act = el('div', 'gv-page-actions');
    const nIn = el('input', 'gv-input');
    nIn.placeholder = 'Network name';
    nIn.value = createNetworkName;
    nIn.addEventListener('input', () => { createNetworkName = nIn.value; });
    const sIn = el('input', 'gv-input');
    sIn.placeholder = 'Subnet (optional)';
    sIn.value = createNetworkSubnet;
    sIn.addEventListener('input', () => { createNetworkSubnet = sIn.value; });
    const cBtn = el('button', 'gv-btn primary', '+ Create Network');
    cBtn.type = 'button';
    cBtn.addEventListener('click', () => {
      if (!createNetworkName.trim()) return;
      const name = createNetworkName.trim();
      const subnet = createNetworkSubnet.trim();
      createNetworkName = '';
      createNetworkSubnet = '';
      void runAction(`Create network ${name}`, () => writeApi('createNetwork', { name, subnet: subnet || undefined }));
    });
    act.append(nIn, sIn, cBtn);
    head.append(tw, act);
    main.appendChild(head);

    if (statusMessage) main.appendChild(el('div', 'gv-status-banner', statusMessage));

    const summary = el('div', 'gv-card');
    summary.appendChild(el('div', 'gv-card-title', 'Default Switch'));
    const kv = el('div', 'gv-kv-grid');
    for (const [k, v] of [
      ['Name', String(net.name || 'bridge')],
      ['Driver', String(net.driver || 'gvproxy-l2')],
      ['Subnet', String(net.subnet || '—')],
      ['Gateway', String(net.gateway || '—')],
      ['DNS', String(net.dns_server || '—')],
      ['Connected Ports', String(net.connected_ports ?? endpoints.length)],
    ] as const) {
      const box = el('div', 'gv-kv');
      box.append(el('span', 'gv-kv-k', k), el('span', 'gv-kv-v', v));
      kv.appendChild(box);
    }
    summary.appendChild(kv);
    main.appendChild(summary);

    const listCard = el('div', 'gv-card');
    listCard.appendChild(el('div', 'gv-card-title', `Named Networks (${networks.length})`));
    if (networks.length === 0) {
      listCard.appendChild(el('div', 'gv-empty-sub', 'Only default bridge network is active.'));
    } else {
      for (const n of networks) {
        const row = el('div', 'gv-table-row');
        const txt = el('div', 'gv-brand-text');
        txt.append(el('span', 'gv-row-title', n.name), el('span', 'gv-row-sub', `${n.driver || 'bridge'} · ${n.subnet || 'auto'}`));
        const rmB = el('button', 'gv-btn sm danger', 'Delete');
        rmB.type = 'button';
        rmB.addEventListener('click', () => void runAction(`Delete network ${n.name}`, () => writeApi('removeNetwork', { name: n.name })));
        row.append(txt, rmB);
        listCard.appendChild(row);
      }
    }
    main.appendChild(listCard);
  };

  const renderSettingsPage = (main: HTMLElement): void => {
    const snapRaw = overview?.snapshots;
    const snapshots: any[] = Array.isArray(snapRaw) ? snapRaw : [];
    const checkpoints: any[] = Array.isArray(overview?.checkpoints) ? overview.checkpoints : [];
    const templates: any[] = Array.isArray(overview?.templates) ? overview.templates : [];
    const logins: any[] = Array.isArray(overview?.logins) ? overview.logins : [];
    const power = overview?.power || {};

    const head = el('div', 'gv-page-head');
    const tw = el('div', 'gv-page-title-wrap');
    tw.append(el('h2', 'gv-page-title', 'Settings'), el('div', 'gv-page-sub', 'Snapshots, checkpoints, warm CI templates, offloading policy, and registry credentials'));
    const act = el('div', 'gv-page-actions');
    const pruneBtn = el('button', 'gv-btn', 'System Prune');
    pruneBtn.type = 'button';
    pruneBtn.addEventListener('click', () => void runAction('System prune', () => writeApi('prune', { images: true, containers: true })));
    act.appendChild(pruneBtn);
    head.append(tw, act);
    main.appendChild(head);

    if (statusMessage) main.appendChild(el('div', 'gv-status-banner', statusMessage));

    const grid = el('div', 'gv-grid-2');

    const offCard = el('div', 'gv-card');
    offCard.appendChild(el('div', 'gv-card-title', 'Power & Burst Offloading'));
    offCard.appendChild(el('div', 'gv-row-sub', `Current mode: ${power.power || power.mode || 'normal'} · Policy: ${power.enabled === false ? 'local' : power.policy || 'auto'}`));
    const pBtns = el('div', 'gv-page-actions');
    for (const mode of ['auto', 'local', 'burst']) {
      const activeMode = (power.policy || (power.enabled === false ? 'local' : 'auto')) === mode;
      const b = el('button', `gv-btn sm${activeMode ? ' primary' : ''}`, mode);
      b.type = 'button';
      b.addEventListener('click', () => void runAction(`Set policy ${mode}`, () => writeApi('setOffloadPolicy', {
        enabled: mode !== 'local',
        preferred_host: selectedHost && selectedHost !== 'local' ? selectedHost : undefined,
      })));
      pBtns.appendChild(b);
    }
    offCard.appendChild(pBtns);
    grid.appendChild(offCard);

    const logCard = el('div', 'gv-card');
    logCard.appendChild(el('div', 'gv-card-title', `Registry Logins (${logins.length})`));
    if (logins.length === 0) {
      logCard.appendChild(el('div', 'gv-empty-sub', 'No registry credentials stored on this host.'));
    } else {
      for (const l of logins) {
        const row = el('div', 'gv-table-row');
        row.append(el('span', 'gv-row-title', l.registry || l.server || 'registry'), el('span', 'gv-row-sub', l.username || 'authenticated'));
        logCard.appendChild(row);
      }
    }
    grid.appendChild(logCard);

    const snapCard = el('div', 'gv-card');
    const sHead = el('div', 'gv-card-title');
    sHead.appendChild(el('span', '', snapshots.length ? `VM Snapshots (${snapshots.length})` : 'VM Warm Snapshot'));
    const sActions = el('div', 'gv-row-actions');
    const warmB = el('button', 'gv-btn sm primary', 'Warm Snapshot');
    warmB.type = 'button';
    warmB.addEventListener('click', () => void runAction('Warm snapshot', () => writeApi('snapshotWarm', {})));
    const clrB = el('button', 'gv-btn sm danger', 'Clear');
    clrB.type = 'button';
    clrB.addEventListener('click', () => void runAction('Clear snapshot', () => writeApi('snapshotClear', {})));
    sActions.append(warmB, clrB);
    sHead.appendChild(sActions);
    snapCard.appendChild(sHead);
    if (snapshots.length > 0) {
      for (const s of snapshots) {
        const row = el('div', 'gv-table-row');
        const txt = el('div', 'gv-brand-text');
        txt.append(el('span', 'gv-row-title', s.name || s.id || 'snapshot'), el('span', 'gv-row-sub', `${fmtBytes(Number(s.size_bytes || 0))} · ${fmtTime(s.created_at)}`));
        row.append(txt);
        snapCard.appendChild(row);
      }
    } else if (snapRaw && typeof snapRaw === 'object') {
      snapCard.appendChild(el('pre', 'gv-pre', JSON.stringify(snapRaw, null, 2)));
    } else {
      snapCard.appendChild(el('div', 'gv-empty-sub', 'No warm snapshot status reported yet.'));
    }
    grid.appendChild(snapCard);

    const tplCard = el('div', 'gv-card');
    tplCard.appendChild(el('div', 'gv-card-title', `Templates & Checkpoints (${templates.length + checkpoints.length})`));
    for (const cp of checkpoints) {
      const key = String(cp.key || cp.project || cp.name || cp.id || '');
      const row = el('div', 'gv-table-row');
      const txt = el('div', 'gv-brand-text');
      txt.append(el('span', 'gv-row-title', `Checkpoint · ${cp.project || cp.name || key}`), el('span', 'gv-row-sub', fmtTime(cp.created_at)));
      const btns = el('div', 'gv-row-actions');
      const thawB = el('button', 'gv-btn sm primary', 'Thaw');
      thawB.type = 'button';
      thawB.addEventListener('click', () => void runAction(`Thaw ${key}`, () => writeApi('thawStack', { key })));
      const delB = el('button', 'gv-btn sm danger', 'Delete');
      delB.type = 'button';
      delB.addEventListener('click', () => void runAction(`Delete checkpoint ${key}`, () => writeApi('deleteStackCheckpoint', { key })));
      btns.append(thawB, delB);
      row.append(txt, btns);
      tplCard.appendChild(row);
    }
    for (const tp of templates) {
      const key = String(tp.key || tp.name || tp.id || '');
      const row = el('div', 'gv-table-row');
      const txt = el('div', 'gv-brand-text');
      txt.append(el('span', 'gv-row-title', `Template · ${tp.name || key}`), el('span', 'gv-row-sub', tp.image || 'warm pool'));
      const delB = el('button', 'gv-btn sm danger', 'Delete');
      delB.type = 'button';
      delB.addEventListener('click', () => void runAction(`Delete template ${key}`, () => writeApi('deleteWarmTemplate', { key })));
      row.append(txt, delB);
      tplCard.appendChild(row);
    }
    if (checkpoints.length + templates.length === 0) {
      tplCard.appendChild(el('div', 'gv-empty-sub', 'No stack checkpoints or warm CI templates registered.'));
    }
    grid.appendChild(tplCard);

    main.appendChild(grid);
  };

  const buildAskDrawer = (): HTMLElement => {
    const drawer = el('aside', 'gv-ask-drawer');
    const hostInfo = hosts.find(h => h.name === selectedHost);
    const hostTitle = hostInfo?.label || hostInfo?.name || selectedHost || 'local';
    const containers: any[] = Array.isArray(overview?.containers) ? overview.containers : [];
    const images: any[] = Array.isArray(overview?.images) ? overview.images : [];
    const volumes: any[] = Array.isArray(overview?.volumes) ? overview.volumes : [];
    const eng = overview?.engine || {};

    const sendAsk = async (rawQ: string): Promise<void> => {
      const q = rawQ.trim();
      if (!q || askBusy) return;
      askMessages = [...askMessages, { role: 'user', text: q }];
      askDraft = '';
      askBusy = true;
      render();
      const context = [
        `Graviton host: ${hostTitle} (${hostInfo?.local ? 'local' : hostInfo?.address || selectedHost})`,
        eng.kernel ? `Engine: ${eng.kernel} ${eng.arch || ''}, ${eng.cpus || '?'} CPUs, ${fmtBytes(Number(eng.memory_bytes || 0))} RAM` : 'Engine: disconnected',
        `Counts: ${containers.length} containers (${containers.filter(c => statusClass(c.status) === 'running').length} running), ${images.length} images, ${volumes.length} volumes`,
      ].join(' | ');
      try {
        if (!api?.btw) {
          onDraft?.(`${q}\n\n[Context: ${context}]`);
          askBusy = false;
          return;
        }
        const reply = await api.btw(`Context: ${context}\n\nQuestion: ${q}`);
        const text = typeof reply === 'string'
          ? reply
          : String(reply?.text || 'No answer came back.');
        askMessages = [...askMessages, { role: 'assistant', text }];
      } catch (err) {
        askMessages = [...askMessages, { role: 'assistant', text: err instanceof Error ? err.message : String(err) }];
      } finally {
        askBusy = false;
        render();
      }
    };

    const dHead = el('div', 'gv-ask-head');
    const titleWrap = el('div', 'gv-ask-title-wrap');
    titleWrap.appendChild(svgIcon(ICON_PATHS.sparkle, 14));
    titleWrap.appendChild(el('span', 'gv-ask-title', 'Ask Fairy'));
    titleWrap.appendChild(el('span', 'gv-badge indigo', hostTitle));
    const headBtns = el('div', 'gv-row-actions');
    if (onDraft) {
      const chatBtn = el('button', 'gv-btn sm', 'Open in Chat');
      chatBtn.type = 'button';
      chatBtn.addEventListener('click', () => {
        const draft = askDraft.trim() || `Help me with Graviton on ${hostTitle} (${containers.length} containers, ${images.length} images).`;
        onDraft(draft);
      });
      headBtns.appendChild(chatBtn);
    }
    const closeBtn = el('button', 'gv-btn sm', '✕');
    closeBtn.type = 'button';
    closeBtn.title = 'Close Ask Fairy';
    closeBtn.addEventListener('click', () => { askOpen = false; render(); });
    headBtns.appendChild(closeBtn);
    dHead.append(titleWrap, headBtns);
    drawer.appendChild(dHead);

    const msgs = el('div', 'gv-ask-msgs');
    if (askMessages.length === 0) {
      const empty = el('div', 'gv-ask-empty');
      empty.appendChild(el('div', 'gv-row-title', `Ask about ${hostTitle}`));
      empty.appendChild(el('div', 'gv-empty-sub', 'Quick container help, image suggestions, or diagnostics without leaving Graviton.'));
      const quick = el('div', 'gv-ask-chips');
      for (const prompt of [
        'Summarize host & containers',
        'Explain memory & disk usage',
        'How do I run an Ubuntu container?',
      ]) {
        const chip = el('button', 'gv-btn sm', prompt);
        chip.type = 'button';
        chip.addEventListener('click', () => void sendAsk(prompt));
        quick.appendChild(chip);
      }
      empty.appendChild(quick);
      msgs.appendChild(empty);
    } else {
      for (const m of askMessages) {
        msgs.appendChild(el('div', `gv-ask-msg ${m.role}`, m.text));
      }
      if (askBusy) msgs.appendChild(el('div', 'gv-ask-msg assistant muted', 'Thinking…'));
    }
    drawer.appendChild(msgs);

    const form = el('form', 'gv-ask-form');
    const inp = el('input', 'gv-input gv-ask-input');
    inp.placeholder = `Ask about ${hostTitle}…`;
    inp.value = askDraft;
    inp.disabled = askBusy;
    inp.addEventListener('input', () => { askDraft = inp.value; });
    const sendBtn = el('button', 'gv-btn primary sm', askBusy ? '…' : 'Send');
    sendBtn.type = 'submit';
    sendBtn.disabled = askBusy;
    form.addEventListener('submit', e => {
      e.preventDefault();
      void sendAsk(askDraft);
    });
    form.append(inp, sendBtn);
    drawer.appendChild(form);
    return drawer;
  };

  const render = (): void => {
    if (!active) return;
    root.innerHTML = '';
    const shell = el('div', 'gv-shell');
    shell.addEventListener('click', () => {
      if (hostMenuOpen) {
        hostMenuOpen = false;
        render();
      }
    });

    shell.appendChild(buildSidebar());

    const main = el('section', 'gv-main');
    if (activeTab === 'containers') renderContainersPage(main);
    else if (activeTab === 'overview') renderOverviewPage(main);
    else if (activeTab === 'images') renderImagesPage(main);
    else if (activeTab === 'volumes') renderVolumesPage(main);
    else if (activeTab === 'networks') renderNetworksPage(main);
    else renderSettingsPage(main);

    shell.appendChild(main);
    if (askOpen) shell.appendChild(buildAskDrawer());
    root.appendChild(shell);
  };

  const startPoll = (): void => {
    stopPoll();
    pollTimer = window.setInterval(() => {
      if (active) void refreshOverview(true);
    }, 10_000);
  };

  const stopPoll = (): void => {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const show = (): void => {
    active = true;
    root.hidden = false;
    document.documentElement.classList.add('graviton-open');
    onShow?.();
    render();
    void loadHosts().then(() => refreshOverview());
    startPoll();
  };

  const hide = (): void => {
    if (!active) return;
    active = false;
    stopPoll();
    root.hidden = true;
    document.documentElement.classList.remove('graviton-open');
    onHide?.();
  };

  const toggle = (): void => {
    if (active) hide();
    else show();
  };

  const open = (target?: GravitonOpenTarget): void => {
    if (target?.host) selectedHost = target.host;
    if (target?.tab) activeTab = target.tab;
    if (target?.containerId) {
      selectedContainerId = target.containerId;
      containerSubTab = target.subTab || 'inspect';
      activeTab = 'containers';
    }
    show();
  };

  return { show, hide, toggle, open, isOpen: () => active };
}
