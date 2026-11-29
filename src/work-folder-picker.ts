// T3-inspired command-palette modal for starting or converting a work session:
// Sources menu (New project, Local folder, SSH Host, Git URL, GitHub repository, plus Recent folders)
// and fast keyboard-driven Local/SSH directory browser.

export interface WorkFolderItem {
  path: string;
  name?: string;
  group?: string;
  default?: boolean;
  recent?: boolean;
  repo?: boolean;
  source?: string;
}

export interface GroupedWorkFolders {
  recent: WorkFolderItem[];
  repos: WorkFolderItem[];
}

export interface PathBreadcrumb {
  label: string;
  path: string;
}

export interface SshDirEntry {
  name: string;
  path: string;
  isRepo?: boolean;
}

export interface SshDirListing {
  ok?: boolean;
  host?: string;
  via?: string;
  home?: string;
  path?: string;
  parent?: string | null;
  canWorkHere?: boolean;
  isRepo?: boolean;
  error?: string;
  entries?: SshDirEntry[];
}

export interface WorkFolderPickerApi {
  miniBrowseDir?: (options?: { path?: string; host?: string; showHidden?: boolean }) => Promise<SshDirListing | null | undefined>;
  workCreateProject?: (options?: { name: string; parentDir?: string }) => Promise<{ ok?: boolean; path?: string } | null | undefined>;
  workCloneRepo?: (options?: { target: string; kind?: 'url' | 'github'; parentDir?: string; name?: string }) => Promise<{ ok?: boolean; path?: string } | null | undefined>;
  workPickNativeFolder?: (options?: { defaultPath?: string }) => Promise<string | null | undefined>;
  state?: () => Promise<{ workFolders?: WorkFolderItem[] } | null | undefined>;
}

export interface CreateWorkFolderPickerOptions {
  api?: WorkFolderPickerApi | null;
  onError?: (message: string) => void;
}

export type WorkFolderPickerTab = 'sources' | 'browse' | 'ssh-host' | 'repos' | 'ssh' | 'new-project' | 'git-url' | 'github';

export interface PickWorkFolderOptions {
  title?: string;
  confirmLabel?: string;
  initialFolders?: WorkFolderItem[];
  allowScratch?: boolean;
  initialTab?: WorkFolderPickerTab | string;
  isRemote?: boolean;
}

export interface WorkFolderPicker {
  pick: (options?: PickWorkFolderOptions) => Promise<string | null>;
}

interface ScoredWorkFolder {
  item: WorkFolderItem;
  score: number;
  name: string;
}

type PickerView = 'sources' | 'browse' | 'new-project' | 'git-url' | 'github';

interface SourceOption {
  id: 'new-project' | 'browse' | 'ssh-host' | 'git-url' | 'github';
  title: string;
  subtitle: string;
  icon: string;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || String(err);
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (msg) return String(msg);
  }
  return String(err);
}

export function filterWorkFolders(folders: WorkFolderItem[] = [], query = ''): WorkFolderItem[] {
  const list = Array.isArray(folders) ? folders.filter(item => typeof item?.path === 'string' && item.path) : [];
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return [...list];

  const scored: ScoredWorkFolder[] = [];
  for (const item of list) {
    const name = String(item.name || item.path.split('/').filter(Boolean).at(-1) || item.path).toLowerCase();
    const group = String(item.group || '').toLowerCase();
    const full = item.path.toLowerCase();
    let score = -1;
    if (name === q) score = 0;
    else if (name.startsWith(q)) score = 1;
    else if (name.includes(q)) score = 2;
    else if (group.includes(q) || full.includes(q)) score = 3;
    if (score >= 0) scored.push({ item, score, name });
  }

  scored.sort((a, b) =>
    a.score - b.score
    || (b.item.default === true ? 1 : 0) - (a.item.default === true ? 1 : 0)
    || ((b.item.recent || b.item.source === 'recent') ? 1 : 0) - ((a.item.recent || a.item.source === 'recent') ? 1 : 0)
    || a.name.localeCompare(b.name));
  return scored.map(entry => entry.item);
}

export function groupWorkFolders(folders: WorkFolderItem[] = []): GroupedWorkFolders {
  const recent: WorkFolderItem[] = [];
  const repos: WorkFolderItem[] = [];
  for (const item of Array.isArray(folders) ? folders : []) {
    if (!item?.path) continue;
    if (item.default || item.recent || item.source === 'recent') recent.push(item);
    else repos.push(item);
  }
  return { recent, repos };
}

