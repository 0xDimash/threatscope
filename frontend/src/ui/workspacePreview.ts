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
// Safe inset for the optional fit transform that keeps boundary/stacked devices inside viewBox.
const SAFE_PAD = 2;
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

export interface WorkspaceDeviceSummary {
  rooms: number;
  /** Total loaded devices, or null when any space has no loaded layout/count. */
  devices: number | null;
  /** Distinct component kinds across loaded layouts, or null when a layout is missing. */
  types: number | null;
}

/** Dashboard figures derived only from loaded spaces; missing layouts stay null, never guessed. */
export function workspaceDeviceSummary(
  spaces: ReadonlyArray<{ components?: readonly RoomComponent[]; meta?: string }>,
): WorkspaceDeviceSummary {
  if (spaces.length === 0) return { rooms: 0, devices: 0, types: 0 };
  const counts = spaces.map((space) => previewDeviceCount(space.components, space.meta));
  const devices = counts.some((count) => count === null)
    ? null
    : counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  let types: number | null = null;
  if (spaces.every((space) => Array.isArray(space.components))) {
    const kinds = new Set<string>();
    for (const space of spaces) {
      for (const component of placedComponents(space.components ?? [])) {
        if (typeof component.kind === 'string' && component.kind) kinds.add(component.kind);
      }
    }
    types = kinds.size;
  }
  return { rooms: spaces.length, devices, types };
}

export interface WorkspaceKindBreakdownItem {
  kind: ComponentKind | 'other';
  count: number;
}

const KNOWN_KIND_ORDER: readonly ComponentKind[] = ['rack', 'switch', 'pc', 'monitor', 'nas', 'cam', 'iot'];

/**
 * Counts actually loaded component kinds across available spaces. Returns null when any layout is
 * missing/unknown or when there are no placed components, so the UI never shows partial totals.
 */
