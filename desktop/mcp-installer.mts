// Tiered one-click installer, updater, and health checker for first-party app MCPs
// (bundled Baryon MCP scripts, Homebrew taps, and GitHub Releases).
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TAP_RE = /^[A-Za-z0-9._-]{1,64}\/[A-Za-z0-9._-]{1,64}$/;
export const REPO_RE = /^[A-Za-z0-9._-]{1,64}\/[A-Za-z0-9._-]{1,100}$/;
export const FORMULA_RE = /^[A-Za-z0-9@._+-]{1,64}$/;

export interface McpAppRecipe {
  readonly id: string;
  readonly name: string;
  readonly defaultTarget: string;
  readonly detectPaths: readonly string[];
  readonly binName: string;
  readonly bundledScript?: string;
  readonly bundledSupportFiles?: readonly string[];
  readonly bundledExportName?: string;
  readonly brewFormula?: string;
  readonly brewCask?: string;
  readonly brewDeps?: readonly string[];
  readonly depBinaries?: readonly string[];
  readonly defaultRepoName: string;
  readonly releaseAssetHints: readonly string[];
  readonly versionArgs: readonly string[];
}

export const MCP_APP_RECIPES: Readonly<Record<string, McpAppRecipe>> = Object.freeze({
  graviton: Object.freeze({
    id: 'graviton',
    name: 'Graviton',
    binName: 'graviton-mcp',
    defaultTarget: '~/.local/bin/graviton-mcp',
    detectPaths: Object.freeze(['~/.local/bin/graviton-mcp', '/opt/homebrew/bin/graviton-mcp', '/usr/local/bin/graviton-mcp']),
    bundledScript: 'graviton-mcp.mjs',
    bundledExportName: 'startGravitonMcpServer',
    brewFormula: 'graviton',
    defaultRepoName: 'graviton',
    releaseAssetHints: Object.freeze(['graviton-mcp', 'graviton']),
    versionArgs: Object.freeze(['--version']),
  }),
  neutrino: Object.freeze({
    id: 'neutrino',
    name: 'Neutrino',
    binName: 'neutrino-mcp',
    defaultTarget: '~/.local/bin/neutrino-mcp',
    detectPaths: Object.freeze(['~/.local/bin/neutrino-mcp', '/opt/homebrew/bin/neutrino-mcp', '/usr/local/bin/neutrino-mcp']),
    bundledScript: 'neutrino-mcp.mjs',
    bundledSupportFiles: Object.freeze(['neutrino.mjs', 'secret-providers.mjs', 'work-sandbox.mjs']),
    bundledExportName: 'startNeutrinoMcpServer',
    brewFormula: 'neutrino',
    defaultRepoName: 'neutrino',
    releaseAssetHints: Object.freeze(['neutrino-mcp', 'neutrino']),
    versionArgs: Object.freeze(['--version']),
  }),
  quark: Object.freeze({
    id: 'quark',
    name: 'Quark',
    binName: 'quark-mcp',
    defaultTarget: '~/.local/bin/quark-mcp',
    detectPaths: Object.freeze(['~/.local/bin/quark-mcp', '/opt/homebrew/bin/quark-mcp', '/usr/local/bin/quark-mcp']),
    bundledScript: 'quark-mcp.mjs',
    bundledExportName: 'startQuarkMcpServer',
    brewFormula: 'quark',
    brewDeps: Object.freeze(['poppler']),
    depBinaries: Object.freeze(['pdfinfo', 'pdftotext']),
    defaultRepoName: 'quark',
    releaseAssetHints: Object.freeze(['quark-mcp', 'quark']),
    versionArgs: Object.freeze(['--version']),
  }),
  stratus: Object.freeze({
    id: 'stratus',
    name: 'Stratus',
    binName: 'stratus',
    defaultTarget: '~/.local/bin/stratus --mcp',
    detectPaths: Object.freeze([
      '~/.local/bin/stratus',
      '/Applications/Stratus.app/Contents/MacOS/Stratus',
      '~/Applications/Stratus.app/Contents/MacOS/Stratus',
      '/opt/homebrew/bin/stratus',
      '/usr/local/bin/stratus',
    ]),
    brewFormula: 'stratus',
    defaultRepoName: 'stratus',
    releaseAssetHints: Object.freeze(['stratus']),
    versionArgs: Object.freeze(['--version']),
  }),
  nexus: Object.freeze({
    id: 'nexus',
    name: 'Nexus',
    binName: 'nexus-mcp',
    defaultTarget: '~/.local/bin/nexus-mcp',
    detectPaths: Object.freeze(['~/.local/bin/nexus-mcp', '/opt/homebrew/bin/nexus-mcp', '/usr/local/bin/nexus-mcp']),
    brewFormula: 'nexus-mcp',
    defaultRepoName: 'nexus',
    releaseAssetHints: Object.freeze(['nexus-mcp', 'nexus']),
    versionArgs: Object.freeze(['--version']),
  }),
  proton: Object.freeze({
    id: 'proton',
    name: 'Proton',
    binName: 'proton-mcp',
    defaultTarget: '/Applications/Proton.app/Contents/Resources/proton-mcp',
    detectPaths: Object.freeze([
      '/Applications/Proton.app/Contents/Resources/proton-mcp',
      '~/Applications/Proton.app/Contents/Resources/proton-mcp',
      '~/.local/bin/proton-mcp',
      '/opt/homebrew/bin/proton-mcp',
    ]),
    brewCask: 'proton',
    defaultRepoName: 'Proton',
    releaseAssetHints: Object.freeze(['proton-mcp', 'proton']),
    versionArgs: Object.freeze(['--version']),
  }),
});