export function buildPathBreadcrumbs(currentPath = '', home = ''): PathBreadcrumb[] {
  const clean = String(currentPath ?? '').replace(/\/+$/, '') || (String(currentPath).startsWith('/') ? '/' : '');
  const cleanHome = String(home ?? '').replace(/\/+$/, '');
  if (!clean) return [];

  const crumbs: PathBreadcrumb[] = [];
  if (cleanHome && (clean === cleanHome || clean.startsWith(`${cleanHome}/`))) {
    crumbs.push({ label: '~', path: cleanHome });
    const tail = clean.slice(cleanHome.length).split('/').filter(Boolean);
    let acc = cleanHome;
    for (const seg of tail) {
      acc = `${acc}/${seg}`;
      crumbs.push({ label: seg, path: acc });
    }
    return crumbs;
  }

  if (clean.startsWith('/')) {
    crumbs.push({ label: '/', path: '/' });
    let acc = '';
    for (const seg of clean.split('/').filter(Boolean)) {
      acc = `${acc}/${seg}`;
      crumbs.push({ label: seg, path: acc });
    }
    return crumbs;
  }

  return [{ label: clean, path: clean }];
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== '') node.textContent = text;
  return node;
};

function abbreviateHome(fullPath: string, home = ''): string {
  const clean = String(fullPath || '').replace(/\/+$/, '');
  if (!clean) return '~/';
  const cleanHome = String(home || '').replace(/\/+$/, '');
  if (cleanHome && (clean === cleanHome || clean.startsWith(`${cleanHome}/`))) {
    const tail = clean.slice(cleanHome.length).replace(/^\/+/, '');
    return tail ? `~/${tail}/` : '~/';
  }
  const match = clean.match(/^\/Users\/[^/]+(?:\/(.*))?$/);
  if (match) return match[1] ? `~/${match[1]}/` : '~/';
  return `${clean}/`;
}

function inferHomeAndParent(folders: WorkFolderItem[]): { home: string; parent: string } {
  for (const item of folders) {
    const match = item.path.match(/^(\/Users\/[^/]+)/);
    if (match) {
      const home = match[1];
      const github = folders.find(f => f.path.startsWith(`${home}/Github/`));
      if (github) return { home, parent: `${home}/Github` };
      const group = String(item.group || '').split('/')[0];
      if (group) return { home, parent: `${home}/${group}` };
      return { home, parent: `${home}/Github` };
    }
  }
  return { home: '', parent: '~/Github' };
}

function inferRepoSlug(raw: string, kind: 'url' | 'github'): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '').replace(/\.git$/i, '');
  if (!trimmed) return kind === 'github' ? 'owner-repo' : 'repository';
  const tail = trimmed.split('/').pop()?.split(':').pop() || 'repository';
  return tail.replace(/[^A-Za-z0-9._-]/g, '-') || 'repository';
}

const ICON_BACK = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M12.5 8H3.5M7.5 4 3.5 8l4 4" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_NEW_PROJECT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H9l2 2h7.5A2.5 2.5 0 0 1 21 8.5v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 6.5v11A2.5 2.5 0 0 0 5.5 20H11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15.5" cy="14.5" r="2" stroke="currentColor" stroke-width="1.5"/><circle cx="20" cy="19" r="2" stroke="currentColor" stroke-width="1.5"/><path d="M15.5 16.5V21M15.5 17.8c0-1 4.5-.6 4.5-1.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
const ICON_LOCAL_FOLDER = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H9l2 2h7.5A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 10.5v5M9.5 13h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const ICON_SSH = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="m7.5 10 3 2.5-3 2.5M12.5 15h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_GIT_URL = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10.5 13.5a4.5 4.5 0 0 0 6.4.4l2.1-2.1a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/><path d="M13.5 10.5a4.5 4.5 0 0 0-6.4-.4L5 12.2a4.5 4.5 0 0 0 6.4 6.4l1.1-1.1" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/></svg>';
const ICON_GITHUB = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-1.04-.01-1.89-2.78.62-3.37-1.21-3.37-1.21-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.56 2.35 1.11 2.92.85.09-.66.35-1.11.63-1.36-2.22-.26-4.55-1.14-4.55-5.07 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.5.35 1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.94-2.34 4.8-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z"/></svg>';
const ICON_FOLDER = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H9l2 2h7.5A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/></svg>';
const ICON_UP = '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M12.5 11.5h-5A1.5 1.5 0 0 1 6 10V3.5M6 3.5 3.5 6M6 3.5 8.5 6" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const SOURCES: readonly SourceOption[] = [
  { id: 'new-project', title: 'New project', subtitle: 'Start a new Git repository from a name', icon: ICON_NEW_PROJECT },
  { id: 'browse', title: 'Local folder', subtitle: 'Browse a folder on disk', icon: ICON_LOCAL_FOLDER },
  { id: 'ssh-host', title: 'SSH Host', subtitle: 'Browse projects on mini or an SSH host', icon: ICON_SSH },
  { id: 'git-url', title: 'Git URL', subtitle: 'Clone from a remote URL', icon: ICON_GIT_URL },
  { id: 'github', title: 'GitHub repository', subtitle: 'Clone GitHub owner/repo', icon: ICON_GITHUB },
];

