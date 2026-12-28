/**
 * Network map: every device by subnet, with cables (physical) or conversations (logical), and the
 * likely path of one event drawn on top. Positions come from `netLayout.ts`.
 */
import './networkMap.css';
import { analyseEvent, investigateEvent, markCve, type AssetExposure, type Inventory, type Investigation } from '../data/api';
import type { Asset, LinkLayer, SecurityEvent } from '../types/contract';
import { describeFailure } from './apiMessages';
import { MISSING, indexAssets, modelLabel, textOrDash } from './assetInfo';
import { button, el, openDialog } from './dom';
import { investigationReport } from './eventExport';
import { openCveCount, type ExposureIndex } from './exposure';
import { downloadBlob, figureFileName } from './figures';
import { renderInvestigation } from './investigation';
import {
  INTERNET, NODE, clampView, edgePath, layoutNetwork, nodeIdOf, type MapEdge, type MapLayout, type MapLayoutOptions, type MapNode, type MapView,
} from './netLayout';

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
const compactQuery = '(max-width: 768px), (max-height: 500px) and (max-width: 950px)';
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

export function openNetworkMap(root: HTMLElement, options: NetworkMapOptions): void {
  const { event } = options;
  const dialog = openDialog(root, 'netmap', 'Network map');
  const stage = el('div', 'netmap-stage');
  const side = el('aside', 'netmap-side');
  const layerButtons = {
    physical: button('netmap-tab', 'Physical', () => setLayer('physical')),
    logical: button('netmap-tab', 'Logical', () => setLayer('logical')),
  };
  const tabs = el('div', 'netmap-tabs', layerButtons.physical, layerButtons.logical);
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Map layer');
  dialog.append(
    el(
      'header', 'netmap-head',
      el('h2', '', event ? 'Attack path' : 'Network map'),
      tabs,
      button('netmap-close', 'Close', () => dialog.close()),
    ),
    stage,
    side,
  );

  let layer: LinkLayer = 'logical';
  let selected: string | null = options.assetId ?? null;
  let found: Investigation | null = null;
  const isCompact = (): boolean => window.matchMedia(compactQuery).matches;
  const margin = (): number => (isCompact() ? 12 : MARGIN);
  const layoutOptions = (): MapLayoutOptions => {
    if (!isCompact()) return {};
    // Two 156 px cards plus gap (22) and side padding (2×16) = 366 map units; on a 390 px phone
    // that is 1:1, so labels stay at their 12 px design size instead of shrinking to ~5 px.
    return { columns: 2, maxRow: 2 * NODE.width + 22 + 32 };
  };
  let layout: MapLayout = layoutNetwork([], [], layer, layoutOptions());
  let canvas: SVGSVGElement | null = null;
  // Visible part of the map, in map units.
  let view: MapView = { x: 0, y: 0, width: 1, height: 1 };

  function setLayer(next: LinkLayer): void {
    layer = next;
    draw();
    fit();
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

  /** Pan just enough to show a node inside the safe area (below the phone zoom bar). */
  function revealNode(nodeId: string): void {
    const node = layout.nodes.find((candidate) => candidate.id === nodeId);
    if (!node) return;
    const compact = isCompact();
    const inset = 16;
    const safeLeft = view.x + inset;
    const safeRight = view.x + view.width - inset;
    const topInset = compact ? COMPACT_TOP_INSET : inset;
    const safeTop = view.y + topInset;
    const safeBottom = view.y + view.height - inset;
    // Where a centred node should sit inside the new view (safe area excludes the top controls).
    const centreY = topInset + (view.height - topInset - inset) / 2;
    let x = view.x;
    let y = view.y;
    if (node.x + NODE.width <= safeLeft || node.x >= safeRight) x = node.x + NODE.width / 2 - view.width / 2;
    else if (node.x < safeLeft) x += node.x - safeLeft;
    else if (node.x + NODE.width > safeRight) x += node.x + NODE.width - safeRight;
    if (node.y + NODE.height <= safeTop || node.y >= safeBottom) y = node.y + NODE.height / 2 - centreY;
    else if (node.y < safeTop) y += node.y - safeTop;
    else if (node.y + NODE.height > safeBottom) y += node.y + NODE.height - safeBottom;
    if (x !== view.x || y !== view.y) setView({ ...view, x, y });
  }

  function revealSelected(): void {
    if (!selected) return;
    revealNode(nodeIdOf(options.inventory().assets, layer)(selected));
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
      canvas.append(
        svg('rect', { class: 'netmap-group', x: group.x, y: group.y, width: group.width, height: group.height, rx: 8 }),
        svg('text', { class: 'netmap-group-label', x: group.x + 16, y: group.y + 21 }, group.label),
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
  }

  function drawNode(node: MapNode, step: number, isExposed: boolean, isChosen: boolean): SVGGElement {
    const main = node.members[0] as Asset | undefined;
    const pair = node.members.length > 1;
    const title = main ? main.name : 'Internet';
    const second = main ? (pair ? `${node.members.length} as 1 router` : modelLabel(main) || (main.ip ?? main.kind)) : 'Outside the network';
    const open = Math.max(0, ...node.members.map((asset) => openCveCount(options.exposure().get(asset.id))));
    const isTarget = step >= 0 && step === (found?.[layer].hops.length ?? 0) - (found?.[layer].from_outside ? 0 : 1);
    const group = svg('g', {
      class: [
        'netmap-node', step >= 0 ? 'on-route' : '', isTarget ? 'is-target' : '', isExposed ? 'is-exposed' : '',
        isChosen ? 'is-chosen' : '', main ? '' : 'is-internet',
      ].filter(Boolean).join(' '),
      transform: `translate(${node.x} ${node.y})`,
    });
    const role = isTarget ? 'target of the attack' : step >= 0 ? 'on the likely path' : isExposed ? 'could also be affected' : '';
    const label = [title, second, open ? `${open} open CVEs` : '', role].filter(Boolean).join(', ');
    if (pair) group.append(svg('rect', { class: 'netmap-shadow', x: 5, y: -5, width: NODE.width, height: NODE.height, rx: 6 }));
    group.append(
      svg('title', {}, label),
      svg('rect', { class: 'netmap-box', width: NODE.width, height: NODE.height, rx: 6 }),
      svg('text', { class: 'netmap-name', x: 11, y: 21 }, clip(title, 20)),
      svg('text', { class: 'netmap-sub', x: 11, y: 38 }, clip(second, open ? 13 : 23)),
    );
    if (open) {
      group.append(svg('text', { class: 'netmap-cves', x: NODE.width - 9, y: 38, 'text-anchor': 'end' }, `${open} CVE`));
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

  function choose(id: string | null): void {
    selected = id;
    draw();
    if (id) {
      revealSelected();
      focusNode(nodeIdOf(options.inventory().assets, layer)(id));
    }
  }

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
        el('p', 'netmap-note', 'Select a device to see its addresses, connections and known vulnerabilities.'),
        el('p', 'netmap-note', layer === 'physical'
          ? 'Physical: lines are cables. Hold the pointer over one to see its ports.'
          : 'Logical: lines join devices that talk to each other. A redundant pair counts as one router.'),
        el('p', 'netmap-note', 'The number on a device is how many known CVEs are still open on its exact version.'),
      );
    }
    if (assets.length && !layout.edges.some((edge) => edge.source !== INTERNET && edge.target !== INTERNET)) {
      parts.unshift(el('p', 'netmap-note is-warning', `No ${layer} links are recorded. Run "make seed" once to load the updated inventory.`));
    }
    side.replaceChildren(...parts);
    if (found && event) paintEvent();
  }

  function devicePanel(asset: Asset): HTMLElement {
    const exposure: AssetExposure | undefined = options.exposure().get(asset.id);
    const rows = el('dl', 'netmap-facts');
    const fact = (label: string, value: string): void => void rows.append(el('dt', '', label), el('dd', '', value));
    fact('Model', modelLabel(asset) || MISSING);
    fact('Version', textOrDash(asset.firmware));
    for (const item of asset.interfaces ?? []) {
      fact(item.name, [item.ip ?? 'no address', item.vlan ? `VLAN ${item.vlan}` : ''].filter(Boolean).join(' · '));
    }
    if (!asset.interfaces?.length) fact('Address', textOrDash(asset.ip));
    fact('Open CVEs', exposure?.match === 'exact' ? String(openCveCount(exposure)) : exposure?.match ? 'Version not confirmed' : 'Not checked');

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
        const name = other?.kind === 'external' ? 'Internet' : (other?.name ?? MISSING);
        return `${own ? `${own} → ` : ''}${name}${far ? ` (${far})` : ''}`;
      });
    const panel = el(
      'section', 'netmap-device', el('h3', '', asset.name), rows,
      button('export-btn', 'Device details and CVEs', () => options.openDevice(asset.id, draw)),
    );
    if (cables.length) {
      panel.append(el('h4', '', layer === 'physical' ? 'Cables' : 'Talks to'), el('ul', 'netmap-list', ...[...new Set(cables)].map((text) => el('li', '', text))));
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

  async function load(): Promise<void> {
    if (!event) return;
    eventPanel.replaceChildren(el('p', 'netmap-note', 'Working out the likely path…'));
    try {
      found = await investigateEvent(event);
      if (!dialog.isConnected) return;
      // Open on the layer that has an answer.
      if (found.logical.status !== 'routed' && found.physical.status === 'routed') layer = 'physical';
      draw();
      fit();
      revealSelected();
    } catch (error) {
      eventPanel.replaceChildren(
        el('p', 'netmap-note is-warning', describeFailure(error, 'work out the path')),
        button('export-btn', 'Try again', () => void load()),
      );
    }
  }

  // ----- pan, zoom, select -----

  const zoomBar = el(
    'div', 'netmap-zoom',
    button('', '+', () => zoom(0.8)), button('', '−', () => zoom(1.25)), button('', 'Fit', fit),
  );
  zoomBar.children[0].setAttribute('aria-label', 'Zoom in');
  zoomBar.children[1].setAttribute('aria-label', 'Zoom out');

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

  draw();
  fit();
  if (selected) {
    const nodeId = nodeIdOf(options.inventory().assets, layer)(selected);
    revealSelected();
    focusNode(nodeId);
  }
  void load();
}
