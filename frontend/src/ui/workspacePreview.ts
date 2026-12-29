/**
 * Workspace home illustrations: lightweight original SVG built only from data already loaded in
 * the browser. No Three.js, no network, no storage. Room plates draw an axonometric room shell
 * with the actual loaded component coordinates and sizes; a generic dashed silhouette is drawn
 * when coordinates are unavailable.
 */
import { COMPONENT_KINDS, type ComponentKind, type RoomComponent } from '../scene/componentKinds';

const VIEW_W = 480;
const VIEW_H = 260;
const ROOM_W = 12;
const ROOM_D = 10;
const WALL_H = 2.5;
// Axonometric camera: x runs down-right, z runs down-left, y rises. Tuned so the 12×10 m room
// fills a 480×260 plate with margins for walls and the tallest rack.
const S = 18.9;
const KX = Math.cos(Math.PI / 6) * S;
const KZ = 0.5 * S;
const KY = S * 0.9;
const OX = VIEW_W / 2;
const OY = 150;
const KINDS: ReadonlySet<string> = new Set<ComponentKind>(['rack', 'switch', 'pc', 'monitor', 'nas', 'cam', 'iot']);

type Point = readonly [number, number];

/** Honest device count: loaded layout length wins; meta text is only a fallback when no layout exists. */
export function previewDeviceCount(components: readonly RoomComponent[] | undefined, meta?: string): number | null {
  if (Array.isArray(components)) return components.length;
  if (!meta) return null;
  const match = /(?:^|\D)(\d{1,3})\s+devices?\b/i.exec(meta);
  return match ? Number(match[1]) : null;
}

/** Header summary: only totals backed by loaded data. Missing layouts drop the device total. */
export function workspaceSummary(spaces: ReadonlyArray<{ components?: readonly RoomComponent[]; meta?: string }>): string {
  const rooms = `${spaces.length} ${spaces.length === 1 ? 'room' : 'rooms'}`;
  if (spaces.length === 0) return rooms;
  const counts = spaces.map((space) => previewDeviceCount(space.components, space.meta));
  if (counts.some((count) => count === null)) return rooms;
  const total = counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  return `${rooms} · ${total} ${total === 1 ? 'device' : 'devices'}`;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return (min + max) / 2;
  return Math.min(max, Math.max(min, value));
}

function r(value: number): string {
  return (Math.round(value * 10) / 10).toString();
}

function project(x: number, y: number, z: number): Point {
  return [OX + (x - z) * KX, OY + (x + z) * KZ - y * KY];
}

function points(list: readonly Point[]): string {
  return list.map(([x, y]) => `${r(x)},${r(y)}`).join(' ');
}

function floorPoint(x: number, z: number): Point {
  return project(x, 0, z);
}

function shellMarkup(): string {
  const back = floorPoint(-ROOM_W / 2, -ROOM_D / 2);
  const right = floorPoint(ROOM_W / 2, -ROOM_D / 2);
  const front = floorPoint(ROOM_W / 2, ROOM_D / 2);
  const left = floorPoint(-ROOM_W / 2, ROOM_D / 2);
  const lift = WALL_H * KY;
  const backTop: Point = [back[0], back[1] - lift];
  const rightTop: Point = [right[0], right[1] - lift];
  const leftTop: Point = [left[0], left[1] - lift];

  const grid: string[] = [];
  for (let col = 1; col < 8; col += 1) {
    const x = -ROOM_W / 2 + (ROOM_W / 8) * col;
    const a = floorPoint(x, -ROOM_D / 2);
    const b = floorPoint(x, ROOM_D / 2);
    grid.push(`M${r(a[0])} ${r(a[1])}L${r(b[0])} ${r(b[1])}`);
  }
  for (let row = 1; row < 6; row += 1) {
    const z = -ROOM_D / 2 + (ROOM_D / 6) * row;
    const a = floorPoint(-ROOM_W / 2, z);
    const b = floorPoint(ROOM_W / 2, z);
    grid.push(`M${r(a[0])} ${r(a[1])}L${r(b[0])} ${r(b[1])}`);
  }

  return [
    `<polygon class="wsh-pv-wall wsh-pv-wall-left" points="${points([back, left, leftTop, backTop])}"/>`,
    `<polygon class="wsh-pv-wall wsh-pv-wall-right" points="${points([back, right, rightTop, backTop])}"/>`,
    `<path class="wsh-pv-wall-top" d="M${r(leftTop[0])} ${r(leftTop[1])}L${r(backTop[0])} ${r(backTop[1])}L${r(rightTop[0])} ${r(rightTop[1])}"/>`,
    `<polygon class="wsh-pv-floor" points="${points([back, right, front, left])}"/>`,
    `<path class="wsh-pv-grid" d="${grid.join('')}"/>`,
    `<polygon class="wsh-pv-floor-edge" points="${points([back, right, front, left])}"/>`,
  ].join('');
}

interface Box {
  x: number;
  z: number;
  baseY: number;
  w: number;
  d: number;
  h: number;
  kind: ComponentKind;
}

