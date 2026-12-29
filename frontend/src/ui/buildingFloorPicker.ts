/**
 * Compact floor navigation control for the synthetic building page.
 *
 * Standalone module: mount it into any host element near the canvas with a parsed BuildingModel,
 * a current-view getter and an activation callback. It never calls scene methods, backends or
 * persistence itself and never touches a search query or evidence state; the shell hook decides
 * how to switch the view. All model text is inserted with textContent.
 *
 * Compact toolbar: Overview, previous/next, and one native floor select for direct keyboard
 * jumps (40 floors must not become 40 tab stops). The current floor/room is read from the same
 * select and announced through a polite live region. On the building page the host lays it out
 * in the slim top toolbar above the canvas; the standalone default rail can be overridden.
 * Keep it mounted with a fixed model; cleanup before switching models.
 */
import './buildingFloorPicker.css';
import { subscribeLocale, t } from '../i18n';
import { parseBuildingView, viewKey, type BuildingModel, type BuildingView } from './buildingData';
import { buildingT } from './buildingUiMessages';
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
  root.setAttribute('aria-label', t('building.floorNav'));

  const overviewBtn = make('button', 'bfp-overview');
  overviewBtn.type = 'button';
  overviewBtn.innerHTML = `${icon('building', 14)}<span class="bfp-overview-text"></span>`;
  const overviewText = overviewBtn.querySelector<HTMLElement>('.bfp-overview-text')!;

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

  const selectWrap = make('div', 'bfp-select-wrap');
  const selectLabel = make('label', 'bfp-sr', t('building.goToFloor'));
  selectLabel.htmlFor = selectId;
  const select = make('select', 'bfp-select');
  select.id = selectId;
  const compactContext = make('span', 'bfp-compact-context');
  compactContext.id = `bfp-context-${uid}`;
  compactContext.hidden = true;
  select.setAttribute('aria-describedby', compactContext.id);
  selectWrap.append(selectLabel, select, compactContext);

  const live = make('p', 'bfp-sr');
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');

  // DOM order matches the visual toolbar order (Overview, previous, floor select, next) so
  // keyboard Tab order and touch/screen-reader order stay aligned.
  root.append(overviewBtn, prevBtn, selectWrap, nextBtn, current, live);
  host.append(root);

  // ---------- static floor choices (model is fixed per mount) ----------
  // One native select keeps the whole model reachable with a single tab stop and supports
  // type-ahead/arrow jumps, including a 40-floor tower.
  const floors = deriveFloorState(options.model, null, null).floors;
  const allOption = make('option', '', t('building.wholeBuilding'));
  allOption.value = '';
  select.append(allOption);
  for (const floor of floors) {
    const option = make('option', '', floor.name);
    option.value = floor.id;
    select.append(option);
  }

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

  function paintCopy(): void {
    root.setAttribute('aria-label', t('building.floorNav'));
    overviewText.textContent = t('building.overview');
    selectLabel.textContent = t('building.goToFloor');
    allOption.textContent = t('building.wholeBuilding');
  }

  function paintControls(state: FloorPickerState): void {
    root.dataset.mode = state.mode;
    root.dataset.overview = String(state.overview);

    setDisabled(overviewBtn, state.mode === 'empty');
    overviewBtn.setAttribute('aria-pressed', String(state.overview));
    const overviewLabel = state.overview
      ? state.resumeFloorId && state.resumeFloorLabel
        ? buildingT('floor.backTo', { floor: state.resumeFloorLabel })
        : t('building.overview')
      : t('building.showOverview');
    overviewBtn.setAttribute('aria-label', overviewLabel);
    overviewBtn.title = overviewLabel;

    setDisabled(prevBtn, state.previous.disabled);
    const prevLabel = state.previous.disabled
      ? buildingT('floor.noPrev')
      : buildingT('floor.prev', { label: state.previous.label ?? '' });
    prevBtn.setAttribute('aria-label', prevLabel);
    prevBtn.title = prevLabel;

    setDisabled(nextBtn, state.next.disabled);
    const nextLabel = state.next.disabled
      ? buildingT('floor.noNext')
      : buildingT('floor.next', { label: state.next.label ?? '' });
    nextBtn.setAttribute('aria-label', nextLabel);
    nextBtn.title = nextLabel;

    currentFloor.textContent =
      state.mode === 'floor' && state.floorLabel ? state.floorLabel : t('building.wholeBuilding');
    const context =
      state.mode === 'floor'
        ? state.roomLabel ?? ''
        : state.mode === 'empty'
          ? t('building.noFloors')
          : t('building.allFloors');
    currentContext.textContent = context;
    currentContext.hidden = !context;
    current.title =
      state.mode === 'floor'
        ? state.contextLabel
        : state.mode === 'empty'
          ? t('building.noFloors')
          : t('building.wholeBuilding');
    const compactRoom = state.mode === 'floor' ? state.roomLabel ?? '' : '';
    compactContext.textContent = compactRoom;
    compactContext.hidden = !compactRoom;

    select.value = state.floorId ?? '';
    select.title =
      state.mode === 'floor'
        ? state.contextLabel
        : state.mode === 'empty'
          ? t('building.noFloors')
          : t('building.wholeBuilding');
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
      announce(
        state.overview
          ? buildingT('floor.overviewAnnounce')
          : buildingT('floor.viewAnnounce', { context: state.contextLabel }),
      );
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
      announce(buildingT('floor.switchFailed'));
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

  // ---------- events ----------
  overviewBtn.addEventListener(
    'click',
    () => {
      const target = floorActionTarget(options.model, readView(), lastFloorId, { type: 'overview' });
      runAction({ type: 'overview' });
      // Leaving overview lands on the remembered floor: keep keyboard focus on the selected
      // floor control instead of stranding it on the toggle.
      if (target?.kind === 'floor' && document.activeElement === overviewBtn) select.focus();
    },
    { signal },
  );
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

  paintCopy();
  paint(false);
  const stopLocale = subscribeLocale(() => {
    if (disposed) return;
    paintCopy();
    live.textContent = '';
    paint(false);
  });

  const cleanup: Cleanup = () => {
    if (disposed) return;
    disposed = true;
    stopLocale();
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