export interface McpSourcesConfig {
  defaultTap?: string;
  repos?: Record<string, string>;
  formulas?: Record<string, string>;
  installedReleases?: Record<string, string>;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
}

export type ExecFn = (
  bin: string,
  args: string[],
  options: { timeout: number; cwd?: string },
) => Promise<ExecResult>;

export type ProbeFn = (
  commandTarget: string,
  options?: { timeoutMs?: number },
) => Promise<McpProbeResult>;

export interface McpProbeResult {
  healthy: boolean;
  toolCount: number;
  tools: string[];
  serverName?: string;
  serverVersion?: string;
  error?: string;
}

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
}

export interface GitHubReleaseSummary {
  tagName: string;
  name?: string;
  htmlUrl?: string;
  publishedAt?: string;
  assets: GitHubReleaseAsset[];
}

export interface CheckMcpAppOptions {
  pluginId: string;
  tap?: string;
  githubRepo?: string;
}

export interface InstallMcpAppOptions {
  pluginId: string;
  mode?: 'install' | 'update';
  source?: 'auto' | 'bundled' | 'brew' | 'github-release';
  tap?: string;
  githubRepo?: string;
  autoConnect?: boolean;
}

export interface McpAppCheckResult {
  pluginId: string;
  name: string;
  installed: boolean;
  binaryPath: string;
  target: string;
  version: string;
  healthy: boolean;
  toolCount: number;
  tools: string[];
  probeError?: string;
  brewAvailable: boolean;
  brewPath: string;
  missingDeps: string[];
  configuredTap: string;
  configuredRepo: string;
  installedRelease: string;
  latestRelease: { tagName: string; htmlUrl?: string; publishedAt?: string } | null;
  updateAvailable: boolean;
  supportsBundled: boolean;
  detail: string;
}

export interface McpConnectorStoreLike {
  state: () => Array<{ id?: string; name?: string; kind?: string; target?: string }>;
  add: (value: { name: string; kind: 'command' | 'url'; target: string }) => Promise<unknown> | unknown;
}

export interface McpInstallerDeps {
  configDir?: string;
  homeDir?: string;
  desktopDir?: string;
  platform?: NodeJS.Platform;
  arch?: string;
  brewBin?: string;
  tarBin?: string;
  unzipBin?: string;
  nodeBin?: string;
  exec?: ExecFn;
  probe?: ProbeFn;
  fetchImpl?: typeof fetch;
  connectors?: McpConnectorStoreLike | null;
}

export interface McpAppInstallResult {
  ok: true;
  pluginId: string;
  mode: 'install' | 'update';
  method: 'bundled' | 'brew' | 'github-release' | 'detected';
  log: string[];
  status: McpAppCheckResult;
  connected: boolean;
}

function errorText(err: unknown, fallback = 'Unknown error'): string {
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (msg) return String(msg);
  }
  return err ? String(err) : fallback;
}

function expandHome(rawPath: string, homeDirPath = homedir()): string {
  if (rawPath === '~') return homeDirPath;
  if (rawPath.startsWith('~/')) return join(homeDirPath, rawPath.slice(2));
  return rawPath;
}