function boxMarkup(box: Box): string {
  const { x, z, baseY, w, d, h, kind } = box;
  const x0 = x - w / 2;
  const x1 = x + w / 2;
  const z0 = z - d / 2;
  const z1 = z + d / 2;
  const y0 = baseY;
  const y1 = baseY + h;
  const rightBottom = project(x1, y0, z0);
  const frontBottom = project(x1, y0, z1);
  const leftBottom = project(x0, y0, z1);
  const backTop = project(x0, y1, z0);
  const rightTop = project(x1, y1, z0);
  const frontTop = project(x1, y1, z1);
  const leftTop = project(x0, y1, z1);
  return [
    `<g class="wsh-pv-device" data-kind="${kind}">`,
    `<polygon class="wsh-pv-face wsh-pv-face-left" points="${points([leftBottom, frontBottom, frontTop, leftTop])}"/>`,
    `<polygon class="wsh-pv-face wsh-pv-face-right" points="${points([rightBottom, frontBottom, frontTop, rightTop])}"/>`,
    `<polygon class="wsh-pv-face wsh-pv-face-top" points="${points([backTop, rightTop, frontTop, leftTop])}"/>`,
    '</g>',
  ].join('');
}

function renderShell(className: string, label: string): string {
  return `<svg class="wsh-pv${className ? ` ${className}` : ''}" viewBox="0 0 ${VIEW_W} ${VIEW_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}">${shellMarkup()}`;
}

function renderLayout(components: readonly RoomComponent[]): string {
  const label =
    components.length === 0
      ? 'Room plan preview: an empty 12 by 10 metre room.'
      : `Room preview: ${components.length} ${components.length === 1 ? 'device' : 'devices'} placed in a 12 by 10 metre room.`;

  // Stack co-located components upward using their real scene sizes (rack then switch, PC then
  // monitor); elevated kinds such as the camera keep their scene mounting height.
  const stack = new Map<string, number>();
  const boxes: Box[] = components.map((component) => {
    const x = clamp(component.x, -ROOM_W / 2, ROOM_W / 2);
    const z = clamp(component.z, -ROOM_D / 2, ROOM_D / 2);
    const kind: ComponentKind = KINDS.has(component.kind) ? component.kind : 'pc';
    const spec = COMPONENT_KINDS[kind];
    const key = `${x.toFixed(2)},${z.toFixed(2)},${kind === 'cam' ? 'cam' : 'floor'}`;
    const previous = stack.get(key);
    const baseY = kind === 'cam' ? Math.max(spec.y, previous ?? 0) : previous ?? 0;
    stack.set(key, baseY + spec.size.y + 0.08);
    return {
      x,
      z,
      baseY,
      w: spec.size.x,
      d: spec.size.z,
      h: spec.size.y,
      kind,
    };
  });

  // Painter's order: back-to-front along the camera depth, lower stacked boxes before upper ones.
  const ordered = [...boxes].sort((a, b) => a.x + a.z - (b.x + b.z) || a.baseY - b.baseY);
  return `${renderShell('', label)}${ordered.map(boxMarkup).join('')}</svg>`;
}

function renderGeneric(): string {
  const label = 'Generic room silhouette; layout coordinates are unavailable.';
  const inset = 1.5;
  const diamond = [
    floorPoint(-ROOM_W / 2 + inset, -ROOM_D / 2 + inset),
    floorPoint(ROOM_W / 2 - inset, -ROOM_D / 2 + inset),
    floorPoint(ROOM_W / 2 - inset, ROOM_D / 2 - inset),
    floorPoint(-ROOM_W / 2 + inset, ROOM_D / 2 - inset),
  ];
  return `${renderShell('wsh-pv--generic', label)}<polygon class="wsh-pv-ghost" points="${points(diamond)}"/></svg>`;
}

/** Room preview from the loaded layout; undefined coordinates fall back to a generic silhouette. */
export function renderRoomPreview(components: readonly RoomComponent[] | undefined): string {
  return Array.isArray(components) ? renderLayout(components) : renderGeneric();
}

/** Static axonometric office mass for the Building tool link; illustrative, not a facility plan. */
export function renderBuildingThumb(): string {
  return [
    '<svg class="wsh-bld" viewBox="0 0 240 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">',
    '<rect class="wsh-bld-ground" x="16" y="126" width="208" height="1.5"/>',
    '<path class="wsh-bld-side" d="M150 32l38 18v62l-38-18z"/>',
    '<path class="wsh-bld-face" d="M74 46l76-16v74l-76 16z"/>',
    '<path class="wsh-bld-slab" d="M64 44l76-18 46 18-76 20z"/>',
    '<path class="wsh-bld-line" d="M74 70l76-16M74 94l76-16M150 46v66M100 41v72M125 36v72"/>',
    '<path class="wsh-bld-line" d="M64 70l76 18M64 94l76 18M46 82v44l28 16"/>',
    '<path class="wsh-bld-face wsh-bld-low" d="M46 82l28 12v34l-28-12z"/>',
    '<path class="wsh-bld-side wsh-bld-low" d="M74 94l60-12v34l-60 12z"/>',
    '<path class="wsh-bld-win" d="M82 56h10v8H82zM106 51h10v8h-10zM82 80h10v8H82zM106 75h10v8h-10zM130 70h10v8h-10zM82 103h10v8H82zM106 98h10v8h-10zM130 93h10v8h-10z"/>',
    '<path class="wsh-bld-win" d="M160 52l14 7v14l-14-7zM160 80l14 7v14l-14-7z"/>',
    '<path class="wsh-bld-accent" d="M54 106l12 5v10l-12-5z"/>',
    '</svg>',
  ].join('');
}
