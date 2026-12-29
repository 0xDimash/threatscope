/**
 * Shell-owned page views: accessible loading states, mounts for the optional Logs and AI pages,
 * user-facing recovery copy, and the not-found page.
 */
import type { Asset } from '../types/contract';
import { icon, type IconName } from './icons';
import { NAV_ITEMS } from './shellRoutes';
import {
  asCleanup,
  guardAiWorkspace,
  guardLogImport,
  type Cleanup,
  type ModuleLoad,
} from './shellModules';
import { loadAiWorkspace, loadLogImport } from './shellLoader';
import {
  moduleLoadingCopy,
  moduleRecoveryCopy,
  roomLoadingCopy,
  roomRecoveryCopy,
  type ModuleFailure,
  type ModuleKind,
  type RecoveryCopy,
  type RoomRecoveryState,
} from './routeRecovery';

let stateCounter = 0;

interface StateViewOptions {
  state: string;
  iconName: IconName;
  loading?: boolean;
  reload?: boolean;
  back?: boolean;
  destinations?: boolean;
}

function destinationList(): HTMLElement {
  const nav = document.createElement('nav');
  nav.className = 'page-state-links route-state-links';
  nav.setAttribute('aria-label', 'Other destinations');
  for (const item of NAV_ITEMS) {
    if (item.key === 'workspace') continue;
    const link = document.createElement('a');
    link.className = 'page-state-link';
    link.href = item.href;
    link.innerHTML = `${icon(item.key, 16)}<span class="page-state-link-label"></span><span class="page-state-link-desc"></span>`;
    link.querySelector<HTMLElement>('.page-state-link-label')!.textContent = item.label;
    link.querySelector<HTMLElement>('.page-state-link-desc')!.textContent = item.description;
    nav.append(link);
  }
  return nav;
}

function stateView(copy: RecoveryCopy, options: StateViewOptions): HTMLElement {
  stateCounter += 1;
  const titleId = `route-state-title-${stateCounter}`;
  const wrap = document.createElement('section');
  wrap.className = 'page-state route-state';
  wrap.dataset.moduleState = options.state;
  wrap.dataset.routeState = options.state;
  wrap.setAttribute('aria-labelledby', titleId);
  if (options.loading) wrap.setAttribute('aria-busy', 'true');

  wrap.innerHTML = `
    <div class="page-state-card route-state-card">
      <span class="page-state-icon" aria-hidden="true">${icon(options.iconName, 22)}</span>
      <p class="page-state-eyebrow"></p>
      <h2 class="page-state-title"></h2>
      <p class="page-state-body"></p>
      <p class="page-state-note"></p>
      <p class="page-state-source"></p>
      <div class="page-state-actions route-state-actions"></div>
    </div>
  `;

  wrap.querySelector<HTMLElement>('.page-state-eyebrow')!.textContent = copy.eyebrow;
  const title = wrap.querySelector<HTMLElement>('.page-state-title')!;
  title.id = titleId;
  title.textContent = copy.title;
  if (!options.loading) title.setAttribute('role', 'alert');

  const body = wrap.querySelector<HTMLElement>('.page-state-body')!;
  body.textContent = copy.body;
  if (options.loading) {
    body.setAttribute('role', 'status');
    body.setAttribute('aria-live', 'polite');
    body.setAttribute('aria-atomic', 'true');
  }

  const note = wrap.querySelector<HTMLElement>('.page-state-note')!;
  if (copy.note) note.textContent = copy.note;
  else note.remove();

  wrap.querySelector<HTMLElement>('.page-state-source')!.textContent = copy.source;

  const actions = wrap.querySelector<HTMLElement>('.route-state-actions')!;
  if (options.reload) {
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.className = 'btn-solid';
    reload.innerHTML = `${icon('reset', 16)}<span>Reload page</span>`;
    reload.addEventListener('click', () => window.location.reload());
    actions.append(reload);
  }
  if (options.back) {
    const back = document.createElement('a');
    back.className = options.reload ? 'btn-ghost' : 'btn-solid';
    back.href = '#/';
    back.innerHTML = `${icon('arrowLeft', 16)}<span>Back to workspace</span>`;
    actions.append(back);
  }
  if (!actions.childElementCount) actions.remove();
  if (options.destinations) wrap.querySelector<HTMLElement>('.page-state-card')!.append(destinationList());
  return wrap;
}

function escapeToWorkspace(signal: AbortSignal): void {
  window.addEventListener(
    'keydown',
    (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return;
      if (document.querySelector('dialog[open], .modal-backdrop')) return;
      if (window.location.hash === '#/' || window.location.hash === '') return;
      event.preventDefault();
      window.location.hash = '#/';
    },
    { signal },
  );
}

function moduleFailureView(kind: ModuleKind, failure: ModuleFailure): HTMLElement {
  return stateView(moduleRecoveryCopy(kind, failure), {
    state: `${kind}-${failure}`,
    iconName: kind === 'logs' ? 'logs' : 'ai',
    reload: failure !== 'missing',
    back: true,
  });
}

function loadingView(kind: ModuleKind): HTMLElement {
  return stateView(moduleLoadingCopy(kind), {
    state: `${kind}-loading`,
    iconName: kind === 'logs' ? 'logs' : 'ai',
    loading: true,
    back: true,
  });
}