export function workspaceKindBreakdown(
  spaces: ReadonlyArray<{ components?: readonly RoomComponent[]; meta?: string }>,
): WorkspaceKindBreakdownItem[] | null {
  if (spaces.length === 0) return null;
  if (!spaces.every((space) => Array.isArray(space.components))) return null;
  const counts = new Map<ComponentKind | 'other', number>();
  let total = 0;
  for (const space of spaces) {
    for (const component of placedComponents(space.components ?? [])) {
      const kind =
        typeof component.kind === 'string' && KINDS.has(component.kind)
          ? (component.kind as ComponentKind)
          : 'other';
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
      total += 1;
    }
  }
  if (total === 0) return null;
  const items: WorkspaceKindBreakdownItem[] = [];
  for (const kind of KNOWN_KIND_ORDER) {
    const count = counts.get(kind);
    if (count) items.push({ kind, count });
  }
  const other = counts.get('other');
  if (other) items.push({ kind: 'other', count: other });
  return items;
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

/** Entries the room plate can actually draw; non-object entries from malformed payloads are skipped. */
export function previewPlacedCount(components: readonly RoomComponent[] | undefined): number {
  if (!Array.isArray(components)) return 0;
  return placedComponents(components).length;
}

function placedComponents(components: readonly RoomComponent[]): RoomComponent[] {
  return components.filter(
    (component): component is RoomComponent =>
      Boolean(component) && typeof component === 'object' && !Array.isArray(component),
  );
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

function pathD(list: readonly Point[], closed = false): string {
  return `${list.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${r(x)} ${r(y)}`).join('')}${closed ? 'Z' : ''}`;
}

function floorPoint(x: number, z: number): Point {
  return project(x, 0, z);
}

function shellMarkup(): { markup: string; bounds: Point[] } {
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

  return {
    markup: [
      `<polygon class="wsh-pv-wall wsh-pv-wall-left" points="${points([back, left, leftTop, backTop])}"/>`,
      `<polygon class="wsh-pv-wall wsh-pv-wall-right" points="${points([back, right, rightTop, backTop])}"/>`,
      `<path class="wsh-pv-wall-top" d="M${r(leftTop[0])} ${r(leftTop[1])}L${r(backTop[0])} ${r(backTop[1])}L${r(rightTop[0])} ${r(rightTop[1])}"/>`,
      `<polygon class="wsh-pv-floor" points="${points([back, right, front, left])}"/>`,
      `<path class="wsh-pv-grid" d="${grid.join('')}"/>`,
      `<polygon class="wsh-pv-floor-edge" points="${points([back, right, front, left])}"/>`,
    ].join(''),
    bounds: [back, right, front, left, backTop, rightTop, leftTop],
  };
}

interface Box {
  x: number;
  z: number;
  baseY: number;
  w: number;
  d: number;
  h: number;
  kind: ComponentKind | 'unknown';
}

type FacePoint = (u: number, v: number) => Point;

function rectOnFace(face: FacePoint, u0: number, v0: number, u1: number, v1: number): string {
  return pathD([face(u0, v0), face(u1, v0), face(u1, v1), face(u0, v1)], true);
}

function lineOnFace(face: FacePoint, u0: number, v0: number, u1: number, v1: number): string {
  return pathD([face(u0, v0), face(u1, v1)]);
}

function ringOnFace(face: FacePoint, cu: number, cv: number, ru: number, rv: number, segments = 10): string {
  const ring: Point[] = [];
  for (let i = 0; i < segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    ring.push(face(cu + Math.cos(angle) * ru, cv + Math.sin(angle) * rv));
  }
  return pathD(ring, true);
}

/**
 * Restrained projected details that distinguish the real component kinds without changing the
 * canonical box footprint. `L` is the +z face, `R` the +x face, `T` the top face; coordinates are
 * normalised across each face so details scale with the loaded component sizes. Small filled
 * glyphs are neutral hardware marks, not status or connectivity telemetry.
 */
function detailMarkup(kind: ComponentKind, L: FacePoint, R: FacePoint, T: FacePoint, w: number, h: number): string {
  const ink: string[] = [];
  const glyphs: string[] = [];
  let fills = '';
  const outline = (face: FacePoint, u0: number, v0: number, u1: number, v1: number): void => {
    ink.push(rectOnFace(face, u0, v0, u1, v1));
  };
  const line = (face: FacePoint, u0: number, v0: number, u1: number, v1: number): void => {
    ink.push(lineOnFace(face, u0, v0, u1, v1));
  };
  const glyph = (face: FacePoint, cu: number, cv: number, radiusMeters: number, faceW: number, faceH: number): void => {
    glyphs.push(ringOnFace(face, cu, cv, radiusMeters / faceW, radiusMeters / faceH, 10));
  };

  switch (kind) {
    case 'rack': {
      outline(L, 0.1, 0.08, 0.9, 0.92);
      for (let i = 1; i <= 6; i += 1) {
        const v = 0.08 + i * 0.12;
        line(L, 0.14, v, 0.86, v);
      }
      glyph(L, 0.84, 0.86, 0.055, w, h);
      for (let i = 0; i < 6; i += 1) {
        const v = 0.18 + i * 0.123;
        line(R, 0.16, v, 0.84, v);
      }
      break;
    }
    case 'switch': {
      for (let i = 0; i < 8; i += 1) {
        const u = 0.08 + i * 0.085;
        outline(L, u, 0.18, u + 0.06, 0.62);
      }
      line(L, 0.79, 0.12, 0.79, 0.88);
      glyph(L, 0.875, 0.5, 0.05, w, h);
      line(R, 0.18, 0.35, 0.82, 0.35);
      line(R, 0.18, 0.65, 0.82, 0.65);
      break;
    }
    case 'pc': {
      line(L, 0.1, 0.8, 0.6, 0.8);
      line(L, 0.1, 0.68, 0.6, 0.68);
      line(L, 0.7, 0.1, 0.7, 0.9);
      line(L, 0.1, 0.24, 0.52, 0.24);
      line(L, 0.1, 0.34, 0.52, 0.34);
      line(L, 0.1, 0.44, 0.52, 0.44);
      glyph(L, 0.84, 0.78, 0.04, w, h);
      line(R, 0.2, 0.3, 0.8, 0.3);
      line(R, 0.2, 0.5, 0.8, 0.5);
      line(R, 0.2, 0.7, 0.8, 0.7);
      break;
    }
    case 'monitor': {
      fills = `<path class="wsh-pv-screen" d="${rectOnFace(L, 0.08, 0.2, 0.92, 0.9)}"/>`;
      glyph(L, 0.5, 0.095, 0.035, w, h);
      break;
    }
    case 'nas': {
      line(L, 0.333, 0.1, 0.333, 0.9);
      line(L, 0.667, 0.1, 0.667, 0.9);
      for (const bay of [1 / 6, 0.5, 5 / 6]) {
        line(L, bay - 0.05, 0.3, bay + 0.05, 0.3);
      }
      glyph(L, 1 / 6, 0.72, 0.04, w, h);
      line(R, 0.15, 0.25, 0.85, 0.25);
      line(R, 0.15, 0.45, 0.85, 0.45);
      line(R, 0.15, 0.65, 0.85, 0.65);
      break;
    }
    case 'cam': {
      ink.push(ringOnFace(L, 0.5, 0.5, 0.17 / w, 0.17 / h, 12));
      line(L, 0.25, 0.88, 0.75, 0.88);
      glyph(L, 0.5, 0.5, 0.075, w, h);
      line(R, 0.15, 0.32, 0.85, 0.32);
      line(R, 0.15, 0.68, 0.85, 0.68);
      break;
    }
    case 'iot': {
      outline(T, 0.18, 0.18, 0.82, 0.82);
      outline(T, 0.34, 0.34, 0.66, 0.66);
      line(L, 0.18, 0.22, 0.82, 0.22);
      glyph(L, 0.5, 0.55, 0.055, w, h);
      line(R, 0.2, 0.35, 0.8, 0.35);
      line(R, 0.2, 0.65, 0.8, 0.65);
      break;
    }
  }

  const detail = ink.length > 0 ? `<path class="wsh-pv-detail" d="${ink.join('')}"/>` : '';
  const marks = glyphs.length > 0 ? `<path class="wsh-pv-glyph" d="${glyphs.join('')}"/>` : '';
  return `${fills}${detail}${marks}`;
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
  const onLeft: FacePoint = (u, v) => project(x0 + u * w, y0 + v * h, z1);
  const onRight: FacePoint = (u, v) => project(x1, y0 + v * h, z0 + u * d);
  const onTop: FacePoint = (u, v) => project(x0 + u * w, y1, z0 + v * d);
  return [
    `<g class="wsh-pv-device" data-kind="${kind}">`,
    `<polygon class="wsh-pv-face wsh-pv-face-left" points="${points([leftBottom, frontBottom, frontTop, leftTop])}"/>`,
    `<polygon class="wsh-pv-face wsh-pv-face-right" points="${points([rightBottom, frontBottom, frontTop, rightTop])}"/>`,
    `<polygon class="wsh-pv-face wsh-pv-face-top" points="${points([backTop, rightTop, frontTop, leftTop])}"/>`,
    kind === 'unknown' ? '' : detailMarkup(kind, onLeft, onRight, onTop, w, h),
    '</g>',
  ].join('');
}

function boxBounds(box: Box): Point[] {
  const x0 = box.x - box.w / 2;
  const x1 = box.x + box.w / 2;
  const z0 = box.z - box.d / 2;
  const z1 = box.z + box.d / 2;
  const y0 = box.baseY;
  const y1 = box.baseY + box.h;
  const corners: Point[] = [];
  for (const x of [x0, x1]) {
    for (const y of [y0, y1]) {
      for (const z of [z0, z1]) corners.push(project(x, y, z));
    }
  }
  return corners;
}

function fitMarkup(bounds: readonly Point[], content: string): string {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of bounds) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  if (minX >= SAFE_PAD && maxX <= VIEW_W - SAFE_PAD && minY >= SAFE_PAD && maxY <= VIEW_H - SAFE_PAD) {
    return content;
  }
  const width = Math.max(maxX - minX, 0.001);
  const height = Math.max(maxY - minY, 0.001);
  const scale = Math.min(1, (VIEW_W - SAFE_PAD * 2) / width, (VIEW_H - SAFE_PAD * 2) / height);
  const tx = (VIEW_W - width * scale) / 2 - minX * scale;
  const ty = (VIEW_H - height * scale) / 2 - minY * scale;
  const roundedScale = Math.round(scale * 1000) / 1000;
  return `<g transform="translate(${r(tx)} ${r(ty)}) scale(${roundedScale})">${content}</g>`;
}

function renderShell(className: string, label: string, content = ''): string {
  return `<svg class="wsh-pv${className ? ` ${className}` : ''}" viewBox="0 0 ${VIEW_W} ${VIEW_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}">${content}`;
}

function renderLayout(components: readonly RoomComponent[]): string {
  // Stack co-located components upward using their real scene sizes (rack then switch, PC then
  // monitor); elevated kinds such as the camera keep their scene mounting height.
  const safeComponents = placedComponents(components);
  const stack = new Map<string, number>();
  const boxes: Box[] = safeComponents.map((component) => {
    const x = clamp(component.x, -ROOM_W / 2, ROOM_W / 2);
    const z = clamp(component.z, -ROOM_D / 2, ROOM_D / 2);
    const known = KINDS.has(component.kind) ? (component.kind as ComponentKind) : null;
    const kind: ComponentKind | 'unknown' = known ?? 'unknown';
    // Unknown kinds borrow neutral box dimensions only; no known-kind face details or raw label.
    const spec = COMPONENT_KINDS[known ?? 'pc'];
    const key = `${x.toFixed(2)},${z.toFixed(2)},${known === 'cam' ? 'cam' : 'floor'}`;
    const previous = stack.get(key);
    const baseY = known === 'cam' ? Math.max(spec.y, previous ?? 0) : previous ?? 0;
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

  const label =
    safeComponents.length === 0
      ? 'Room plan preview: an empty 12 by 10 metre room.'
      : `Room preview: ${safeComponents.length} ${safeComponents.length === 1 ? 'device' : 'devices'} placed in a 12 by 10 metre room.`;

  // Painter's order: back-to-front along the camera depth, lower stacked boxes before upper ones.
  const ordered = [...boxes].sort((a, b) => a.x + a.z - (b.x + b.z) || a.baseY - b.baseY);
  const shell = shellMarkup();
  const bounds = [...shell.bounds, ...boxes.flatMap(boxBounds)];
  const content = fitMarkup(bounds, `${shell.markup}${ordered.map(boxMarkup).join('')}`);
  return `${renderShell('', label, content)}</svg>`;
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
  const shell = shellMarkup();
  return `${renderShell('wsh-pv--generic', label, `${shell.markup}<polygon class="wsh-pv-ghost" points="${points(diamond)}"/>`)}</svg>`;
}

/** Room preview from the loaded layout; undefined coordinates fall back to a generic silhouette. */
export function renderRoomPreview(components: readonly RoomComponent[] | undefined): string {
  return Array.isArray(components) ? renderLayout(components) : renderGeneric();
}

/** Static stylized high-rise for the Building tool link; illustrative, not a floor plan. */
export function renderBuildingThumb(): string {
  const floorBands = (x0: number, yb0: number, yt0: number, x1: number, yb1: number, yt1: number, rows: number): string => {
    let d = '';
    for (let i = 1; i < rows; i += 1) {
      const t = i / rows;
      d += `M${r(x0)} ${r(yt0 + (yb0 - yt0) * t)}L${r(x1)} ${r(yt1 + (yb1 - yt1) * t)}`;
    }
    return d;
  };
  const mullions = (x0: number, yt0: number, yb0: number, x1: number, yt1: number, yb1: number, count: number): string => {
    let d = '';
    for (let i = 1; i < count; i += 1) {
      const t = i / count;
      const x = x0 + (x1 - x0) * t;
      const top = yt0 + (yt1 - yt0) * t;
      const bottom = yb0 + (yb1 - yb0) * t;
      d += `M${r(x)} ${r(top)}V${r(bottom)}`;
    }
    return d;
  };

  const towerLeft = floorBands(112, 125, 32, 136, 132, 39, 13);
  const towerRight = floorBands(136, 132, 39, 158, 125, 32, 13);
  const towerMullions = `${mullions(112, 32, 125, 136, 39, 132, 3)}${mullions(136, 39, 132, 158, 32, 125, 3)}`;
  const podiumLeft = floorBands(58, 123, 101, 90, 132, 110, 4);
  const podiumRight = floorBands(90, 132, 110, 112, 125, 103, 4);
  const podiumMullions = `${mullions(58, 101, 123, 90, 110, 132, 3)}${mullions(90, 110, 132, 112, 103, 125, 3)}`;

  return [
    '<svg class="wsh-bld" viewBox="0 0 240 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">',
    '<rect class="wsh-bld-ground" x="22" y="132" width="196" height="1.5" rx="0.75"/>',
    '<g class="wsh-bld-tower">',
    '<path class="wsh-bld-side" d="M112 32L136 39V132L112 125Z"/>',
    '<path class="wsh-bld-face" d="M136 39L158 32V125L136 132Z"/>',
    '<path class="wsh-bld-slab" d="M112 32L133 25L158 32L136 39Z"/>',
    `<path class="wsh-bld-line" d="${towerLeft}${towerRight}${towerMullions}"/>`,
    '<path class="wsh-bld-side" d="M120 24L133 28V37L120 33Z"/>',
    '<path class="wsh-bld-face" d="M133 28L146 24V33L133 37Z"/>',
    '<path class="wsh-bld-slab" d="M120 24L132 20L146 24L133 28Z"/>',
    '<path class="wsh-bld-mast" d="M133 24V8"/>',
    '<circle class="wsh-bld-accent" cx="133" cy="7" r="2.2"/>',
    '</g>',
    '<g class="wsh-bld-podium">',
    '<path class="wsh-bld-side" d="M58 101L90 110V132L58 123Z"/>',
    '<path class="wsh-bld-face" d="M90 110L112 103V125L90 132Z"/>',
    '<path class="wsh-bld-slab" d="M58 101L80 94L112 103L90 110Z"/>',
    `<path class="wsh-bld-line" d="${podiumLeft}${podiumRight}${podiumMullions}"/>`,
    '<path class="wsh-bld-accent" d="M64 124.7L72 126.9V115.6L64 113.4Z"/>',
    '</g>',
    '</svg>',
  ].join('');
}

/** Static axonometric silhouette of the fictional Northspar campus; no route or event claims. */
export function renderCityThumb(): string {
  const windows = (x: number, y: number, cols: number, rows: number, stepX = 8, stepY = 9): string => {
    let out = '';
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        out += `<rect class="wsh-city-win" x="${x + col * stepX}" y="${y + row * stepY}" width="4" height="5" rx="0.8"/>`;
      }
    }
    return out;
  };
  return [
    '<svg class="wsh-city" viewBox="0 0 240 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">',
    '<ellipse class="wsh-city-ground" cx="120" cy="132" rx="108" ry="11"/>',
    '<path class="wsh-city-link" d="M178 86 Q214 66 228 54"/>',
    '<g class="wsh-city-bld" data-building="relay"><path class="wsh-city-side" d="M18 104l12 6v15l-12-6z"/><path class="wsh-city-face" d="M30 110l16-5v15l-16 6z"/><path class="wsh-city-slab" d="M18 104l16-6 12 6-16 6z"/><circle class="wsh-city-vault" cx="38" cy="116" r="4"/></g>',
    '<g class="wsh-city-bld" data-building="archive"><path class="wsh-city-side" d="M46 62l12 6v56l-12-6z"/><path class="wsh-city-face" d="M58 68l15-6v56l-15 7z"/><path class="wsh-city-slab" d="M46 62l15-7 12 7-15 6z"/>',
    windows(60, 74, 2, 6, 6, 8),
    '<path class="wsh-city-mast" d="M52 62V49"/><circle class="wsh-city-beacon" cx="52" cy="48" r="2.6"/></g>',
    '<g class="wsh-city-bld" data-building="grid"><path class="wsh-city-side" d="M72 104l10 5v18l-10-5z"/><path class="wsh-city-face" d="M82 109l20-6v18l-20 6z"/><path class="wsh-city-slab" d="M72 104l20-7 10 7-20 7z"/><rect class="wsh-city-stack" x="84" y="82" width="6" height="18"/><rect class="wsh-city-stack" x="93" y="78" width="6" height="22"/></g>',
    '<g class="wsh-city-bld" data-building="clinic"><path class="wsh-city-side" d="M102 88l12 6v36l-12-6z"/><path class="wsh-city-face" d="M114 94l20-6v36l-20 7z"/><path class="wsh-city-slab" d="M102 88l20-5 12 5-20 6z"/>',
    '<path class="wsh-city-cross" d="M122 98v12M116 104h12"/>',
    windows(116, 112, 2, 2, 7, 8),
    '</g>',
    '<g class="wsh-city-bld" data-building="transit"><path class="wsh-city-side" d="M136 116l10 5v12l-10-5z"/><path class="wsh-city-face" d="M146 121l24-7v12l-24 7z"/><path class="wsh-city-barrel" d="M136 114q14-14 34-10l-24 8z"/></g>',
    '<g class="wsh-city-bld" data-building="signal"><path class="wsh-city-side" d="M162 84l11 5v38l-11-5z"/><path class="wsh-city-face" d="M173 89l16-6v38l-16 6z"/><path class="wsh-city-slab" d="M162 84l16-6 11 6-16 5z"/>',
    windows(176, 94, 2, 3, 6, 9),
    '<path class="wsh-city-mast" d="M173 78v-14"/><ellipse class="wsh-city-dish" cx="169" cy="62" rx="8" ry="4.5" transform="rotate(-28 169 62)"/><circle class="wsh-city-beacon" cx="186" cy="76" r="2.4"/></g>',
    '<g class="wsh-city-bld" data-building="permit"><path class="wsh-city-side" d="M192 108l9 5v20l-9-5z"/><path class="wsh-city-face" d="M201 113l17-5v20l-17 5z"/><path class="wsh-city-slab" d="M192 108l17-5 9 5-17 5z"/><path class="wsh-city-tier" d="M198 98l14-4 7 4-14 4z"/></g>',
    '<g class="wsh-city-bld wsh-city-aster" data-building="aster"><path class="wsh-city-side wsh-city-highrise" d="M206 40l10 5v75l-10-5z"/><path class="wsh-city-face wsh-city-highrise" d="M216 45l10-4v75l-10 5z"/><path class="wsh-city-slab" d="M206 40l10-4 10 4-10 5z"/>',
    windows(219, 48, 1, 11, 5, 6),
    '<path class="wsh-city-mast" d="M212 40V27"/><circle class="wsh-city-beacon" cx="212" cy="26" r="2.8"/></g>',
    '</svg>',
  ].join('');
}