function resolveDefaultConfigDir(homeDirPath = homedir()): string {
  return join(homeDirPath, '.config', 'baryon');
}

function resolveDefaultDesktopDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  if (existsSync(join(here, 'graviton-mcp.mjs')) || existsSync(join(here, 'quark-mcp.mjs'))) {
    return here;
  }
  const built = resolve(here, '..', 'build-ts', 'desktop');
  if (existsSync(built)) return built;
  return here;
}

function defaultExec(bin: string, args: string[], { timeout, cwd }: { timeout: number; cwd?: string }): Promise<ExecResult> {
  return new Promise((resolvePromise, reject) => {
    execFile(
      bin,
      args,
      {
        timeout,
        ...(cwd ? { cwd } : {}),
        maxBuffer: 16 * 1024 * 1024,
        encoding: 'utf8',
      },
      (err, stdout = '', stderr = '') => {
        if (err) {
          const detail = [stderr.trim(), stdout.trim(), err.message].filter(Boolean).join('\n');
          reject(new Error(detail || `${bin} failed`));
          return;
        }
        resolvePromise({ stdout, stderr });
      },
    );
  });
}

function splitCommandArgs(target: string, homeDirPath: string): { bin: string; args: string[] } {
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < target.length; i += 1) {
    const ch = target[i];
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current) {
        parts.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current) parts.push(current);
  if (!parts.length) throw new Error('Empty MCP command target.');
  return {
    bin: expandHome(parts[0], homeDirPath),
    args: parts.slice(1).map(part => expandHome(part, homeDirPath)),
  };
}

export function resolveBrewBin(override?: string): string {
  if (override?.trim()) return override.trim();
  for (const candidate of ['/opt/homebrew/bin/brew', '/usr/local/bin/brew', '/home/linuxbrew/.linuxbrew/bin/brew']) {
    if (existsSync(candidate)) return candidate;
  }
  return '';
}

function resolveDepBin(name: string, homeDirPath: string): string {
  for (const candidate of [
    join(homeDirPath, '.local', 'bin', name),
    `/opt/homebrew/bin/${name}`,
    `/usr/local/bin/${name}`,
    `/usr/bin/${name}`,
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return '';
}

function resolveNodeBin(override?: string, homeDirPath = homedir()): string {
  if (override?.trim()) return override.trim();
  const candidates = [
    join(homeDirPath, '.local', 'bin', 'node'),
    '/opt/homebrew/bin/node',
    '/usr/local/bin/node',
    process.execPath,
  ];
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate) && !candidate.endsWith('.app/Contents/MacOS/Electron') && !basename(candidate).toLowerCase().includes('baryon')) {
      return candidate;
    }
  }
  return 'node';
}

function getRecipe(pluginId: string): McpAppRecipe {
  const id = String(pluginId || '').trim().toLowerCase();
  const recipe = MCP_APP_RECIPES[id];
  if (!recipe) {
    throw new Error(`Unsupported MCP app plugin: ${String(pluginId || '(empty)')}`);
  }
  return recipe;
}

function sanitizeTap(rawTap: unknown): string {
  if (rawTap === undefined || rawTap === null) return '';
  const trimmed = String(rawTap).trim();
  if (!trimmed) return '';
  if (!TAP_RE.test(trimmed)) {
    throw new Error('Invalid Homebrew tap format. Use owner/tap (e.g. yourname/tap).');
  }
  return trimmed;
}

function sanitizeRepo(rawRepo: unknown): string {
  if (rawRepo === undefined || rawRepo === null) return '';
  const trimmed = String(rawRepo).trim();
  if (!trimmed) return '';
  if (!REPO_RE.test(trimmed)) {
    throw new Error('Invalid GitHub repository format. Use owner/repo.');
  }
  return trimmed;
}

