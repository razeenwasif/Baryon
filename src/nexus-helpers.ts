/* ── Nexus View Helpers — accents, formatting, SVG charts, model grouping, Console tracker ── */

export interface PodAccentStyle {
  rgb: string;
  hex: string;
  ink: string;
}

export const NODE_ACCENTS: Record<string, PodAccentStyle> = {
  copper:   { rgb: '233,161,91',  hex: '#E9A15B', ink: '#F2BB84' },
  lavender: { rgb: '169,154,245', hex: '#A99AF5', ink: '#C3B8FA' },
  sky:      { rgb: '125,183,238', hex: '#7DB7EE', ink: '#A9D0F5' },
  teal:     { rgb: '95,196,208',  hex: '#5FC4D0', ink: '#93DAE3' },
  rose:     { rgb: '238,148,180', hex: '#EE94B4', ink: '#F5B9CE' },
  gold:     { rgb: '227,198,110', hex: '#E3C66E', ink: '#EEDA9C' },
  coral:    { rgb: '240,143,126', hex: '#F08F7E', ink: '#F6B5A9' },
  pine:     { rgb: '141,191,106', hex: '#8DBF6A', ink: '#B2D695' },
  orchid:   { rgb: '209,139,230', hex: '#D18BE6', ink: '#E2B3F0' },
  sand:     { rgb: '205,183,154', hex: '#CDB79A', ink: '#DFD0BC' },
  steel:    { rgb: '154,168,189', hex: '#9AA8BD', ink: '#BEC8D6' },
  ruby:     { rgb: '224,122,143', hex: '#E07A8F', ink: '#EDA3B2' },
  amber:    { rgb: '233,161,91',  hex: '#E9A15B', ink: '#F2BB84' },
  orange:   { rgb: '251,146,60',  hex: '#FB923C', ink: '#FDBA74' },
  purple:   { rgb: '169,154,245', hex: '#A99AF5', ink: '#C3B8FA' },
  pink:     { rgb: '238,148,180', hex: '#EE94B4', ink: '#F5B9CE' },
  cyan:     { rgb: '95,196,208',  hex: '#5FC4D0', ink: '#93DAE3' },
  blue:     { rgb: '125,183,238', hex: '#7DB7EE', ink: '#A9D0F5' },
  emerald:  { rgb: '141,191,106', hex: '#8DBF6A', ink: '#B2D695' },
  neutral:  { rgb: '180,198,230', hex: '#B4C6E6', ink: '#D8DCEC' },
};

const FALLBACK_ORDER = ['copper', 'lavender', 'sky', 'teal', 'rose', 'gold'];

export function podAccent(pod: any, fallbackIdx = 0): PodAccentStyle {
  const key = String(pod?.accent || '').toLowerCase();
  if (NODE_ACCENTS[key]) return NODE_ACCENTS[key];
  return NODE_ACCENTS[FALLBACK_ORDER[fallbackIdx % FALLBACK_ORDER.length]] || NODE_ACCENTS.neutral;
}

export const FLAVOUR: Record<string, string> = {
  forge: 'The head of the house. Naps if you let it.',
  atlas: 'Holds up the cluster. Always awake, keeps the queue.',
  studio: 'Unified memory, unified calm.',
  vega: 'Runs hot. Runs fast. Runs again.',
  nova: 'Patient. Mostly.',
  kepler: 'Two GPUs, one opinion: bigger batches.',
  halo: 'Edge-sized, ambition-sized.',
  ember: 'Small GPU, big heart.',
  quartz: 'Lives on a lap. Mind the battery.',
  drift: 'Old reliable.',
  pip: 'No GPU, no problem.',
};

