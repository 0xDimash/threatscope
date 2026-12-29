/**
 * Network map: every device by subnet, with cables (physical) or conversations (logical), and the
 * likely path of one event drawn on top. Positions come from `netLayout.ts`.
 */
import './networkMap.css';
import { analyseEvent, investigateEvent, markCve, type AssetExposure, type Inventory, type Investigation } from '../data/api';
import { subscribeLocale, t } from '../i18n';
import type { Asset, LinkLayer, SecurityEvent } from '../types/contract';
import { describeFailure } from './apiMessages';
import { MISSING, indexAssets, modelLabel, textOrDash } from './assetInfo';
import { COMPACT_QUERY } from './compact';
import { button, el, openDialog } from './dom';
import { investigationReport } from './eventExport';
import { openCveCount, type ExposureIndex } from './exposure';
import { downloadBlob, figureFileName } from './figures';
import { renderInvestigation } from './investigation';
import { mapT, networkResultDetail } from './mapUiMessages';
import {
  INTERNET, NODE, clampView, compactMapLayout, edgePath, layoutNetwork, nodeIdOf, type MapEdge, type MapLayout, type MapLayoutOptions, type MapNode, type MapView,
} from './netLayout';
import { detailsOpenFor, resizeMapView, type DetailPreference } from './networkPane';
import { panViewForNode, revealViewForNode } from './networkReveal';
import { searchNetworkDevices } from './networkSearch';

export interface NetworkMapOptions {
  /** Read each time the map draws, so edits made in the device form show up. */
  inventory(): Inventory;
  exposure(): ExposureIndex;
  /** Show this event's path. Without it the map is just the network. */
  event?: SecurityEvent;
  /** Device selected when the map opens. */
  assetId?: string;
  openDevice(assetId: string, onChanged: () => void): void;
  /** Reload the inventory and CVE status after a change made from the map. */
  refresh(): Promise<void>;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const MARGIN = 24;
/** Phone breakpoint shared with networkMap.css: the map takes the whole screen and stacks the side. */
const compactQuery = COMPACT_QUERY;
/** Height reserved at the top of the phone map for the zoom controls. */
const COMPACT_TOP_INSET = 58;

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K, attributes: Record<string, string | number>, text?: string,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  if (text !== undefined) element.textContent = text;
  return element;
}

function clip(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;
}

const pairKey = (a: string, b: string): string => [a, b].sort().join('|');
let searchFieldSeq = 0;
let detailPaneSeq = 0;

