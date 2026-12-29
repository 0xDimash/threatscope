/**
 * Where everything goes on the network map. Pure: no DOM, so it can be tested.
 *
 * Devices are grouped by the subnet of their first interface. Groups further from the internet sit
 * lower, on both layers, so switching between cables and logic moves as little as possible.
 */
import type { Asset, Link, LinkLayer } from '../types/contract';

export const INTERNET = '@internet';
export const NODE = { width: 156, height: 52 } as const;
const GAP = { x: 22, y: 20 } as const;
const PAD = { side: 16, top: 30, bottom: 14 } as const;
const GROUP_GAP = 28;
const ROW_GAP = 48;
const COLUMNS = 4;
const MAX_ROW = 1120;

export interface MapLayoutOptions {
  /** Nodes per group row before wrapping (default 4). Phones use 2 so cards stay readable at 1:1. */
  columns?: number;
  /** Maximum width of one row of groups; phones set this to the visible width. */
  maxRow?: number;
}

/** One two-column compact row: two 156px cards, the 22px gap and the 16px side padding. */
export const COMPACT_TWO_COLUMN_WIDTH = 2 * NODE.width + GAP.x + PAD.side * 2;
/** Compact fit() margin on each side of the map. */
export const COMPACT_FIT_PAD = 12;

/**
 * Phone layout: keep the readable 1:1 cards. Two columns need the 366-unit map row plus the
 * compact fit padding on both sides (390px); 320–389px stages get one column so nothing is
 * clipped horizontally and the map pans vertically as usual.
 */
export function compactMapLayout(stageWidth: number, pad = COMPACT_FIT_PAD): MapLayoutOptions {
  const columns = stageWidth >= COMPACT_TWO_COLUMN_WIDTH + 2 * pad ? 2 : 1;
  return {
    columns,
    maxRow: columns === 2 ? COMPACT_TWO_COLUMN_WIDTH : NODE.width + PAD.side * 2,
  };
}