/** Stable shuffle across 48 LED cells (8x6) so the same cores illuminate as load rises. */
export function coreOrder(id: string): number[] {
  let h = [...String(id || 'node')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const o = Array.from({ length: 48 }, (_, i) => i);
  for (let i = o.length - 1; i > 0; i--) {
    h = (h * 1103515245 + 12345) >>> 0;
    const j = h % (i + 1);
    const tmp = o[i];
    o[i] = o[j];
    o[j] = tmp;
  }
  const rank = new Array<number>(48);
  o.forEach((cell, k) => { rank[cell] = k; });
  return rank;
}

export const FAMILY_NAMES: Record<string, string> = {
  sd15: 'SD 1.5',
  sdxl: 'SDXL',
  sd3: 'SD3',
  flux: 'FLUX.1',
  flux2: 'FLUX.2',
  ideogram4: 'Ideogram 4',
};

export type ModelGroupId = 'general' | 'reasoning' | 'code' | 'math' | 'vision' | 'specialist' | 'embedding';

export const MODEL_GROUPS: { id: ModelGroupId; label: string; note?: string }[] = [
  { id: 'general', label: 'General & agents' },
  { id: 'reasoning', label: 'Reasoning' },
  { id: 'code', label: 'Code' },
  { id: 'math', label: 'Math' },
  {
    id: 'vision',
    label: 'Vision & documents',
    note: "Image input needs the model's vision projector, which Nexus doesn't download yet, so these take text only for now.",
  },
  { id: 'specialist', label: 'Specialists' },
  { id: 'embedding', label: 'Embeddings', note: 'These make embeddings, not chat replies.' },
];

const GROUP_RULES: [RegExp, ModelGroupId, string?][] = [
  [/embed/, 'embedding'],
  [/shield|guard/, 'specialist', 'safety'],
  [/translat/, 'specialist', 'translation'],
  [/medgemma|medical|meditron/, 'specialist', 'medical'],
  [/function/, 'specialist', 'tool calls'],
  [/code|coder|sql|devstral/, 'code'],
  [/math/, 'math'],
  [/ocr|bonsai|llava|vision|[-_ ]vl([-_ .]|$)/, 'vision'],
  [/(^|[-_ ])r1([-_ ]|$)|reason|think|qwq|decider/, 'reasoning'],
];

export function modelGroup(m: { name?: string; file?: string; architecture?: string }): { group: ModelGroupId; tag?: string } {
  const text = `${m.name || ''} ${m.file || ''} ${m.architecture || ''}`.toLowerCase();
  const hit = GROUP_RULES.find(([re]) => re.test(text));
  return hit ? { group: hit[1], tag: hit[2] } : { group: 'general' };
}

export function modelLabel(m: { name?: string; file?: string }): string {
  const file = String(m.file || '');
  return /-latest\.gguf$/.test(file) ? file.replace(/-latest\.gguf$/, '') : String(m.name || file || 'model');
}

export function ctxLabel(c: number): string {
  if (c >= 1_000_000) return `${+(c / 1_000_000).toFixed(1)}M`;
  if (c % 1024 === 0) return `${c / 1024}k`;
  if (c >= 1000) return `${Math.round(c / 1000)}k`;
  return String(c);
}

export function openCodeConfig(g: { cluster_model?: string | null; remote?: any[]; key?: string }, endpoint: string): string {
  const remote = Array.isArray(g.remote) ? g.remote : [];
  const ids = [...(g.cluster_model ? [g.cluster_model] : []), ...remote.map((m) => String(m.id || ''))].filter(Boolean);
  const models = Object.fromEntries(
    ids.map((id) => [id, { name: remote.find((m) => m.id === id)?.name ?? id }]),
  );
  return JSON.stringify({
    $schema: 'https://opencode.ai/config.json',
    provider: {
      nexus: {
        npm: '@ai-sdk/openai-compatible',
        name: 'Nexus',
        options: { baseURL: endpoint, apiKey: g.key || '' },
        models,
      },
    },
  }, null, 2);
}

export const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export const fmtGb = (v: number): string => (v >= 10 ? v.toFixed(0) : v.toFixed(1));

export const fmtBytes = (n: number): string => {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1048576) return `${(v / 1024).toFixed(1)} KB`;
  if (v < 1073741824) return `${(v / 1048576).toFixed(1)} MB`;
  return `${(v / 1073741824).toFixed(2)} GB`;
};

export const fmtValue = (v: number): string => {
  if (!Number.isFinite(v)) return String(v);
  const a = Math.abs(v);
  if (Number.isInteger(v) && a < 1e6) return String(v);
  const text = a !== 0 && (a < 1e-3 || a >= 1e5) ? v.toExponential(2) : a >= 100 ? v.toFixed(1) : v.toPrecision(4);
  return text.replace(/(\.\d*?)0+(e|$)/, '$1$2').replace(/\.(e|$)/, '$1');
};

