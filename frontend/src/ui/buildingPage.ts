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
  moduleErrorText,
  type BuildingSceneLike,
  type BuildingSceneOptions,
  type Cleanup,
} from './shellModules';
import { loadBuildingScene } from './shellLoader';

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
      page.replaceChildren(fallbackView('load-error', moduleErrorText(loaded.error)));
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
      page.replaceChildren(fallbackView('render-error', moduleErrorText(error)));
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

function startBuilding(
  page: HTMLElement,
  factory: NonNullable<ReturnType<typeof guardBuildingFactory>>,
  options: BuildingPageOptions,
  isDisposed: () => boolean,
): Cleanup {
  const abort = new AbortController();
  const signal = abort.signal;
  let scene: BuildingSceneLike | null = null;
  let model: BuildingModel = { floors: [] };
  let events: unknown[] = [];
  let currentView: BuildingView = { kind: 'building' };
  let activeEvent: number | null = null;
  let selectedPick: PickDescription | null = null;
  let discovery: BuildingDiscoveryHandle | null = null;
  let floorPicker: BuildingFloorPickerHandle | null = null;

  page.innerHTML = `
    <div class="bld">
      <aside class="bld-side" aria-label="Synthetic office controls">
        <div class="bld-intro">
          <p class="bld-eyebrow">Synthetic demonstration</p>
          <h2 class="bld-heading">Office building</h2>
          <p class="bld-note">Explore a simulated office with fixture events. Nothing here comes from the backend, the room workspace or a live feed.</p>
          <p class="bld-callout" role="note">${icon('info', 15)}<span>Synthetic fixture · not live telemetry. Events are demo data from the building module.</span></p>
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
        </section>
      </aside>
      <div class="bld-stage bld-stage--picker">
        <div class="bld-stage-canvas">
          <canvas id="building-canvas" class="bld-canvas" role="img" aria-label="3D office building demonstration"></canvas>
          <div class="bld-stage-tag" aria-hidden="true">Synthetic office · demo fixtures</div>
        </div>
        <div id="bld-floor-picker" class="bld-floor-picker-host"></div>
      </div>
    </div>
  `;

  const canvas = page.querySelector<HTMLCanvasElement>('#building-canvas')!;
  const statusEl = page.querySelector<HTMLElement>('#bld-status')!;
  const viewCurrent = page.querySelector<HTMLElement>('#bld-view-current')!;
  const treeEl = page.querySelector<HTMLElement>('#bld-tree')!;
  const eventsEl = page.querySelector<HTMLElement>('#bld-events')!;
  const eventsCount = page.querySelector<HTMLElement>('#bld-evidence-count')!;
  const clearBtn = page.querySelector<HTMLButtonElement>('#bld-clear-evidence')!;
  const pickEl = page.querySelector<HTMLElement>('#bld-pick')!;

  function announce(text: string): void {
    statusEl.textContent = text;
  }

  let sceneRef: BuildingSceneLike | null = null;
  const settings = options.getSettings();
  const sceneOptions: BuildingSceneOptions = {
    bloom: settings.bloom,
    labels: settings.labels,
    onViewChange(view: unknown): void {
      if (isDisposed()) return;
      const parsed = parseBuildingView(view);
      if (!parsed) return;
      currentView = parsed;
      paintView();
    },
  };
  const created = factory(canvas, sceneOptions);
  scene = asBuildingScene(created);
  if (!scene) {
    try {
      created.dispose?.();
    } catch {
      /* ignore */
    }
    throw new Error('The building scene module did not return a usable scene.');
  }
  sceneRef = scene;
  try {
    scene.start?.();
  } catch (error) {
    try {
      scene.dispose?.();
    } catch {
      /* ignore */
    }
    sceneRef = null;
    throw error;
  }
  // Some scene implementations resize on start; one deferred resize covers layout after mount.
  requestAnimationFrame(() => {
    if (!isDisposed()) sceneRef?.resize?.();
  });

  model = parseBuildingModel(scene.getModel?.());
  const rawEvents = scene.getDemoEvents?.();
  events = demoEventsFrom(rawEvents);
  currentView = parseBuildingView(scene.getView?.()) ?? { kind: 'building' };

  function paintView(): void {
    viewCurrent.textContent = viewLabel(currentView, model);
    const activeKey = viewKey(currentView);
    treeEl.querySelectorAll<HTMLButtonElement>('button[data-view-key]').forEach((button) => {
      const active = button.dataset.viewKey === activeKey;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    discovery?.refreshView();
    floorPicker?.refreshView();
  }

  function changeView(view: BuildingView): boolean {
    if (isDisposed() || !sceneRef) return false;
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
    if (isDisposed() || !sceneRef) return false;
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
    for (const floor of model.floors) {
      const group = document.createElement('div');
      group.className = 'bld-floor';
      group.append(
        viewButton({ kind: 'floor', floorId: floor.id }, floor.name, countLabel(floorDeviceCount(floor), 'device', 'devices'), 'is-floor'),
      );
      if (floor.rooms.length) {
        const list = document.createElement('div');
        list.className = 'bld-rooms';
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
      announce(`Could not show the synthetic event: ${moduleErrorText(error)}`);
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

  function paintPick(desc: PickDescription | null): void {
    selectedPick = desc;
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
  const gestures = createPointerGestureGuard();
  canvas.addEventListener('pointerdown', (event) => gestures.pointerDown(event), { signal });
  canvas.addEventListener('pointerup', (event) => gestures.pointerUp(event), { signal });
  canvas.addEventListener('pointercancel', () => gestures.pointerCancel(), { signal });
  canvas.addEventListener('click', (event) => {
    if (!gestures.shouldPick()) return;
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
  }, { signal });

  renderTree();
  renderEvents();
  paintPick(selectedPick);

  const discoveryHost = page.querySelector<HTMLElement>('#bld-discovery');
  if (discoveryHost) {
    discovery = mountBuildingDiscovery(discoveryHost, {
      model,
      getView: () => currentView,
      onActivate: activateEntry,
    });
  }
  const floorPickerHost = page.querySelector<HTMLElement>('#bld-floor-picker');
  if (floorPickerHost) {
    floorPicker = mountBuildingFloorPicker(floorPickerHost, {
      model,
      getView: () => currentView,
      onActivate: changeView,
    });
  }
  announce('Synthetic office ready. Demo fixtures only.');

  // Track the scene on the outer handle so dispose always reaches it, even before any event.
  (page as HTMLElement & { __bldScene?: BuildingSceneLike }).__bldScene = scene;

  return () => {
    floorPicker?.();
    floorPicker = null;
    discovery?.();
    discovery = null;
    abort.abort();
    const target = sceneRef ?? (page as HTMLElement & { __bldScene?: BuildingSceneLike }).__bldScene ?? null;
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
    sceneRef = null;
    delete (page as HTMLElement & { __bldScene?: BuildingSceneLike }).__bldScene;
  };
}