export async function loadMcpSources(configDir?: string): Promise<McpSourcesConfig> {
  const dir = configDir || resolveDefaultConfigDir();
  const filePath = join(dir, 'mcp-sources.json');
  if (!existsSync(filePath)) return {};
  try {
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as McpSourcesConfig;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveMcpSources(patch: McpSourcesConfig, configDir?: string): Promise<McpSourcesConfig> {
  const dir = configDir || resolveDefaultConfigDir();
  await mkdir(dir, { recursive: true });
  const current = await loadMcpSources(dir);
  const next: McpSourcesConfig = {
    defaultTap: patch.defaultTap !== undefined ? patch.defaultTap : current.defaultTap,
    repos: { ...(current.repos || {}), ...(patch.repos || {}) },
    formulas: { ...(current.formulas || {}), ...(patch.formulas || {}) },
    installedReleases: { ...(current.installedReleases || {}), ...(patch.installedReleases || {}) },
  };
  await writeFile(join(dir, 'mcp-sources.json'), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return next;
}

export async function probeMcpStdio(
  commandTarget: string,
  { timeoutMs = 8_000, homeDir = homedir() }: { timeoutMs?: number; homeDir?: string } = {},
): Promise<McpProbeResult> {
  const { bin, args } = splitCommandArgs(commandTarget, homeDir);
  if (bin.includes('/') && !existsSync(bin)) {
    return { healthy: false, toolCount: 0, tools: [], error: `Binary not found: ${bin}` };
  }

  return new Promise(resolveProbe => {
    let settled = false;
    let buffer = '';
    let serverName: string | undefined;
    let serverVersion: string | undefined;
    const stderrChunks: string[] = [];

    const finish = (res: McpProbeResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { child.kill(); } catch {}
      resolveProbe(res);
    };

    const child = spawn(bin, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: process.env,
    });

    const timer = setTimeout(() => {
      finish({
        healthy: false,
        toolCount: 0,
        tools: [],
        error: `Timed out waiting for MCP initialize/tools/list after ${timeoutMs}ms`,
      });
    }, timeoutMs);

    child.on('error', err => {
      finish({ healthy: false, toolCount: 0, tools: [], error: errorText(err) });
    });

    child.stderr?.on('data', (chunk: Buffer | string) => {
      if (stderrChunks.length < 10) stderrChunks.push(String(chunk));
    });

    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      buffer += chunk;
      let at: number;
      while ((at = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, at).trim();
        buffer = buffer.slice(at + 1);
        if (!line) continue;
        let msg: { id?: unknown; result?: unknown; error?: { message?: string } };
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        if (msg.id === 1) {
          if (msg.error) {
            finish({ healthy: false, toolCount: 0, tools: [], error: msg.error.message || 'initialize failed' });
            return;
          }
          const info = (msg.result as { serverInfo?: { name?: string; version?: string } } | undefined)?.serverInfo;
          serverName = info?.name;
          serverVersion = info?.version;
          child.stdin?.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
          child.stdin?.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })}\n`);
        } else if (msg.id === 2) {
          if (msg.error) {
            finish({ healthy: false, toolCount: 0, tools: [], error: msg.error.message || 'tools/list failed' });
            return;
          }
          const rawTools = (msg.result as { tools?: Array<{ name?: unknown }> } | undefined)?.tools;
          const tools = Array.isArray(rawTools)
            ? rawTools.map(t => (typeof t?.name === 'string' ? t.name : '')).filter(Boolean)
            : [];
          finish({
            healthy: true,
            toolCount: tools.length,
            tools,
            ...(serverName ? { serverName } : {}),
            ...(serverVersion ? { serverVersion } : {}),
          });
          return;
        }
      }
    });

    child.on('exit', code => {
      if (!settled) {
        const errDetail = stderrChunks.join('').trim() || `Process exited with code ${code ?? 'unknown'}`;
        finish({ healthy: false, toolCount: 0, tools: [], error: errDetail });
      }
    });

    child.stdin?.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'baryon-mcp-check', version: '1.0.0' },
        },
      })}\n`,
    );
  });
}