export function openNetworkMap(root: HTMLElement, options: NetworkMapOptions): void {
  const { event } = options;
  const dialog = openDialog(root, 'netmap', mapT('map.title.network'));
  const stage = el('div', 'netmap-stage');
  const side = el('aside', 'netmap-side');
  const layerButtons = {
    physical: button('netmap-tab', mapT('map.layer.physical'), () => setLayer('physical')),
    logical: button('netmap-tab', mapT('map.layer.logical'), () => setLayer('logical')),
  };
  const tabs = el('div', 'netmap-tabs', layerButtons.physical, layerButtons.logical);
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', mapT('map.layerGroupAria'));

  const searchSeq = ++searchFieldSeq;
  const searchInput = el('input', 'netmap-search-input');
  searchInput.type = 'search';
  searchInput.id = `netmap-search-${searchSeq}`;
  searchInput.placeholder = mapT('map.search.placeholder');
  searchInput.autocomplete = 'off';
  searchInput.spellcheck = false;
  searchInput.setAttribute('aria-label', mapT('map.search.placeholder'));
  const searchClear = button('netmap-search-clear', t('button.clear'), () => clearSearch());
  searchClear.setAttribute('aria-label', mapT('map.search.clearAria'));
  searchClear.disabled = true;
  const searchCount = el('span', 'netmap-search-count');
  searchCount.setAttribute('role', 'status');
  searchCount.setAttribute('aria-live', 'polite');
  const searchResults = el('div', 'netmap-search-results');
  searchResults.id = `netmap-search-results-${searchSeq}`;
  searchResults.hidden = true;
  searchResults.setAttribute('aria-label', mapT('map.search.resultsAria'));
  searchInput.setAttribute('aria-controls', searchResults.id);
  const search = el('div', 'netmap-search', searchInput, searchClear, searchCount, searchResults);

  const sideTitle = el('span', 'netmap-side-title');
  const sideStatus = el('span', 'netmap-side-status');
  sideStatus.setAttribute('role', 'status');
  sideStatus.setAttribute('aria-live', 'polite');
  const sideAction = el('span', 'netmap-side-action');
  const sideToggle = el('button', 'netmap-side-toggle');
  sideToggle.type = 'button';
  sideToggle.append(el('span', 'netmap-side-summary', sideTitle, sideStatus), sideAction);
  const sideBody = el('div', 'netmap-side-body');
  sideBody.id = `netmap-side-body-${++detailPaneSeq}`;
  sideToggle.setAttribute('aria-controls', sideBody.id);
  side.append(sideToggle, sideBody);

  const titleEl = el('h2', '', event ? mapT('map.title.attackPath') : mapT('map.title.network'));
  const closeButton = button('netmap-close', t('button.close'), () => dialog.close());
  dialog.append(
    el(
      'header', 'netmap-head',
      titleEl,
      tabs,
      search,
      closeButton,
    ),
    stage,
    side,
  );

  let layer: LinkLayer = 'logical';
  let selected: string | null = options.assetId ?? null;
  let found: Investigation | null = null;
  let query = '';
  let searchOpen = false;
  let suppressFocusOpen = false;
  let detailPreference: DetailPreference = null;
  const isCompact = (): boolean => window.matchMedia(compactQuery).matches;
  const margin = (): number => (isCompact() ? 12 : MARGIN);

  function detailsOpen(): boolean {
    return detailsOpenFor({
      compact: isCompact(),
      preference: detailPreference,
      hasEvent: Boolean(event),
      hasSelection: Boolean(selected),
    });
  }

  function applyDetailState(): void {
    const open = detailsOpen();
    dialog.classList.toggle('is-details-open', open);
    sideToggle.setAttribute('aria-expanded', String(open));
    sideBody.hidden = !open;
    sideAction.textContent = mapT(open ? 'map.side.hideDetails' : 'map.side.showDetails');
  }

  function toggleDetails(): void {
    detailPreference = detailsOpen() ? 'closed' : 'open';
    applyDetailState();
  }
  sideToggle.addEventListener('click', toggleDetails);
  const layoutOptions = (): MapLayoutOptions => (
    isCompact() ? compactMapLayout(stage.clientWidth) : {}
  );
  let layout: MapLayout = layoutNetwork([], [], layer, layoutOptions());
  let canvas: SVGSVGElement | null = null;
  // Visible part of the map, in map units.
  let view: MapView = { x: 0, y: 0, width: 1, height: 1 };

  function setLayer(next: LinkLayer): void {
    const focusInStage = stage.contains(document.activeElement);
    layer = next;
    draw();
    fit();
    if (selected) {
      revealSelected();
      if (focusInStage) focusNode(nodeIdOf(options.inventory().assets, layer)(selected));
    }
  }

  function applyView(): void {
    canvas?.setAttribute('viewBox', `${view.x} ${view.y} ${view.width} ${view.height}`);
  }

  function setView(next: MapView): void {
    view = clampView(next, layout, margin());
    applyView();
  }

  function fit(): void {
    const compact = isCompact();
    const pad = margin();
    const stageWidth = Math.max(1, stage.clientWidth);
    const stageHeight = Math.max(1, stage.clientHeight);
    if (compact) {
      // Never shrink phone cards below 1:1: fit the width, align the top under the zoom buttons,
      // and let the user pan down a tall map. If it fits, centre it vertically.
      const viewWidth = stageWidth;
      const viewHeight = stageHeight;
      const contentWidth = layout.width + 2 * pad;
      const contentHeight = layout.height + 2 * pad;
      view = {
        x: contentWidth <= viewWidth ? layout.width / 2 - viewWidth / 2 : -pad,
        y: contentHeight <= viewHeight
          ? layout.height / 2 - viewHeight / 2
          : -pad - COMPACT_TOP_INSET,
        width: viewWidth,
        height: viewHeight,
      };
    } else {
      const contentWidth = layout.width + 2 * pad;
      const contentHeight = layout.height + 2 * pad;
      const scale = Math.min(1.5, stageWidth / contentWidth, stageHeight / contentHeight);
      const width = stageWidth / scale;
      const height = stageHeight / scale;
      view = {
        x: layout.width / 2 - width / 2,
        y: layout.height / 2 - height / 2,
        width,
        height,
      };
    }
    view = clampView(view, layout, pad);
    applyView();
    recordStageSize();
  }

  let lastStage = { width: 0, height: 0 };
  let lastCompact = isCompact();
  function recordStageSize(): void {
    lastStage = { width: Math.max(1, stage.clientWidth), height: Math.max(1, stage.clientHeight) };
  }

  /** Zoom around a point given as a fraction of the stage, so what is under the pointer stays put. */
  function zoom(factor: number, atX = 0.5, atY = 0.5): void {
    const maxWidth = Math.max(layout.width * 1.6 + 120, 400);
    const minWidth = Math.min(maxWidth, Math.max(NODE.width * 1.5, 234));
    const width = Math.min(maxWidth, Math.max(minWidth, view.width * factor));
    const scale = width / view.width;
    setView({
      x: view.x + view.width * (1 - scale) * atX,
      y: view.y + view.height * (1 - scale) * atY,
      width,
      height: view.height * scale,
    });
  }

  /** Reveal a node inside the safe area, zooming in to a readable bounded scale if needed. */
  function revealNode(nodeId: string): void {
    const node = layout.nodes.find((candidate) => candidate.id === nodeId);
    if (!node) return;
    const compact = isCompact();
    const inset = 16;
    setView(
      revealViewForNode(view, node, layout, {
        stageWidth: stage.clientWidth,
        stageHeight: stage.clientHeight,
        sideInset: inset,
        topInset: compact ? COMPACT_TOP_INSET : inset,
        bottomInset: inset,
        pad: margin(),
      }),
    );
  }

  function revealSelected(): void {
    if (!selected) return;
    revealNode(nodeIdOf(options.inventory().assets, layer)(selected));
    recordStageSize();
  }

  function draw(): void {
    const { assets, links } = options.inventory();
    layout = layoutNetwork(assets, links, layer, layoutOptions());
    for (const key of ['physical', 'logical'] as const) {
      layerButtons[key].classList.toggle('active', key === layer);
      layerButtons[key].setAttribute('aria-pressed', String(key === layer));
    }

    const toNode = nodeIdOf(assets, layer);
    const path = found?.[layer];
    const hops = path?.status === 'routed' ? path.hops.map(toNode) : [];
    const route = path?.from_outside && hops.length ? [INTERNET, ...hops] : hops;
    const routeEdges = new Set(route.slice(1).map((id, index) => pairKey(route[index], id)));
    const exposed = new Set((path?.exposed ?? []).map((item) => toNode(item.asset_id)));
    const chosen = selected ? toNode(selected) : null;
    const at = new Map(layout.nodes.map((node) => [node.id, node]));

    canvas = svg('svg', { class: route.length ? 'netmap-svg has-route' : 'netmap-svg' });
    for (const group of layout.groups) {
      const groupLabel = group.label === 'Subnet not recorded' ? mapT('map.group.notRecorded') : group.label;
      canvas.append(
        svg('rect', { class: 'netmap-group', x: group.x, y: group.y, width: group.width, height: group.height, rx: 8 }),
        svg('text', { class: 'netmap-group-label', x: group.x + 16, y: group.y + 21 }, groupLabel),
      );
    }
    // Route edges last, so they sit on top of the others.
    const onRoute = (edge: MapEdge): boolean => routeEdges.has(pairKey(edge.source, edge.target));
    for (const edge of [...layout.edges].sort((a, b) => Number(onRoute(a)) - Number(onRoute(b)))) {
      const from = at.get(edge.source);
      const to = at.get(edge.target);
      if (!from || !to) continue;
      const near = chosen !== null && (edge.source === chosen || edge.target === chosen);
      const line = svg('path', {
        class: `netmap-edge${onRoute(edge) ? ' on-route' : ''}${near ? ' is-near' : ''}`,
        d: edgePath(from, to, layout.nodes),
      });
      if (edge.ports) line.append(svg('title', {}, edge.ports));
      canvas.append(line);
    }
    for (const node of layout.nodes) {
      canvas.append(drawNode(node, route.indexOf(node.id), exposed.has(node.id), node.id === chosen));
    }
    stage.replaceChildren(canvas, zoomBar);
    applyView();
    renderSide();
    renderSearch();
  }

  function drawNode(node: MapNode, step: number, isExposed: boolean, isChosen: boolean): SVGGElement {
    const main = node.members[0] as Asset | undefined;
    const pair = node.members.length > 1;
    const title = main ? main.name : mapT('map.node.internet');
    const second = main
      ? (pair ? mapT('map.node.pairRouter', { count: node.members.length }) : modelLabel(main) || (main.ip ?? main.kind))
      : mapT('map.node.outside');
    const open = Math.max(0, ...node.members.map((asset) => openCveCount(options.exposure().get(asset.id))));
    const isTarget = step >= 0 && step === (found?.[layer].hops.length ?? 0) - (found?.[layer].from_outside ? 0 : 1);
    const group = svg('g', {
      class: [
        'netmap-node', step >= 0 ? 'on-route' : '', isTarget ? 'is-target' : '', isExposed ? 'is-exposed' : '',
        isChosen ? 'is-chosen' : '', main ? '' : 'is-internet',
      ].filter(Boolean).join(' '),
      transform: `translate(${node.x} ${node.y})`,
    });
    const role = isTarget
      ? mapT('map.node.roleTarget')
      : step >= 0
        ? mapT('map.node.rolePath')
        : isExposed ? mapT('map.node.roleExposed') : '';
    const label = [title, second, open ? mapT('map.node.openCvesAria', { count: open }) : '', role].filter(Boolean).join(', ');
    if (pair) group.append(svg('rect', { class: 'netmap-shadow', x: 5, y: -5, width: NODE.width, height: NODE.height, rx: 6 }));
    group.append(
      svg('title', {}, label),
      svg('rect', { class: 'netmap-box', width: NODE.width, height: NODE.height, rx: 6 }),
      svg('text', { class: 'netmap-name', x: 11, y: 21 }, clip(title, 20)),
      svg('text', { class: 'netmap-sub', x: 11, y: 38 }, clip(second, open ? 13 : 23)),
    );
    if (open) {
      group.append(svg('text', { class: 'netmap-cves', x: NODE.width - 9, y: 38, 'text-anchor': 'end' }, mapT('map.node.cveBadge', { count: open })));
    }
    if (step >= 0) {
      group.append(
        svg('circle', { class: 'netmap-step', cx: 0, cy: 0, r: 10 }),
        svg('text', { class: 'netmap-step-text', x: 0, y: 3.5, 'text-anchor': 'middle' }, String(step + 1)),
      );
    }
    if (main) {
      group.setAttribute('role', 'button');
      group.setAttribute('tabindex', '0');
      group.setAttribute('aria-label', label);
      group.dataset.node = node.id;
    }
    return group;
  }

  function focusNode(nodeId: string): void {
    canvas?.querySelector<SVGGElement>(`[data-node="${CSS.escape(nodeId)}"]`)?.focus({ preventScroll: true });
  }

  /** Focus alone must reveal the node by panning only: no zoom, selection or pane changes. */
  function revealFocusedNode(nodeId: string): void {
    const node = layout.nodes.find((candidate) => candidate.id === nodeId);
    if (!node) return;
    const compact = isCompact();
    const inset = 16;
    // Redundant pairs draw a 5 px shadow above and to the right, inside the focus outline.
    const shadow = node.members.length > 1 ? 5 : 0;
    const next = panViewForNode(
      view,
      { x: node.x, y: node.y - shadow, width: NODE.width + shadow, height: NODE.height + shadow },
      layout,
      {
        stageWidth: stage.clientWidth,
        stageHeight: stage.clientHeight,
        sideInset: inset,
        topInset: compact ? COMPACT_TOP_INSET : inset,
        bottomInset: compact ? inset : 56,
        pad: margin(),
      },
    );
    if (next.x === view.x && next.y === view.y) return;
    setView(next);
    stage.scrollLeft = 0;
    stage.scrollTop = 0;
  }

  function choose(id: string | null): void {
    selected = id;
    draw();
    if (id) {
      handleStageResize();
      revealSelected();
      focusNode(nodeIdOf(options.inventory().assets, layer)(id));
    }
  }

  // ----- search (already-loaded inventory only; no API calls) -----

  function searchResultButtons(): HTMLButtonElement[] {
    return [...searchResults.querySelectorAll<HTMLButtonElement>('.netmap-search-result')];
  }

  function renderSearch(): void {
    const outcome = searchNetworkDevices(options.inventory().assets, query);
    searchClear.disabled = query.length === 0;
    if (!outcome.hasInventory) {
      searchCount.textContent = mapT('map.search.noDevicesYet');
      searchCount.title = mapT('map.search.noDevicesTitle');
    } else if (!outcome.hasQuery) {
      searchCount.textContent = mapT('map.search.deviceCount', { count: outcome.mappedDeviceCount });
      searchCount.removeAttribute('title');
    } else {
      searchCount.textContent = mapT('map.search.progress', {
        total: outcome.total,
        mapped: outcome.mappedDeviceCount,
      });
      searchCount.title = mapT('map.search.progressTitle', {
        total: outcome.total,
        mapped: outcome.mappedDeviceCount,
      });
    }
    if (!searchOpen || !outcome.hasQuery) {
      searchResults.hidden = true;
      searchResults.replaceChildren();
      return;
    }
    if (!outcome.hasInventory) {
      searchResults.replaceChildren(el('p', 'netmap-search-empty', mapT('map.search.noDevicesLoaded')));
      searchResults.hidden = false;
      return;
    }
    if (outcome.total === 0) {
      searchResults.replaceChildren(el('p', 'netmap-search-empty', mapT('map.search.noMatches', { query: outcome.query })));
      searchResults.hidden = false;
      return;
    }
    const list = el('ul', 'netmap-search-list');
    list.setAttribute('aria-label', mapT('map.search.resultsAria'));
    for (const result of outcome.results) {
      const item = el('li');
      const rawName = options.inventory().assets.find((candidate) => candidate.id === result.assetId)?.name;
      const displayName = typeof rawName === 'string' && rawName.trim() !== '' ? result.name : mapT('map.unnamedDevice');
      const resultButton = button('netmap-search-result', '', () => chooseSearchResult(result.assetId));
      resultButton.dataset.result = result.assetId;
      resultButton.append(
        el('span', 'netmap-search-name', displayName),
        el('span', 'netmap-search-meta', networkResultDetail(result)),
      );
      if (result.assetId === selected) resultButton.setAttribute('aria-current', 'true');
      item.append(resultButton);
      list.append(item);
    }
    searchResults.replaceChildren(list);
    searchResults.hidden = false;
  }

  function chooseSearchResult(id: string): void {
    searchOpen = false;
    choose(id);
  }

  function clearSearch(): void {
    query = '';
    searchInput.value = '';
    searchOpen = false;
    renderSearch();
    searchInput.focus({ preventScroll: true });
  }

  function syncSearchFromInput(): void {
    query = searchInput.value;
    searchOpen = query.trim().length > 0;
    renderSearch();
  }

  searchInput.addEventListener('input', syncSearchFromInput);
  searchInput.addEventListener('search', syncSearchFromInput);
  searchInput.addEventListener('focus', () => {
    if (!suppressFocusOpen && query.trim().length > 0 && !searchOpen) {
      searchOpen = true;
      renderSearch();
    }
  });
  searchInput.addEventListener('click', () => {
    if (query.trim().length > 0 && !searchOpen) {
      searchOpen = true;
      renderSearch();
    }
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (query.length > 0 || searchOpen) clearSearch();
      else dialog.close();
      return;
    }
    const buttons = searchResultButtons();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!searchOpen || buttons.length === 0) return;
      e.preventDefault();
      (e.key === 'ArrowDown' ? buttons[0] : buttons[buttons.length - 1]).focus({ preventScroll: true });
      return;
    }
    if (e.key === 'Enter' && searchOpen && buttons.length > 0) {
      e.preventDefault();
      buttons[0].click();
    }
  });
  searchResults.addEventListener('keydown', (e) => {
    const target = (e.target as Element | null)?.closest<HTMLButtonElement>('.netmap-search-result');
    if (!target) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      searchOpen = false;
      renderSearch();
      suppressFocusOpen = true;
      searchInput.focus({ preventScroll: true });
      suppressFocusOpen = false;
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const buttons = searchResultButtons();
    const current = buttons.indexOf(target);
    if (current < 0) return;
    e.preventDefault();
    if (e.key === 'ArrowUp' && current === 0) {
      searchInput.focus({ preventScroll: true });
      return;
    }
    const next = e.key === 'ArrowDown' ? Math.min(buttons.length - 1, current + 1) : Math.max(0, current - 1);
    buttons[next]?.focus({ preventScroll: true });
  });
  const onDocumentPointerDown = (e: PointerEvent): void => {
    if (!searchOpen || search.contains(e.target as Node)) return;
    searchOpen = false;
    renderSearch();
  };
  document.addEventListener('pointerdown', onDocumentPointerDown, true);

  // ----- side column -----

  const eventPanel = el('div', 'netmap-event');

  function renderSide(): void {
    const { assets } = options.inventory();
    const toNode = nodeIdOf(assets, layer);
    const members = selected ? (layout.nodes.find((node) => node.id === toNode(selected!))?.members ?? []) : [];
    const parts: HTMLElement[] = members.map(devicePanel);
    if (event) parts.push(eventPanel);
    else if (!members.length) {
      parts.push(
        el('p', 'netmap-note', mapT('map.empty.selectDevice')),
        el('p', 'netmap-note', mapT(layer === 'physical' ? 'map.legend.physical' : 'map.legend.logical')),
        el('p', 'netmap-note', mapT('map.legend.cveNumber')),
      );
    }
    const linksWarning = assets.length > 0 && !layout.edges.some((edge) => edge.source !== INTERNET && edge.target !== INTERNET);
    if (linksWarning) {
      parts.unshift(el(
        'p', 'netmap-note is-warning',
        mapT(layer === 'physical' ? 'map.linksWarning.physicalSentence' : 'map.linksWarning.logicalSentence'),
      ));
    }
    const selectedName = members.map((asset) => asset.name || mapT('map.unnamedDevice')).join(' + ');
    sideTitle.textContent = selectedName || (event ? mapT('map.details.eventTitle') : mapT('map.details.title'));
    sideStatus.textContent = linksWarning
      ? mapT(layer === 'physical' ? 'map.linksWarning.physicalStatus' : 'map.linksWarning.logicalStatus')
      : event
        ? mapT('map.status.eventInvestigation')
        : selectedName ? mapT('map.status.selectedDevice') : mapT('map.status.noDeviceSelected');
    sideBody.replaceChildren(...parts);
    applyDetailState();
    if (found && event) paintEvent();
  }

  function devicePanel(asset: Asset): HTMLElement {
    const exposure: AssetExposure | undefined = options.exposure().get(asset.id);
    const rows = el('dl', 'netmap-facts');
    const fact = (label: string, value: string): void => void rows.append(el('dt', '', label), el('dd', '', value));
    fact(mapT('map.device.model'), modelLabel(asset) || MISSING);
    fact(mapT('map.device.version'), textOrDash(asset.firmware));
    for (const item of asset.interfaces ?? []) {
      fact(item.name, [
        item.ip ?? mapT('map.device.noAddress'),
        item.vlan ? mapT('map.device.vlan', { vlan: item.vlan }) : '',
      ].filter(Boolean).join(' · '));
    }
    if (!asset.interfaces?.length) fact(mapT('map.device.address'), textOrDash(asset.ip));
    fact(
      mapT('map.device.openCves'),
      exposure?.match === 'exact'
        ? mapT('map.device.openCveCount', { count: openCveCount(exposure) })
        : exposure?.match ? mapT('map.device.versionNotConfirmed') : mapT('map.device.notChecked'),
    );

    const { assets, links } = options.inventory();
    const names = indexAssets(assets);
    const cables = links
      .filter((link) => (link.layer ?? 'logical') === layer && (link.source === asset.id || link.target === asset.id))
      .filter((link) => names.get(link.source === asset.id ? link.target : link.source)?.kind !== 'district')
      .map((link) => {
        const outgoing = link.source === asset.id;
        const other = names.get(outgoing ? link.target : link.source);
        const own = outgoing ? link.source_interface : link.target_interface;
        const far = outgoing ? link.target_interface : link.source_interface;
        const name = other?.kind === 'external' ? mapT('map.node.internet') : (other?.name ?? MISSING);
        return `${own ? `${own} → ` : ''}${name}${far ? ` (${far})` : ''}`;
      });
    const panel = el(
      'section', 'netmap-device', el('h3', '', asset.name), rows,
      button('export-btn', mapT('map.device.detailsButton'), () => options.openDevice(asset.id, draw)),
    );
    if (cables.length) {
      panel.append(
        el('h4', '', mapT(layer === 'physical' ? 'map.device.cables' : 'map.device.talksTo')),
        el('ul', 'netmap-list', ...[...new Set(cables)].map((text) => el('li', '', text))),
      );
    }
    return panel;
  }

  function paintEvent(): void {
    if (!event || !found) return;
    renderInvestigation(eventPanel, {
      event, found, layer, assets: indexAssets(options.inventory().assets),
      selectDevice: choose,
      analyse: () => analyseEvent(event),
      async markPatched(cveId, patched): Promise<void> {
        const target = found?.logical.hops.at(-1) ?? event.dst.asset_id;
        if (!target) return;
        await markCve(target, cveId, patched);
        await options.refresh();
        found = await investigateEvent(event);
        draw();
      },
      download(analysis): void {
        const text = investigationReport(event, found!, analysis, indexAssets(options.inventory().assets));
        downloadBlob(new Blob([text], { type: 'text/markdown' }), figureFileName('event', event.type, 'md'));
      },
    });
  }

  let loadState: 'idle' | 'loading' | 'error' = 'idle';
  let loadError: unknown = null;

  function paintLoadState(): void {
    if (!event) return;
    if (loadState === 'loading') {
      eventPanel.replaceChildren(el('p', 'netmap-note', mapT('map.event.loadingPath')));
    } else if (loadState === 'error') {
      eventPanel.replaceChildren(
        el('p', 'netmap-note is-warning', describeFailure(loadError, 'work out the path')),
        button('export-btn', mapT('map.event.tryAgain'), () => void load()),
      );
    }
  }

  async function load(): Promise<void> {
    if (!event) return;
    loadState = 'loading';
    loadError = null;
    paintLoadState();
    try {
      found = await investigateEvent(event);
      if (!dialog.isConnected) return;
      loadState = 'idle';
      // Open on the layer that has an answer.
      if (found.logical.status !== 'routed' && found.physical.status === 'routed') layer = 'physical';
      draw();
      fit();
      revealSelected();
    } catch (error) {
      loadState = 'error';
      loadError = error;
      paintLoadState();
    }
  }

  // ----- pan, zoom, select -----

  const zoomBar = el(
    'div', 'netmap-zoom',
    button('', '+', () => zoom(0.8)), button('', '−', () => zoom(1.25)), button('', mapT('map.zoom.fit'), fit),
  );
  zoomBar.children[0].setAttribute('aria-label', mapT('map.zoom.in'));
  zoomBar.children[1].setAttribute('aria-label', mapT('map.zoom.out'));

  function syncLabels(): void {
    dialog.setAttribute('aria-label', mapT('map.title.network'));
    titleEl.textContent = event ? mapT('map.title.attackPath') : mapT('map.title.network');
    layerButtons.physical.textContent = mapT('map.layer.physical');
    layerButtons.logical.textContent = mapT('map.layer.logical');
    tabs.setAttribute('aria-label', mapT('map.layerGroupAria'));
    searchInput.placeholder = mapT('map.search.placeholder');
    searchInput.setAttribute('aria-label', mapT('map.search.placeholder'));
    searchClear.textContent = t('button.clear');
    searchClear.setAttribute('aria-label', mapT('map.search.clearAria'));
    searchResults.setAttribute('aria-label', mapT('map.search.resultsAria'));
    closeButton.textContent = t('button.close');
    zoomBar.children[0].setAttribute('aria-label', mapT('map.zoom.in'));
    zoomBar.children[1].setAttribute('aria-label', mapT('map.zoom.out'));
    (zoomBar.children[2] as HTMLButtonElement).textContent = mapT('map.zoom.fit');
    applyDetailState();
  }

  /** Repaint copy in place on locale switch; keeps the open dialog, view, layer, query and pane state. */
  function repaintForLocale(): void {
    if (!dialog.isConnected) return;
    const activeNode = stage.contains(document.activeElement)
      ? (document.activeElement as Element | null)?.closest<SVGGElement>('[data-node]')?.dataset.node ?? null
      : null;
    const activeResult = searchResults.contains(document.activeElement)
      ? (document.activeElement as HTMLElement | null)?.dataset.result ?? null
      : null;
    const activeInvestigation = eventPanel.contains(document.activeElement)
      ? (document.activeElement as HTMLElement | null)?.dataset.investigationControl ?? null
      : null;
    syncLabels();
    draw();
    if (event && loadState !== 'idle') paintLoadState();
    if (activeNode) focusNode(activeNode);
    if (activeResult) {
      searchResults.querySelector<HTMLButtonElement>(
        `[data-result="${CSS.escape(activeResult)}"]`,
      )?.focus({ preventScroll: true });
    }
    if (activeInvestigation) {
      eventPanel.querySelector<HTMLElement>(
        `[data-investigation-control="${CSS.escape(activeInvestigation)}"]`,
      )?.focus({ preventScroll: true });
    }
  }

  const pointers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  /** Map units per screen pixel; the drawing is letterboxed, so the larger ratio applies. */
  const unitsPerPixel = (): number => Math.max(view.width / stage.clientWidth, view.height / stage.clientHeight);
  stage.addEventListener('pointerdown', (e) => {
    if (zoomBar.contains(e.target as Node)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) moved = 0;
  });
  stage.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    moved += Math.hypot(e.clientX - last.x, e.clientY - last.y);
    // Capture only once it is a drag: capturing at once would take the click away from the device.
    if (moved > 5 && !stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId);
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 0 && after > 0) zoom(before / after);
    } else {
      const scale = unitsPerPixel();
      setView({ ...view, x: view.x - (e.clientX - last.x) * scale, y: view.y - (e.clientY - last.y) * scale });
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
    stage.addEventListener(type, (e) => pointers.delete(e.pointerId));
  }
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const box = stage.getBoundingClientRect();
    zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  }, { passive: false });
  const nodeAt = (target: EventTarget | null): string | null =>
    (target as Element | null)?.closest<SVGGElement>('[data-node]')?.dataset.node ?? null;
  stage.addEventListener('click', (e) => {
    if (moved > 5 || zoomBar.contains(e.target as Node)) return;
    choose(nodeAt(e.target));
  });
  stage.addEventListener('keydown', (e) => {
    const id = nodeAt(e.target);
    if (!id || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    choose(id);
  });
  stage.addEventListener('focusin', (e) => {
    const id = nodeAt(e.target);
    if (id) revealFocusedNode(id);
  });

  function handleStageResize(): void {
    if (!dialog.isConnected || !dialog.hasAttribute('open')) return;
    const next = { width: Math.max(1, stage.clientWidth), height: Math.max(1, stage.clientHeight) };
    if (next.width === lastStage.width && next.height === lastStage.height) return;
    const compact = isCompact();
    if (compact !== lastCompact) {
      lastCompact = compact;
      draw();
      fit();
      if (selected) revealSelected();
      return;
    }
    const selectedNode = selected
      ? layout.nodes.find((node) => node.id === nodeIdOf(options.inventory().assets, layer)(selected!))
      : undefined;
    const safe = { top: compact ? COMPACT_TOP_INSET : 16, right: 16, bottom: 16, left: 16 };
    view = resizeMapView(view, layout, lastStage, next, {
      pad: margin(),
      oldSafe: safe,
      newSafe: safe,
      anchor: compact ? 'top' : 'center',
      node: selectedNode ? { x: selectedNode.x, y: selectedNode.y, width: NODE.width, height: NODE.height } : null,
    });
    lastStage = next;
    applyView();
  }

  let lastInventoryAssets = options.inventory().assets;
  let lastInventoryLinks = options.inventory().links;
  let inventoryWatch = 0;
  let closeWatcher: MutationObserver | null = null;
  let resizeWatcher: ResizeObserver | null = null;
  let stopLocale: (() => void) | null = null;
  let cleanedUp = false;
  function cleanupMap(): void {
    if (cleanedUp) return;
    cleanedUp = true;
    stopLocale?.();
    stopLocale = null;
    window.clearInterval(inventoryWatch);
    document.removeEventListener('pointerdown', onDocumentPointerDown, true);
    closeWatcher?.disconnect();
    resizeWatcher?.disconnect();
    dialog.removeEventListener('close', cleanupMap);
  }
  dialog.addEventListener('close', cleanupMap);
  closeWatcher = new MutationObserver(() => {
    if (!dialog.hasAttribute('open')) cleanupMap();
  });
  closeWatcher.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  if (typeof ResizeObserver !== 'undefined') {
    resizeWatcher = new ResizeObserver(handleStageResize);
    resizeWatcher.observe(stage);
  }
  // In-memory only: notices the inventory arriving or refreshing through the existing getter;
  // it never calls the API.
  inventoryWatch = window.setInterval(() => {
    if (!dialog.isConnected || !dialog.hasAttribute('open')) {
      cleanupMap();
      return;
    }
    const current = options.inventory();
    if (current.assets === lastInventoryAssets && current.links === lastInventoryLinks) return;
    const hadNoDevices = lastInventoryAssets.length === 0;
    lastInventoryAssets = current.assets;
    lastInventoryLinks = current.links;
    const activeNode = stage.contains(document.activeElement)
      ? (document.activeElement as Element | null)?.closest<SVGGElement>('[data-node]')?.dataset.node ?? null
      : null;
    draw();
    if (hadNoDevices && current.assets.length > 0) {
      fit();
      if (selected) revealSelected();
    } else {
      setView(view);
    }
    if (activeNode) focusNode(activeNode);
  }, 400);

  stopLocale = subscribeLocale(repaintForLocale);
  draw();
  fit();
  if (selected) {
    const nodeId = nodeIdOf(options.inventory().assets, layer)(selected);
    revealSelected();
    focusNode(nodeId);
  }
  recordStageSize();
  void load();
}
