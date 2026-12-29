/**
 * Shell-owned building page (#/building): a standalone synthetic office demonstration.
 *
 * The 3D office comes from the optional module `src/scene/building.ts` (discovered in
 * `shellLoader.ts`). This page owns the accessible floor/room controls, the synthetic evidence
 * selector, the selected-target readout and the scene lifecycle. Nothing from the room workspace,
 * the backend or the inventory is mapped into the office; every event shown here is one of the
 * module's own demo fixtures and the page says so.
 */
import {
  buildingFallbackCopy,
  describeEvidence,
  describeEvidenceResult,
  describePick,
  demoEventsFrom,
  findDevice,
  findFloor,
  findRoom,
  floorDeviceCount,
  parseBuildingModel,
  parseBuildingView,
  parsePick,
  viewKey,
  viewLabel,
  type BuildingFallbackKind,
  type BuildingModel,
  type BuildingView,
  type EvidenceDescription,
  type PickDescription,
} from './buildingData';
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
import {
  BUILDING_GRAPHICS_RESTORE_TIMEOUT_MS,
  createBuildingGraphicsLifecycle,
  type BuildingGraphicsLifecycle,
} from '../scene/buildingContextLifecycle';
import './buildingContext.css';

export interface BuildingPageOptions {
  getSettings(): { bloom: boolean; labels: boolean };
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
};

const RENDER_LINKS = `
  <nav class="page-state-links" aria-label="Available destinations">
    <a class="page-state-link" href="#/">${icon('workspace', 16)}<span>Workspace</span><span class="page-state-link-desc">Rooms and saved layouts</span></a>
    <a class="page-state-link" href="#/logs">${icon('logs', 16)}<span>Logs</span><span class="page-state-link-desc">Import local log files</span></a>
    <a class="page-state-link" href="#/ai">${icon('ai', 16)}<span>AI</span><span class="page-state-link-desc">AI analysis, skills and MCP</span></a>
  </nav>`;