async function fetchLatestGitHubRelease(
  repo: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GitHubReleaseSummary | null> {
  if (!REPO_RE.test(repo)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'baryon-mcp-installer',
    };
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      tag_name?: string;
      name?: string;
      html_url?: string;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
    };
    if (!json.tag_name) return null;
    const assets: GitHubReleaseAsset[] = Array.isArray(json.assets)
      ? json.assets
          .filter(a => typeof a?.name === 'string' && typeof a?.browser_download_url === 'string')
          .map(a => ({ name: String(a.name), browser_download_url: String(a.browser_download_url), size: a.size }))
      : [];
    return {
      tagName: json.tag_name,
      ...(json.name ? { name: json.name } : {}),
      ...(json.html_url ? { htmlUrl: json.html_url } : {}),
      ...(json.published_at ? { publishedAt: json.published_at } : {}),
      assets,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function detectInstalledBinary(recipe: McpAppRecipe, homeDirPath: string): string {
  for (const raw of recipe.detectPaths) {
    const resolved = expandHome(raw, homeDirPath);
    if (existsSync(resolved)) return resolved;
  }
  const pathFallback = resolveDepBin(recipe.binName, homeDirPath);
  return pathFallback;
}

function buildEffectiveTarget(recipe: McpAppRecipe, detectedPath: string): string {
  if (!detectedPath) return recipe.defaultTarget;
  if (recipe.id === 'stratus') {
    const hasFlag = recipe.defaultTarget.includes('--mcp');
    return hasFlag ? `${detectedPath} --mcp` : detectedPath;
  }
  if (recipe.id === 'proton') {
    return detectedPath;
  }
  return recipe.defaultTarget;
}

export async function checkMcpApp(
  options: CheckMcpAppOptions,
  deps: McpInstallerDeps = {},
): Promise<McpAppCheckResult> {
  const recipe = getRecipe(options.pluginId);
  const homeDirPath = deps.homeDir || homedir();
  const configDir = deps.configDir || resolveDefaultConfigDir(homeDirPath);
  const exec = deps.exec || defaultExec;
  const fetchImpl = deps.fetchImpl || fetch;

  const tapInput = sanitizeTap(options.tap);
  const repoInput = sanitizeRepo(options.githubRepo);
  if (tapInput || repoInput) {
    await saveMcpSources(
      {
        ...(tapInput ? { defaultTap: tapInput } : {}),
        ...(repoInput ? { repos: { [recipe.id]: repoInput } } : {}),
      },
      configDir,
    );
  }

  const sources = await loadMcpSources(configDir);
  const configuredTap = tapInput || sources.defaultTap || '';
  const configuredRepo = repoInput || sources.repos?.[recipe.id] || '';
  const installedRelease = sources.installedReleases?.[recipe.id] || '';

  const binaryPath = detectInstalledBinary(recipe, homeDirPath);
  const installed = Boolean(binaryPath);
  const target = buildEffectiveTarget(recipe, binaryPath);

  const brewPath = resolveBrewBin(deps.brewBin);
  const brewAvailable = Boolean(brewPath);
  const missingDeps: string[] = [];
  if (recipe.depBinaries) {
    for (const depBin of recipe.depBinaries) {
      if (!resolveDepBin(depBin, homeDirPath)) missingDeps.push(depBin);
    }
  }

  let version = '';
  if (installed && recipe.versionArgs.length > 0 && !recipe.bundledScript) {
    const verRes = await exec(binaryPath, [...recipe.versionArgs], { timeout: 5_000 }).catch(() => null);
    if (verRes) {
      version = (verRes.stdout || verRes.stderr).split(/\r?\n/)[0]?.trim() || '';
    }
  }

  const targetForProbe = binaryPath && recipe.id !== 'stratus' ? binaryPath : target;
  const [probeRes, release] = await Promise.all([
    installed
      ? (deps.probe || probeMcpStdio)(targetForProbe, { timeoutMs: 8_000, homeDir: homeDirPath })
      : Promise.resolve({ healthy: false, toolCount: 0, tools: [], error: 'Not installed' } as McpProbeResult),
    configuredRepo ? fetchLatestGitHubRelease(configuredRepo, fetchImpl) : Promise.resolve(null),
  ]);

  if (!version && probeRes.serverVersion) {
    version = probeRes.serverVersion;
  }

  const updateAvailable = Boolean(
    installed &&
      release?.tagName &&
      (!installedRelease || installedRelease.replace(/^v/, '') !== release.tagName.replace(/^v/, '')),
  );

  let detail = '';
  if (!installed) {
    detail = recipe.bundledScript
      ? `Not installed yet — ready for one-click install (${recipe.bundledScript}).`
      : 'Not installed on this Mac — enter a Homebrew tap or GitHub repo to install.';
  } else if (probeRes.healthy) {
    detail = `${probeRes.toolCount} MCP tool${probeRes.toolCount === 1 ? '' : 's'} ready`;
    if (missingDeps.length) detail += ` (missing optional tools: ${missingDeps.join(', ')})`;
    if (updateAvailable && release) detail += ` · Update ${release.tagName} available`;
  } else {
    detail = `Installed at ${binaryPath}, probe failed: ${probeRes.error || 'unresponsive'}`;
  }

  return {
    pluginId: recipe.id,
    name: recipe.name,
    installed,
    binaryPath,
    target,
    version,
    healthy: probeRes.healthy,
    toolCount: probeRes.toolCount,
    tools: probeRes.tools,
    ...(probeRes.error && !probeRes.healthy ? { probeError: probeRes.error } : {}),
    brewAvailable,
    brewPath,
    missingDeps,
    configuredTap,
    configuredRepo,
    installedRelease,
    latestRelease: release
      ? {
          tagName: release.tagName,
          ...(release.htmlUrl ? { htmlUrl: release.htmlUrl } : {}),
          ...(release.publishedAt ? { publishedAt: release.publishedAt } : {}),
        }
      : null,
    updateAvailable,
    supportsBundled: Boolean(recipe.bundledScript),
    detail,
  };
}

function scoreReleaseAsset(
  asset: GitHubReleaseAsset,
  recipe: McpAppRecipe,
  platform: NodeJS.Platform,
  arch: string,
): number {
  const lower = asset.name.toLowerCase();
  if (lower.endsWith('.sha256') || lower.endsWith('.sig') || lower.endsWith('.asc') || lower.endsWith('.txt')) {
    return -100;
  }
  let score = 0;
  if (platform === 'darwin') {
    if (lower.includes('darwin') || lower.includes('macos') || lower.includes('mac') || lower.includes('apple')) score += 20;
    if (lower.includes('linux') || lower.includes('windows') || lower.endsWith('.exe') || lower.endsWith('.deb') || lower.endsWith('.appimage')) score -= 50;
  } else if (platform === 'linux') {
    if (lower.includes('linux')) score += 20;
    if (lower.includes('darwin') || lower.includes('macos') || lower.endsWith('.dmg') || lower.endsWith('.exe')) score -= 50;
  }
  if (arch === 'arm64' && (lower.includes('arm64') || lower.includes('aarch64') || lower.includes('universal'))) score += 15;
  else if (arch === 'x64' && (lower.includes('x86_64') || lower.includes('amd64') || lower.includes('x64') || lower.includes('universal'))) score += 15;

  for (const hint of recipe.releaseAssetHints) {
    if (lower.includes(hint.toLowerCase())) {
      score += 12;
      break;
    }
  }
  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) score += 8;
  else if (lower.endsWith('.zip')) score += 6;
  return score;
}

async function findExtractedBinary(dir: string, names: readonly string[]): Promise<string> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isFile() && names.includes(entry.name)) return full;
    if (entry.isDirectory()) {
      const nested = await findExtractedBinary(full, names);
      if (nested) return nested;
    }
  }
  return '';
}