export const fmtAgo = (ms: unknown): string => {
  const t = Number(ms);
  if (!Number.isFinite(t) || t <= 0) return '—';
  const diff = Math.max(0, Date.now() - t);
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

export const fmtDuration = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return `${m}m ${remS}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
};

export const fmtRuntime = (r: any): string => {
  const start = Number(r?.started_at || r?.queued_at || 0);
  if (!start) return '—';
  const end = Number(r?.finished_at || 0) || Date.now();
  return fmtDuration(Math.max(0, end - start));
};

export const fmtStep = (v: number, seconds: boolean): string => {
  if (!seconds) return v >= 10_000 ? `${(v / 1000).toFixed(v >= 100_000 ? 0 : 1)}k` : String(Math.round(v));
  const s = Math.round(v);
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${(s / 3600).toFixed(1)}h`;
};

export const fmtConsoleTs = (ms: number): string => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
};

export const isSystemMetric = (name: string): boolean => name.startsWith('system/');
export const groupOfMetric = (name: string): string =>
  isSystemMetric(name) ? 'System' : name.includes('/') ? name.slice(0, name.lastIndexOf('/')) : 'Charts';

export function smoothSeries(values: number[], weight: number): number[] {
  if (weight <= 0) return values;
  let last = 0;
  let n = 0;
  return values.map((v) => {
    if (!Number.isFinite(v)) return v;
    last = last * weight + (1 - weight) * v;
    n += 1;
    return last / (1 - weight ** n);
  });
}

/* ── SVG Builders ─────────────────────────────────────────────────────────────── */

function svgElNode<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K] {
  return document.createElementNS('http://www.w3.org/2000/svg', tag);
}

export function buildMiniSpark(series: number[], width = 62, height = 16, stroke = '#9bb0ff'): SVGSVGElement {
  const svg = svgElNode('svg');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.style.display = 'block';
  const ptsIn = series.length >= 2 ? series : [0, 0];
  const lo = Math.min(...ptsIn);
  const hi = Math.max(...ptsIn);
  const span = hi - lo || 1;
  const pts = ptsIn.map((v, i) => [
    (i / Math.max(1, ptsIn.length - 1)) * (width - 2) + 1,
    height - 3 - ((v - lo) / span) * (height - 6),
  ]);
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  const path = svgElNode('path');
  path.setAttribute('d', d);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', stroke);
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linecap', 'round');
  svg.appendChild(path);
  return svg;
}

