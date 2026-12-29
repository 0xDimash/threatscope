/**
 * Compact floor navigation control for the synthetic building page.
 *
 * Standalone module: mount it into any host element near the canvas with a parsed BuildingModel,
 * a current-view getter and an activation callback. It never calls scene methods, backends or
 * persistence itself and never touches a search query or evidence state; the shell hook decides
 * how to switch the view. All model text is inserted with textContent.
 *
 * Desktop: a narrow vertical elevator-style rail (Overview, current floor + previous/next,
 * direct floor list). Mobile / coarse pointers: the same DOM reflows into a compact near-canvas
 * bar (Overview, previous, current floor + room, next, native floor select). The rail positions
 * itself against its nearest positioned ancestor (the building stage) and can be overridden by
 * the host. Keep it mounted with a fixed model; cleanup before switching models.
 */
import './buildingFloorPicker.css';
import { parseBuildingView, viewKey, type BuildingModel, type BuildingView } from './buildingData';
import { deriveFloorState, floorActionTarget, type FloorPickerAction, type FloorPickerState } from './buildingFloorState';
import { icon } from './icons';
import type { Cleanup } from './shellModules';

export interface BuildingFloorPickerOptions {
  model: BuildingModel;
  /** Current scene view, read only on paint/refresh and before each action. */
  getView: () => BuildingView;
  /** Return false (or throw) when the scene cannot navigate there; the picker then re-syncs. */
  onActivate: (view: BuildingView) => boolean | void;
}

/** Cleanup plus an explicit refresh for shell paintView hooks after model or view changes. */
export type BuildingFloorPickerHandle = Cleanup & { refreshView: () => void };

const CHEVRON_UP =
  '<svg class="bfp-chevron" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg>';
const CHEVRON_DOWN =
  '<svg class="bfp-chevron" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
const LIVE_DELAY_MS = 40;