function mountModulePage(
  page: HTMLElement,
  kind: ModuleKind,
  load: () => Promise<ModuleLoad>,
  pickMount: (module: unknown) => ((host: HTMLElement) => unknown) | null,
): Cleanup {
  let disposed = false;
  let unmount: Cleanup = () => {};
  const abort = new AbortController();
  escapeToWorkspace(abort.signal);
  page.className = 'page page-module';
  page.replaceChildren(loadingView(kind));

  void (async () => {
    let result: ModuleLoad;
    try {
      result = await load();
    } catch (error) {
      result = { status: 'error', error };
    }
    if (disposed) return;
    if (result.status === 'missing') {
      page.replaceChildren(moduleFailureView(kind, 'missing'));
      return;
    }
    if (result.status === 'error') {
      page.replaceChildren(moduleFailureView(kind, 'load-error'));
      return;
    }
    const mount = pickMount(result.module);
    if (!mount) {
      page.replaceChildren(moduleFailureView(kind, 'invalid'));
      return;
    }
    const host = document.createElement('div');
    host.className = 'module-host';
    page.replaceChildren(host);
    try {
      unmount = asCleanup(mount(host));
    } catch {
      host.remove();
      unmount = () => {};
      page.replaceChildren(moduleFailureView(kind, 'mount-error'));
      return;
    }
    // Once a module is on screen it owns its own keyboard handlers.
    abort.abort();
  })();

  return () => {
    disposed = true;
    abort.abort();
    try {
      unmount();
    } catch {
      /* a failing cleanup must not block leaving the route */
    }
  };
}

export function mountLogsPage(page: HTMLElement, getAssets: () => readonly Asset[]): Cleanup {
  return mountModulePage(page, 'logs', loadLogImport, (module) => {
    const mount = guardLogImport(module);
    return mount ? (host) => mount(host, { getAssets }) : null;
  });
}

export function mountAiPage(page: HTMLElement): Cleanup {
  return mountModulePage(page, 'ai', loadAiWorkspace, guardAiWorkspace);
}

export function mountRoomLoading(page: HTMLElement, spaceTitle: string): Cleanup {
  const abort = new AbortController();
  escapeToWorkspace(abort.signal);
  page.className = 'page page-state-page';
  page.replaceChildren(
    stateView(roomLoadingCopy(spaceTitle), {
      state: 'room-loading',
      iconName: 'workspace',
      loading: true,
      back: true,
      destinations: true,
    }),
  );
  return () => abort.abort();
}

function mountRoomRecovery(page: HTMLElement, state: RoomRecoveryState): Cleanup {
  const abort = new AbortController();
  escapeToWorkspace(abort.signal);
  page.className = 'page page-state-page';
  page.replaceChildren(
    stateView(roomRecoveryCopy(state), {
      state,
      iconName: 'workspace',
      reload: true,
      back: true,
      destinations: true,
    }),
  );
  return () => abort.abort();
}

export function mountRoomLoadError(page: HTMLElement): Cleanup {
  return mountRoomRecovery(page, 'room-load-error');
}

/**
 * Recovery view for a room whose 3D scene could not be created or started. It never claims the
 * page failed to download: the room exists, only 3D rendering is unavailable.
 */
export function mountRenderUnavailable(page: HTMLElement, kind: 'webgl' | 'scene' = 'webgl'): Cleanup {
  return mountRoomRecovery(page, kind === 'webgl' ? 'webgl-unavailable' : 'scene-start-error');
}

/** Accessible state while a running room waits for its lost graphics context to return. */
export function mountRoomGraphicsInterrupted(page: HTMLElement): Cleanup {
  return mountRoomRecovery(page, 'graphics-interrupted');
}

/** Terminal recovery view when the graphics context never returns; Reload/Back are explicit. */
export function mountRoomGraphicsLost(page: HTMLElement): Cleanup {
  return mountRoomRecovery(page, 'graphics-lost');
}

export function mountNotFoundPage(page: HTMLElement, path: string): Cleanup {
  page.className = 'page page-state-page';
  const wrap = document.createElement('div');
  wrap.className = 'page-state';
  wrap.dataset.moduleState = 'not-found';
  wrap.innerHTML = `
    <div class="page-state-card">
      <span class="page-state-icon" aria-hidden="true">${icon('info', 22)}</span>
      <p class="page-state-eyebrow">404 · Unknown route</p>
      <h2 class="page-state-title">Page not found</h2>
      <p class="page-state-body"></p>
      <p class="page-state-note">Use the workspace navigation or one of these destinations.</p>
      <nav class="page-state-links" aria-label="Workspace destinations"></nav>
    </div>
  `;
  const body = wrap.querySelector<HTMLElement>('.page-state-body')!;
  body.textContent = path ? `No workspace page matches “#${path}”.` : 'No workspace page matches this address.';
  const links = wrap.querySelector<HTMLElement>('.page-state-links')!;
  for (const item of NAV_ITEMS) {
    const link = document.createElement('a');
    link.className = 'page-state-link';
    link.href = item.href;
    link.innerHTML = `${icon(item.key, 16)}<span></span><span class="page-state-link-desc"></span>`;
    link.querySelector<HTMLElement>('span')!.textContent = item.label;
    link.querySelector<HTMLElement>('.page-state-link-desc')!.textContent = item.description;
    links.append(link);
  }
  page.replaceChildren(wrap);
  return () => {};
}