export function buildSparkline(values: number[], color: string, w = 80, h = 22): HTMLElement {
  if (!Array.isArray(values) || values.length < 2) {
    const sp = document.createElement('span');
    sp.className = 'nx-muted';
    sp.textContent = '—';
    return sp;
  }
  const wrap = document.createElement('span');
  wrap.style.display = 'inline-block';
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - lo) / span) * (h - 4)).toFixed(1)}`).join(' ');
  const svg = svgElNode('svg');
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(h));
  svg.style.display = 'block';
  const poly = svgElNode('polyline');
  poly.setAttribute('points', pts);
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', color);
  poly.setAttribute('stroke-width', '1.5');
  poly.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(poly);
  wrap.appendChild(svg);
  return wrap;
}

export interface ChartSeriesInput {
  label: string;
  color: string;
  step: number[];
  value: number[];
}

export function buildMetricChartSvg(
  lines: ChartSeriesInput[],
  { smoothing = 0, seconds = false, height = 176 }: { smoothing?: number; seconds?: boolean; height?: number } = {},
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'nx-chart-wrap';
  const w = 440;
  const padL = 44;
  const padR = 12;
  const padT = 10;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = height - padT - padB;

  const processed = lines.map((l) => ({
    ...l,
    smoothVal: smoothSeries(l.value, smoothing),
  }));

  const allX: number[] = [];
  const allY: number[] = [];
  for (const l of processed) {
    for (let i = 0; i < l.step.length; i++) {
      const x = l.step[i];
      const y = l.smoothVal[i];
      if (Number.isFinite(x) && Number.isFinite(y)) {
        allX.push(x);
        allY.push(y);
      }
    }
  }
  if (!allY.length) {
    const empty = document.createElement('div');
    empty.className = 'nx-sub';
    empty.style.padding = '24px 0';
    empty.textContent = 'No finite data points yet';
    wrap.appendChild(empty);
    return wrap;
  }

  let xLo = Math.min(...allX);
  let xHi = Math.max(...allX);
  if (xLo === xHi) xHi = xLo + 1;
  let yLo = Math.min(...allY);
  let yHi = Math.max(...allY);
  if (yLo === yHi) {
    const d = Math.abs(yLo) * 0.1 || 1;
    yLo -= d;
    yHi += d;
  } else {
    const pad = (yHi - yLo) * 0.08;
    yLo -= pad;
    yHi += pad;
  }

  const svg = svgElNode('svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${height}`);
  svg.style.cssText = `display:block;width:100%;height:${height}px`;

  // Horizontal grid + Y labels
  for (let i = 0; i <= 3; i++) {
    const frac = i / 3;
    const yPx = padT + plotH * (1 - frac);
    const val = yLo + (yHi - yLo) * frac;
    const gl = svgElNode('line');
    gl.setAttribute('x1', String(padL));
    gl.setAttribute('x2', String(w - padR));
    gl.setAttribute('y1', yPx.toFixed(1));
    gl.setAttribute('y2', yPx.toFixed(1));
    gl.setAttribute('stroke', 'rgba(255,255,255,0.06)');
    gl.setAttribute('stroke-width', '1');
    svg.appendChild(gl);

    const lbl = svgElNode('text');
    lbl.setAttribute('x', String(padL - 6));
    lbl.setAttribute('y', (yPx + 3).toFixed(1));
    lbl.setAttribute('text-anchor', 'end');
    lbl.setAttribute('fill', '#697082');
    lbl.setAttribute('font-size', '9.5');
    lbl.setAttribute('font-family', 'ui-monospace, monospace');
    lbl.textContent = fmtValue(val);
    svg.appendChild(lbl);
  }

  // X axis labels
  for (const frac of [0, 0.5, 1]) {
    const xVal = xLo + (xHi - xLo) * frac;
    const xPx = padL + plotW * frac;
    const lbl = svgElNode('text');
    lbl.setAttribute('x', xPx.toFixed(1));
    lbl.setAttribute('y', String(height - 5));
    lbl.setAttribute('text-anchor', frac === 0 ? 'start' : frac === 1 ? 'end' : 'middle');
    lbl.setAttribute('fill', '#697082');
    lbl.setAttribute('font-size', '9.5');
    lbl.setAttribute('font-family', 'ui-monospace, monospace');
    lbl.textContent = fmtStep(xVal, seconds);
    svg.appendChild(lbl);
  }

  // Lines
  for (const l of processed) {
    const coords: string[] = [];
    for (let i = 0; i < l.step.length; i++) {
      const x = l.step[i];
      const y = l.smoothVal[i];
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const px = padL + ((x - xLo) / (xHi - xLo)) * plotW;
      const py = padT + (1 - (y - yLo) / (yHi - yLo)) * plotH;
      coords.push(`${px.toFixed(1)},${py.toFixed(1)}`);
    }
    if (!coords.length) continue;
    const poly = svgElNode('polyline');
    poly.setAttribute('points', coords.join(' '));
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', l.color);
    poly.setAttribute('stroke-width', '1.8');
    poly.setAttribute('stroke-linejoin', 'round');
    poly.setAttribute('stroke-linecap', 'round');
    svg.appendChild(poly);
  }

  wrap.appendChild(svg);
  if (processed.length > 1) {
    const leg = document.createElement('div');
    leg.className = 'nx-chart-legend';
    for (const l of processed) {
      const item = document.createElement('span');
      item.className = 'nx-chart-leg-item';
      const sw = document.createElement('i');
      sw.style.background = l.color;
      const tx = document.createElement('span');
      tx.textContent = l.label;
      item.append(sw, tx);
      leg.appendChild(item);
    }
    wrap.appendChild(leg);
  }
  return wrap;
}

