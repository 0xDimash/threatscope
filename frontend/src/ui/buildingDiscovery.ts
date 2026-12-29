/**
 * Compact "Find in building" control for the synthetic building page.
 *
 * Standalone module: mount it into any host element with a parsed `BuildingModel`, a current
 * view getter and an activation callback. It calls no scene methods itself; the shell hook
 * decides how to switch view or focus a device. No backend calls, no persistence, no route or
 * evidence state. All model text is inserted with textContent.
 */
import './buildingDiscovery.css';
import { subscribeLocale, t } from '../i18n';
import { parseBuildingView, viewKey, type BuildingModel, type BuildingView } from './buildingData';
import {
  DEFAULT_BUILDING_FILTERS,
  buildBuildingSearchIndex,
  searchBuilding,
  stepResultIndex,
  suggestionsForView,
  type BuildingSearchFilterKind,
  type BuildingSearchOutcome,
  type BuildingSearchResult,
  type BuildingViewSuggestion,
} from './buildingSearch';
import { buildingCount, buildingT } from './buildingUiMessages';
import type { Cleanup } from './shellModules';

export type { BuildingSearchResult } from './buildingSearch';

export interface BuildingDiscoveryOptions {
  model: BuildingModel;
  /** Return false (or throw) when the scene cannot navigate there; the module then says so. */
  onActivate: (entry: BuildingSearchResult) => boolean | void;
  /** Current scene view; read only to offer a few scoped quick picks when no query is set. */
  getView?: () => BuildingView;
}

/** Cleanup plus an explicit refresh for shell paintView hooks after tree/scene view changes. */
export type BuildingDiscoveryHandle = Cleanup & { refreshView: () => void };

const INITIAL_RESULTS = 8;
const QUICK_PICKS = 4;
const LIVE_DELAY_MS = 300;

let mountCounter = 0;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function kindLabel(kind: BuildingSearchResult['kind']): string {
  if (kind === 'floor') return t('building.kindFloor');
  if (kind === 'room') return t('building.kindRoom');
  return t('building.kindDevice');
}

function kindPlural(kind: BuildingSearchFilterKind): string {
  if (kind === 'floor') return buildingT('discovery.kindPluralFloor');
  if (kind === 'room') return buildingT('discovery.kindPluralRoom');
  if (kind === 'device') return buildingT('discovery.kindPluralDevice');
  return buildingT('discovery.kindPluralEntry');
}

function filterLabel(value: string): string {
  if (value === 'floor') return buildingT('discovery.filterFloors');
  if (value === 'room') return buildingT('discovery.filterRooms');
  if (value === 'device') return buildingT('discovery.filterDevices');
  return t('building.allTypes');
}

function suggestionLabel(raw: string): string {
  if (raw === 'Rooms on this floor') return buildingT('discovery.quickRooms');
  if (raw === 'Devices in this room') return buildingT('discovery.quickDevices');
  return raw;
}