let mountCounter = 0;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function mountBuildingFloorPicker(host: HTMLElement, options: BuildingFloorPickerOptions): BuildingFloorPickerHandle {
  const uid = ++mountCounter;
  const abort = new AbortController();
  const { signal } = abort;
  let disposed = false;
  let lastFloorId: string | null = null;
  let lastKey = '';
  let liveTimer: number | undefined;

  const selectId = `bfp-select-${uid}`;

  const root = make('section', 'bfp');
  root.setAttribute('aria-label', 'Floor navigation');

  const overviewBtn = make('button', 'bfp-overview');
  overviewBtn.type = 'button';
  overviewBtn.innerHTML = `${icon('building', 14)}<span class="bfp-overview-text">Overview</span>`;

  const elevator = make('div', 'bfp-elevator');
  const prevBtn = make('button', 'bfp-step bfp-prev');
  prevBtn.type = 'button';
  prevBtn.innerHTML = CHEVRON_DOWN;
  const nextBtn = make('button', 'bfp-step bfp-next');
  nextBtn.type = 'button';
  nextBtn.innerHTML = CHEVRON_UP;

  const current = make('div', 'bfp-current');
  const currentFloor = make('span', 'bfp-current-floor');
  const currentContext = make('span', 'bfp-current-context');
  current.append(currentFloor, currentContext);
  elevator.append(prevBtn, current, nextBtn);

  const selectWrap = make('div', 'bfp-select-wrap');
  const selectLabel = make('label', 'bfp-sr', 'Go to floor');
  selectLabel.htmlFor = selectId;
  const select = make('select', 'bfp-select');
  select.id = selectId;
  const compactContext = make('span', 'bfp-compact-context');
  compactContext.id = `bfp-context-${uid}`;
  compactContext.hidden = true;
  select.setAttribute('aria-describedby', compactContext.id);
  selectWrap.append(selectLabel, select, compactContext);

  // Desktop direct selection; top floor first like an elevator panel.
  const list = make('div', 'bfp-list');
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', 'Floors');

  const live = make('p', 'bfp-sr');
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');

  root.append(overviewBtn, elevator, selectWrap, list, live);
  host.append(root);

  // ---------- static floor choices (model is fixed per mount) ----------
  const floors = deriveFloorState(options.model, null, null).floors;
  const allOption = make('option', '', 'Whole building');
  allOption.value = '';
  select.append(allOption);
  for (const floor of floors) {
    const option = make('option', '', floor.name);
    option.value = floor.id;
    select.append(option);
  }
  for (const floor of [...floors].reverse()) {
    const button = make('button', 'bfp-floor', floor.name);
    button.type = 'button';
    button.dataset.floorId = floor.id;
    button.title = floor.name;
    button.addEventListener('click', () => runAction({ type: 'floor', floorId: floor.id }), { signal });
    list.append(button);
  }
  list.hidden = floors.length === 0;

  // ---------- helpers ----------
  function readView(): BuildingView | null {
    try {
      return parseBuildingView(options.getView());
    } catch {
      return null;
    }
  }

  function announce(message: string): void {
    if (disposed) return;
    if (liveTimer !== undefined) window.clearTimeout(liveTimer);
    // Clear first so the same sentence is announced again after a repeat navigation.
    live.textContent = '';
    liveTimer = window.setTimeout(() => {
      liveTimer = undefined;
      if (!disposed) live.textContent = message;
    }, LIVE_DELAY_MS);
  }

  function setDisabled(button: HTMLButtonElement, disabled: boolean): void {
    // aria-disabled keeps keyboard focus on the button when a step reaches the first/last floor.
    button.setAttribute('aria-disabled', String(disabled));
  }

  function revealActiveFloor(active: HTMLButtonElement | undefined): void {
    if (!active || list.hidden || list.scrollHeight <= list.clientHeight) return;
    const top = active.offsetTop;
    const bottom = top + active.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }

  function paintControls(state: FloorPickerState): void {
    root.dataset.mode = state.mode;
    root.dataset.overview = String(state.overview);

    setDisabled(overviewBtn, state.mode === 'empty');
    overviewBtn.setAttribute('aria-pressed', String(state.overview));
    const overviewLabel = state.overview
      ? state.resumeFloorId && state.resumeFloorLabel
        ? `Leave overview, back to ${state.resumeFloorLabel}`
        : 'Overview'
      : 'Show whole building overview';
    overviewBtn.setAttribute('aria-label', overviewLabel);
    overviewBtn.title = overviewLabel;

    setDisabled(prevBtn, state.previous.disabled);
    const prevLabel = state.previous.disabled ? 'No previous floor' : `Previous floor: ${state.previous.label}`;
    prevBtn.setAttribute('aria-label', prevLabel);
    prevBtn.title = prevLabel;

    setDisabled(nextBtn, state.next.disabled);
    const nextLabel = state.next.disabled ? 'No next floor' : `Next floor: ${state.next.label}`;
    nextBtn.setAttribute('aria-label', nextLabel);
    nextBtn.title = nextLabel;

    currentFloor.textContent = state.mode === 'floor' && state.floorLabel ? state.floorLabel : 'Whole building';
    const context = state.mode === 'floor' ? state.roomLabel ?? '' : state.mode === 'empty' ? 'No floors listed' : 'All floors';
    currentContext.textContent = context;
    currentContext.hidden = !context;
    current.title = state.contextLabel;
    const compactRoom = state.mode === 'floor' ? state.roomLabel ?? '' : '';
    compactContext.textContent = compactRoom;
    compactContext.hidden = !compactRoom;

    select.value = state.floorId ?? '';

    let active: HTMLButtonElement | undefined;
    list.querySelectorAll<HTMLButtonElement>('button.bfp-floor').forEach((button) => {
      const isActive = button.dataset.floorId === state.floorId && state.mode === 'floor';
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
      if (isActive) active = button;
    });
    revealActiveFloor(active);
  }

  function paint(announceChange: boolean): void {
    if (disposed) return;
    const view = readView();
    const state = deriveFloorState(options.model, view, lastFloorId);
    if (state.mode === 'floor' && state.floorId) lastFloorId = state.floorId;
    const key = `${view ? viewKey(view) : 'invalid'}|${state.mode}|${state.floorId ?? ''}|${state.roomLabel ?? ''}`;
    const changed = key !== lastKey;
    lastKey = key;
    paintControls(state);
    if (announceChange && changed) {
      announce(state.overview ? 'Overview: whole building.' : `View: ${state.contextLabel}.`);
    }
  }

  function runAction(action: FloorPickerAction): void {
    if (disposed) return;
    const target = floorActionTarget(options.model, readView(), lastFloorId, action);
    if (!target) {
      paint(false);
      return;
    }
    let accepted: boolean | void;
    try {
      accepted = options.onActivate(target);
    } catch {
      paint(false);
      announce('Could not switch the view.');
      return;
    }
    if (accepted === false) {
      paint(false);
      return;
    }
    // The host's paintView hook usually re-paints through refreshView during onActivate, in
    // which case the view key already matches and this call announces nothing twice.
    paint(true);
  }

  function focusCurrent(): void {
    const active = list.querySelector<HTMLButtonElement>('button.bfp-floor.is-active');
    (active ?? overviewBtn).focus();
  }

  // ---------- events ----------
  overviewBtn.addEventListener('click', () => runAction({ type: 'overview' }), { signal });
  prevBtn.addEventListener('click', () => runAction({ type: 'previous' }), { signal });
  nextBtn.addEventListener('click', () => runAction({ type: 'next' }), { signal });
  select.addEventListener(
    'change',
    () => {
      const value = select.value;
      runAction(value ? { type: 'floor', floorId: value } : { type: 'overview' });
    },
    { signal },
  );
  // Escape returns focus to the current floor button; it is not a modal and does not stop
  // propagation, so global Escape handlers still see the key. Arrow keys stay native.
  list.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button.bfp-floor') : null;
      if (!target) return;
      event.preventDefault();
      focusCurrent();
    },
    { signal },
  );

  paint(false);

  const cleanup: Cleanup = () => {
    if (disposed) return;
    disposed = true;
    if (liveTimer !== undefined) {
      window.clearTimeout(liveTimer);
      liveTimer = undefined;
    }
    abort.abort();
    root.remove();
  };
  const handle = cleanup as BuildingFloorPickerHandle;
  handle.refreshView = () => paint(true);
  return handle;
}