export function buildDonutSvg(pct: number, color: string): SVGSVGElement {
  const svg = svgElNode('svg');
  svg.setAttribute('width', '104');
  svg.setAttribute('height', '104');
  svg.setAttribute('viewBox', '0 0 104 104');
  const r = 41;
  const c = 2 * Math.PI * r;
  const cl = Math.max(0, Math.min(100, pct));

  const mkCircle = (stroke: string, dashArray: string, dashOffset: string, width = '8') => {
    const elC = svgElNode('circle');
    elC.setAttribute('cx', '52');
    elC.setAttribute('cy', '52');
    elC.setAttribute('r', String(r));
    elC.setAttribute('fill', 'none');
    elC.setAttribute('stroke', stroke);
    elC.setAttribute('stroke-width', width);
    elC.setAttribute('stroke-linecap', 'round');
    if (dashArray) elC.setAttribute('stroke-dasharray', dashArray);
    if (dashOffset) elC.setAttribute('stroke-dashoffset', dashOffset);
    elC.setAttribute('transform', 'rotate(-90 52 52)');
    return elC;
  };
  svg.appendChild(mkCircle('rgba(255,255,255,0.08)', '', '', '8'));
  if (cl > 0) svg.appendChild(mkCircle(color, `${(c * cl) / 100} ${c}`, '0', '8'));

  const valT = svgElNode('text');
  valT.setAttribute('x', '52');
  valT.setAttribute('y', '52');
  valT.setAttribute('text-anchor', 'middle');
  valT.setAttribute('fill', '#eef0f7');
  valT.setAttribute('font-size', '18');
  valT.setAttribute('font-weight', '700');
  valT.textContent = `${Math.round(cl)}%`;

  const subT = svgElNode('text');
  subT.setAttribute('x', '52');
  subT.setAttribute('y', '67');
  subT.setAttribute('text-anchor', 'middle');
  subT.setAttribute('fill', '#8b90a0');
  subT.setAttribute('font-size', '10');
  subT.textContent = 'GPU load';

  svg.append(valT, subT);
  return svg;
}

