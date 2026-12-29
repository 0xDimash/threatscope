/**
 * Shell-owned building page (#/building): a standalone synthetic office demonstration.
 *
 * The 3D office comes from the optional module `src/scene/building.ts` (discovered in
 * `shellLoader.ts`). This page owns the accessible floor/room controls, the synthetic evidence
 * selector, the selected-target readout and the scene lifecycle. Nothing from the room workspace,
 * the backend or the inventory is mapped into the office; every event shown here is one of the
 * module's own demo fixtures and the page says so.
 */
import { escapeHtml, formatNumber, subscribeLocale, t } from '../i18n';
import {
  describeEvidence,
  describeEvidenceResult,
  demoEventsFrom,
  findDevice,
  findFloor,
  findRoom,
  floorDeviceCount,
  floorViewForLevel,
  parseBuildingModel,
  parseBuildingView,
  parsePick,
  viewKey,
  type BuildingFallbackKind,
  type BuildingModel,
  type BuildingPick,
  type BuildingView,
  type EvidenceDescription,
  type PickDescription,
} from './buildingData';
import {
  buildingCount,
  buildingEventDisplayLabel,
  buildingEventLabel,
  buildingFallback,
  buildingPickCopy,
  buildingSeverityLabel,
  buildingT,
  buildingViewCopy,
} from './buildingUiMessages';
import type { BuildingSchematicHandle } from './buildingSchematic';
import { mountBuildingDiscovery, type BuildingDiscoveryHandle, type BuildingSearchResult } from './buildingDiscovery';
import { mountBuildingFloorPicker, type BuildingFloorPickerHandle } from './buildingFloorPicker';
import { icon } from './icons';
import { createPointerGestureGuard } from './pointerGesture';
import {
  asBuildingScene,
  guardBuildingFactory,
  type BuildingSceneLike,
  type BuildingSceneOptions,
  type Cleanup,
} from './shellModules';
import { loadBuildingScene } from './shellLoader';
import type { BuildingFloorIntent } from './shellRoutes';
import {
  BUILDING_GRAPHICS_RESTORE_TIMEOUT_MS,
  createBuildingGraphicsLifecycle,
  type BuildingGraphicsLifecycle,
} from '../scene/buildingContextLifecycle';
import './buildingContext.css';
import './buildingModeSwitch.css';

export interface BuildingPageOptions {
  getSettings(): { bloom: boolean; labels: boolean };
  /** Optional validated synthetic floor intent from a narrow #/building/aster/Lxx route. */
  initialFloor?: BuildingFloorIntent;
}

function stateView(markup: string, state: string): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'page-state';
  wrap.dataset.moduleState = state;
  wrap.innerHTML = markup;
  return wrap;
}

const FALLBACK_STATE: Record<BuildingFallbackKind, string> = {
  missing: 'building-missing',
  'load-error': 'building-load-error',
  invalid: 'building-invalid',
  'render-error': 'building-render-error',
  'schematic-error': 'building-schematic-error',
};

type BuildingLoader =
  | { status: 'ready'; factory: NonNullable<ReturnType<typeof guardBuildingFactory>> }
  | { status: 'missing' }
  | { status: 'error' }
  | { status: 'invalid' };

type BuildingMode = '3d' | '2d';

type NoticeKind = 'webgl' | 'chunk' | 'missing' | 'invalid' | 'still-error';

interface ModeNotice {
  kind: NoticeKind;
  retry: boolean;
}

const MODE_NOTICES: Record<NoticeKind, ModeNotice> = {
  webgl: { kind: 'webgl', retry: false },
  chunk: { kind: 'chunk', retry: true },
  missing: { kind: 'missing', retry: false },
  invalid: { kind: 'invalid', retry: false },
  'still-error': { kind: 'still-error', retry: true },
};

function noticeCopy(kind: NoticeKind): { title: string; text: string } {
  switch (kind) {
    case 'webgl':
      return { title: t('building.noticeWebglTitle'), text: t('building.noticeWebglText') };
    case 'chunk':
      return { title: t('building.noticeChunkTitle'), text: buildingT('notice.chunkText') };
    case 'missing':
      return { title: t('building.noticeMissingTitle'), text: buildingT('notice.missingText') };
    case 'invalid':
      return { title: t('building.noticeInvalidTitle'), text: buildingT('notice.invalidText') };
    default:
      return { title: t('building.noticeStillErrorTitle'), text: buildingT('notice.stillErrorText') };
  }
}

interface RestoreSnapshot {
  view: BuildingView;
  pick: BuildingPick | null;
  evidenceId: string | null;
}

type SchematicFactory = typeof import('./buildingSchematic')['createBuildingSchematic'];

// The 2D schematic (SVG layout, session, controller and CSS) is its own lazy chunk so the shell
// entry stays as small as the 0.9.1 baseline; it loads only when the Building page needs 2D.
const SCHEMATIC_MODULES = import.meta.glob('./buildingSchematic.ts');
let schematicFactory: SchematicFactory | null = null;
let schematicLoad: Promise<SchematicFactory | null> | null = null;

async function loadSchematicFactory(): Promise<SchematicFactory | null> {
  if (schematicFactory) return schematicFactory;
  if (!schematicLoad) {
    const load = SCHEMATIC_MODULES['./buildingSchematic.ts'];
    schematicLoad = (async () => {
      if (typeof load !== 'function') return null;
      try {
        const module = (await load()) as { createBuildingSchematic?: unknown };
        if (typeof module.createBuildingSchematic === 'function') {
          schematicFactory = module.createBuildingSchematic as SchematicFactory;
          return schematicFactory;
        }
        return null;
      } catch {
        return null;
      } finally {
        schematicLoad = null;
      }
    })();
  }
  return schematicLoad;
}

function renderLinks(): string {
  return `
  <nav class="page-state-links" aria-label="${escapeHtml(buildingT('page.renderLinksAria'))}">
    <a class="page-state-link" href="#/">${icon('workspace', 16)}<span>${escapeHtml(t('nav.workspace'))}</span><span class="page-state-link-desc">${escapeHtml(t('nav.workspaceDesc'))}</span></a>
    <a class="page-state-link" href="#/logs">${icon('logs', 16)}<span>${escapeHtml(t('nav.logs'))}</span><span class="page-state-link-desc">${escapeHtml(buildingT('page.renderLinkLogsDesc'))}</span></a>
    <a class="page-state-link" href="#/ai">${icon('ai', 16)}<span>${escapeHtml(t('nav.ai'))}</span><span class="page-state-link-desc">${escapeHtml(buildingT('page.renderLinkAiDesc'))}</span></a>
  </nav>`;
}

function loadingView(): HTMLElement {
  return stateView(`<p class="page-state-text">${escapeHtml(t('building.loading'))}</p>`, 'building-loading');
}

function fallbackView(kind: BuildingFallbackKind, detail?: string): HTMLElement {
  const copy = buildingFallback(kind);
  const wrap = stateView(
    `
    <div class="page-state-card">
      <span class="page-state-icon" aria-hidden="true">${icon('building', 22)}</span>
      <p class="page-state-eyebrow"></p>
      <h2 class="page-state-title"></h2>
      <p class="page-state-body"></p>
      <p class="page-state-detail" hidden></p>
      <p class="page-state-note"></p>
      <p class="page-state-source"></p>
      ${kind === 'render-error' ? renderLinks() : ''}
      <div class="page-state-actions">
        <a class="${kind === 'render-error' ? 'btn-ghost' : 'btn-solid'}" href="#/">${escapeHtml(t('nav.backToWorkspace'))}</a>
      </div>
    </div>`,
    FALLBACK_STATE[kind],
  );
  wrap.querySelector<HTMLElement>('.page-state-eyebrow')!.textContent = copy.eyebrow;
  wrap.querySelector<HTMLElement>('.page-state-title')!.textContent = copy.title;
  wrap.querySelector<HTMLElement>('.page-state-body')!.textContent = copy.body;
  wrap.querySelector<HTMLElement>('.page-state-note')!.textContent = copy.note;
  wrap.querySelector<HTMLElement>('.page-state-source')!.textContent = copy.source;
  const detailEl = wrap.querySelector<HTMLElement>('.page-state-detail');
  if (detailEl && detail) {
    detailEl.textContent = detail;
    detailEl.hidden = false;
  }
  return wrap;
}

