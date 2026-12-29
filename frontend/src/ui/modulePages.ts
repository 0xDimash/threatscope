/**
 * Shell-owned page views: accessible loading states, mounts for the optional City, Logs and AI
 * pages, user-facing recovery copy, and the not-found page.
 *
 * Shell loading/recovery/not-found views subscribe to locale changes and repaint in place.
 * Mounted City/Logs/AI modules are never remounted on locale switch: that would discard City
 * selection memory, local log previews or AI page state. Module text updates only when that
 * screen's integration lands.
 */
import type { Asset } from '../types/contract';
import { t, subscribeLocale, type MessageKey } from '../i18n';
import { icon, type IconName } from './icons';
import { NAV_ITEMS, type NavKey } from './shellRoutes';
import {
  asCleanup,
  guardAiWorkspace,
  guardCityWorkspace,
  guardLogImport,
  type Cleanup,
  type ModuleLoad,
} from './shellModules';
import { loadAiWorkspace, loadCityWorkspace, loadLogImport } from './shellLoader';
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

interface DestinationLinkRef {
  key: NavKey;
  label: HTMLElement;
  desc: HTMLElement;
}

interface DestinationNav {
  nav: HTMLElement;
  update(): void;
}

interface StateViewHandle {
  element: HTMLElement;
  dispose(): void;
}

function createDestinationList(
  className: string,
  ariaKey: MessageKey,
  includeWorkspace: boolean,
): DestinationNav {
  const nav = document.createElement('nav');
  nav.className = className;
  const links: DestinationLinkRef[] = [];
  for (const item of NAV_ITEMS) {
    if (!includeWorkspace && item.key === 'workspace') continue;
    const link = document.createElement('a');
    link.className = 'page-state-link';
    link.href = item.href;
    link.innerHTML = icon(item.key, 16);
    const label = document.createElement('span');
    label.className = 'page-state-link-label';
    const desc = document.createElement('span');
    desc.className = 'page-state-link-desc';
    link.append(label, desc);
    links.push({ key: item.key, label, desc });
    nav.append(link);
  }
  return {
    nav,
    update(): void {
      nav.setAttribute('aria-label', t(ariaKey));
      for (const ref of links) {
        const item = NAV_ITEMS.find((candidate) => candidate.key === ref.key);
        if (!item) continue;
        ref.label.textContent = item.label;
        ref.desc.textContent = item.description;
      }
    },
  };
}