/** Visible rectangle of the map in map units (the SVG viewBox). */
export interface MapView {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MapNode {
  id: string;
  /** Two or more for a redundant pair drawn as one logical device. */
  members: Asset[];
  x: number;
  y: number;
}

export interface MapGroup {
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MapEdge {
  source: string;
  target: string;
  /** "Gi1/0/1 to eth0" on the physical layer when the ports are known. */
  ports: string;
}

export interface MapLayout {
  nodes: MapNode[];
  groups: MapGroup[];
  edges: MapEdge[];
  width: number;
  height: number;
}

/** Map node that stands for an asset on a layer: redundant devices share one on the logical layer. */
export function nodeIdOf(assets: readonly Asset[], layer: LinkLayer): (assetId: string) => string {
  const first = new Map<string, string>();
  const groupOf = new Map<string, string>();
  for (const asset of [...assets].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!asset.redundancy_group) continue;
    groupOf.set(asset.id, asset.redundancy_group);
    if (!first.has(asset.redundancy_group)) first.set(asset.redundancy_group, asset.id);
  }
  return (assetId) => {
    const group = layer === 'logical' ? groupOf.get(assetId) : undefined;
    return (group && first.get(group)) || assetId;
  };
}

function subnetLabel(asset: Asset): string {
  const item = asset.interfaces?.find((candidate) => candidate.subnet);
  if (!item) return 'Subnet not recorded';
  return item.vlan ? `${item.subnet} · VLAN ${item.vlan}` : String(item.subnet);
}

export function layoutNetwork(
  assets: readonly Asset[], links: readonly Link[], layer: LinkLayer, options: MapLayoutOptions = {},
): MapLayout {
  const maxColumns = Math.max(1, Math.floor(options.columns ?? COLUMNS));
  const maxRow = Math.max(NODE.width, options.maxRow ?? MAX_ROW);
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const toNode = nodeIdOf(assets, layer);
  // Attackers become one "Internet" node; districts are areas on the city map, not devices.
  const place = (id: string): string | null => {
    const kind = byId.get(id)?.kind;
    if (!kind || kind === 'district') return null;
    return kind === 'external' ? INTERNET : toNode(id);
  };

  const edges = new Map<string, MapEdge>();
  const near = new Map<string, Set<string>>();
  for (const link of links) {
    const source = place(link.source);
    const target = place(link.target);
    if (!source || !target || source === target) continue;
    const outside = source === INTERNET || target === INTERNET;
    if ((link.layer ?? 'logical') === 'logical') {
      near.set(source, (near.get(source) ?? new Set()).add(target));
      near.set(target, (near.get(target) ?? new Set()).add(source));
    }
    // The way in from the internet is shown on both layers, whichever one recorded it.
    if (!outside && (link.layer ?? 'logical') !== layer) continue;
    const key = [source, target].sort().join('|');
    const ports = [link.source_interface, link.target_interface].filter(Boolean).join(' to ');
    const known = edges.get(key);
    if (!known) edges.set(key, { source, target, ports });
    else if (ports) known.ports = [known.ports, ports].filter(Boolean).join(', ');
  }

  const nodes = new Map<string, MapNode>();
  for (const asset of assets) {
    const id = place(asset.id);
    if (!id || id === INTERNET) continue;
    const node = nodes.get(id);
    if (node) node.members.push(asset);
    else nodes.set(id, { id, members: [asset], x: 0, y: 0 });
  }

  const depth = distances(near);
  const groups = new Map<string, { nodes: MapNode[]; depth: number }>();
  for (const node of nodes.values()) {
    const label = subnetLabel(node.members[0]);
    const group = groups.get(label) ?? { nodes: [], depth: Infinity };
    group.nodes.push(node);
    group.depth = Math.min(group.depth, depth.get(node.id) ?? Infinity);
    groups.set(label, group);
  }

  // Rows: one per distance, wrapped when too wide.
  const ordered = [...groups].sort(([a, x], [b, y]) => (x.depth === y.depth ? a.localeCompare(b) : x.depth < y.depth ? -1 : 1));
  const rows: Array<Array<MapGroup & { nodes: MapNode[]; depth: number }>> = [];
  for (const [label, group] of ordered) {
    const columns = Math.min(maxColumns, group.nodes.length);
    const lines = Math.ceil(group.nodes.length / columns);
    const width = PAD.side * 2 + columns * NODE.width + (columns - 1) * GAP.x;
    const height = PAD.top + PAD.bottom + lines * NODE.height + (lines - 1) * GAP.y;
    const row = rows[rows.length - 1];
    const used = row ? row.reduce((sum, item) => sum + item.width + GROUP_GAP, 0) : 0;
    const box = { label, x: 0, y: 0, width, height, ...group };
    if (row && row[0].depth === group.depth && used + width <= maxRow) row.push(box);
    else rows.push([box]);
  }

  const rowWidth = (row: MapGroup[]): number => row.reduce((sum, item) => sum + item.width, (row.length - 1) * GROUP_GAP);
  const width = Math.max(NODE.width, ...rows.map(rowWidth));
  const placed: MapGroup[] = [];
  const all: MapNode[] = [];
  let y = 0;
  if ([...edges.values()].some((edge) => edge.source === INTERNET || edge.target === INTERNET)) {
    all.push({ id: INTERNET, members: [], x: (width - NODE.width) / 2, y: 0 });
    y = NODE.height + ROW_GAP;
  }
  for (const row of rows) {
    let x = (width - rowWidth(row)) / 2;
    for (const group of row) {
      const columns = Math.min(maxColumns, group.nodes.length);
      group.nodes.forEach((node, index) => {
        node.x = x + PAD.side + (index % columns) * (NODE.width + GAP.x);
        node.y = y + PAD.top + Math.floor(index / columns) * (NODE.height + GAP.y);
        all.push(node);
      });
      placed.push({ label: group.label, x, y, width: group.width, height: group.height });
      x += group.width + GROUP_GAP;
    }
    y += Math.max(...row.map((group) => group.height)) + ROW_GAP;
  }
  return { nodes: all, groups: placed, edges: [...edges.values()], width, height: Math.max(NODE.height, y - ROW_GAP) };
}

/**
 * SVG path between two devices. A line drawn through a third device would read as a hop there, so on
 * every row in between it passes through the nearest gap. All devices sit on rows, so that is enough.
 */
export function edgePath(from: MapNode, to: MapNode, nodes: readonly MapNode[]): string {
  const [upper, lower] = from.y <= to.y ? [from, to] : [to, from];
  const start = { x: upper.x + NODE.width / 2, y: upper.y + NODE.height / 2 };
  const end = { x: lower.x + NODE.width / 2, y: lower.y + NODE.height / 2 };
  if (upper.y === lower.y) {
    const between = nodes.some((node) => node.y === upper.y && (node.x - upper.x) * (node.x - lower.x) < 0);
    if (!between) return `M${start.x} ${start.y}L${end.x} ${end.y}`;
    return `M${start.x} ${start.y}Q${(start.x + end.x) / 2} ${start.y + NODE.height * 1.7} ${end.x} ${end.y}`;
  }
  const rows = new Map<number, number[]>();
  for (const node of nodes) {
    if (node.y > upper.y && node.y < lower.y) rows.set(node.y, [...(rows.get(node.y) ?? []), node.x]);
  }
  const points = [start];
  for (const [y, unsorted] of [...rows].sort(([a], [b]) => a - b)) {
    const lefts = unsorted.sort((a, b) => a - b);
    const last = points[points.length - 1];
    const top = y - CLEAR;
    const bottom = y + NODE.height + CLEAR;
    const xAt = (level: number): number => last.x + ((end.x - last.x) * (level - last.y)) / (end.y - last.y);
    const [low, high] = [xAt(top), xAt(bottom)].sort((a, b) => a - b);
    if (!lefts.some((left) => high > left - CLEAR && low < left + NODE.width + CLEAR)) continue;
    const gaps = [
      lefts[0] - GAP.x / 2,
      ...lefts.map((left) => left + NODE.width + GAP.x / 2),
    ].filter((x) => !lefts.some((left) => x > left && x < left + NODE.width));
    const middle = (low + high) / 2;
    const x = gaps.reduce((best, gap) => (Math.abs(gap - middle) < Math.abs(best - middle) ? gap : best));
    points.push({ x, y: top }, { x, y: bottom });
  }
  points.push(end);
  return `M${points.map((point) => `${Math.round(point.x)} ${Math.round(point.y)}`).join('L')}`;
}

/** Space kept between a line and a device it passes; less than half of `GAP.x`. */
const CLEAR = 5;

/**
 * Keep a panned/zoomed view over the map: at least 35% of the viewport must still show map
 * content, so a drag can never leave the user staring at empty space.
 */
export function clampView(view: MapView, bounds: { width: number; height: number }, pad = 0): MapView {
  const left = -pad;
  const right = bounds.width + pad;
  const top = -pad;
  const bottom = bounds.height + pad;
  const keepX = Math.min(view.width * 0.35, Math.max(1, right - left));
  const keepY = Math.min(view.height * 0.35, Math.max(1, bottom - top));
  const minX = left + keepX - view.width;
  const maxX = right - keepX;
  const minY = top + keepY - view.height;
  const maxY = bottom - keepY;
  return {
    ...view,
    x: Math.max(minX, Math.min(maxX, view.x)),
    y: Math.max(minY, Math.min(maxY, view.y)),
  };
}

function distances(near: ReadonlyMap<string, ReadonlySet<string>>): Map<string, number> {
  const depth = new Map([[INTERNET, 0]]);
  const queue = [INTERNET];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const other of near.get(id) ?? []) {
      if (depth.has(other)) continue;
      depth.set(other, (depth.get(id) ?? 0) + 1);
      queue.push(other);
    }
  }
  return depth;
}