export function mountBuildingPage(page: HTMLElement, options: BuildingPageOptions): Cleanup {
  let disposed = false;
  let sceneCleanup: Cleanup = () => {};
  let fallbackState: { kind: BuildingFallbackKind; detail?: string } | null = null;
  const showFallback = (kind: BuildingFallbackKind, detail?: string): void => {
    fallbackState = { kind, detail };
    page.replaceChildren(fallbackView(kind, detail));
  };
  page.className = 'page page-building';
  page.replaceChildren(loadingView());
  const stopLocale = subscribeLocale(() => {
    if (disposed) return;
    if (fallbackState) page.replaceChildren(fallbackView(fallbackState.kind, fallbackState.detail));
    else if (page.querySelector('[data-module-state="building-loading"]')) page.replaceChildren(loadingView());
  });

  void (async () => {
    const loaded = await loadBuildingScene();
    if (disposed) return;
    let loader: BuildingLoader;
    if (loaded.status === 'missing') {
      loader = { status: 'missing' };
    } else if (loaded.status === 'error') {
      loader = { status: 'error' };
    } else {
      const factory = guardBuildingFactory(loaded.module);
      loader = factory ? { status: 'ready', factory } : { status: 'invalid' };
    }
    try {
      // 2D works without the optional 3D chunk; startBuilding opens it with an honest notice
      // when 3D is missing/failed and only throws if the bundled 2D schematic itself fails.
      sceneCleanup = startBuilding(page, loader, options, () => disposed, showFallback);
    } catch {
      showFallback('schematic-error');
      sceneCleanup = () => {};
    }
  })();

  return () => {
    disposed = true;
    stopLocale();
    try {
      sceneCleanup();
    } catch {
      /* ignore cleanup failure */
    }
  };
}

type BuildingVariant = NonNullable<BuildingSceneOptions['variant']>;

const VARIANT_COPY: Record<BuildingVariant, { name: string }> = {
  tower: { name: 'Aster Tower' },
  meridian: { name: 'Meridian House' },
};

// Initial/fallback copy only; once a scene is ready the exact counts come from its model
// (Aster Tower ships TOWER_FLOOR_COUNT = 40 floors, Meridian House 3).
const DEFAULT_FLOOR_COUNTS: Record<BuildingVariant, number> = { tower: 40, meridian: 3 };

/** Compact/coarse layouts start the tower on its ground floor instead of the full silhouette. */
function startsFocused(): boolean {
  try {
    return window.matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  } catch {
    return false;
  }
}

/** Explicitly release a discarded building canvas's WebGL context (never the reused room canvas). */
function releaseDiscardedCanvas(target: HTMLCanvasElement): void {
  try {
    const ctx = (target.getContext('webgl2') ?? target.getContext('webgl')) as WebGL2RenderingContext | WebGLRenderingContext | null;
    if (ctx && !ctx.isContextLost()) ctx.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    /* context release is best-effort */
  }
}