function createStateView(getCopy: () => RecoveryCopy, options: StateViewOptions): StateViewHandle {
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

  const eyebrow = wrap.querySelector<HTMLElement>('.page-state-eyebrow')!;
  const title = wrap.querySelector<HTMLElement>('.page-state-title')!;
  title.id = titleId;
  if (!options.loading) title.setAttribute('role', 'alert');
  const body = wrap.querySelector<HTMLElement>('.page-state-body')!;
  if (options.loading) {
    body.setAttribute('role', 'status');
    body.setAttribute('aria-live', 'polite');
    body.setAttribute('aria-atomic', 'true');
  }
  const note = wrap.querySelector<HTMLElement>('.page-state-note')!;
  const source = wrap.querySelector<HTMLElement>('.page-state-source')!;
  const actions = wrap.querySelector<HTMLElement>('.route-state-actions')!;

  let reloadLabel: HTMLElement | null = null;
  if (options.reload) {
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.className = 'btn-solid';
    reload.innerHTML = icon('reset', 16);
    reloadLabel = document.createElement('span');
    reload.append(reloadLabel);
    reload.addEventListener('click', () => window.location.reload());
    actions.append(reload);
  }
  let backLabel: HTMLElement | null = null;
  if (options.back) {
    const back = document.createElement('a');
    back.className = options.reload ? 'btn-ghost' : 'btn-solid';
    back.href = '#/';
    back.innerHTML = icon('arrowLeft', 16);
    backLabel = document.createElement('span');
    back.append(backLabel);
    actions.append(back);
  }
  if (!actions.childElementCount) actions.remove();
  let destinations: DestinationNav | null = null;
  if (options.destinations) {
    destinations = createDestinationList('page-state-links route-state-links', 'nav.otherDestinations', false);
    wrap.querySelector<HTMLElement>('.page-state-card')!.append(destinations.nav);
  }

  function paint(): void {
    const copy = getCopy();
    eyebrow.textContent = copy.eyebrow;
    title.textContent = copy.title;
    body.textContent = copy.body;
    if (copy.note) {
      note.textContent = copy.note;
      note.hidden = false;
    } else {
      note.textContent = '';
      note.hidden = true;
    }
    source.textContent = copy.source;
    if (reloadLabel) reloadLabel.textContent = t('button.reloadPage');
    if (backLabel) backLabel.textContent = t('button.backToWorkspace');
    destinations?.update();
  }

  paint();
  const stopLocale = subscribeLocale(paint);
  return {
    element: wrap,
    dispose(): void {
      stopLocale();
    },
  };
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

function moduleIcon(kind: ModuleKind): IconName {
  if (kind === 'logs') return 'logs';
  if (kind === 'city') return 'city';
  return 'ai';
}

function moduleFailureView(kind: ModuleKind, failure: ModuleFailure): StateViewHandle {
  return createStateView(() => moduleRecoveryCopy(kind, failure), {
    state: `${kind}-${failure}`,
    iconName: moduleIcon(kind),
    reload: failure !== 'missing',
    back: true,
  });
}

function loadingView(kind: ModuleKind): StateViewHandle {
  return createStateView(() => moduleLoadingCopy(kind), {
    state: `${kind}-loading`,
    iconName: moduleIcon(kind),
    loading: true,
    back: true,
  });
}

function mountModulePage(
  page: HTMLElement,
  kind: ModuleKind,
  load: () => Promise<ModuleLoad>,
  pickMount: (module: unknown) => ((host: HTMLElement) => unknown) | null,
  getHost: () => HTMLElement = () => document.createElement('div'),
): Cleanup {
  let disposed = false;
  let unmount: Cleanup = () => {};
  let activeState: StateViewHandle | null = null;
  const abort = new AbortController();
  escapeToWorkspace(abort.signal);
  page.className = 'page page-module';

  function disposeActiveState(): void {
    const current = activeState;
    if (current) current.dispose();
    activeState = null;
  }

  function showState(next: StateViewHandle): void {
    disposeActiveState();
    activeState = next;
    page.replaceChildren(next.element);
  }

  showState(loadingView(kind));

  void (async () => {
    let result: ModuleLoad;
    try {
      result = await load();
    } catch (error) {
      result = { status: 'error', error };
    }
    if (disposed) return;
    if (result.status === 'missing') {
      showState(moduleFailureView(kind, 'missing'));
      return;
    }
    if (result.status === 'error') {
      showState(moduleFailureView(kind, 'load-error'));
      return;
    }
    const mount = pickMount(result.module);
    if (!mount) {
      showState(moduleFailureView(kind, 'invalid'));
      return;
    }
    const host = getHost();
    host.className = 'module-host';
    // Once the module mounts it owns its content and state; never remount it on locale switch.
    disposeActiveState();
    page.replaceChildren(host);
    try {
      unmount = asCleanup(mount(host));
    } catch {
      host.remove();
      unmount = () => {};
      showState(moduleFailureView(kind, 'mount-error'));
      return;
    }
    // Once a module is on screen it owns its own keyboard handlers.
    abort.abort();
  })();

  return () => {
    disposed = true;
    abort.abort();
    disposeActiveState();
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

/**
 * City remembers selection state per host element in module memory (WeakMap). Reusing one host
 * across mounts makes browser Back restore the same filtered view; nothing is stored on disk.
 */
let cityHost: HTMLElement | null = null;
function persistentCityHost(): HTMLElement {
  cityHost ??= document.createElement('div');
  return cityHost;
}

export function mountCityPage(page: HTMLElement): Cleanup {
  return mountModulePage(page, 'city', loadCityWorkspace, guardCityWorkspace, persistentCityHost);
}

export function mountRoomLoading(page: HTMLElement, spaceTitle: string): Cleanup {
  const abort = new AbortController();
  escapeToWorkspace(abort.signal);
  page.className = 'page page-state-page';
  const view = createStateView(() => roomLoadingCopy(spaceTitle), {
    state: 'room-loading',
    iconName: 'workspace',
    loading: true,
    back: true,
    destinations: true,
  });
  page.replaceChildren(view.element);
  return () => {
    view.dispose();
    abort.abort();
  };
}

function mountRoomRecovery(page: HTMLElement, state: RoomRecoveryState): Cleanup {
  const abort = new AbortController();
  escapeToWorkspace(abort.signal);
  page.className = 'page page-state-page';
  const view = createStateView(() => roomRecoveryCopy(state), {
    state,
    iconName: 'workspace',
    reload: true,
    back: true,
    destinations: true,
  });
  page.replaceChildren(view.element);
  return () => {
    view.dispose();
    abort.abort();
  };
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
      <p class="page-state-eyebrow"></p>
      <h2 class="page-state-title"></h2>
      <p class="page-state-body"></p>
      <p class="page-state-note"></p>
    </div>
  `;
  const card = wrap.querySelector<HTMLElement>('.page-state-card')!;
  const eyebrow = wrap.querySelector<HTMLElement>('.page-state-eyebrow')!;
  const title = wrap.querySelector<HTMLElement>('.page-state-title')!;
  const body = wrap.querySelector<HTMLElement>('.page-state-body')!;
  const note = wrap.querySelector<HTMLElement>('.page-state-note')!;
  const destinations = createDestinationList('page-state-links', 'nav.workspaceDestinations', true);
  card.append(destinations.nav);

  function paint(): void {
    eyebrow.textContent = t('status.notFoundEyebrow');
    title.textContent = t('status.notFoundTitle');
    body.textContent = path ? t('status.notFoundBody', { path: `#${path}` }) : t('status.notFoundBodyEmpty');
    note.textContent = t('status.notFoundNote');
    destinations.update();
  }

  paint();
  const stopLocale = subscribeLocale(paint);
  page.replaceChildren(wrap);
  return () => stopLocale();
}