export function buildHistorySparkline(history: unknown, color: string): { svg: SVGSVGElement; peakPct: number } {
  const raw: number[] = Array.isArray(history)
    ? history.map((v) => {
        const n = num(v, 0);
        return n <= 1.2 ? n * 100 : n;
      })
    : [];
  const pts = raw.length >= 2 ? raw : [0, 0, 0, 0];
  const peakPct = Math.round(Math.max(0, ...pts));
  const maxScale = Math.max(10, Math.ceil(peakPct / 10) * 10);
  const w = 300;
  const h = 42;
  const svg = svgElNode('svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.style.cssText = 'display:block;width:100%;height:42px;overflow:visible';

  const coords = pts.map((v, i) => [
    (w * i) / Math.max(1, pts.length - 1),
    h - 4 - ((h - 8) * Math.min(maxScale, Math.max(0, v))) / maxScale,
  ]);
  const d = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const areaD = `${d} L${w},${h} L0,${h} Z`;
  const area = svgElNode('path');
  area.setAttribute('d', areaD);
  area.setAttribute('fill', color);
  area.setAttribute('fill-opacity', '0.14');
  const line = svgElNode('path');
  line.setAttribute('d', d);
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', color);
  line.setAttribute('stroke-width', '1.5');
  svg.append(area, line);
  return { svg, peakPct };
}

/* ── Console Event Stream Diff Tracker ────────────────────────────────────────── */

export type ConsoleSeverity = 'info' | 'success' | 'warn' | 'error';

export interface ConsoleEvent {
  id: string;
  ts: number;
  source: string;
  severity: ConsoleSeverity;
  message: string;
}

const RING_SIZE = 200;
const PROGRESS_LOG_GAP = 0.25;

export class ConsoleTracker {
  private seq = 0;
  private seeded = false;
  private podSnaps = new Map<string, { status: string; current_run_id: string | null; last_heartbeat: number }>();
  private runSnaps = new Map<string, { status: string; cancel_requested: boolean; last_logged: number; progress: number }>();
  public events: ConsoleEvent[] = [
    {
      id: 'e0',
      ts: Date.now(),
      source: 'system',
      severity: 'info',
      message: 'Console attached · subscribing to coordinator snapshot',
    },
  ];

  private push(source: string, severity: ConsoleSeverity, message: string): void {
    this.seq += 1;
    this.events.push({ id: `e${this.seq}`, ts: Date.now(), source, severity, message });
    if (this.events.length > RING_SIZE) {
      this.events = this.events.slice(this.events.length - RING_SIZE);
    }
  }

  public clear(): void {
    this.events = [
      { id: `e${++this.seq}`, ts: Date.now(), source: 'system', severity: 'info', message: 'Console cleared' },
    ];
  }

  private sevForRun(s: string): ConsoleSeverity {
    if (s === 'completed') return 'success';
    if (s === 'failed') return 'error';
    if (s === 'cancelled' || s === 'held') return 'warn';
    return 'info';
  }

  public ingest(pods: any[], runs: any[]): void {
    const now = Date.now();
    const nextPods = new Map<string, { status: string; current_run_id: string | null; last_heartbeat: number }>();
    for (const p of pods) {
      const id = String(p.pod_id || '');
      nextPods.set(id, {
        status: String(p.status || 'online'),
        current_run_id: p.current_run_id ? String(p.current_run_id) : null,
        last_heartbeat: Number(p.last_heartbeat || 0),
      });
    }

    if (this.seeded) {
      for (const [id, cur] of nextPods) {
        const prev = this.podSnaps.get(id);
        if (!prev) {
          this.push('pod', 'success', `pod ${id} registered`);
          continue;
        }
        if (prev.status !== cur.status) {
          if (cur.status === 'offline') {
            const age = cur.last_heartbeat ? fmtDuration(Math.max(0, now - cur.last_heartbeat)) : 'never';
            this.push('pod', 'warn', `pod ${id} went offline (last heartbeat ${age} ago)`);
          } else if (prev.status === 'offline') {
            this.push('pod', 'success', `pod ${id} came back online`);
          } else if (cur.status === 'busy' && prev.status !== 'busy') {
            this.push('pod', 'info', `pod ${id} accepted run ${cur.current_run_id?.slice(-12) || '?'}`);
          } else if (prev.status === 'busy' && cur.status === 'online') {
            this.push('pod', 'info', `pod ${id} freed`);
          } else {
            this.push('pod', 'info', `pod ${id} status -> ${cur.status}`);
          }
        } else if (cur.current_run_id !== prev.current_run_id) {
          this.push('pod', 'info', `pod ${id} now on run ${cur.current_run_id?.slice(-12) || 'idle'}`);
        }
      }
      for (const id of this.podSnaps.keys()) {
        if (!nextPods.has(id)) this.push('pod', 'warn', `pod ${id} removed from fleet`);
      }
    }
    this.podSnaps = nextPods;

    const nextRuns = new Map<string, { status: string; cancel_requested: boolean; last_logged: number; progress: number }>();
    for (const r of runs) {
      const id = String(r.run_id || r.id || '');
      const progress = Number(r.progress ?? 0);
      const prev = this.runSnaps.get(id);
      nextRuns.set(id, {
        status: String(r.status || 'queued'),
        cancel_requested: Boolean(r.cancel_requested),
        last_logged: prev ? prev.last_logged : progress,
        progress,
      });
    }

    if (this.seeded) {
      for (const r of runs) {
        const id = String(r.run_id || r.id || '');
        const name = String(r.spec?.name || r.name || id);
        const cur = nextRuns.get(id)!;
        const prev = this.runSnaps.get(id);
        if (!prev) {
          const prefix = cur.status === 'completed'
            ? 'observed completed run'
            : cur.status === 'failed'
              ? 'observed failed run'
              : 'run started';
          this.push('run', this.sevForRun(cur.status), `${prefix} ${name} on ${r.pod_id || 'queue'} (${id.slice(-8)})`);
          continue;
        }
        if (prev.status !== cur.status) {
          this.push('run', this.sevForRun(cur.status), `run ${name} -> ${cur.status} (${id.slice(-8)})`);
        }
        if (cur.cancel_requested && !prev.cancel_requested) {
          this.push('run', 'warn', `cancel requested for run ${name}`);
        }
        if (cur.progress >= prev.last_logged + PROGRESS_LOG_GAP) {
          const m = r.metric;
          const lastV = m && Array.isArray(m.values) && m.values.length ? m.values[m.values.length - 1] : null;
          this.push(
            'run',
            'info',
            `run ${name} ${Math.round(cur.progress * 100)}%${lastV !== null ? ` · ${m.name}=${Number(lastV).toFixed(3)}` : ''}`,
          );
          cur.last_logged = cur.progress;
        } else {
          cur.last_logged = prev.last_logged;
        }
      }
    } else {
      // Seed summary line with current state
      const online = pods.filter((p) => String(p.status || '').toLowerCase() !== 'offline').length;
      const live = runs.filter((r) => ['running', 'starting', 'queued', 'held'].includes(String(r.status || '').toLowerCase())).length;
      this.push('system', 'info', `Fleet seeded · ${online}/${pods.length} pods online · ${live} runs in flight · ${runs.length} total`);
    }

    this.runSnaps = nextRuns;
    this.seeded = true;
  }
}