function startBuilding(
  page: HTMLElement,
  loader: BuildingLoader,
  options: BuildingPageOptions,
  isDisposed: () => boolean,
  showFallback: (kind: BuildingFallbackKind, detail?: string) => void,
): Cleanup {
  const abort = new AbortController();
  const signal = abort.signal;
  let loaderStatus: BuildingLoader['status'] = loader.status;
  let factory: NonNullable<ReturnType<typeof guardBuildingFactory>> | null = loader.status === 'ready' ? loader.factory : null;
  let mode: BuildingMode = '3d';
  let modeNotice: ModeNotice | null = null;
  let retryToken = 0;
  let pending2dToken: number | null = null;
  let sceneRef: BuildingSceneLike | null = null;
  let schematicHost: HTMLElement | null = null;
  let sceneAbort: AbortController | null = null;
  let sidebarAbort: AbortController | null = null;
  let sidebarSignal: AbortSignal = signal;
  let sceneGeneration = 0;
  let selectedVariant: BuildingVariant = 'tower';
  let pendingInitialFloor: BuildingFloorIntent | null =
    options.initialFloor?.variant === 'aster' &&
    /^L(?:0|[1-9]|[1-3][0-9])$/.test(options.initialFloor.level)
      ? { ...options.initialFloor }
      : null;
  const floorCounts: Record<BuildingVariant, number> = { ...DEFAULT_FLOOR_COUNTS };
  let model: BuildingModel = { floors: [] };
  let events: unknown[] = [];
  let currentView: BuildingView = { kind: 'building' };
  let selectedPick: BuildingPick | null = null;
  let activeEvent: number | null = null;
  let discovery: BuildingDiscoveryHandle | null = null;
  let floorPicker: BuildingFloorPickerHandle | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let contextState: 'active' | 'interrupted' | 'terminal' = 'active';
  let contextLifecycle: BuildingGraphicsLifecycle | null = null;
  let movedFocusToPanel = false;
  let focusOrigin: HTMLElement | null = null;

  const initialModelLine = buildingT('page.modelLine', {
    name: VARIANT_COPY[selectedVariant].name,
    floors: buildingCount('floor', floorCounts[selectedVariant]),
  });
  const towerOption = buildingT('page.modelOption', {
    name: VARIANT_COPY.tower.name,
    floors: buildingCount('floor', floorCounts.tower),
  });
  const meridianOption = buildingT('page.modelOption', {
    name: VARIANT_COPY.meridian.name,
    floors: buildingCount('floor', floorCounts.meridian),
  });

  page.innerHTML = `
    <div class="bld">
      <aside class="bld-side" aria-label="${escapeHtml(buildingT('page.asideAria'))}">
        <div class="bld-intro">
          <h2 class="bld-heading">${escapeHtml(t('building.title'))}</h2>
          <p class="bld-model" id="bld-model-label">${escapeHtml(initialModelLine)}</p>
          <p class="bld-callout" role="note">${icon('info', 14)}<span><strong id="bld-callout-title">${escapeHtml(t('building.fixtureCallout'))}</strong> <span id="bld-callout-body">${escapeHtml(buildingT('page.calloutCaveat'))}</span></span></p>
        </div>
        <p class="bld-status" id="bld-status" role="status" aria-live="polite"></p>
        <section class="bld-section" id="bld-pick-section" aria-labelledby="bld-pick-title">
          <div class="bld-section-head">
            <h3 id="bld-pick-title">${escapeHtml(t('building.selectedTarget'))}</h3>
          </div>
          <p class="bld-pick" id="bld-pick">${escapeHtml(buildingT('page.selectHint'))}</p>
        </section>
        <div id="bld-discovery"></div>
        <section class="bld-section bld-section--events" aria-labelledby="bld-evidence-title">
          <div class="bld-section-head">
            <h3 id="bld-evidence-title">${escapeHtml(buildingT('page.eventsTitle'))}</h3>
            <span class="bld-count" id="bld-evidence-count"></span>
          </div>
          <div class="bld-events" id="bld-events"></div>
          <button type="button" class="bld-clear" id="bld-clear-evidence" hidden>${escapeHtml(t('building.clearEvidence'))}</button>
          <button type="button" class="bld-clear bld-view-scene" id="bld-view-scene">${escapeHtml(t('building.viewScene'))}</button>
        </section>
        <section class="bld-section bld-section--view" aria-labelledby="bld-view-title">
          <div class="bld-section-head">
            <h3 id="bld-view-title">${escapeHtml(t('building.view'))}</h3>
            <span class="bld-current" id="bld-view-current">${escapeHtml(t('building.wholeBuilding'))}</span>
          </div>
          <div class="bld-tree" id="bld-tree" role="group" aria-label="${escapeHtml(buildingT('page.viewAria'))}"></div>
        </section>
      </aside>
      <div class="bld-stage bld-stage--picker">
        <div class="bld-stage-canvas">
          <div class="bld-mode" role="group" aria-label="${escapeHtml(buildingT('page.modeGroupAria'))}">
            <button type="button" class="bld-mode-btn" id="bld-mode-3d" data-mode="3d" aria-pressed="true" aria-label="${escapeHtml(t('building.mode3dAria'))}">${escapeHtml(t('building.mode3d'))}</button>
            <button type="button" class="bld-mode-btn" id="bld-mode-2d" data-mode="2d" aria-pressed="false" aria-label="${escapeHtml(t('building.modeFloorPlanAria'))}">${escapeHtml(t('building.modeFloorPlan'))}</button>
          </div>
          <div class="bld-context-panel" id="bld-context-panel" role="alertdialog" aria-modal="false" aria-labelledby="bld-context-title" aria-describedby="bld-context-body" tabindex="-1" hidden>
            <div class="bld-context-card">
              <p class="bld-context-eyebrow">${escapeHtml(buildingT('page.contextEyebrow'))}</p>
              <h2 class="bld-context-title" id="bld-context-title"></h2>
              <p class="bld-context-body" id="bld-context-body"></p>
              <div class="bld-context-actions">
                <a class="bld-context-action" href="#/">${escapeHtml(t('nav.backToWorkspace'))}</a>
                <button type="button" class="bld-context-action" id="bld-context-reload">${escapeHtml(t('button.reload'))}</button>
                <button type="button" class="bld-context-action" id="bld-context-schematic">${escapeHtml(t('building.openFloorPlan'))}</button>
              </div>
            </div>
          </div>
          <p class="bld-sr" id="bld-context-live" role="status" aria-live="assertive" aria-atomic="true"></p>
        </div>
        <div class="bld-stage-rail">
          <div class="bld-stage-variant">
            <label class="bld-variant-label" for="bld-model-select">${escapeHtml(t('building.syntheticModel'))}</label>
            <select id="bld-model-select" class="bld-variant-select" aria-describedby="bld-variant-note">
              <option value="tower">${escapeHtml(towerOption)}</option>
              <option value="meridian">${escapeHtml(meridianOption)}</option>
            </select>
            <p class="bld-variant-note" id="bld-variant-note">${escapeHtml(t('building.variantNote'))}</p>
          </div>
          <div id="bld-floor-picker" class="bld-floor-picker-host"></div>
        </div>
      </div>
    </div>
  `;

  const sideEl = page.querySelector<HTMLElement>('.bld-side')!;
  const headingEl = page.querySelector<HTMLElement>('.bld-heading')!;
  const calloutTitle = page.querySelector<HTMLElement>('#bld-callout-title')!;
  const calloutBody = page.querySelector<HTMLElement>('#bld-callout-body')!;
  const pickTitle = page.querySelector<HTMLElement>('#bld-pick-title')!;
  const evidenceTitle = page.querySelector<HTMLElement>('#bld-evidence-title')!;
  const viewTitle = page.querySelector<HTMLElement>('#bld-view-title')!;
  const modeGroup = page.querySelector<HTMLElement>('.bld-mode')!;
  const contextEyebrow = page.querySelector<HTMLElement>('.bld-context-eyebrow')!;
  const contextBack = page.querySelector<HTMLAnchorElement>('.bld-context-action[href="#/"]')!;
  const variantLabel = page.querySelector<HTMLElement>('.bld-variant-label')!;
  const variantNote = page.querySelector<HTMLElement>('#bld-variant-note')!;
  const statusEl = page.querySelector<HTMLElement>('#bld-status')!;
  const viewCurrent = page.querySelector<HTMLElement>('#bld-view-current')!;
  const treeEl = page.querySelector<HTMLElement>('#bld-tree')!;
  const eventsEl = page.querySelector<HTMLElement>('#bld-events')!;
  const eventsCount = page.querySelector<HTMLElement>('#bld-evidence-count')!;
  const clearBtn = page.querySelector<HTMLButtonElement>('#bld-clear-evidence')!;
  const viewSceneBtn = page.querySelector<HTMLButtonElement>('#bld-view-scene')!;
  const pickEl = page.querySelector<HTMLElement>('#bld-pick')!;
  const pickSection = page.querySelector<HTMLElement>('#bld-pick-section')!;
  const modelLabel = page.querySelector<HTMLElement>('#bld-model-label')!;
  const modelSelect = page.querySelector<HTMLSelectElement>('#bld-model-select')!;
  const discoveryHost = page.querySelector<HTMLElement>('#bld-discovery');
  const floorPickerHost = page.querySelector<HTMLElement>('#bld-floor-picker');
  const contextPanel = page.querySelector<HTMLElement>('#bld-context-panel')!;
  const contextTitle = page.querySelector<HTMLElement>('#bld-context-title')!;
  const contextBody = page.querySelector<HTMLElement>('#bld-context-body')!;
  const contextLive = page.querySelector<HTMLElement>('#bld-context-live')!;
  const contextReload = page.querySelector<HTMLButtonElement>('#bld-context-reload')!;
  const contextSchematic = page.querySelector<HTMLButtonElement>('#bld-context-schematic')!;
  const stageEl = page.querySelector<HTMLElement>('.bld-stage')!;
  const stageCanvasEl = page.querySelector<HTMLElement>('.bld-stage-canvas')!;
  const mode3dBtn = page.querySelector<HTMLButtonElement>('#bld-mode-3d')!;
  const mode2dBtn = page.querySelector<HTMLButtonElement>('#bld-mode-2d')!;

  function announce(text: string, compactVisible: boolean): void {
    statusEl.textContent = text;
    statusEl.classList.toggle('is-compact-visible', compactVisible);
  }

  function isPending2D(): boolean {
    return pending2dToken !== null && pending2dToken === retryToken;
  }

  // Bumps the shared retry generation and marks the lazy 2D load as pending, so the mode
  // switch can expose an honest busy state without changing the active 3D renderer yet.
  function beginPending2D(): number {
    const token = ++retryToken;
    pending2dToken = token;
    paintModeChrome();
    return token;
  }

  function settlePending2D(token: number): void {
    if (pending2dToken !== token) return;
    pending2dToken = null;
    if (!isDisposed()) paintModeChrome();
  }

  function clearPending2D(): void {
    pending2dToken = null;
  }

  function isCurrentScene(scene: BuildingSceneLike, targetCanvas: HTMLCanvasElement, generation: number): boolean {
    return !isDisposed() && generation === sceneGeneration && sceneRef === scene && canvas === targetCanvas;
  }

  function paintContextCopy(): void {
    if (contextState === 'interrupted') {
      contextTitle.textContent = t('building.graphicsInterruptedTitle');
      contextBody.textContent = t('building.graphicsInterruptedBody');
      contextLive.textContent = buildingT('page.contextInterruptedLive');
    } else if (contextState === 'terminal') {
      contextTitle.textContent = t('building.graphicsLostTitle');
      contextBody.textContent = t('building.graphicsLostBody');
      contextLive.textContent = buildingT('page.contextTerminalLive');
    }
  }

  function showContextPanel(state: 'interrupted' | 'terminal'): void {
    contextState = state;
    contextPanel.dataset.state = state;
    paintContextCopy();
    contextPanel.hidden = false;
    canvas?.toggleAttribute('inert', true);
    canvas?.setAttribute('aria-hidden', 'true');
    modelSelect.disabled = state === 'terminal';
  }

  function hideContextPanel(): void {
    contextPanel.hidden = true;
    contextPanel.removeAttribute('data-state');
    contextLive.textContent = '';
    canvas?.removeAttribute('inert');
    canvas?.removeAttribute('aria-hidden');
    modelSelect.disabled = false;
    contextState = 'active';
  }

  function focusPanelForInterruption(): void {
    const active = document.activeElement;
    const activeNode = active instanceof Node ? active : null;
    const related = !active || active === document.body || active === canvas || Boolean(canvas && activeNode && canvas.contains(activeNode));
    movedFocusToPanel = false;
    focusOrigin = null;
    if (!related) return;
    focusOrigin = active === canvas || active === document.body || !active ? canvas : active instanceof HTMLElement ? active : canvas;
    movedFocusToPanel = true;
    contextPanel.focus({ preventScroll: true });
  }

  function restoreFocusAfterInterruption(): void {
    const active = document.activeElement;
    const activeNode = active instanceof Node ? active : null;
    const panelHoldsFocus = active === contextPanel || Boolean(activeNode && contextPanel.contains(activeNode));
    if (panelHoldsFocus || (movedFocusToPanel && (active === document.body || !active))) {
      const target = focusOrigin && focusOrigin.isConnected ? focusOrigin : canvas;
      target?.focus({ preventScroll: true });
    }
    movedFocusToPanel = false;
    focusOrigin = null;
  }

  function blockSceneInteraction(): boolean {
    if (contextState === 'interrupted') {
      announce(buildingT('page.contextInterruptedLive'), true);
      return true;
    }
    if (contextState === 'terminal') {
      announce(buildingT('page.contextTerminalLive'), true);
      return true;
    }
    return false;
  }

  const settings = options.getSettings();

  function paintView(): void {
    viewCurrent.textContent = buildingViewCopy(currentView, model);
    const activeKey = viewKey(currentView);
    treeEl.querySelectorAll<HTMLButtonElement>('button[data-view-key]').forEach((button) => {
      const active = button.dataset.viewKey === activeKey;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    // The 40-floor tower keeps the sidebar to the current floor only (the floor bar above the
    // canvas is the long-range navigator), so the tree stays short and avoids 40 floor tab stops.
    const collapseRooms = selectedVariant === 'tower';
    const hint = treeEl.querySelector<HTMLElement>('.bld-tree-hint');
    if (hint) hint.hidden = !(collapseRooms && currentView.kind === 'building');
    if (collapseRooms) {
      const activeFloorId = currentView.kind === 'building' ? null : currentView.floorId;
      treeEl.querySelectorAll<HTMLElement>('.bld-floor').forEach((group) => {
        const active = activeFloorId !== null && group.dataset.floorId === activeFloorId;
        group.hidden = !active;
        const rooms = group.querySelector<HTMLElement>('.bld-rooms');
        if (rooms) rooms.hidden = !active;
      });
    }
    discovery?.refreshView();
    floorPicker?.refreshView();
  }

  function changeView(view: BuildingView): boolean {
    if (isDisposed() || !sceneRef || blockSceneInteraction()) return false;
    if (typeof sceneRef.setView !== 'function') {
      announce(buildingT('page.viewUnavailable'), true);
      return false;
    }
    let ok = false;
    try {
      ok = sceneRef.setView(view) === true;
    } catch {
      ok = false;
    }
    const got = ok ? parseBuildingView(sceneRef.getView?.()) : null;
    if (!ok || (typeof sceneRef.getView === 'function' && (!got || viewKey(got) !== viewKey(view)))) {
      announce(buildingT('page.viewFailed', { view: buildingViewCopy(view, model) }), true);
      return false;
    }
    currentView = got ?? view;
    paintView();
    announce(buildingT('page.viewAnnounce', { view: buildingViewCopy(currentView, model) }), false);
    return true;
  }

  function activateEntry(entry: BuildingSearchResult): boolean {
    if (isDisposed() || !sceneRef || blockSceneInteraction()) return false;
    if (entry.kind === 'device') {
      if (!entry.deviceId || entry.deviceId !== entry.id || entry.view.kind !== 'room') return false;
      const { floorId, roomId } = entry.view;
      const device = findDevice(model, entry.deviceId);
      if (!device || !device.room || device.floor.id !== floorId || device.room.id !== roomId) return false;
      const focusAsset = sceneRef.focusAsset;
      if (typeof focusAsset !== 'function') return false;
      try {
        focusAsset.call(sceneRef, entry.deviceId);
      } catch {
        return false;
      }
      const view = parseBuildingView(sceneRef.getView?.());
      if (!view || viewKey(view) !== viewKey(entry.view)) return false;
      currentView = view;
      paintView();
      const devicePick: BuildingPick = { kind: 'device', floorId, roomId, deviceId: entry.deviceId };
      const desc = buildingPickCopy(devicePick, model);
      selectPick(devicePick);
      announce(buildingT('page.selectedDevice', { title: desc.title, context: desc.context }), true);
      return true;
    }
    if (entry.view.kind === 'building') return false;
    if (entry.view.kind === 'floor') {
      if (!findFloor(model, entry.view.floorId)) return false;
    } else if (!findRoom(model, entry.view.floorId, entry.view.roomId)) {
      return false;
    }
    if (!changeView(entry.view)) return false;
    const view = entry.view;
    const pick: BuildingPick =
      view.kind === 'floor'
        ? { kind: 'floor', floorId: view.floorId, roomId: null, deviceId: null }
        : { kind: 'room', floorId: view.floorId, roomId: view.roomId, deviceId: null };
    selectPick(pick);
    return true;
  }

  function viewButton(view: BuildingView, label: string, meta: string, className: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `bld-view-btn ${className}`;
    button.dataset.viewKey = viewKey(view);
    button.innerHTML = `<span class="bld-view-name"></span><span class="bld-view-meta"></span>`;
    button.querySelector<HTMLElement>('.bld-view-name')!.textContent = label;
    button.querySelector<HTMLElement>('.bld-view-meta')!.textContent = meta;
    button.addEventListener('click', () => changeView(view), { signal: sidebarSignal });
    return button;
  }

  function renderTree(): void {
    treeEl.replaceChildren();
    treeEl.append(
      viewButton(
        { kind: 'building' },
        t('building.wholeBuilding'),
        buildingCount('floor', model.floors.length),
        'is-root',
      ),
    );
    const collapseRooms = selectedVariant === 'tower';
    if (collapseRooms) {
      const hint = document.createElement('p');
      hint.className = 'bld-empty bld-tree-hint';
      hint.textContent = t('building.noFloorsHint');
      treeEl.append(hint);
    }
    for (const floor of model.floors) {
      const group = document.createElement('div');
      group.className = 'bld-floor';
      group.dataset.floorId = floor.id;
      group.append(
        viewButton(
          { kind: 'floor', floorId: floor.id },
          floor.name,
          buildingCount('device', floorDeviceCount(floor)),
          'is-floor',
        ),
      );
      if (floor.rooms.length) {
        const list = document.createElement('div');
        list.className = 'bld-rooms';
        if (collapseRooms) list.hidden = true;
        for (const room of floor.rooms) {
          list.append(
            viewButton(
              { kind: 'room', floorId: floor.id, roomId: room.id },
              room.name,
              room.devices.length ? buildingCount('device', room.devices.length) : t('building.kindRoom'),
              'is-room',
            ),
          );
        }
        group.append(list);
      }
      treeEl.append(group);
    }
    if (!model.floors.length) {
      const empty = document.createElement('p');
      empty.className = 'bld-empty';
      empty.textContent = t('building.noFloorsOrRooms');
      treeEl.append(empty);
    }
    paintView();
  }

  const KNOWN_SEVERITIES = new Set(['critical', 'high', 'medium', 'low', 'info']);

  function eventSeverityClass(ev: EvidenceDescription): string {
    const raw = typeof ev.severity === 'string' ? ev.severity.trim().toLowerCase() : '';
    return KNOWN_SEVERITIES.has(raw) ? raw : 'info';
  }

  function eventSummary(ev: EvidenceDescription): string {
    return [buildingSeverityLabel(ev.severity), ev.time].filter(Boolean).join(' · ');
  }

  function eventEndpoint(value: string | null): string | null {
    // `source: 'demo'` on bundled fixtures is provenance, not an endpoint.
    return value && value !== 'demo' && value !== 'imported' ? value : null;
  }

  function eventTarget(ev: EvidenceDescription): string {
    const source = eventEndpoint(ev.source);
    const target = eventEndpoint(ev.target);
    if (source && target) return `${source} → ${target}`;
    return source ?? target ?? '';
  }

  function evidenceDescription(raw: unknown, index: number): EvidenceDescription {
    const desc = describeEvidence(raw, index);
    return {
      ...desc,
      label: buildingEventDisplayLabel(buildingEventLabel(raw, desc.label, index)),
    };
  }

  function selectedAnnouncement(desc: PickDescription): string {
    return buildingT('page.selectedTarget', {
      kind: desc.kindLabel.toLowerCase(),
      title: desc.title,
      context: desc.context ? ` · ${desc.context}` : '',
    });
  }

  function paintEventButtons(): void {
    eventsEl.querySelectorAll<HTMLButtonElement>('.bld-event').forEach((button, index) => {
      const active = index === activeEvent;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    clearBtn.hidden = activeEvent === null;
  }

  function renderEvents(): void {
    eventsEl.replaceChildren();
    eventsCount.textContent = events.length ? formatNumber(events.length) : '';
    if (!events.length) {
      const empty = document.createElement('p');
      empty.className = 'bld-empty';
      empty.textContent = t('building.noEvents');
      eventsEl.append(empty);
      clearBtn.hidden = true;
      return;
    }
    events.forEach((raw, index) => {
      const desc = evidenceDescription(raw, index);
      const summary = eventSummary(desc);
      const target = eventTarget(desc);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bld-event';
      button.dataset.severity = eventSeverityClass(desc);
      button.setAttribute('aria-pressed', 'false');
      button.innerHTML = `
        <span class="bld-event-body">
          <span class="bld-event-label"></span>
          <span class="bld-event-meta">
            <span class="bld-event-mark" aria-hidden="true"></span>
            <span class="bld-event-meta-text"></span>
          </span>
          <span class="bld-event-target"></span>
        </span>
      `;
      button.querySelector<HTMLElement>('.bld-event-label')!.textContent = desc.label;
      button.querySelector<HTMLElement>('.bld-event-meta-text')!.textContent =
        summary || buildingT('page.eventMetaFallback');
      const targetEl = button.querySelector<HTMLElement>('.bld-event-target')!;
      targetEl.textContent = target;
      targetEl.hidden = !target;
      button.setAttribute(
        'aria-label',
        buildingT('page.eventAria', {
          label: desc.label,
          target: target ? `, ${target}` : '',
          summary: summary ? `, ${summary}` : '',
        }),
      );
      button.addEventListener(
        'click',
        () => {
          if (activeEvent === index) {
            clearEvidence();
            return;
          }
          selectEvidence(index);
        },
        { signal: sidebarSignal },
      );
      eventsEl.append(button);
    });
    paintEventButtons();
  }

  function selectEvidence(index: number): void {
    if (blockSceneInteraction()) return;
    const raw = events[index];
    if (raw === undefined) return;
    if (typeof sceneRef?.showEvidence !== 'function') {
      announce(buildingT('page.evidenceUnavailable'), true);
      return;
    }
    let result: unknown;
    try {
      result = sceneRef.showEvidence(raw);
    } catch (error) {
      announce(buildingT('page.evidenceShowFailed'), true);
      return;
    }
    const outcome = describeEvidenceResult(result);
    const summary = evidenceDescription(raw, index);
    if (!outcome.ok) {
      activeEvent = null;
      paintEventButtons();
      announce(outcome.message ?? buildingT('page.evidenceCouldNotShow', { label: summary.label }), true);
      return;
    }
    activeEvent = index;
    paintEventButtons();
    // A shown synthetic route exposes validated hop IDs. Keep its useful count in the
    // localized status, without repeating raw IDs or the longer scene prose.
    const shown = result && typeof result === 'object' ? result as Record<string, unknown> : null;
    const hops = shown?.hopDeviceIds;
    const event = raw && typeof raw === 'object' ? raw as Record<string, unknown> : null;
    const route = event?.route && typeof event.route === 'object' ? event.route as Record<string, unknown> : null;
    const links = route?.linkIds;
    if (shown?.status === 'shown' && Array.isArray(hops) && Array.isArray(links) &&
      hops.every((id) => typeof id === 'string') && links.every((id) => typeof id === 'string') &&
      hops.length === links.length + 1) {
      announce(buildingT('page.evidenceShowingWithCounts', {
        label: summary.label,
        devices: buildingCount('device', hops.length),
        cables: formatNumber(links.length),
      }), true);
    } else {
      announce(buildingT('page.evidenceShowing', { label: summary.label }), true);
    }
  }

  function clearEvidence(): void {
    if (blockSceneInteraction()) return;
    activeEvent = null;
    paintEventButtons();
    if (typeof sceneRef?.showEvidence === 'function') {
      try {
        sceneRef.showEvidence(null);
      } catch {
        /* clearing is best-effort */
      }
    }
    announce(buildingT('page.evidenceCleared'), true);
  }

  clearBtn.addEventListener('click', clearEvidence, { signal });
  contextReload.addEventListener('click', () => {
    window.location.reload();
  }, { signal });
  viewSceneBtn.addEventListener('click', () => {
    if (blockSceneInteraction()) return;
    const smooth = typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    page.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
    (mode === '2d' ? schematicHost : canvas)?.focus({ preventScroll: true });
    announce(
      mode === '2d'
        ? buildingT('page.viewingFloorPlan', { name: VARIANT_COPY[selectedVariant].name })
        : buildingT('page.viewingScene', { name: VARIANT_COPY[selectedVariant].name }),
      false,
    );
  }, { signal });

  function selectPick(pick: BuildingPick | null): void {
    selectedPick = pick ? { ...pick } : null;
    paintPick(selectedPick ? buildingPickCopy(selectedPick, model) : null);
  }

  function paintPick(desc: PickDescription | null): void {
    pickEl.replaceChildren();
    pickEl.classList.toggle('has-value', Boolean(desc));
    pickSection.classList.toggle('has-value', Boolean(desc));
    if (!desc) {
      pickEl.textContent = buildingT('page.selectHint');
      return;
    }
    const kind = document.createElement('span');
    kind.className = 'bld-pick-kind';
    kind.textContent = desc.kindLabel;
    const title = document.createElement('strong');
    title.className = 'bld-pick-title';
    title.textContent = desc.title;
    const context = document.createElement('span');
    context.className = 'bld-pick-context';
    context.textContent = desc.context;
    pickEl.append(kind, title, context);
  }

  // Click (not drag) picks a target using the same 6 px gesture guard as the room canvas.
  // Bound per canvas so a model switch discards the old canvas and its listeners together.
  function bindCanvasControls(targetCanvas: HTMLCanvasElement, controlSignal: AbortSignal): void {
    const gestures = createPointerGestureGuard();
    targetCanvas.addEventListener('pointerdown', (event) => {
      if (contextState === 'active') gestures.pointerDown(event);
      else gestures.pointerCancel();
    }, { signal: controlSignal });
    targetCanvas.addEventListener('pointerup', (event) => {
      if (contextState === 'active') gestures.pointerUp(event);
      else gestures.pointerCancel();
    }, { signal: controlSignal });
    targetCanvas.addEventListener('pointercancel', () => gestures.pointerCancel(), { signal: controlSignal });
    targetCanvas.addEventListener('click', (event) => {
      if (contextState !== 'active' || !gestures.shouldPick()) return;
      if (typeof sceneRef?.pickTarget !== 'function') {
        announce(buildingT('page.pickingUnavailable'), true);
        return;
      }
      let raw: unknown;
      try {
        raw = sceneRef.pickTarget(event.clientX, event.clientY);
      } catch {
        raw = null;
      }
      const pick = parsePick(raw);
      if (!pick) {
        selectPick(null);
        announce(buildingT('page.noPick'), true);
        return;
      }
      const desc = buildingPickCopy(pick, model);
      selectPick(pick);
      announce(selectedAnnouncement(desc), true);
    }, { signal: controlSignal });
  }

  function updateModelChrome(variant: BuildingVariant, parsed: BuildingModel): void {
    const copy = VARIANT_COPY[variant];
    const floorCount = parsed.floors.length || floorCounts[variant] || DEFAULT_FLOOR_COUNTS[variant];
    floorCounts[variant] = floorCount;
    const floors = buildingCount('floor', floorCount);
    modelSelect.value = variant;
    for (const option of Array.from(modelSelect.options)) {
      const key = option.value === 'tower' || option.value === 'meridian' ? option.value : null;
      if (!key) continue;
      option.textContent = buildingT('page.modelOption', {
        name: VARIANT_COPY[key].name,
        floors: buildingCount('floor', floorCounts[key]),
      });
    }
    modelLabel.textContent = buildingT('page.modelLine', { name: copy.name, floors });
    if (canvas) canvas.setAttribute('aria-label', buildingT('page.mode3dAria', { name: copy.name }));
  }

  function fixtureIdOf(raw: unknown): string | null {
    if (typeof raw !== 'object' || raw === null) return null;
    const id = (raw as { id?: unknown }).id;
    return typeof id === 'string' ? id : null;
  }

  function captureSnapshot(): RestoreSnapshot {
    const evidenceId = activeEvent !== null ? fixtureIdOf(events[activeEvent]) : null;
    return {
      view: parseBuildingView(currentView) ?? { kind: 'building' },
      pick: selectedPick ? { ...selectedPick } : null,
      evidenceId,
    };
  }

  function paintModeChrome(): void {
    const pending2d = isPending2D();
    mode3dBtn.setAttribute('aria-pressed', String(mode === '3d'));
    mode2dBtn.setAttribute('aria-pressed', String(mode === '2d'));
    if (pending2d) mode2dBtn.setAttribute('aria-busy', 'true');
    else mode2dBtn.removeAttribute('aria-busy');
    mode2dBtn.setAttribute(
      'aria-label',
      pending2d ? buildingT('page.mode2dLoadingAria') : t('building.modeFloorPlanAria'),
    );
    if (pending2d) page.dataset.buildingModePending = '2d';
    else delete page.dataset.buildingModePending;
    const cannot3d = loaderStatus === 'missing' || loaderStatus === 'invalid';
    mode3dBtn.disabled = cannot3d;
    mode3dBtn.title = cannot3d
      ? buildingT('page.mode3dUnavailableTitle')
      : loaderStatus === 'error'
        ? buildingT('page.mode3dRetryTitle')
        : '';
    stageEl.classList.toggle('bld-stage--schematic', mode === '2d');
    page.dataset.buildingMode = mode;
  }

  function resetPageState(): void {
    model = { floors: [] };
    events = [];
    currentView = { kind: 'building' };
    selectedPick = null;
    activeEvent = null;
    modeNotice = null;
    treeEl.replaceChildren();
    eventsEl.replaceChildren();
    eventsCount.textContent = '';
    clearBtn.hidden = true;
    paintPick(null);
    viewCurrent.textContent = t('building.wholeBuilding');
  }

  function disposeActiveRenderer(): void {
    sceneGeneration += 1;
    clearPending2D();
    contextLifecycle?.dispose();
    contextLifecycle = null;
    sidebarAbort?.abort();
    sidebarAbort = null;
    sidebarSignal = signal;
    try {
      floorPicker?.();
    } catch {
      /* ignore cleanup failure */
    }
    floorPicker = null;
    try {
      discovery?.();
    } catch {
      /* ignore cleanup failure */
    }
    discovery = null;
    sceneAbort?.abort();
    sceneAbort = null;
    const target = sceneRef;
    sceneRef = null;
    delete (page as HTMLElement & { __bldScene?: BuildingSceneLike }).__bldScene;
    delete (page as HTMLElement & { __bldSchematic?: BuildingSchematicHandle }).__bldSchematic;
    if (target) {
      try {
        target.stop?.();
      } catch {
        /* ignore */
      }
      try {
        target.dispose?.();
      } catch {
        /* ignore */
      }
    }
    hideContextPanel();
    // Listeners are aborted before releasing the discarded context so its deliberate loss
    // event cannot reach this page or a replacement scene.
    if (canvas) {
      releaseDiscardedCanvas(canvas);
      canvas.remove();
      canvas = null;
    }
    if (schematicHost) {
      schematicHost.remove();
      schematicHost = null;
    }
    movedFocusToPanel = false;
    focusOrigin = null;
  }

  function teardownScene(): void {
    disposeActiveRenderer();
    resetPageState();
  }

  function enterTerminalForGeneration(
    scene: BuildingSceneLike,
    targetCanvas: HTMLCanvasElement,
    generation: number,
  ): void {
    if (!isCurrentScene(scene, targetCanvas, generation)) return;
    contextLifecycle?.dispose();
    contextLifecycle = null;
    sceneAbort?.abort();
    sceneAbort = null;
    sceneRef = null;
    delete (page as HTMLElement & { __bldScene?: BuildingSceneLike }).__bldScene;
    try {
      scene.stop?.();
    } catch {
      /* ignore */
    }
    try {
      scene.dispose?.();
    } catch {
      /* ignore */
    }
    showContextPanel('terminal');
    announce(buildingT('page.contextTerminalLive'), true);
  }

  function mountSidebarForModel(variant: BuildingVariant): void {
    sidebarAbort?.abort();
    sidebarAbort = new AbortController();
    sidebarSignal = sidebarAbort.signal;
    updateModelChrome(variant, model);
    renderTree();
    renderEvents();
    paintPick(selectedPick ? buildingPickCopy(selectedPick, model) : null);
    if (discoveryHost) {
      discovery = mountBuildingDiscovery(discoveryHost, {
        model,
        getView: () => currentView,
        onActivate: activateEntry,
      });
    }
    if (floorPickerHost) {
      floorPicker = mountBuildingFloorPicker(floorPickerHost, {
        model,
        getView: () => currentView,
        onActivate: changeView,
      });
    }
    paintView();
  }

  /** Applies a saved view/pick/evidence fixture by fixture ID to a freshly created renderer. */
  function applyRestore(scene: BuildingSceneLike, snapshot: RestoreSnapshot): void {
    const before = parseBuildingView(scene.getView?.()) ?? { kind: 'building' };
    try {
      scene.setView?.({ ...snapshot.view });
    } catch {
      /* restore is best-effort; the renderer's validated view stays */
    }
    if (snapshot.pick?.kind === 'device' && snapshot.pick.deviceId) {
      try {
        scene.focusAsset?.(snapshot.pick.deviceId);
      } catch {
        /* keep the restored view when a focus fails */
      }
    }
    currentView = parseBuildingView(scene.getView?.()) ?? before;
    activeEvent = null;
    if (snapshot.evidenceId) {
      const index = events.findIndex((raw, i) => describeEvidence(raw, i).eventId === snapshot.evidenceId);
      if (index >= 0 && typeof scene.showEvidence === 'function') {
        let result: unknown;
        try {
          result = scene.showEvidence(events[index]);
        } catch {
          result = undefined;
        }
        activeEvent = describeEvidenceResult(result).ok ? index : null;
      }
    }
  }

  function initialRestoreForModel(targetModel: BuildingModel): RestoreSnapshot | null {
    if (!pendingInitialFloor || pendingInitialFloor.variant !== 'aster') return null;
    const view = floorViewForLevel(targetModel, pendingInitialFloor.level);
    return view ? { view, pick: null, evidenceId: null } : null;
  }

  function build3DRenderer(variant: BuildingVariant, restore: RestoreSnapshot | null, generation: number): void {
    if (loaderStatus !== 'ready' || !factory) throw new Error('The 3D building view is not available.');
    mode = '3d';
    modeNotice = null;
    const freshCanvas = document.createElement('canvas');
    freshCanvas.id = 'building-canvas';
    freshCanvas.className = 'bld-canvas';
    freshCanvas.setAttribute('role', 'img');
    freshCanvas.setAttribute('aria-label', buildingT('page.mode3dAria', { name: VARIANT_COPY[variant].name }));
    stageCanvasEl.prepend(freshCanvas);
    canvas = freshCanvas;
    const canvasAbort = new AbortController();
    sceneAbort = canvasAbort;
    bindCanvasControls(freshCanvas, canvasAbort.signal);
    const sceneOptions: BuildingSceneOptions = {
      bloom: settings.bloom,
      labels: settings.labels,
      variant,
      startFocusedFloor: variant === 'tower' && !restore && !pendingInitialFloor && startsFocused(),
      onViewChange(view: unknown): void {
        if (isDisposed() || generation !== sceneGeneration) return;
        const parsed = parseBuildingView(view);
        if (!parsed) return;
        currentView = parsed;
        paintView();
      },
    };
    const created = factory(freshCanvas, sceneOptions);
    const nextScene = asBuildingScene(created);
    if (!nextScene) {
      try {
        created.dispose?.();
      } catch {
        /* ignore */
      }
      throw new Error('The building scene module did not return a usable scene.');
    }
    sceneRef = nextScene;
    try {
      nextScene.start?.();
    } catch (error) {
      try {
        nextScene.dispose?.();
      } catch {
        /* ignore */
      }
      sceneRef = null;
      throw error;
    }
    (page as HTMLElement & { __bldScene?: BuildingSceneLike }).__bldScene = nextScene;
    // Native listeners are registered after the renderer factory, so Three's own
    // webglcontextlost/restored listeners run first and restore this same renderer/context.
    // The generation + scene + canvas guards keep a stale or discarded canvas inert.
    const generationCanvas = freshCanvas;
    const lifecycle = createBuildingGraphicsLifecycle({
      timeoutMs: BUILDING_GRAPHICS_RESTORE_TIMEOUT_MS,
      onInterrupt: () => {
        if (!isCurrentScene(nextScene, generationCanvas, generation)) return;
        try {
          nextScene.stop?.();
        } catch {
          /* ignore pause failure */
        }
        showContextPanel('interrupted');
        focusPanelForInterruption();
        announce(buildingT('page.contextInterruptedLive'), true);
      },
      onResume: () => {
        if (!isCurrentScene(nextScene, generationCanvas, generation)) return;
        let started = true;
        try {
          nextScene.start?.();
        } catch {
          started = false;
        }
        if (!started) {
          enterTerminalForGeneration(nextScene, generationCanvas, generation);
          return;
        }
        hideContextPanel();
        restoreFocusAfterInterruption();
        announce(buildingT('page.contextRestoredLive'), true);
      },
      onTimeout: () => {
        enterTerminalForGeneration(nextScene, generationCanvas, generation);
      },
    });
    contextLifecycle = lifecycle;
    const onContextLost = (event: Event): void => {
      if (event.target !== generationCanvas) return;
      if (!isCurrentScene(nextScene, generationCanvas, generation)) return;
      if (contextLifecycle !== lifecycle) return;
      event.preventDefault();
      lifecycle.interrupt();
    };
    const onContextRestored = (event: Event): void => {
      if (event.target !== generationCanvas) return;
      if (!isCurrentScene(nextScene, generationCanvas, generation)) return;
      if (contextLifecycle !== lifecycle) return;
      lifecycle.restore();
    };
    generationCanvas.addEventListener('webglcontextlost', onContextLost, { signal: canvasAbort.signal });
    generationCanvas.addEventListener('webglcontextrestored', onContextRestored, { signal: canvasAbort.signal });
    model = parseBuildingModel(nextScene.getModel?.());
    events = demoEventsFrom(nextScene.getDemoEvents?.());
    const effectiveRestore = restore ?? initialRestoreForModel(model);
    if (effectiveRestore) {
      applyRestore(nextScene, effectiveRestore);
    } else {
      currentView = parseBuildingView(nextScene.getView?.()) ?? { kind: 'building' };
      selectedPick = null;
      activeEvent = null;
    }
    mountSidebarForModel(variant);
    paintModeChrome();
    if (!restore) pendingInitialFloor = null;
    // Some scene implementations resize on start; one deferred resize covers layout after mount.
    requestAnimationFrame(() => {
      if (!isDisposed() && generation === sceneGeneration && sceneRef === nextScene) sceneRef?.resize?.();
    });
  }

  function renderNotice(placeholder: { host: HTMLElement; signal: AbortSignal }): void {
    if (!modeNotice) return;
    const text = noticeCopy(modeNotice.kind);
    const notice = document.createElement('div');
    notice.className = 'bld-mode-notice';
    notice.dataset.notice = modeNotice.kind;
    notice.setAttribute('role', 'status');
    const copy = document.createElement('p');
    const title = document.createElement('strong');
    title.textContent = text.title;
    const body = document.createElement('span');
    body.textContent = ` ${text.text}`;
    copy.append(title, body);
    notice.append(copy);
    if (modeNotice.retry) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = t('building.retry3d');
      retry.addEventListener('click', () => void retry3D(), { signal: placeholder.signal });
      notice.append(retry);
    }
    placeholder.host.prepend(notice);
  }

  function paintNoticeCopy(): void {
    const notice = page.querySelector<HTMLElement>('.bld-mode-notice');
    if (!notice || !modeNotice) return;
    const text = noticeCopy(modeNotice.kind);
    const title = notice.querySelector<HTMLElement>('strong');
    const body = notice.querySelector<HTMLElement>('p > span');
    const retry = notice.querySelector<HTMLButtonElement>('button');
    if (title) title.textContent = text.title;
    if (body) body.textContent = ` ${text.text}`;
    if (retry) retry.textContent = t('building.retry3d');
  }

  function build2DRenderer(
    createSchematic: SchematicFactory,
    variant: BuildingVariant,
    restore: RestoreSnapshot | null,
    generation: number,
  ): void {
    mode = '2d';
    const host = document.createElement('div');
    host.id = 'bld-schematic';
    host.className = 'bld-schematic';
    stageCanvasEl.prepend(host);
    schematicHost = host;
    const hostAbort = new AbortController();
    sceneAbort = hostAbort;
    const handle = createSchematic(host, {
      variant,
      startFocusedFloor: variant === 'tower' && !restore && !pendingInitialFloor && startsFocused(),
      onViewChange(view: BuildingView): void {
        if (isDisposed() || generation !== sceneGeneration || sceneRef !== handle) return;
        const parsed = parseBuildingView(view);
        if (!parsed) return;
        currentView = parsed;
        paintView();
      },
      onPick(pick: BuildingPick): void {
        if (isDisposed() || generation !== sceneGeneration || sceneRef !== handle) return;
        if (contextState !== 'active') return;
        selectPick(pick);
        const desc = buildingPickCopy(pick, model);
        announce(selectedAnnouncement(desc), true);
      },
    });
    sceneRef = handle;
    try {
      handle.start();
    } catch (error) {
      try {
        handle.dispose();
      } catch {
        /* ignore */
      }
      sceneRef = null;
      throw error;
    }
    (page as HTMLElement & { __bldSchematic?: BuildingSchematicHandle }).__bldSchematic = handle;
    model = parseBuildingModel(handle.getModel());
    events = demoEventsFrom(handle.getDemoEvents());
    const effectiveRestore = restore ?? initialRestoreForModel(model);
    if (effectiveRestore) {
      applyRestore(handle, effectiveRestore);
    } else {
      currentView = parseBuildingView(handle.getView()) ?? { kind: 'building' };
      selectedPick = null;
      activeEvent = null;
    }
    if (modeNotice) renderNotice({ host, signal: hostAbort.signal });
    mountSidebarForModel(variant);
    paintModeChrome();
    if (!restore) pendingInitialFloor = null;
  }

  /** Synchronous 3D build (factory is already loaded); throws on factory/start failure. */
  function build3DNow(variant: BuildingVariant, restore: RestoreSnapshot | null): void {
    const generation = ++sceneGeneration;
    selectedVariant = variant;
    build3DRenderer(variant, restore, generation);
    paintModeChrome();
  }

  type Build2DOutcome = 'ok' | 'stale' | 'unavailable' | 'failed';

  /**
   * Awaits the lazy schematic chunk, then disposes the active renderer and mounts 2D. Any model,
   * mode, retry or route-disposal change bumps `retryToken`; stale loads never touch the DOM.
   * The old renderer stays alive until the chunk is available so a load failure can keep 3D.
   */
  async function build2DWhenReady(
    variant: BuildingVariant,
    notice: ModeNotice | null,
    expectedToken: number,
    getRestore: (() => RestoreSnapshot) | null,
    focusHost: boolean,
  ): Promise<Build2DOutcome> {
    const createSchematic = await loadSchematicFactory();
    if (isDisposed() || expectedToken !== retryToken) return 'stale';
    if (!createSchematic) return 'unavailable';
    const restore = getRestore ? getRestore() : null;
    disposeActiveRenderer();
    if (isDisposed() || expectedToken !== retryToken) return 'stale';
    const generation = ++sceneGeneration;
    selectedVariant = variant;
    mode = '2d';
    modeNotice = notice;
    try {
      build2DRenderer(createSchematic, variant, restore, generation);
    } catch {
      disposeActiveRenderer();
      return 'failed';
    }
    if (focusHost) schematicHost?.focus({ preventScroll: true });
    return 'ok';
  }

  function announceReady(variant: BuildingVariant): void {
    announce(
      t('building.ready', {
        model: VARIANT_COPY[variant].name,
        floors: buildingCount('floor', model.floors.length),
      }),
      false,
    );
  }

  function announceFloorPlan(variant: BuildingVariant): void {
    announce(
      buildingT('page.floorPlanReady', {
        name: VARIANT_COPY[variant].name,
        floors: buildingCount('floor', model.floors.length),
      }),
      false,
    );
  }

  function showSchematicFailure(): void {
    retryToken += 1;
    clearPending2D();
    disposeActiveRenderer();
    abort.abort();
    showFallback('schematic-error');
  }

  function loaderNotice(): ModeNotice {
    if (loaderStatus === 'error') return MODE_NOTICES.chunk;
    if (loaderStatus === 'missing') return MODE_NOTICES.missing;
    return MODE_NOTICES.invalid;
  }

  function switchMode(target: BuildingMode): void {
    if (isDisposed()) return;
    if (target === mode) {
      if (target === '3d' && isPending2D()) {
        // The user's latest intent is 3D again: cancel the pending lazy load without
        // disposing or rebuilding the healthy renderer that stayed alive underneath.
        retryToken += 1;
        clearPending2D();
        paintModeChrome();
        announce(
          contextState === 'active'
            ? buildingT('page.cancel2d3d')
            : buildingT('page.cancel2d'),
          false,
        );
      }
      return;
    }
    if (target === '2d') {
      if (isPending2D()) return;
      const variant = selectedVariant;
      const focusWasInPanel =
        contextPanel.contains(document.activeElement) ||
        document.activeElement === contextPanel ||
        document.activeElement === canvas ||
        document.activeElement === document.body ||
        document.activeElement === null;
      const token = beginPending2D();
      announce(buildingT('page.loading2d'), false);
      void build2DWhenReady(variant, null, token, () => captureSnapshot(), focusWasInPanel).then((outcome) => {
        settlePending2D(token);
        if (outcome === 'stale' || isDisposed()) return;
        if (outcome === 'ok') {
          announceFloorPlan(variant);
          return;
        }
        if (outcome === 'unavailable') {
          // The old renderer was never disposed; keep the current view honest.
          announce(buildingT('page.floorPlanFailedKeep'), true);
          return;
        }
        // 2D UI failed after the lazy chunk loaded: try to return to healthy 3D, else fall back.
        if (loaderStatus === 'ready' && factory) {
          try {
            const restore = captureSnapshot();
            disposeActiveRenderer();
            mode = '3d';
            modeNotice = null;
            build3DNow(variant, restore);
            announce(buildingT('page.floorPlanFailedBack3d'), true);
            return;
          } catch {
            /* fall through to accessible page fallback */
          }
        }
        showSchematicFailure();
      });
      return;
    }
    if (loaderStatus !== 'ready' || !factory) {
      if (loaderStatus === 'error') {
        void retry3D();
        return;
      }
      announce(buildingT('page.mode3dUnavailable2d'), true);
      return;
    }
    const snapshot = captureSnapshot();
    const variant = selectedVariant;
    retryToken += 1;
    clearPending2D();
    disposeActiveRenderer();
    mode = '3d';
    modeNotice = null;
    try {
      build3DNow(variant, snapshot);
      announce(buildingT('page.mode3dView', { name: VARIANT_COPY[variant].name }), false);
    } catch {
      disposeActiveRenderer();
      mode = '2d';
      modeNotice = MODE_NOTICES.webgl;
      const token = beginPending2D();
      announce(buildingT('page.mode3dFailedLoading'), true);
      void build2DWhenReady(variant, MODE_NOTICES.webgl, token, () => snapshot, false).then((outcome) => {
        settlePending2D(token);
        if (outcome === 'stale' || isDisposed()) return;
        if (outcome === 'ok') announce(buildingT('page.mode3dFailed2d'), true);
        else if (outcome === 'failed' || outcome === 'unavailable') showSchematicFailure();
      });
    }
  }

  async function retry3D(): Promise<void> {
    if (isDisposed() || mode !== '2d' || loaderStatus === 'missing' || loaderStatus === 'invalid') return;
    const token = ++retryToken;
    clearPending2D();
    paintModeChrome();
    const variant = selectedVariant;
    announce(buildingT('page.trying3d'), true);
    const loaded = await loadBuildingScene();
    if (isDisposed() || token !== retryToken || mode !== '2d' || selectedVariant !== variant) return;
    let nextStatus: BuildingLoader['status'];
    let nextFactory: typeof factory = null;
    if (loaded.status === 'missing') {
      nextStatus = 'missing';
    } else if (loaded.status === 'error') {
      nextStatus = 'error';
    } else {
      nextFactory = guardBuildingFactory(loaded.module);
      nextStatus = nextFactory ? 'ready' : 'invalid';
    }
    loaderStatus = nextStatus;
    factory = nextFactory;
    if (nextStatus === 'ready' && nextFactory) {
      const restore = captureSnapshot();
      disposeActiveRenderer();
      mode = '3d';
      modeNotice = null;
      try {
        build3DNow(variant, restore);
        announce(buildingT('page.mode3dView', { name: VARIANT_COPY[variant].name }), false);
        return;
      } catch {
        disposeActiveRenderer();
        mode = '2d';
        modeNotice = MODE_NOTICES.webgl;
        const fallbackToken = beginPending2D();
        announce(buildingT('page.mode3dFailedLoading'), true);
        const outcome = await build2DWhenReady(variant, MODE_NOTICES.webgl, fallbackToken, () => restore, false);
        settlePending2D(fallbackToken);
        if (outcome === 'stale' || isDisposed()) return;
        if (outcome === 'ok') announce(buildingT('page.mode3dFailed2d'), true);
        else if (outcome === 'failed' || outcome === 'unavailable') showSchematicFailure();
        return;
      }
    }
    const notice =
      nextStatus === 'error'
        ? MODE_NOTICES['still-error']
        : nextStatus === 'missing'
          ? MODE_NOTICES.missing
          : MODE_NOTICES.invalid;
    const fallbackToken = beginPending2D();
    announce(buildingT('page.loading2dShort'), false);
    const outcome = await build2DWhenReady(variant, notice, fallbackToken, () => captureSnapshot(), false);
    settlePending2D(fallbackToken);
    if (outcome === 'stale' || isDisposed()) return;
    if (outcome === 'ok') announce(`${noticeCopy(notice.kind).title}.`, true);
    else if (outcome === 'failed' || outcome === 'unavailable') showSchematicFailure();
  }

  mode3dBtn.addEventListener('click', () => switchMode('3d'), { signal });
  mode2dBtn.addEventListener('click', () => switchMode('2d'), { signal });
  contextSchematic.addEventListener('click', () => switchMode('2d'), { signal });

  modelSelect.addEventListener(
    'change',
    () => {
      if (isDisposed()) return;
      if (contextState === 'terminal') {
        modelSelect.value = selectedVariant;
        return;
      }
      const value = modelSelect.value;
      if (value !== 'tower' && value !== 'meridian') {
        modelSelect.value = selectedVariant;
        return;
      }
      if (value === selectedVariant && sceneRef) return;
      const previousMode = mode;
      if (previousMode === '2d') {
        resetPageState();
        const token = beginPending2D();
        announce(buildingT('page.loadingModel2d', { name: VARIANT_COPY[value].name }), false);
        void build2DWhenReady(value, null, token, null, false).then((outcome) => {
          settlePending2D(token);
          if (outcome === 'stale' || isDisposed()) return;
          if (outcome === 'ok') announceFloorPlan(value);
          else showSchematicFailure();
        });
        return;
      }
      retryToken += 1;
      clearPending2D();
      disposeActiveRenderer();
      resetPageState();
      if (loaderStatus === 'ready' && factory) {
        try {
          build3DNow(value, null);
          announceReady(value);
          return;
        } catch {
          disposeActiveRenderer();
          resetPageState();
          mode = '2d';
          modeNotice = MODE_NOTICES.webgl;
          const token = beginPending2D();
          announce(buildingT('page.mode3dFailedLoading'), true);
          void build2DWhenReady(value, MODE_NOTICES.webgl, token, null, false).then((outcome) => {
            settlePending2D(token);
            if (outcome === 'stale' || isDisposed()) return;
            if (outcome === 'ok') announce(buildingT('page.mode3dFailed2d'), true);
            else if (outcome === 'failed' || outcome === 'unavailable') showSchematicFailure();
          });
          return;
        }
      }
      const notice = loaderNotice();
      mode = '2d';
      modeNotice = notice;
      const token = beginPending2D();
      announce(buildingT('page.loading2dShort'), false);
      void build2DWhenReady(value, notice, token, null, false).then((outcome) => {
        settlePending2D(token);
        if (outcome === 'stale' || isDisposed()) return;
        if (outcome === 'ok') announce(`${noticeCopy(notice.kind).title}.`, true);
        else if (outcome === 'failed' || outcome === 'unavailable') showSchematicFailure();
      });
    },
    { signal },
  );

  function applyStaticCopy(): void {
    sideEl.setAttribute('aria-label', buildingT('page.asideAria'));
    headingEl.textContent = t('building.title');
    calloutTitle.textContent = t('building.fixtureCallout');
    calloutBody.textContent = buildingT('page.calloutCaveat');
    pickTitle.textContent = t('building.selectedTarget');
    evidenceTitle.textContent = buildingT('page.eventsTitle');
    clearBtn.textContent = t('building.clearEvidence');
    viewSceneBtn.textContent = t('building.viewScene');
    viewTitle.textContent = t('building.view');
    treeEl.setAttribute('aria-label', buildingT('page.viewAria'));
    modeGroup.setAttribute('aria-label', buildingT('page.modeGroupAria'));
    mode3dBtn.textContent = t('building.mode3d');
    mode3dBtn.setAttribute('aria-label', t('building.mode3dAria'));
    mode2dBtn.textContent = t('building.modeFloorPlan');
    contextEyebrow.textContent = buildingT('page.contextEyebrow');
    contextBack.textContent = t('nav.backToWorkspace');
    contextReload.textContent = t('button.reload');
    contextSchematic.textContent = t('building.openFloorPlan');
    variantLabel.textContent = t('building.syntheticModel');
    variantNote.textContent = t('building.variantNote');
  }

  function applyLocale(): void {
    const active = document.activeElement;
    let treeKey: string | null = null;
    let eventIndex: number | null = null;
    if (active instanceof HTMLElement) {
      if (treeEl.contains(active)) treeKey = active.dataset.viewKey ?? null;
      if (eventsEl.contains(active) && active.classList.contains('bld-event')) {
        const at = Array.from(eventsEl.querySelectorAll<HTMLButtonElement>('.bld-event')).indexOf(
          active as HTMLButtonElement,
        );
        if (at >= 0) eventIndex = at;
      }
    }
    applyStaticCopy();
    statusEl.textContent = '';
    statusEl.classList.remove('is-compact-visible');
    updateModelChrome(selectedVariant, model);
    paintModeChrome();
    renderTree();
    if (treeKey) {
      for (const button of Array.from(treeEl.querySelectorAll<HTMLButtonElement>('button[data-view-key]'))) {
        if (button.dataset.viewKey === treeKey) {
          button.focus({ preventScroll: true });
          break;
        }
      }
    }
    renderEvents();
    if (eventIndex !== null) {
      const button = eventsEl.querySelectorAll<HTMLButtonElement>('.bld-event')[eventIndex];
      button?.focus({ preventScroll: true });
    }
    paintPick(selectedPick ? buildingPickCopy(selectedPick, model) : null);
    paintContextCopy();
    paintNoticeCopy();
    paintView();
  }

  applyStaticCopy();
  updateModelChrome(selectedVariant, model);
  paintModeChrome();
  const stopLocale = subscribeLocale(() => {
    if (isDisposed()) return;
    applyLocale();
  });
  signal.addEventListener('abort', () => stopLocale(), { once: true });

  try {
    if (loaderStatus === 'ready' && factory) {
      try {
        build3DNow('tower', null);
        announceReady('tower');
      } catch {
        disposeActiveRenderer();
        resetPageState();
        mode = '2d';
        modeNotice = MODE_NOTICES.webgl;
        const token = beginPending2D();
        announce(buildingT('page.mode3dFailedLoading'), true);
        void build2DWhenReady('tower', MODE_NOTICES.webgl, token, null, false).then((outcome) => {
          settlePending2D(token);
          if (outcome === 'stale' || isDisposed()) return;
          if (outcome === 'ok') announce(buildingT('page.mode3dFailed2d'), true);
          else if (outcome === 'failed' || outcome === 'unavailable') showSchematicFailure();
        });
      }
    } else {
      const notice = loaderNotice();
      mode = '2d';
      modeNotice = notice;
      const token = beginPending2D();
      announce(buildingT('page.loading2dShort'), false);
      void build2DWhenReady('tower', notice, token, null, false).then((outcome) => {
        settlePending2D(token);
        if (outcome === 'stale' || isDisposed()) return;
        if (outcome === 'ok') announce(`${noticeCopy(notice.kind).title}.`, true);
        else if (outcome === 'failed' || outcome === 'unavailable') showSchematicFailure();
      });
    }
  } catch {
    showSchematicFailure();
    throw new Error('The 2D schematic could not start.');
  }

  return () => {
    retryToken += 1;
    clearPending2D();
    abort.abort();
    teardownScene();
  };
}