function fallbackView(kind: BuildingFallbackKind, detail?: string): HTMLElement {
  const copy = buildingFallbackCopy(kind);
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
      ${kind === 'render-error' ? RENDER_LINKS : ''}
      <div class="page-state-actions">
        <a class="${kind === 'render-error' ? 'btn-ghost' : 'btn-solid'}" href="#/">Back to workspace</a>
      </div>
    </div>`,
    FALLBACK_STATE[kind],
  );
  wrap.querySelector<HTMLElement>('.page-state-eyebrow')!.textContent = copy.eyebrow;
  wrap.querySelector<HTMLElement>('.page-state-title')!.textContent = copy.title;
  wrap.querySelector<HTMLElement>('.page-state-body')!.textContent =
    kind === 'missing'
      ? 'The building scene module is not part of this build yet, so the interactive synthetic office is not shown. No telemetry or room data is loaded here.'
      : copy.body;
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
  page.className = 'page page-building';
  page.replaceChildren(stateView(`<p class="page-state-text">Loading synthetic office…</p>`, 'building-loading'));

  void (async () => {
    const loaded = await loadBuildingScene();
    if (disposed) return;
    if (loaded.status === 'missing') {
      page.replaceChildren(fallbackView('missing'));
      return;
    }
    if (loaded.status === 'error') {
      page.replaceChildren(fallbackView('load-error'));
      return;
    }
    const factory = guardBuildingFactory(loaded.module);
    if (!factory) {
      page.replaceChildren(fallbackView('invalid'));
      return;
    }
    try {
      sceneCleanup = startBuilding(page, factory, options, () => disposed);
    } catch (error) {
      // A factory/start failure is a 3D rendering failure, never "module not available".
      page.replaceChildren(fallbackView('render-error'));
      sceneCleanup = () => {};
    }
  })();

  return () => {
    disposed = true;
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
  factory: NonNullable<ReturnType<typeof guardBuildingFactory>>,
  options: BuildingPageOptions,
  isDisposed: () => boolean,
): Cleanup {
  const abort = new AbortController();
  const signal = abort.signal;
  let sceneRef: BuildingSceneLike | null = null;
  let sceneAbort: AbortController | null = null;
  let sceneGeneration = 0;
  let selectedVariant: BuildingVariant = 'tower';
  let model: BuildingModel = { floors: [] };
  let events: unknown[] = [];
  let currentView: BuildingView = { kind: 'building' };
  let activeEvent: number | null = null;
  let discovery: BuildingDiscoveryHandle | null = null;
  let floorPicker: BuildingFloorPickerHandle | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let contextState: 'active' | 'interrupted' | 'terminal' = 'active';
  let contextLifecycle: BuildingGraphicsLifecycle | null = null;
  let movedFocusToPanel = false;
  let focusOrigin: HTMLElement | null = null;

  page.innerHTML = `
    <div class="bld">
      <aside class="bld-side" aria-label="Synthetic office controls">
        <div class="bld-intro">
          <p class="bld-eyebrow">Synthetic demonstration</p>
          <h2 class="bld-heading">Office building</h2>
          <p class="bld-note" id="bld-model-label">Aster Tower · 10 floors · fictional synthetic model</p>
          <p class="bld-note">Explore the fictional model with illustrative fixture events. No backend, workspace or live feed is connected.</p>
          <p class="bld-callout" role="note">${icon('info', 15)}<span><strong>Synthetic fixture — not live or observed.</strong> Events are illustrative, not proof of cause or real activity.</span></p>
        </div>
        <p class="bld-status" id="bld-status" role="status" aria-live="polite"></p>
        <section class="bld-section" aria-labelledby="bld-pick-title">
          <div class="bld-section-head">
            <h3 id="bld-pick-title">Selected target</h3>
          </div>
          <p class="bld-pick" id="bld-pick">Click a floor, room or device in the scene to inspect it.</p>
        </section>
        <div id="bld-discovery"></div>
        <section class="bld-section" aria-labelledby="bld-view-title">
          <div class="bld-section-head">
            <h3 id="bld-view-title">View</h3>
            <span class="bld-current" id="bld-view-current">Whole building</span>
          </div>
          <div class="bld-tree" id="bld-tree" role="group" aria-label="Building view"></div>
        </section>
        <section class="bld-section" aria-labelledby="bld-evidence-title">
          <div class="bld-section-head">
            <h3 id="bld-evidence-title">Synthetic events</h3>
            <span class="bld-count" id="bld-evidence-count"></span>
          </div>
          <div class="bld-events" id="bld-events"></div>
          <button type="button" class="bld-clear" id="bld-clear-evidence" hidden>Clear evidence</button>
          <button type="button" class="bld-clear bld-view-scene" id="bld-view-scene">View scene</button>
        </section>
      </aside>
      <div class="bld-stage bld-stage--picker">
        <div class="bld-stage-canvas">
          <canvas id="building-canvas" class="bld-canvas" role="img" aria-label="3D synthetic office building demonstration"></canvas>
          <div class="bld-context-panel" id="bld-context-panel" role="alertdialog" aria-modal="false" aria-labelledby="bld-context-title" aria-describedby="bld-context-body" tabindex="-1" hidden>
            <div class="bld-context-card">
              <p class="bld-context-eyebrow">3D view · Synthetic office</p>
              <h2 class="bld-context-title" id="bld-context-title"></h2>
              <p class="bld-context-body" id="bld-context-body"></p>
              <div class="bld-context-actions">
                <a class="bld-context-action" href="#/">Back to workspace</a>
                <button type="button" class="bld-context-action" id="bld-context-reload">Reload</button>
              </div>
            </div>
          </div>
          <p class="bld-sr" id="bld-context-live" role="status" aria-live="assertive" aria-atomic="true"></p>
          <div class="bld-stage-tag" aria-hidden="true">Synthetic Aster Tower · demo fixtures</div>
        </div>
        <div class="bld-stage-rail">
          <div class="bld-stage-variant">
            <div class="bld-variant-row">
              <label class="bld-variant-label" for="bld-model-select">Synthetic model</label>
              <span class="bld-variant-badge">Fictional</span>
            </div>
            <select id="bld-model-select" class="bld-variant-select" aria-describedby="bld-variant-note">
              <option value="tower">Aster Tower · 10 floors</option>
              <option value="meridian">Meridian House · 3 floors</option>
            </select>
            <p class="bld-variant-note" id="bld-variant-note">Both models are fictional; fixtures are illustrative.</p>
          </div>
          <div id="bld-floor-picker" class="bld-floor-picker-host"></div>
        </div>
      </div>
    </div>
  `;

  const statusEl = page.querySelector<HTMLElement>('#bld-status')!;
  const viewCurrent = page.querySelector<HTMLElement>('#bld-view-current')!;
  const treeEl = page.querySelector<HTMLElement>('#bld-tree')!;
  const eventsEl = page.querySelector<HTMLElement>('#bld-events')!;
  const eventsCount = page.querySelector<HTMLElement>('#bld-evidence-count')!;
  const clearBtn = page.querySelector<HTMLButtonElement>('#bld-clear-evidence')!;
  const viewSceneBtn = page.querySelector<HTMLButtonElement>('#bld-view-scene')!;
  const pickEl = page.querySelector<HTMLElement>('#bld-pick')!;
  const modelLabel = page.querySelector<HTMLElement>('#bld-model-label')!;
  const stageTag = page.querySelector<HTMLElement>('.bld-stage-tag')!;
  const modelSelect = page.querySelector<HTMLSelectElement>('#bld-model-select')!;
  const discoveryHost = page.querySelector<HTMLElement>('#bld-discovery');
  const floorPickerHost = page.querySelector<HTMLElement>('#bld-floor-picker');
  const contextPanel = page.querySelector<HTMLElement>('#bld-context-panel')!;
  const contextTitle = page.querySelector<HTMLElement>('#bld-context-title')!;
  const contextBody = page.querySelector<HTMLElement>('#bld-context-body')!;
  const contextLive = page.querySelector<HTMLElement>('#bld-context-live')!;
  const contextReload = page.querySelector<HTMLButtonElement>('#bld-context-reload')!;

  function announce(text: string): void {
    statusEl.textContent = text;
  }

  function isCurrentScene(scene: BuildingSceneLike, targetCanvas: HTMLCanvasElement, generation: number): boolean {
    return !isDisposed() && generation === sceneGeneration && sceneRef === scene && canvas === targetCanvas;
  }

  function showContextPanel(state: 'interrupted' | 'terminal'): void {
    contextState = state;
    contextPanel.dataset.state = state;
    if (state === 'interrupted') {
      contextTitle.textContent = '3D graphics interrupted';
      contextBody.textContent = 'Waiting for graphics to recover. Your view is preserved.';
      contextLive.textContent = '3D graphics interrupted. Waiting for graphics to recover. Your view is preserved.';
    } else {
      contextTitle.textContent = '3D graphics could not recover';
      contextBody.textContent = 'The 3D view stopped. Reload to try again, or go back to the workspace.';
      contextLive.textContent = '3D graphics could not recover. Reload or go back to the workspace.';
    }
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
      announce('3D graphics interrupted. Waiting for graphics to recover. Your view is preserved.');
      return true;
    }
    if (contextState === 'terminal') {
      announce('3D graphics could not recover. Reload or go back to the workspace.');
      return true;
    }
    return false;
  }

  const settings = options.getSettings();

  function paintView(): void {
    viewCurrent.textContent = viewLabel(currentView, model);
    const activeKey = viewKey(currentView);
    treeEl.querySelectorAll<HTMLButtonElement>('button[data-view-key]').forEach((button) => {
      const active = button.dataset.viewKey === activeKey;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    // Tower variant collapses room lists to the current floor so the sidebar stays short.
    // Only visibility toggles here, so keyboard focus on a floor button is never rebuilt away.
    const collapseRooms = selectedVariant === 'tower';
    const hint = treeEl.querySelector<HTMLElement>('.bld-tree-hint');
    if (hint) hint.hidden = !(collapseRooms && currentView.kind === 'building');
    if (collapseRooms) {
      const activeFloorId = currentView.kind === 'building' ? null : currentView.floorId;
      treeEl.querySelectorAll<HTMLElement>('.bld-floor').forEach((group) => {
        const rooms = group.querySelector<HTMLElement>('.bld-rooms');
        if (rooms) rooms.hidden = group.dataset.floorId !== activeFloorId;
      });
    }
    discovery?.refreshView();
    floorPicker?.refreshView();
  }

  function changeView(view: BuildingView): boolean {
    if (isDisposed() || !sceneRef || blockSceneInteraction()) return false;
    if (typeof sceneRef.setView !== 'function') {
      announce('View switching is not available from this scene build.');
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
      announce(`Could not switch to ${viewLabel(view, model)}.`);
      return false;
    }
    currentView = got ?? view;
    paintView();
    announce(`View: ${viewLabel(currentView, model)}.`);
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
      const desc = describePick({ kind: 'device', floorId, roomId, deviceId: entry.deviceId }, model);
      paintPick(desc);
      announce(`Selected device: ${desc.title} · ${desc.context}.`);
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
    const desc =
      view.kind === 'floor'
        ? describePick({ kind: 'floor', floorId: view.floorId, roomId: null, deviceId: null }, model)
        : describePick({ kind: 'room', floorId: view.floorId, roomId: view.roomId, deviceId: null }, model);
    paintPick(desc);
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
    button.addEventListener('click', () => changeView(view), { signal });
    return button;
  }

  const countLabel = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

  function renderTree(): void {
    treeEl.replaceChildren();
    treeEl.append(viewButton({ kind: 'building' }, 'Whole building', countLabel(model.floors.length, 'floor', 'floors'), 'is-root'));
    const collapseRooms = selectedVariant === 'tower';
    if (collapseRooms) {
      const hint = document.createElement('p');
      hint.className = 'bld-empty bld-tree-hint';
      hint.textContent = 'Choose a floor to see its rooms.';
      treeEl.append(hint);
    }
    for (const floor of model.floors) {
      const group = document.createElement('div');
      group.className = 'bld-floor';
      group.dataset.floorId = floor.id;
      group.append(
        viewButton({ kind: 'floor', floorId: floor.id }, floor.name, countLabel(floorDeviceCount(floor), 'device', 'devices'), 'is-floor'),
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
              room.devices.length ? countLabel(room.devices.length, 'device', 'devices') : 'Room',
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
      empty.textContent = 'The building scene did not list any floors or rooms.';
      treeEl.append(empty);
    }
    paintView();
  }

  function eventSummary(ev: EvidenceDescription): string {
    return [ev.time, ev.severity].filter(Boolean).join(' · ');
  }

  function eventTarget(ev: EvidenceDescription): string {
    if (ev.source && ev.target) return `${ev.source} → ${ev.target}`;
    return ev.source ?? ev.target ?? '';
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
    eventsCount.textContent = events.length ? countLabel(events.length, 'event', 'events') : '';
    if (!events.length) {
      const empty = document.createElement('p');
      empty.className = 'bld-empty';
      empty.textContent = 'No synthetic events are provided by the building scene.';
      eventsEl.append(empty);
      clearBtn.hidden = true;
      return;
    }
    events.forEach((raw, index) => {
      const desc = describeEvidence(raw, index);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bld-event';
      button.setAttribute('aria-pressed', 'false');
      button.innerHTML = `
        <span class="bld-event-body">
          <span class="bld-event-label"></span>
          <span class="bld-event-meta"></span>
          <span class="bld-event-target"></span>
        </span>
      `;
      button.querySelector<HTMLElement>('.bld-event-label')!.textContent = desc.label;
      button.querySelector<HTMLElement>('.bld-event-meta')!.textContent = eventSummary(desc) || 'Synthetic fixture';
      const target = eventTarget(desc);
      const targetEl = button.querySelector<HTMLElement>('.bld-event-target')!;
      targetEl.textContent = target;
      targetEl.hidden = !target;
      button.setAttribute(
        'aria-label',
        `Show synthetic event: ${desc.label}${target ? `, ${target}` : ''}${eventSummary(desc) ? `, ${eventSummary(desc)}` : ''}`,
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
        { signal },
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
      announce('Evidence highlighting is not available from this scene build.');
      return;
    }
    let result: unknown;
    try {
      result = sceneRef.showEvidence(raw);
    } catch (error) {
      announce('Could not show the synthetic event in this scene.');
      return;
    }
    const outcome = describeEvidenceResult(result);
    const summary = describeEvidence(raw, index);
    if (!outcome.ok) {
      activeEvent = null;
      paintEventButtons();
      announce(outcome.message ?? `The scene could not show “${summary.label}”.`);
      return;
    }
    activeEvent = index;
    paintEventButtons();
    announce(outcome.message ?? `Showing synthetic event: ${summary.label}. Demo fixture only.`);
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
    announce('Synthetic evidence cleared.');
  }

  clearBtn.addEventListener('click', clearEvidence, { signal });
  contextReload.addEventListener('click', () => {
    window.location.reload();
  }, { signal });
  viewSceneBtn.addEventListener('click', () => {
    if (blockSceneInteraction()) return;
    const smooth = typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    page.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
    canvas?.focus({ preventScroll: true });
    announce(`Viewing ${VARIANT_COPY[selectedVariant].name} scene.`);
  }, { signal });

  function paintPick(desc: PickDescription | null): void {
    pickEl.replaceChildren();
    pickEl.classList.toggle('has-value', Boolean(desc));
    if (!desc) {
      pickEl.textContent = 'Click a floor, room or device in the scene to inspect it.';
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
        announce('Scene picking is not available from this scene build.');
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
        paintPick(null);
        announce('No floor, room or device at that point.');
        return;
      }
      const desc = describePick(pick, model);
      paintPick(desc);
      announce(`Selected ${desc.kindLabel.toLowerCase()}: ${desc.title}${desc.context ? ` · ${desc.context}` : ''}.`);
    }, { signal: controlSignal });
  }

  function updateModelChrome(variant: BuildingVariant, parsed: BuildingModel): void {
    const copy = VARIANT_COPY[variant];
    const fallbackFloors = variant === 'tower' ? 10 : 3;
    const floorCount = parsed.floors.length || fallbackFloors;
    const floors = `${floorCount} ${floorCount === 1 ? 'floor' : 'floors'}`;
    modelSelect.value = variant;
    modelLabel.textContent = `${copy.name} · ${floors} · fictional synthetic model`;
    stageTag.textContent = `Synthetic ${copy.name} · demo fixtures`;
    canvas?.setAttribute('aria-label', `3D synthetic ${copy.name} office building demonstration`);
  }

  function teardownScene(): void {
    sceneGeneration += 1;
    contextLifecycle?.dispose();
    contextLifecycle = null;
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
      canvas = null;
    }
    movedFocusToPanel = false;
    focusOrigin = null;
    activeEvent = null;
    events = [];
    model = { floors: [] };
    currentView = { kind: 'building' };
    treeEl.replaceChildren();
    eventsEl.replaceChildren();
    eventsCount.textContent = '';
    clearBtn.hidden = true;
    paintPick(null);
    viewCurrent.textContent = 'Whole building';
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
    announce('3D graphics could not recover. Reload or go back to the workspace.');
  }

  function buildSceneFor(variant: BuildingVariant): void {
    selectedVariant = variant;
    const generation = ++sceneGeneration;
    const freshCanvas = document.createElement('canvas');
    freshCanvas.id = 'building-canvas';
    freshCanvas.className = 'bld-canvas';
    freshCanvas.setAttribute('role', 'img');
    freshCanvas.setAttribute('aria-label', `3D synthetic ${VARIANT_COPY[variant].name} office building demonstration`);
    const oldCanvas = page.querySelector<HTMLCanvasElement>('#building-canvas');
    if (oldCanvas) oldCanvas.replaceWith(freshCanvas);
    else page.querySelector<HTMLElement>('.bld-stage-canvas')?.prepend(freshCanvas);
    canvas = freshCanvas;
    const canvasAbort = new AbortController();
    sceneAbort = canvasAbort;
    bindCanvasControls(freshCanvas, canvasAbort.signal);
    const sceneOptions: BuildingSceneOptions = {
      bloom: settings.bloom,
      labels: settings.labels,
      variant,
      startFocusedFloor: variant === 'tower' && startsFocused(),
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
        announce('3D graphics interrupted. Waiting for graphics to recover. Your view is preserved.');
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
        announce('3D view restored. Your view is preserved.');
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
    currentView = parseBuildingView(nextScene.getView?.()) ?? { kind: 'building' };
    activeEvent = null;
    updateModelChrome(variant, model);
    renderTree();
    renderEvents();
    paintPick(null);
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
    announce(
      `Synthetic demo ready: ${VARIANT_COPY[variant].name} · ${countLabel(model.floors.length, 'floor', 'floors')}.`,
    );
    // Some scene implementations resize on start; one deferred resize covers layout after mount.
    requestAnimationFrame(() => {
      if (!isDisposed() && generation === sceneGeneration && sceneRef === nextScene) sceneRef?.resize?.();
    });
  }

  function showRenderError(): void {
    abort.abort();
    page.replaceChildren(fallbackView('render-error'));
  }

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
      teardownScene();
      try {
        buildSceneFor(value);
      } catch (error) {
        teardownScene();
        showRenderError();
      }
    },
    { signal },
  );

  try {
    buildSceneFor('tower');
  } catch (error) {
    teardownScene();
    abort.abort();
    throw error;
  }

  return () => {
    abort.abort();
    teardownScene();
  };
}