export function mountBuildingDiscovery(host: HTMLElement, options: BuildingDiscoveryOptions): BuildingDiscoveryHandle {
  const uid = ++mountCounter;
  const index = buildBuildingSearchIndex(options.model);
  const abort = new AbortController();
  const { signal } = abort;
  let disposed = false;

  const ids = {
    title: `bd-title-${uid}`,
    hint: `bd-hint-${uid}`,
    help: `bd-help-${uid}`,
    input: `bd-input-${uid}`,
    kind: `bd-kind-${uid}`,
    floor: `bd-floor-${uid}`,
    summary: `bd-summary-${uid}`,
    results: `bd-results-${uid}`,
    quick: `bd-quick-${uid}`,
    live: `bd-live-${uid}`,
  };

  let query = '';
  let kind: BuildingSearchFilterKind = DEFAULT_BUILDING_FILTERS.kind;
  let floorId: string | null = DEFAULT_BUILDING_FILTERS.floorId;
  let expanded = false;
  let currentOutcome: BuildingSearchOutcome | null = null;
  let currentResults: BuildingSearchResult[] = [];
  let lastViewKey = '';
  let liveTimer: number | undefined;

  // ---------- static structure (native controls only) ----------
  const root = make('section', 'bd');
  root.setAttribute('aria-labelledby', ids.title);

  const head = make('div', 'bd-head');
  const title = make('h3', 'bd-title');
  title.id = ids.title;
  const hint = make('p', 'bd-hint');
  hint.id = ids.hint;
  const help = make('p', 'bd-sr');
  help.id = ids.help;
  head.append(title, hint, help);

  const searchWrap = make('div', 'bd-search');
  const inputLabel = make('label', 'bd-sr');
  inputLabel.htmlFor = ids.input;
  const input = make('input', 'bd-input');
  input.id = ids.input;
  input.type = 'search';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.enterKeyHint = 'search';
  input.setAttribute('aria-describedby', `${ids.hint} ${ids.help}`);
  input.setAttribute('aria-controls', ids.results);
  searchWrap.append(inputLabel, input);

  const filters = make('div', 'bd-filters');
  const kindField = make('div', 'bd-field');
  const kindFieldLabel = make('label', 'bd-field-label');
  kindFieldLabel.htmlFor = ids.kind;
  const kindSelect = make('select', 'bd-select');
  kindSelect.id = ids.kind;
  for (const value of ['all', 'floor', 'room', 'device'] as const) {
    const option = make('option', '', '');
    option.value = value;
    kindSelect.append(option);
  }
  kindField.append(kindFieldLabel, kindSelect);

  const floorField = make('div', 'bd-field');
  const floorLabel = make('label', 'bd-field-label');
  floorLabel.htmlFor = ids.floor;
  const floorSelect = make('select', 'bd-select');
  floorSelect.id = ids.floor;
  const allFloors = make('option', '', '');
  allFloors.value = '';
  floorSelect.append(allFloors);
  for (const floor of index.floors) {
    const option = make('option', '', floor.name);
    option.value = floor.id;
    floorSelect.append(option);
  }
  floorField.append(floorLabel, floorSelect);
  filters.append(kindField, floorField);

  const statusRow = make('div', 'bd-status-row');
  const summary = make('p', 'bd-summary');
  summary.id = ids.summary;
  const resetBtn = make('button', 'bd-reset');
  resetBtn.type = 'button';
  resetBtn.hidden = true;
  statusRow.append(summary, resetBtn);

  const resultsList = make('ul', 'bd-results');
  resultsList.id = ids.results;
  const emptyEl = make('p', 'bd-empty');
  emptyEl.hidden = true;
  const moreBtn = make('button', 'bd-more');
  moreBtn.type = 'button';
  moreBtn.hidden = true;
  const quickWrap = make('div', 'bd-quick');
  quickWrap.id = ids.quick;
  quickWrap.hidden = true;
  const liveEl = make('p', 'bd-sr');
  liveEl.id = ids.live;
  liveEl.setAttribute('role', 'status');
  liveEl.setAttribute('aria-live', 'polite');
  liveEl.setAttribute('aria-atomic', 'true');

  root.append(head, searchWrap, filters, statusRow, resultsList, emptyEl, moreBtn, quickWrap, liveEl);
  host.append(root);

  // ---------- helpers ----------
  function readView(): BuildingView | null {
    if (!options.getView) return null;
    try {
      return parseBuildingView(options.getView());
    } catch {
      return null;
    }
  }

  function paintStaticCopy(): void {
    title.textContent = t('building.findTitle');
    hint.textContent = t('building.findHint');
    help.textContent = buildingT('discovery.help');
    inputLabel.textContent = t('building.findInput');
    input.placeholder = t('building.searchPlaceholder');
    kindFieldLabel.textContent = t('building.typeFilter');
    for (const option of Array.from(kindSelect.options)) option.textContent = filterLabel(option.value);
    floorLabel.textContent = t('building.kindFloor');
    allFloors.textContent = t('building.allFloors');
    resetBtn.textContent = t('building.reset');
    resultsList.setAttribute('aria-label', buildingT('discovery.resultsAria'));
  }

  function indexSummary(): string {
    if (index.entries.length === 0) return t('building.noFloorsOrRooms');
    return [
      buildingCount('floor', index.counts.floor),
      buildingCount('room', index.counts.room),
      buildingCount('device', index.counts.device),
    ].join(' · ');
  }

  function emptyMessage(): string {
    const trimmed = query.trim();
    const floorName = floorId ? index.floors.find((floor) => floor.id === floorId)?.name ?? floorId : null;
    const hasFilter = kind !== 'all' || floorName !== null;
    if (trimmed) {
      return hasFilter
        ? buildingT('discovery.noMatchFiltered', { query: trimmed })
        : buildingT('discovery.noMatch', { query: trimmed });
    }
    if (floorName) {
      return buildingT('discovery.emptyKindOnFloor', { kind: kindPlural(kind), floor: floorName });
    }
    return buildingT('discovery.emptyKind', { kind: kindPlural(kind) });
  }

  function describeOutcome(outcome: BuildingSearchOutcome, showAllAnnouncement = false): string {
    if (!outcome.hasCriteria) return buildingT('discovery.searchCleared');
    if (outcome.total === 0) return buildingT('discovery.noMatches');
    const results = buildingCount('result', outcome.total);
    if (showAllAnnouncement && outcome.results.length === outcome.total) {
      return buildingT('discovery.showingAll', { results });
    }
    if (outcome.total > outcome.results.length) {
      return buildingT('discovery.showingFirst', { results, shown: outcome.results.length });
    }
    return `${results}.`;
  }

  function scheduleLive(message: string): void {
    if (liveTimer !== undefined) window.clearTimeout(liveTimer);
    liveTimer = window.setTimeout(() => {
      liveTimer = undefined;
      if (!disposed) liveEl.textContent = message;
    }, LIVE_DELAY_MS);
  }

  function announceNow(message: string): void {
    if (liveTimer !== undefined) {
      window.clearTimeout(liveTimer);
      liveTimer = undefined;
    }
    liveEl.textContent = message;
  }

  function resultButtons(): HTMLButtonElement[] {
    return Array.from(resultsList.querySelectorAll<HTMLButtonElement>('button.bd-result'));
  }

  function suggestionButtons(): HTMLButtonElement[] {
    return Array.from(quickWrap.querySelectorAll<HTMLButtonElement>('button.bd-result'));
  }

  function activeListButtons(): HTMLButtonElement[] {
    return currentOutcome?.hasCriteria ? resultButtons() : suggestionButtons();
  }

  function activate(entry: BuildingSearchResult): void {
    let accepted: boolean | void;
    try {
      accepted = options.onActivate(entry);
    } catch {
      announceNow(buildingT('discovery.openFailed', { title: entry.title }));
      return;
    }
    if (accepted === false) {
      announceNow(buildingT('discovery.unavailable', { kind: kindLabel(entry.kind), title: entry.title }));
      return;
    }
    if (entry.kind === 'device') {
      announceNow(buildingT('discovery.openedDevice', { title: entry.title, context: entry.context }));
    } else {
      announceNow(buildingT('discovery.openedEntry', { kind: kindLabel(entry.kind), title: entry.title }));
    }
  }

  function handleResultKey(event: KeyboardEvent, button: HTMLButtonElement, source: 'results' | 'quick'): void {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const list = source === 'results' ? resultButtons() : suggestionButtons();
      const at = list.indexOf(button);
      if (at < 0) return;
      event.preventDefault();
      if (event.key === 'ArrowDown') {
        const next = stepResultIndex(at, 1, list.length);
        if (next >= 0 && next !== at) list[next].focus();
        return;
      }
      if (at === 0) {
        input.focus();
        return;
      }
      const previous = stepResultIndex(at, -1, list.length);
      if (previous >= 0) list[previous].focus();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      input.focus();
    }
  }

  function resultItem(result: BuildingSearchResult, source: 'results' | 'quick'): HTMLLIElement {
    const item = make('li', 'bd-item');
    const button = make('button', 'bd-result');
    button.type = 'button';
    button.dataset.kind = result.kind;
    const top = make('span', 'bd-result-top');
    const titleEl = make('span', 'bd-result-title', result.title);
    const kindEl = make('span', 'bd-result-kind', kindLabel(result.kind));
    top.append(titleEl, kindEl);
    const contextEl = make('span', 'bd-result-context', result.context);
    button.append(top, contextEl);
    button.addEventListener('click', () => activate(result), { signal });
    button.addEventListener('keydown', (event) => handleResultKey(event, button, source), { signal });
    item.append(button);
    return item;
  }

  function renderQuickPicks(): void {
    quickWrap.replaceChildren();
    const view = readView();
    lastViewKey = view ? viewKey(view) : '';
    const suggestion: BuildingViewSuggestion | null = suggestionsForView(index, view, QUICK_PICKS);
    if (!suggestion) {
      quickWrap.hidden = true;
      return;
    }
    const label = make('p', 'bd-quick-label', suggestionLabel(suggestion.label));
    label.id = `${ids.quick}-label`;
    const list = make('ul', 'bd-quick-list');
    list.setAttribute('aria-labelledby', label.id);
    for (const result of suggestion.results) list.append(resultItem(result, 'quick'));
    quickWrap.append(label, list);
    if (suggestion.remaining > 0) {
      quickWrap.append(make('p', 'bd-quick-more', buildingT('discovery.quickMore', { count: suggestion.remaining })));
    }
    quickWrap.hidden = false;
  }

  function render(focusNewIndex?: number): BuildingSearchOutcome {
    const outcome = searchBuilding(index, query, {
      kind,
      floorId,
      limit: expanded ? undefined : INITIAL_RESULTS,
    });
    currentOutcome = outcome;
    currentResults = outcome.results;
    resetBtn.hidden = !outcome.hasCriteria;
    resultsList.replaceChildren();
    quickWrap.replaceChildren();

    if (!outcome.hasCriteria) {
      currentResults = [];
      resultsList.hidden = true;
      emptyEl.hidden = true;
      moreBtn.hidden = true;
      summary.textContent = indexSummary();
      renderQuickPicks();
      return outcome;
    }

    quickWrap.hidden = true;
    if (outcome.total === 0) {
      resultsList.hidden = true;
      emptyEl.hidden = false;
      emptyEl.textContent = emptyMessage();
      moreBtn.hidden = true;
      summary.textContent = buildingT('discovery.summaryNoMatches');
      return outcome;
    }

    emptyEl.hidden = true;
    resultsList.hidden = false;
    for (const result of outcome.results) resultsList.append(resultItem(result, 'results'));
    if (outcome.total > outcome.results.length) {
      summary.textContent = buildingT('discovery.summaryShowing', {
        shown: outcome.results.length,
        total: outcome.total,
      });
      moreBtn.textContent = buildingT('discovery.showAll', { total: outcome.total });
      moreBtn.hidden = false;
    } else {
      summary.textContent = buildingCount('result', outcome.total);
      moreBtn.hidden = true;
      moreBtn.textContent = '';
    }
    if (focusNewIndex !== undefined) {
      const buttons = resultButtons();
      const target = buttons[Math.min(Math.max(0, focusNewIndex), buttons.length - 1)];
      target?.focus();
    }
    return outcome;
  }

  /** Called by the shell's paintView hook; never touches an active search or its focus. */
  function refreshView(): void {
    if (currentOutcome?.hasCriteria) return;
    const view = readView();
    const key = view ? viewKey(view) : '';
    if (key === lastViewKey) return;
    const hadQuickFocus = quickWrap.contains(document.activeElement);
    renderQuickPicks();
    if (hadQuickFocus) input.focus();
  }

  function syncFloorTitle(): void {
    const selected = floorId ? index.floors.find((floor) => floor.id === floorId) : undefined;
    floorSelect.title = selected ? selected.name : t('building.allFloors');
  }

  function clearFilters(): void {
    kind = 'all';
    floorId = null;
    kindSelect.value = 'all';
    floorSelect.value = '';
    syncFloorTitle();
    expanded = false;
  }

  function resetAll(): void {
    query = '';
    input.value = '';
    clearFilters();
  }

  // ---------- events ----------
  input.addEventListener('input', () => {
    query = input.value;
    expanded = false;
    const outcome = render();
    scheduleLive(describeOutcome(outcome));
  }, { signal });

  input.addEventListener('focus', refreshView, { signal });

  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const buttons = activeListButtons();
      if (buttons.length === 0) return;
      event.preventDefault();
      buttons[event.key === 'ArrowDown' ? 0 : buttons.length - 1].focus();
      return;
    }
    if (event.key === 'Enter') {
      if (currentOutcome?.hasCriteria && currentResults.length > 0) {
        event.preventDefault();
        activate(currentResults[0]);
      }
      return;
    }
    if (event.key === 'Escape') {
      if (query) {
        event.preventDefault();
        event.stopPropagation();
        query = '';
        input.value = '';
        expanded = false;
        scheduleLive(describeOutcome(render()));
        return;
      }
      if (kind !== 'all' || floorId !== null) {
        event.preventDefault();
        event.stopPropagation();
        clearFilters();
        render();
        announceNow(buildingT('discovery.filtersCleared'));
      }
    }
  }, { signal });

  kindSelect.addEventListener('change', () => {
    const value = kindSelect.value;
    kind = value === 'floor' || value === 'room' || value === 'device' ? value : 'all';
    if (kind === 'all') kindSelect.value = 'all';
    expanded = false;
    scheduleLive(describeOutcome(render()));
  }, { signal });

  floorSelect.addEventListener('change', () => {
    const value = floorSelect.value;
    floorId = value && index.floors.some((floor) => floor.id === value) ? value : null;
    if (floorId === null) floorSelect.value = '';
    syncFloorTitle();
    expanded = false;
    scheduleLive(describeOutcome(render()));
  }, { signal });

  resetBtn.addEventListener('click', () => {
    resetAll();
    const outcome = render();
    input.focus();
    announceNow(describeOutcome(outcome));
  }, { signal });

  moreBtn.addEventListener('click', () => {
    const firstNew = currentResults.length;
    expanded = true;
    const outcome = render(firstNew);
    scheduleLive(describeOutcome(outcome, true));
  }, { signal });

  // Initial paint without a live announcement.
  paintStaticCopy();
  syncFloorTitle();
  render();
  const stopLocale = subscribeLocale(() => {
    if (disposed) return;
    const active = document.activeElement;
    let focusTarget: { source: 'results' | 'quick'; index: number } | null = null;
    if (active instanceof HTMLElement) {
      if (resultsList.contains(active)) {
        const at = resultButtons().indexOf(active as HTMLButtonElement);
        if (at >= 0) focusTarget = { source: 'results', index: at };
      } else if (quickWrap.contains(active)) {
        const at = suggestionButtons().indexOf(active as HTMLButtonElement);
        if (at >= 0) focusTarget = { source: 'quick', index: at };
      }
    }
    paintStaticCopy();
    syncFloorTitle();
    if (liveTimer !== undefined) {
      window.clearTimeout(liveTimer);
      liveTimer = undefined;
    }
    liveEl.textContent = '';
    render();
    if (focusTarget) {
      const list = focusTarget.source === 'results' ? resultButtons() : suggestionButtons();
      (list[focusTarget.index] ?? input).focus();
    }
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
  const handle = cleanup as BuildingDiscoveryHandle;
  handle.refreshView = refreshView;
  return handle;
}