async function ensureConnectorRegistered(
  store: McpConnectorStoreLike | null | undefined,
  name: string,
  target: string,
): Promise<boolean> {
  if (!store || typeof store.add !== 'function') return false;
  const list = typeof store.state === 'function' ? store.state() : [];
  const exists = list.some(c => (c.name || '').toLowerCase() === name.toLowerCase() || (c.target || '').trim() === target.trim());
  if (exists) return true;
  await store.add({ name, kind: 'command', target });
  return true;
}

export async function installOrUpdateMcpApp(
  options: InstallMcpAppOptions,
  deps: McpInstallerDeps = {},
): Promise<McpAppInstallResult> {
  const recipe = getRecipe(options.pluginId);
  const mode: 'install' | 'update' = options.mode === 'update' ? 'update' : 'install';
  const requestedSource = options.source || 'auto';
  const homeDirPath = deps.homeDir || homedir();
  const configDir = deps.configDir || resolveDefaultConfigDir(homeDirPath);
  const desktopDir = deps.desktopDir || resolveDefaultDesktopDir();
  const platform = deps.platform || process.platform;
  const arch = deps.arch || process.arch;
  const exec = deps.exec || defaultExec;
  const fetchImpl = deps.fetchImpl || fetch;

  const tapInput = sanitizeTap(options.tap);
  const repoInput = sanitizeRepo(options.githubRepo);
  if (tapInput || repoInput) {
    await saveMcpSources(
      {
        ...(tapInput ? { defaultTap: tapInput } : {}),
        ...(repoInput ? { repos: { [recipe.id]: repoInput } } : {}),
      },
      configDir,
    );
  }

  const sources = await loadMcpSources(configDir);
  const effectiveTap = tapInput || sources.defaultTap || '';
  const effectiveRepo = repoInput || sources.repos?.[recipe.id] || '';
  const brewPath = resolveBrewBin(deps.brewBin);
  const log: string[] = [];

  let method: 'bundled' | 'brew' | 'github-release' | 'detected';

  const canUseBundled = Boolean(recipe.bundledScript) && (requestedSource === 'auto' || requestedSource === 'bundled');
  const canUseBrew = Boolean(brewPath) && Boolean(effectiveTap) && (requestedSource === 'brew' || requestedSource === 'auto');
  const canUseRelease = Boolean(effectiveRepo) && (requestedSource === 'github-release' || requestedSource === 'auto');
  const existingBinary = detectInstalledBinary(recipe, homeDirPath);

  if (canUseBundled && recipe.bundledScript && recipe.bundledExportName) {
    method = 'bundled';
    const libDir = join(homeDirPath, '.local', 'lib', 'baryon-mcp');
    const binDir = join(homeDirPath, '.local', 'bin');
    await mkdir(libDir, { recursive: true });
    await mkdir(binDir, { recursive: true });

    const filesToCopy = [recipe.bundledScript, ...(recipe.bundledSupportFiles || [])];
    for (const fileName of filesToCopy) {
      const srcPath = join(desktopDir, fileName);
      if (!existsSync(srcPath)) {
        throw new Error(`Bundled MCP script missing: ${srcPath}`);
      }
      await copyFile(srcPath, join(libDir, fileName));
    }

    const runnerName = `run-${recipe.binName}.mjs`;
    const runnerPath = join(libDir, runnerName);
    await writeFile(
      runnerPath,
      `import { ${recipe.bundledExportName} } from './${recipe.bundledScript}';\nconst server = ${recipe.bundledExportName}();\nawait server.closed;\n`,
      'utf8',
    );

    const nodeBin = resolveNodeBin(deps.nodeBin, homeDirPath);
    const wrapperPath = join(binDir, recipe.binName);
    await writeFile(
      wrapperPath,
      `#!/bin/sh\nexec "${nodeBin}" "${runnerPath}" "$@"\n`,
      'utf8',
    );
    await chmod(wrapperPath, 0o755);
    log.push(`Installed bundled ${recipe.binName} -> ${wrapperPath}`);

    if (recipe.brewDeps?.length && brewPath) {
      for (const dep of recipe.brewDeps) {
        if (!FORMULA_RE.test(dep)) continue;
        const depNeeded = mode === 'update' || recipe.depBinaries?.some(b => !resolveDepBin(b, homeDirPath));
        if (depNeeded) {
          const cmd = mode === 'update' ? 'upgrade' : 'install';
          log.push(`Running: brew ${cmd} ${dep}`);
          const res = await exec(brewPath, [cmd, dep], { timeout: 180_000 }).catch(err => {
            log.push(`brew ${cmd} ${dep} warning: ${errorText(err)}`);
            return null;
          });
          if (res?.stdout?.trim()) log.push(res.stdout.trim());
        }
      }
    }
  } else if (canUseBrew && brewPath && effectiveTap) {
    method = 'brew';
    const tapListRes = await exec(brewPath, ['tap'], { timeout: 15_000 }).catch(() => ({ stdout: '', stderr: '' }));
    const taps = new Set(tapListRes.stdout.split(/\r?\n/).map(s => s.trim()).filter(Boolean));
    if (!taps.has(effectiveTap)) {
      log.push(`Running: brew tap ${effectiveTap}`);
      await exec(brewPath, ['tap', effectiveTap], { timeout: 60_000 });
    }
    const pkgName = recipe.brewCask || recipe.brewFormula || recipe.id;
    if (!FORMULA_RE.test(pkgName)) throw new Error(`Invalid formula name: ${pkgName}`);
    const qualified = `${effectiveTap}/${pkgName}`;
    const args: string[] = [mode === 'update' ? 'upgrade' : 'install'];
    if (recipe.brewCask) args.push('--cask');
    args.push(qualified);
    log.push(`Running: brew ${args.join(' ')}`);
    const brewRes = await exec(brewPath, args, { timeout: 300_000 });
    if (brewRes.stdout.trim()) log.push(brewRes.stdout.trim());
  } else if (canUseRelease && effectiveRepo) {
    method = 'github-release';
    log.push(`Fetching latest release from github.com/${effectiveRepo}...`);
    const release = await fetchLatestGitHubRelease(effectiveRepo, fetchImpl);
    if (!release) {
      throw new Error(`Could not fetch latest GitHub release for ${effectiveRepo}.`);
    }
    const ranked = release.assets
      .map(asset => ({ asset, score: scoreReleaseAsset(asset, recipe, platform, arch) }))
      .sort((a, b) => b.score - a.score);
    const chosen = ranked[0];
    if (!chosen || chosen.score < 0) {
      throw new Error(`No compatible ${platform}/${arch} release asset found in ${effectiveRepo} (${release.tagName}).`);
    }
    log.push(`Downloading ${chosen.asset.name} (${release.tagName})...`);
    const dlRes = await fetchImpl(chosen.asset.browser_download_url, {
      headers: {
        'User-Agent': 'baryon-mcp-installer',
        ...(process.env.GITHUB_TOKEN || process.env.GH_TOKEN
          ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN || process.env.GH_TOKEN}` }
          : {}),
      },
    });
    if (!dlRes.ok) {
      throw new Error(`Download failed (${dlRes.status}) for ${chosen.asset.name}`);
    }
    const bytes = new Uint8Array(await dlRes.arrayBuffer());
    const workTmp = await mkdtemp(join(tmpdir(), 'baryon-mcp-dl-'));
    try {
      const archivePath = join(workTmp, chosen.asset.name);
      await writeFile(archivePath, bytes);
      const binDir = join(homeDirPath, '.local', 'bin');
      await mkdir(binDir, { recursive: true });
      const destBin = join(binDir, recipe.binName);

      const lowerName = chosen.asset.name.toLowerCase();
      let sourceBinPath = '';
      if (lowerName.endsWith('.tar.gz') || lowerName.endsWith('.tgz')) {
        const extractDir = join(workTmp, 'extract');
        await mkdir(extractDir, { recursive: true });
        await exec(deps.tarBin || '/usr/bin/tar', ['-xzf', archivePath, '-C', extractDir], { timeout: 60_000 });
        sourceBinPath = await findExtractedBinary(extractDir, [recipe.binName, recipe.id, recipe.name]);
      } else if (lowerName.endsWith('.zip')) {
        const extractDir = join(workTmp, 'extract');
        await mkdir(extractDir, { recursive: true });
        await exec(deps.unzipBin || '/usr/bin/unzip', ['-q', archivePath, '-d', extractDir], { timeout: 60_000 });
        sourceBinPath = await findExtractedBinary(extractDir, [recipe.binName, recipe.id, recipe.name]);
      } else {
        sourceBinPath = archivePath;
      }

      if (!sourceBinPath || !existsSync(sourceBinPath)) {
        throw new Error(`Archive ${chosen.asset.name} did not contain ${recipe.binName}.`);
      }
      await copyFile(sourceBinPath, destBin);
      await chmod(destBin, 0o755);
      await saveMcpSources({ installedReleases: { [recipe.id]: release.tagName } }, configDir);
      log.push(`Installed ${recipe.binName} (${release.tagName}) -> ${destBin}`);
    } finally {
      await rm(workTmp, { recursive: true, force: true });
    }
  } else if (existingBinary && mode === 'install') {
    method = 'detected';
    log.push(`Detected existing ${recipe.name} binary at ${existingBinary}`);
  } else {
    throw new Error(
      `No automated install source configured for ${recipe.name}. Enter a Homebrew tap (owner/tap) or GitHub Releases repo (owner/${recipe.defaultRepoName}) first.`,
    );
  }

  const status = await checkMcpApp(
    { pluginId: recipe.id, tap: effectiveTap || undefined, githubRepo: effectiveRepo || undefined },
    deps,
  );
  if (status.healthy) {
    log.push(`Verified ${status.toolCount} MCP tool${status.toolCount === 1 ? '' : 's'}.`);
  } else if (status.probeError) {
    log.push(`Health check note: ${status.probeError}`);
  }

  const connected =
    options.autoConnect !== false && status.installed
      ? await ensureConnectorRegistered(deps.connectors, recipe.id, status.target)
      : false;
  if (connected) log.push(`Connected ${recipe.name} MCP in Baryon.`);

  return {
    ok: true,
    pluginId: recipe.id,
    mode,
    method,
    log,
    status,
    connected,
  };
}