export function createWorkFolderPicker({
  api,
  onError = () => {},
}: CreateWorkFolderPickerOptions = {}): WorkFolderPicker {
  let dialog: HTMLDialogElement | null = null;
  let activeResolve: ((value: string | null) => void) | null = null;

  const ensureDialog = (): HTMLDialogElement => {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.className = 'wfp-dialog';
    dialog.tabIndex = -1;
    dialog.setAttribute('aria-label', 'New work session');
    document.body.append(dialog);
    return dialog;
  };

  function finish(value: string | null): void {
    const resolve = activeResolve;
    activeResolve = null;
    if (dialog?.open) dialog.close();
    if (resolve) resolve(value ?? null);
  }

  async function pick({
    initialFolders = [],
    allowScratch = true,
    initialTab = 'sources',
    isRemote = false,
  }: PickWorkFolderOptions = {}): Promise<string | null> {
    if (activeResolve) finish(null);

    const dlg = ensureDialog();
    let folders: WorkFolderItem[] = Array.isArray(initialFolders) ? [...initialFolders] : [];
    const inferred = inferHomeAndParent(folders);

    let view: PickerView = initialTab === 'ssh' || initialTab === 'browse' || initialTab === 'ssh-host'
      ? 'browse'
      : initialTab === 'new-project' || initialTab === 'git-url' || initialTab === 'github'
        ? initialTab
        : 'sources';

    // Root search state
    let searchQuery = '';
    let activeIdx = 0;

    // Directory browser state (`browseSshHost === ''` means local or already-paired remote)
    let browseSshHost = initialTab === 'ssh' || initialTab === 'ssh-host' ? 'mini' : '';
    let browseReturnView: PickerView = 'sources';
    let browsePickParent = false;
    let browseLoading = false;
    let browseError = '';
    let browseListing: SshDirListing | null = null;
    let browseFilter = '';
    let browseSeq = 0;
    let browseActiveIdx = 0;

    // Form views state (`new-project`, `git-url`, `github`)
    let projectName = '';
    let cloneTarget = '';
    let destinationDir = inferred.parent;
    let formError = '';
    let submitting = false;

    return new Promise<string | null>(resolve => {
      activeResolve = resolve;
      let closed = false;

      dlg.replaceChildren();
      const shell = el('div', 'wfp-shell');

      // Top header bar
      const header = el('div', 'wfp-header');
      const backBtn = el('button', 'wfp-back-btn');
      backBtn.type = 'button';
      backBtn.setAttribute('aria-label', 'Back');
      backBtn.innerHTML = ICON_BACK;

      const headerMain = el('div', 'wfp-header-main');
      const headerRight = el('div', 'wfp-header-right');
      header.append(backBtn, headerMain, headerRight);

      // Search input (used on `sources`)
      const searchInput = el('input', 'wfp-search-input');
      searchInput.type = 'search';
      searchInput.placeholder = 'Search...';
      searchInput.autocomplete = 'off';
      searchInput.spellcheck = false;

      const sshHostInput = el('input', 'wfp-ssh-host-input');
      sshHostInput.type = 'text';
      sshHostInput.autocomplete = 'off';
      sshHostInput.spellcheck = false;
      sshHostInput.placeholder = 'mini';
      sshHostInput.setAttribute('aria-label', 'SSH host');

      const browsePathPill = el('span', 'wfp-path-title');

      const actionBtn = el('button', 'wfp-action-btn');
      actionBtn.type = 'button';

      // Body
      const body = el('div', 'wfp-body');

      // Footer bar
      const footer = el('div', 'wfp-footer');
      const footerHints = el('div', 'wfp-hints');
      footerHints.innerHTML =
        '<span class="wfp-hint"><kbd>↑</kbd><kbd>↓</kbd><span>Navigate</span></span>'
        + '<span class="wfp-hint"><kbd>Enter</kbd><span>Select</span></span>'
        + '<span class="wfp-hint"><kbd>Backspace</kbd><span>Back</span></span>'
        + '<span class="wfp-hint"><kbd>Esc</kbd><span>Close</span></span>';

      const finderBtn = el('button', 'wfp-footer-link', 'Open in Finder');
      finderBtn.type = 'button';
      const footerTag = el('span', 'wfp-footer-tag');
      footerTag.hidden = true;
      footer.append(footerHints, finderBtn, footerTag);

      shell.append(header, body, footer);
      dlg.append(shell);

      type RowAction = () => void | Promise<void>;
      let currentRowActions: RowAction[] = [];

      const closePicker = (value: string | null): void => {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKeyDown, true);
        finish(value);
      };

      const homeBase = (): string => browseListing?.home || inferred.home;

      const setActionButton = (label: string, kbdText: string, disabled: boolean, handler: () => void): void => {
        headerRight.replaceChildren();
        actionBtn.replaceChildren(el('span', '', label));
        if (kbdText) {
          const kbd = el('kbd', 'wfp-btn-kbd', kbdText);
          actionBtn.append(kbd);
        }
        actionBtn.disabled = disabled || submitting;
        actionBtn.onclick = handler;
        headerRight.append(actionBtn);
      };

      const setActiveIndex = (idx: number, container: HTMLElement | null, isBrowse = false): void => {
        if (isBrowse) browseActiveIdx = idx;
        else activeIdx = idx;
        if (!container) return;
        let activeRow: HTMLElement | null = null;
        for (const node of container.querySelectorAll<HTMLElement>('[data-index]')) {
          const hit = Number(node.dataset.index) === idx;
          node.classList.toggle('is-active', hit);
          if (hit) activeRow = node;
        }
        activeRow?.scrollIntoView({ block: 'nearest' });
      };

      const renderSourcesView = (): void => {
        headerMain.replaceChildren(searchInput);
        headerRight.replaceChildren();
        backBtn.classList.toggle('is-root', true);
        backBtn.title = 'Close';
        finderBtn.hidden = true;
        footerTag.hidden = true;

        const q = searchQuery.trim().toLowerCase();
        const visibleSources = q
          ? SOURCES.filter(s => s.title.toLowerCase().includes(q) || s.subtitle.toLowerCase().includes(q))
          : [...SOURCES];

        const allRecent = q
          ? filterWorkFolders(folders, q)
          : folders.filter(f => f.default || f.recent || f.source === 'recent').slice(0, 6);
        const recentToShow = allRecent.slice(0, q ? 20 : 6);

        currentRowActions = [];
        body.replaceChildren();

        const list = el('div', 'wfp-list');
        if (visibleSources.length) {
          list.append(el('div', 'wfp-section-label', 'Sources'));
          for (const source of visibleSources) {
            const idx = currentRowActions.length;
            const action: RowAction = () => openSource(source.id);
            currentRowActions.push(action);

            const row = el('button', 'wfp-source-row');
            row.type = 'button';
            row.dataset.index = String(idx);

            const icon = el('span', 'wfp-row-icon');
            icon.innerHTML = source.icon;
            const copy = el('div', 'wfp-row-copy');
            copy.append(
              el('div', 'wfp-row-title', source.title),
              el('div', 'wfp-row-sub', source.subtitle),
            );
            row.append(icon, copy);
            row.onmouseenter = () => setActiveIndex(idx, list, false);
            row.onclick = () => void action();
            list.append(row);
          }
        }

        if (recentToShow.length) {
          list.append(el('div', 'wfp-section-label', q ? 'Matching folders' : 'Recent'));
          for (const folder of recentToShow) {
            const idx = currentRowActions.length;
            const action: RowAction = () => closePicker(folder.path);
            currentRowActions.push(action);

            const row = el('button', 'wfp-dir-row');
            row.type = 'button';
            row.dataset.index = String(idx);

            const icon = el('span', 'wfp-dir-icon');
            icon.innerHTML = ICON_FOLDER;
            const nameText = folder.name || folder.path.split('/').filter(Boolean).at(-1) || folder.path;
            const name = el('span', 'wfp-dir-name', nameText);
            const pathHint = el('span', 'wfp-dir-path', abbreviateHome(folder.path, homeBase()).replace(/\/$/, ''));
            row.append(icon, name, pathHint);
            row.onmouseenter = () => setActiveIndex(idx, list, false);
            row.onclick = () => void action();
            list.append(row);
          }
        }

        if (allowScratch && !q) {
          const idx = currentRowActions.length;
          const action: RowAction = () => closePicker('scratch');
          currentRowActions.push(action);
          const row = el('button', 'wfp-dir-row');
          row.type = 'button';
          row.dataset.index = String(idx);
          const icon = el('span', 'wfp-dir-icon');
          icon.innerHTML = ICON_LOCAL_FOLDER;
          row.append(icon, el('span', 'wfp-dir-name', 'Fairy Scratch'), el('span', 'wfp-dir-path', 'Temporary sandbox'));
          row.onmouseenter = () => setActiveIndex(idx, list, false);
          row.onclick = () => void action();
          list.append(row);
        }

        if (!currentRowActions.length) {
          list.append(el('div', 'wfp-empty', 'No matching sources or folders.'));
        }

        if (activeIdx >= currentRowActions.length) activeIdx = Math.max(0, currentRowActions.length - 1);
        for (const node of list.querySelectorAll<HTMLElement>('[data-index]')) {
          node.classList.toggle('is-active', Number(node.dataset.index) === activeIdx);
        }

        body.append(list);
      };

      const renderBrowseView = (): void => {
        backBtn.classList.toggle('is-root', false);
        backBtn.title = 'Back to sources';
        const usingSsh = Boolean(browseSshHost);
        finderBtn.hidden = usingSsh || isRemote || browsePickParent || typeof api?.workPickNativeFolder !== 'function';
        footerTag.hidden = !usingSsh;
        if (usingSsh) {
          footerTag.textContent = browseListing?.via && browseListing.via !== 'local'
            ? `SSH · ${browseListing.host || browseSshHost}`
            : `SSH · ${browseSshHost}`;
        }

        const displayPath = browseListing?.path
          ? abbreviateHome(browseListing.path, browseListing.home)
          : '~/';
        browsePathPill.textContent = displayPath;

        if (usingSsh) {
          sshHostInput.value = browseSshHost;
          const sep = el('span', 'wfp-ssh-sep', ':');
          headerMain.replaceChildren(sshHostInput, sep, browsePathPill);
        } else {
          headerMain.replaceChildren(browsePathPill);
        }
        if (browseFilter) {
          const filterBadge = el('span', 'wfp-filter-pill', `/${browseFilter}`);
          headerMain.append(filterBadge);
        }

        const currentTarget = browseListing?.path || '';
        const canAddCurrent = browsePickParent
          ? Boolean(currentTarget)
          : Boolean(currentTarget && browseListing?.canWorkHere);
        setActionButton(
          browsePickParent ? 'Use folder' : 'Add',
          '⌘ Enter',
          !canAddCurrent || browseLoading,
          () => {
            if (!canAddCurrent) return;
            if (browsePickParent) {
              destinationDir = currentTarget;
              browsePickParent = false;
              view = browseReturnView;
              render();
              return;
            }
            closePicker(currentTarget);
          },
        );

        currentRowActions = [];
        body.replaceChildren();

        if (browseError) {
          body.append(el('div', 'wfp-error', browseError));
        }

        const list = el('div', 'wfp-list');
        list.append(el('div', 'wfp-section-label', usingSsh ? `Directories on ${browseSshHost}` : 'Directories'));

        // Parent `..` row
        const parentIdx = currentRowActions.length;
        const goUp: RowAction = () => {
          if (browseListing?.parent) {
            void loadBrowseDir(browseListing.parent, browseSshHost);
          } else {
            browsePickParent = false;
            view = browseReturnView;
            render();
            if (view === 'sources') queueMicrotask(() => searchInput.focus());
          }
        };
        currentRowActions.push(goUp);

        const upRow = el('button', 'wfp-dir-row');
        upRow.type = 'button';
        upRow.dataset.index = String(parentIdx);
        const upIcon = el('span', 'wfp-dir-icon wfp-dir-icon-up');
        upIcon.innerHTML = ICON_UP;
        upRow.append(upIcon, el('span', 'wfp-dir-name', '..'));
        upRow.onmouseenter = () => setActiveIndex(parentIdx, list, true);
        upRow.onclick = () => void goUp();
        list.append(upRow);

        if (browseLoading && !browseListing?.entries?.length) {
          list.append(el('div', 'wfp-empty', usingSsh ? `Connecting to ${browseSshHost}…` : 'Loading directories…'));
        } else {
          const filter = browseFilter.trim().toLowerCase();
          const entries = (browseListing?.entries || []).filter(entry =>
            !filter || entry.name.toLowerCase().includes(filter));

          if (!entries.length) {
            list.append(el('div', 'wfp-empty', filter ? 'No matching subdirectories.' : 'No subdirectories in this folder.'));
          } else {
            for (const entry of entries) {
              const idx = currentRowActions.length;
              const enterDir: RowAction = () => { void loadBrowseDir(entry.path, browseSshHost); };
              currentRowActions.push(enterDir);

              const row = el('button', 'wfp-dir-row');
              row.type = 'button';
              row.dataset.index = String(idx);

              const icon = el('span', 'wfp-dir-icon');
              icon.innerHTML = ICON_FOLDER;
              const name = el('span', 'wfp-dir-name', entry.name);
              row.append(icon, name);

              if (entry.isRepo) {
                row.append(el('span', 'wfp-git-tag', 'git'));
              }

              row.onmouseenter = () => setActiveIndex(idx, list, true);
              row.onclick = () => void enterDir();
              list.append(row);
            }
          }
        }

        if (browseActiveIdx >= currentRowActions.length) browseActiveIdx = Math.max(0, currentRowActions.length - 1);
        for (const node of list.querySelectorAll<HTMLElement>('[data-index]')) {
          node.classList.toggle('is-active', Number(node.dataset.index) === browseActiveIdx);
        }

        body.append(list);
        if (document.activeElement !== sshHostInput) {
          queueMicrotask(() => dlg.focus({ preventScroll: true }));
        }
      };

      const renderFormView = (kind: 'new-project' | 'git-url' | 'github'): void => {
        backBtn.classList.toggle('is-root', false);
        backBtn.title = 'Back to sources';
        finderBtn.hidden = true;
        footerTag.hidden = true;
        currentRowActions = [];

        const titles = {
          'new-project': 'New project',
          'git-url': 'Git URL',
          github: 'GitHub repository',
        } as const;
        headerMain.replaceChildren(el('span', 'wfp-path-title', titles[kind]));

        const submitLabel = kind === 'new-project'
          ? (submitting ? 'Creating…' : 'Create')
          : (submitting ? 'Cloning…' : 'Clone');
        const primaryValue = kind === 'new-project' ? projectName : cloneTarget;

        const form = el('form', 'wfp-form');
        const primaryField = el('div', 'wfp-field');
        const primaryLabel = el('label', 'wfp-field-label', kind === 'new-project'
          ? 'Project name'
          : kind === 'github'
            ? 'GitHub repository'
            : 'Repository URL');
        const primaryInput = el('input', 'wfp-field-input');
        primaryInput.type = 'text';
        primaryInput.autocomplete = 'off';
        primaryInput.spellcheck = false;
        primaryInput.placeholder = kind === 'new-project'
          ? 'my-project'
          : kind === 'github'
            ? 'owner/repo'
            : 'https://github.com/owner/repo.git';
        primaryInput.value = primaryValue;
        primaryField.append(primaryLabel, primaryInput);

        const destField = el('div', 'wfp-field');
        destField.append(el('label', 'wfp-field-label', 'Location'));
        const destRow = el('div', 'wfp-dest-row');
        const destInput = el('input', 'wfp-field-input');
        destInput.type = 'text';
        destInput.autocomplete = 'off';
        destInput.spellcheck = false;
        destInput.placeholder = '~/Github';
        destInput.value = destinationDir;

        const chooseDestBtn = el('button', 'wfp-choose-btn', 'Browse…');
        chooseDestBtn.type = 'button';
        chooseDestBtn.onclick = () => {
          browseReturnView = kind;
          browsePickParent = true;
          browseSshHost = '';
          browseFilter = '';
          browseActiveIdx = 0;
          view = 'browse';
          render();
          void loadBrowseDir(destinationDir, '');
        };
        destRow.append(destInput, chooseDestBtn);
        destField.append(destRow);

        const slug = kind === 'new-project'
          ? (projectName.trim() || 'my-project')
          : inferRepoSlug(cloneTarget, kind === 'github' ? 'github' : 'url');
        const cleanDest = (destinationDir.trim() || '~/Github').replace(/\/+$/, '');
        const preview = el('div', 'wfp-preview', `Creates ${cleanDest}/${slug}`);

        const doSubmit = async (): Promise<void> => {
          if (submitting) return;
          formError = '';
          const val = (kind === 'new-project' ? projectName : cloneTarget).trim();
          const parent = destinationDir.trim() || undefined;
          if (!val) {
            formError = kind === 'new-project'
              ? 'Enter a project name.'
              : kind === 'github'
                ? 'Enter a GitHub repository as owner/repo.'
                : 'Enter a Git repository URL.';
            renderFormView(kind);
            return;
          }
          submitting = true;
          renderFormView(kind);
          try {
            const res = kind === 'new-project'
              ? await api?.workCreateProject?.({ name: val, parentDir: parent })
              : await api?.workCloneRepo?.({ target: val, kind: kind === 'github' ? 'github' : 'url', parentDir: parent });
            if (!res?.path) throw new Error('Operation did not return a project path.');
            closePicker(res.path);
          } catch (err) {
            formError = errorMessage(err);
            submitting = false;
            renderFormView(kind);
          }
        };

        primaryInput.oninput = () => {
          if (kind === 'new-project') projectName = primaryInput.value;
          else cloneTarget = primaryInput.value;
          formError = '';
          const nextSlug = kind === 'new-project'
            ? (projectName.trim() || 'my-project')
            : inferRepoSlug(cloneTarget, kind === 'github' ? 'github' : 'url');
          const base = (destinationDir.trim() || '~/Github').replace(/\/+$/, '');
          preview.textContent = `Creates ${base}/${nextSlug}`;
          actionBtn.disabled = !primaryInput.value.trim() || submitting;
        };
        destInput.oninput = () => {
          destinationDir = destInput.value;
          formError = '';
          const nextSlug = kind === 'new-project'
            ? (projectName.trim() || 'my-project')
            : inferRepoSlug(cloneTarget, kind === 'github' ? 'github' : 'url');
          const base = (destinationDir.trim() || '~/Github').replace(/\/+$/, '');
          preview.textContent = `Creates ${base}/${nextSlug}`;
        };

        form.onsubmit = event => {
          event.preventDefault();
          void doSubmit();
        };

        setActionButton(submitLabel, '⌘ Enter', !primaryValue.trim(), () => void doSubmit());

        form.append(primaryField, destField, preview);
        if (formError) form.append(el('div', 'wfp-error', formError));

        body.replaceChildren(form);
        queueMicrotask(() => {
          primaryInput.focus();
          primaryInput.setSelectionRange(primaryInput.value.length, primaryInput.value.length);
        });
      };

      const render = (): void => {
        if (view === 'sources') {
          renderSourcesView();
          return;
        }
        if (view === 'browse') {
          renderBrowseView();
          return;
        }
        renderFormView(view);
      };

      async function loadBrowseDir(targetPath = '', host = browseSshHost): Promise<void> {
        if (!api?.miniBrowseDir) {
          browseError = 'Directory browser is unavailable.';
          browseLoading = false;
          renderBrowseView();
          return;
        }
        const seq = ++browseSeq;
        browseSshHost = host;
        browseLoading = true;
        browseError = '';
        browseFilter = '';
        browseActiveIdx = 0;
        renderBrowseView();
        try {
          const listing = await api.miniBrowseDir({
            path: targetPath,
            ...(host ? { host } : {}),
            showHidden: false,
          });
          if (closed || seq !== browseSeq) return;
          if (listing && listing.ok === false) {
            browseLoading = false;
            browseError = listing.error || `Could not browse ${host || 'directory'}.`;
            renderBrowseView();
            return;
          }
          browseListing = listing || null;
          browseLoading = false;
          browseActiveIdx = (listing?.entries?.length || 0) > 0 ? 1 : 0;
          renderBrowseView();
        } catch (err) {
          if (closed || seq !== browseSeq) return;
          browseLoading = false;
          browseError = errorMessage(err);
          onError(browseError);
          renderBrowseView();
        }
      }

      const openSource = (id: SourceOption['id']): void => {
        if (id === 'browse' || id === 'ssh-host') {
          const nextHost = id === 'ssh-host' ? 'mini' : '';
          const hostChanged = nextHost !== browseSshHost;
          browseReturnView = 'sources';
          browsePickParent = false;
          browseSshHost = nextHost;
          if (hostChanged) browseListing = null;
          view = 'browse';
          render();
          if (!browseListing || hostChanged) void loadBrowseDir('', nextHost);
          return;
        }
        formError = '';
        view = id;
        render();
      };

      sshHostInput.onkeydown = event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
          const nextHost = sshHostInput.value.trim() || 'mini';
          browseSshHost = nextHost;
          browseListing = null;
          dlg.focus({ preventScroll: true });
          void loadBrowseDir('', nextHost);
        } else if (event.key === 'ArrowDown') {
          event.preventDefault();
          event.stopPropagation();
          dlg.focus({ preventScroll: true });
        }
      };

      backBtn.onclick = () => {
        if (submitting) return;
        if (view === 'sources') {
          closePicker(null);
          return;
        }
        if (view === 'browse') {
          if (browsePickParent) {
            browsePickParent = false;
            view = browseReturnView;
            render();
            return;
          }
          view = 'sources';
          render();
          queueMicrotask(() => searchInput.focus());
          return;
        }
        view = 'sources';
        render();
        queueMicrotask(() => searchInput.focus());
      };

      finderBtn.onclick = async () => {
        if (!api?.workPickNativeFolder) return;
        try {
          const picked = await api.workPickNativeFolder({ defaultPath: browseListing?.path || destinationDir });
          if (picked) closePicker(picked);
        } catch (err) {
          browseError = errorMessage(err);
          renderBrowseView();
        }
      };

      searchInput.oninput = () => {
        searchQuery = searchInput.value;
        activeIdx = 0;
        renderSourcesView();
      };

      function onKeyDown(event: KeyboardEvent): void {
        if (closed || !dlg.open) return;

        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closePicker(null);
          return;
        }

        if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
          if (!actionBtn.disabled) actionBtn.click();
          return;
        }

        const active = document.activeElement;
        const inHostInput = active === sshHostInput;
        const inFormInput = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;

        if (view === 'sources') {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            event.stopPropagation();
            if (currentRowActions.length) {
              setActiveIndex((activeIdx + 1) % currentRowActions.length, body.querySelector('.wfp-list'), false);
            }
            return;
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault();
            event.stopPropagation();
            if (currentRowActions.length) {
              setActiveIndex((activeIdx - 1 + currentRowActions.length) % currentRowActions.length, body.querySelector('.wfp-list'), false);
            }
            return;
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            const run = currentRowActions[activeIdx] || currentRowActions[0];
            if (run) void run();
            return;
          }
          if (event.key === 'Backspace' && !searchQuery) {
            event.preventDefault();
            event.stopPropagation();
            closePicker(null);
            return;
          }
        } else if (view === 'browse') {
          if (inHostInput) return;
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            event.stopPropagation();
            if (currentRowActions.length) {
              setActiveIndex((browseActiveIdx + 1) % currentRowActions.length, body.querySelector('.wfp-list'), true);
            }
            return;
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault();
            event.stopPropagation();
            if (currentRowActions.length) {
              setActiveIndex((browseActiveIdx - 1 + currentRowActions.length) % currentRowActions.length, body.querySelector('.wfp-list'), true);
            }
            return;
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            const run = currentRowActions[browseActiveIdx] || currentRowActions[0];
            if (run) void run();
            return;
          }
          if (event.key === 'Backspace') {
            event.preventDefault();
            event.stopPropagation();
            if (browseFilter) {
              browseFilter = browseFilter.slice(0, -1);
              browseActiveIdx = 0;
              renderBrowseView();
            } else if (browseListing?.parent) {
              void loadBrowseDir(browseListing.parent, browseSshHost);
            } else {
              browsePickParent = false;
              view = browseReturnView;
              render();
              if (view === 'sources') queueMicrotask(() => searchInput.focus());
            }
            return;
          }
          if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key.length === 1 && !inFormInput) {
            event.preventDefault();
            browseFilter += event.key;
            browseActiveIdx = 1;
            renderBrowseView();
          }
        } else {
          if (event.key === 'Backspace' && !inFormInput) {
            event.preventDefault();
            event.stopPropagation();
            backBtn.click();
          }
        }
      }

      document.addEventListener('keydown', onKeyDown, true);

      dlg.addEventListener('cancel', event => {
        event.preventDefault();
        closePicker(null);
      });

      dlg.addEventListener('click', event => {
        if (event.target === dlg) closePicker(null);
      });

      dlg.addEventListener('close', () => {
        if (!closed) closePicker(null);
      });

      render();
      dlg.showModal();
      if (view === 'sources') {
        queueMicrotask(() => searchInput.focus());
      } else if (view === 'browse') {
        void loadBrowseDir('', browseSshHost);
      }

      if (api?.state) {
        void api.state().then(nextState => {
          if (closed || !nextState) return;
          if (Array.isArray(nextState.workFolders) && nextState.workFolders.length) {
            folders = [...nextState.workFolders];
            if (view === 'sources') renderSourcesView();
          }
        }).catch(() => {});
      }
    });
  }

  return { pick };
}
