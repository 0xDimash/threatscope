/**
 * Pure 2D schematic layout for the fictional Aster Tower / Meridian House demonstration models.
 *
 * No DOM, no Three.js, no network. Every coordinate comes from the existing deterministic
 * BuildingModel geometry (floors, rooms, doors, devices) and the explicit synthetic evidence
 * catalog; nothing is inferred and no extra dataset is introduced. World x/z map proportionally
 * into one fixed-width SVG viewBox so both models share the same on-screen scale.
 */
import {
  clipPolylineToPieces,
  type BuildingEvidenceEvent,
  type ResolvedEvidence,
} from '../scene/buildingEvidence';
import {
  findDevice,
  findFloor,
  type BuildingBounds,
  type BuildingDeviceKind,
  type BuildingDoorSide,
  type BuildingFloor,
  type BuildingModel,
  type BuildingPoint,
  type BuildingRoom,
  type BuildingRoomKind,
} from '../scene/buildingModel';

export const SCHEMATIC_VIEWBOX_WIDTH = 600;
export const SCHEMATIC_PADDING_M = 0.6;

const LABEL_FONT_MAX = 15;
const LABEL_FONT_MIN = 9;
const LABEL_LINE_RATIO = 1.18;
const LABEL_CHAR_WIDTH_RATIO = 0.56;
const LABEL_PAD = 6;
const LABEL_DEVICE_CLEARANCE = 3;
const CALLOUT_FONT = 12;
const CALLOUT_HEIGHT = 18;
const ROOM_MARKER_RADIUS = 16;
const ROOM_MARKER_FONT = 23;

export interface Point2 {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type DeviceSymbol = 'screen' | 'network' | 'rack' | 'wireless' | 'printer' | 'controller';

export interface DoorLayout {
  readonly side: BuildingDoorSide;
  readonly gapStart: Point2;
  readonly gapEnd: Point2;
  readonly center: Point2;
  /** Clamped opening length in viewBox units along the wall. */
  readonly length: number;
}

export interface RoomMarkerLayout {
  /** Deterministic 1-based room number in floor order, mirrored by the HTML room chips. */
  readonly number: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly fontSize: number;
}

export interface RoomLayout {
  readonly roomId: string;
  readonly name: string;
  readonly kind: BuildingRoomKind;
  readonly number: number;
  readonly rect: Rect;
  readonly walls: readonly WallSegment[];
  readonly door: DoorLayout | null;
  readonly label: RoomLabelLayout | null;
  /** Compact numbered marker shown on narrow phones instead of tiny text labels. */
  readonly marker: RoomMarkerLayout;
}

export interface WallSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface RoomLabelLayout {
  readonly lines: readonly string[];
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly x: number;
  readonly firstBaseline: number;
  readonly rect: Rect;
}

export interface DeviceLayout {
  readonly deviceId: string;
  readonly name: string;
  readonly kind: BuildingDeviceKind;
  readonly floorId: string;
  readonly roomId: string;
  readonly center: Point2;
  /** Exact world footprint (size.x × size.z) projected into viewBox units. */
  readonly footprint: Rect;
  readonly markerRadius: number;
  readonly symbol: DeviceSymbol;
}

export interface FloorTransform {
  readonly floorId: string;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly padding: number;
  readonly worldMinX: number;
  readonly worldMaxX: number;
  readonly worldMinZ: number;
  readonly worldMaxZ: number;
  toPoint(x: number, z: number): Point2;
  toRect(bounds: BuildingBounds): Rect;
}

export interface FloorLayout {
  readonly floorId: string;
  readonly name: string;
  readonly shortName: string;
  readonly level: number;
  readonly transform: FloorTransform;
  readonly floorRect: Rect;
  readonly rooms: readonly RoomLayout[];
  readonly devices: readonly DeviceLayout[];
  /** True when the model stacks at least one floor above this floor (context only, not drawn). */
  readonly hasFloorAbove: boolean;
}

export interface OverviewFloor {
  readonly floorId: string;
  readonly name: string;
  readonly shortName: string;
  readonly level: number;
  readonly roomCount: number;
  readonly deviceCount: number;
}

export interface CalloutLayout {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly anchor: 'start' | 'end' | 'middle';
  readonly rect: Rect;
}

function round(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rectsOverlap(a: Rect, b: Rect, margin = 0): boolean {
  return (
    a.x < b.x + b.width + margin &&
    a.x + a.width + margin > b.x &&
    a.y < b.y + b.height + margin &&
    a.y + a.height + margin > b.y
  );
}

/** World x/z → proportional SVG coordinates. +z is drawn toward the top of the viewBox. */
export function createFloorTransform(floor: BuildingFloor): FloorTransform {
  const b = floor.bounds;
  const padding = SCHEMATIC_PADDING_M;
  const worldMinX = b.x - b.width / 2;
  const worldMaxX = b.x + b.width / 2;
  const worldMinZ = b.z - b.depth / 2;
  const worldMaxZ = b.z + b.depth / 2;
  const worldWidth = b.width + padding * 2;
  const worldDepth = b.depth + padding * 2;
  const scale = SCHEMATIC_VIEWBOX_WIDTH / worldWidth;
  const width = SCHEMATIC_VIEWBOX_WIDTH;
  const height = round(worldDepth * scale, 4);
  const originX = worldMinX - padding;
  const originZ = worldMaxZ + padding;
  const toPoint = (x: number, z: number): Point2 => ({
    x: round((x - originX) * scale, 4),
    y: round((originZ - z) * scale, 4),
  });
  const toRect = (bounds: BuildingBounds): Rect => {
    const minX = bounds.x - bounds.width / 2;
    const maxZ = bounds.z + bounds.depth / 2;
    return {
      x: round((minX - originX) * scale, 4),
      y: round((originZ - maxZ) * scale, 4),
      width: round(bounds.width * scale, 4),
      height: round(bounds.depth * scale, 4),
    };
  };
  return {
    floorId: floor.id,
    width,
    height,
    scale,
    padding,
    worldMinX,
    worldMaxX,
    worldMinZ,
    worldMaxZ,
    toPoint,
    toRect,
  };
}

export function symbolForDeviceKind(kind: BuildingDeviceKind): DeviceSymbol {
  switch (kind) {
    case 'workstation':
    case 'display':
      return 'screen';
    case 'switch':
    case 'router':
      return 'network';
    case 'server':
    case 'nas':
    case 'ups':
      return 'rack';
    case 'ap':
      return 'wireless';
    case 'printer':
      return 'printer';
    case 'access-controller':
      return 'controller';
  }
}

function markerRadiusFor(footprint: Rect): number {
  const half = Math.max(footprint.width, footprint.height) / 2;
  return round(clamp(half, 8, 13), 3);
}

function deviceLayoutsFor(floor: BuildingFloor, transform: FloorTransform): DeviceLayout[] {
  const devices: DeviceLayout[] = [];
  for (const room of floor.rooms) {
    for (const device of room.devices) {
      const center = transform.toPoint(device.position.x, device.position.z);
      const footprint: Rect = {
        x: round(center.x - (device.size.x * transform.scale) / 2, 4),
        y: round(center.y - (device.size.z * transform.scale) / 2, 4),
        width: round(device.size.x * transform.scale, 4),
        height: round(device.size.z * transform.scale, 4),
      };
      devices.push({
        deviceId: device.id,
        name: device.name,
        kind: device.kind,
        floorId: floor.id,
        roomId: room.id,
        center,
        footprint,
        markerRadius: markerRadiusFor(footprint),
        symbol: symbolForDeviceKind(device.kind),
      });
    }
  }
  return devices;
}

/** Splits `text` into word-wrapped lines that fit `maxChars` (greedy, deterministic). */
export function wrapLabel(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const limit = Math.max(1, Math.floor(maxChars));
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (`${current} ${word}`.length <= limit) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildWallsAndDoor(
  room: BuildingRoom,
  roomRect: Rect,
  transform: FloorTransform,
): { walls: WallSegment[]; door: DoorLayout | null } {
  const left = roomRect.x;
  const right = roomRect.x + roomRect.width;
  const top = roomRect.y;
  const bottom = roomRect.y + roomRect.height;
  const sides: Record<BuildingDoorSide, { horizontal: boolean; fixed: number; start: number; end: number }> = {
    north: { horizontal: true, fixed: bottom, start: left, end: right },
    south: { horizontal: true, fixed: top, start: left, end: right },
    west: { horizontal: false, fixed: left, start: top, end: bottom },
    east: { horizontal: false, fixed: right, start: top, end: bottom },
  };
  const door = room.door;
  let doorLayout: DoorLayout | null = null;
  const gapFor = (side: BuildingDoorSide): { gapStart: Point2; gapEnd: Point2; center: Point2; length: number } | null => {
    if (!door || door.side !== side) return null;
    const geo = sides[side];
    const centerWorld =
      side === 'north'
        ? transform.toPoint(room.bounds.x + door.offset, room.bounds.z - room.bounds.depth / 2)
        : side === 'south'
          ? transform.toPoint(room.bounds.x + door.offset, room.bounds.z + room.bounds.depth / 2)
          : side === 'west'
            ? transform.toPoint(room.bounds.x - room.bounds.width / 2, room.bounds.z + door.offset)
            : transform.toPoint(room.bounds.x + room.bounds.width / 2, room.bounds.z + door.offset);
    const centerAlong = clamp(geo.horizontal ? centerWorld.x : centerWorld.y, geo.start, geo.end);
    const half = (door.width * transform.scale) / 2;
    const a = clamp(centerAlong - half, geo.start, geo.end);
    const b = clamp(centerAlong + half, geo.start, geo.end);
    if (b - a < 0.01) return null;
    const gapStart: Point2 = geo.horizontal ? { x: a, y: geo.fixed } : { x: geo.fixed, y: a };
    const gapEnd: Point2 = geo.horizontal ? { x: b, y: geo.fixed } : { x: geo.fixed, y: b };
    const center: Point2 = geo.horizontal ? { x: (a + b) / 2, y: geo.fixed } : { x: geo.fixed, y: (a + b) / 2 };
    return { gapStart, gapEnd, center, length: round(b - a, 4) };
  };
  const walls: WallSegment[] = [];
  (Object.keys(sides) as BuildingDoorSide[]).forEach((side) => {
    const geo = sides[side];
    const gap = gapFor(side);
    if (!gap) {
      walls.push(
        geo.horizontal
          ? { x1: geo.start, y1: geo.fixed, x2: geo.end, y2: geo.fixed }
          : { x1: geo.fixed, y1: geo.start, x2: geo.fixed, y2: geo.end },
      );
      return;
    }
    if (door?.side === side) doorLayout = { side, ...gap };
    const gapA = geo.horizontal ? gap.gapStart.x : gap.gapStart.y;
    const gapB = geo.horizontal ? gap.gapEnd.x : gap.gapEnd.y;
    if (gapA - geo.start > 0.01) {
      walls.push(
        geo.horizontal
          ? { x1: geo.start, y1: geo.fixed, x2: gapA, y2: geo.fixed }
          : { x1: geo.fixed, y1: geo.start, x2: geo.fixed, y2: gapA },
      );
    }
    if (geo.end - gapB > 0.01) {
      walls.push(
        geo.horizontal
          ? { x1: gapB, y1: geo.fixed, x2: geo.end, y2: geo.fixed }
          : { x1: geo.fixed, y1: gapB, x2: geo.fixed, y2: geo.end },
      );
    }
  });
  return { walls, door: doorLayout };
}

function placeRoomLabel(room: BuildingRoom, roomRect: Rect, devices: readonly DeviceLayout[]): RoomLabelLayout | null {
  const pad = LABEL_DEVICE_CLEARANCE;
  const availWidth = roomRect.width - LABEL_PAD * 2;
  const availHeight = roomRect.height - LABEL_PAD * 2;
  if (availWidth < 24 || availHeight < 12) return null;
  const words = room.name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const longest = words.reduce((max, word) => Math.max(max, word.length), 1);
  const fontSize = Math.min(LABEL_FONT_MAX, availWidth / (longest * LABEL_CHAR_WIDTH_RATIO));
  if (fontSize < LABEL_FONT_MIN) return null;
  const charWidth = fontSize * LABEL_CHAR_WIDTH_RATIO;
  const maxChars = Math.max(1, Math.floor(availWidth / charWidth));
  const lines = wrapLabel(room.name, maxChars);
  if (!lines.length) return null;
  const lineHeight = fontSize * LABEL_LINE_RATIO;
  const blockHeight = (lines.length - 1) * lineHeight + fontSize * 1.2;
  if (blockHeight > availHeight) return null;
  const textWidth = Math.min(availWidth, Math.max(...lines.map((line) => line.length)) * charWidth + 1);
  const candidates = [
    roomRect.y + LABEL_PAD,
    roomRect.y + (roomRect.height - blockHeight) / 2,
    roomRect.y + roomRect.height - LABEL_PAD - blockHeight,
  ];
  const roomDevices = devices.filter((device) => device.roomId === room.id);
  for (const top of candidates) {
    if (top < roomRect.y + 3 || top + blockHeight > roomRect.y + roomRect.height - 3) continue;
    const rect: Rect = { x: roomRect.x + LABEL_PAD, y: top, width: textWidth, height: blockHeight };
    const collides = roomDevices.some((device) => {
      const blocker: Rect = {
        x: device.center.x - device.markerRadius,
        y: device.center.y - device.markerRadius,
        width: device.markerRadius * 2,
        height: device.markerRadius * 2,
      };
      return rectsOverlap(rect, blocker, pad);
    });
    if (collides) continue;
    return {
      lines,
      fontSize: round(fontSize, 3),
      lineHeight: round(lineHeight, 3),
      x: round(rect.x, 4),
      firstBaseline: round(top + fontSize * 0.92, 4),
      rect: { ...rect, y: round(rect.y, 4) },
    };
  }
  return null;
}

/**
 * Compact numbered marker for narrow phones: a legible circle with the room number inside the
 * room, avoiding every device symbol in that room when possible (bounded fallback at top-left).
 */
export function placeRoomMarker(
  roomId: string,
  number: number,
  roomRect: Rect,
  devices: readonly DeviceLayout[],
): RoomMarkerLayout {
  const radius = ROOM_MARKER_RADIUS;
  const inset = 5;
  const candidates: Point2[] = [
    { x: roomRect.x + inset + radius, y: roomRect.y + inset + radius },
    { x: roomRect.x + roomRect.width - inset - radius, y: roomRect.y + inset + radius },
    { x: roomRect.x + roomRect.width - inset - radius, y: roomRect.y + roomRect.height - inset - radius },
    { x: roomRect.x + inset + radius, y: roomRect.y + roomRect.height - inset - radius },
    { x: roomRect.x + roomRect.width / 2, y: roomRect.y + roomRect.height / 2 },
  ];
  const roomDevices = devices.filter((device) => device.roomId === roomId);
  const fits = (candidate: Point2, pad: number): boolean =>
    candidate.x - radius >= roomRect.x + pad &&
    candidate.x + radius <= roomRect.x + roomRect.width - pad &&
    candidate.y - radius >= roomRect.y + pad &&
    candidate.y + radius <= roomRect.y + roomRect.height - pad;
  const clearOfDevices = (candidate: Point2): boolean =>
    roomDevices.every(
      (device) => Math.hypot(candidate.x - device.center.x, candidate.y - device.center.y) >= radius + device.markerRadius + 3,
    );
  for (const candidate of candidates) {
    if (fits(candidate, 3) && clearOfDevices(candidate)) {
      return { number, x: round(candidate.x, 4), y: round(candidate.y, 4), radius, fontSize: ROOM_MARKER_FONT };
    }
  }
  const safeX = roomRect.width >= radius * 2 + 10 ? clamp(roomRect.x + inset + radius, roomRect.x + 3 + radius, roomRect.x + roomRect.width - 3 - radius) : roomRect.x + roomRect.width / 2;
  const safeY = roomRect.height >= radius * 2 + 10 ? clamp(roomRect.y + inset + radius, roomRect.y + 3 + radius, roomRect.y + roomRect.height - 3 - radius) : roomRect.y + roomRect.height / 2;
  return { number, x: round(safeX, 4), y: round(safeY, 4), radius, fontSize: ROOM_MARKER_FONT };
}

/** Lays out one floor exactly from the model; deterministic and free of DOM/Three dependencies. */
export function layoutFloor(model: BuildingModel, floorOrId: BuildingFloor | string): FloorLayout {
  const floor = typeof floorOrId === 'string' ? findFloor(model, floorOrId) : floorOrId;
  if (!floor) throw new Error('Unknown schematic floor.');
  const transform = createFloorTransform(floor);
  const floorRect = transform.toRect(floor.bounds);
  const devices = deviceLayoutsFor(floor, transform);
  const rooms: RoomLayout[] = floor.rooms.map((room, index) => {
    const rect = transform.toRect(room.bounds);
    const { walls, door } = buildWallsAndDoor(room, rect, transform);
    const number = index + 1;
    return {
      roomId: room.id,
      name: room.name,
      kind: room.kind,
      number,
      rect,
      walls,
      door,
      label: placeRoomLabel(room, rect, devices),
      marker: placeRoomMarker(room.id, number, rect, devices),
    };
  });
  return {
    floorId: floor.id,
    name: floor.name,
    shortName: floor.shortName,
    level: floor.level,
    transform,
    floorRect,
    rooms,
    devices,
    hasFloorAbove: model.floors.some((candidate) => candidate.level > floor.level),
  };
}

/** Accessible floor directory for the whole-building view (top floor first; no fake elevation). */
export function layoutBuildingOverview(model: BuildingModel): OverviewFloor[] {
  return [...model.floors]
    .sort((a, b) => b.level - a.level)
    .map((floor) => ({
      floorId: floor.id,
      name: floor.name,
      shortName: floor.shortName,
      level: floor.level,
      roomCount: floor.rooms.length,
      deviceCount: floor.rooms.reduce((total, room) => total + room.devices.length, 0),
    }));
}

/** Selected device callout kept fully inside the viewBox with left/right edge clamping. */
export function placeDeviceCallout(viewWidth: number, viewHeight: number, center: Point2, name: string): CalloutLayout {
  const textWidth = name.length * CALLOUT_FONT * 0.56 + 10;
  const rectWidth = Math.min(textWidth, viewWidth - 8);
  const preferAbove = center.y - 16 - CALLOUT_HEIGHT >= 4;
  const y = preferAbove ? center.y - 16 - CALLOUT_HEIGHT : Math.min(viewHeight - CALLOUT_HEIGHT - 4, center.y + 16);
  let x = center.x - rectWidth / 2;
  let anchor: CalloutLayout['anchor'] = 'middle';
  if (x + rectWidth > viewWidth - 4) {
    x = viewWidth - 4 - rectWidth;
    anchor = 'end';
  }
  if (x < 4) {
    x = 4;
    anchor = 'start';
  }
  const textX = anchor === 'middle' ? x + rectWidth / 2 : anchor === 'end' ? x + rectWidth - 5 : x + 5;
  return {
    text: name,
    x: round(textX, 4),
    y: round(y + CALLOUT_HEIGHT * 0.74, 4),
    anchor,
    rect: { x: round(x, 4), y: round(y, 4), width: round(rectWidth, 4), height: CALLOUT_HEIGHT },
  };
}

export interface HopInfo {
  readonly deviceId: string;
  readonly name: string;
  readonly floorId: string;
  readonly floorShortName: string;
  readonly roomId: string;
  readonly roomName: string;
}

export function buildHopInfos(model: BuildingModel, hopIds: readonly string[]): HopInfo[] {
  const hops: HopInfo[] = [];
  for (const deviceId of hopIds) {
    const entry = findDevice(model, deviceId);
    if (!entry) continue;
    hops.push({
      deviceId,
      name: entry.device.name,
      floorId: entry.floor.id,
      floorShortName: entry.floor.shortName,
      roomId: entry.room.id,
      roomName: entry.room.name,
    });
  }
  return hops;
}

/** Floors touched by the explicit hop order (deduplicated, source → target order). */
export function evidenceFloorOrder(model: BuildingModel, hopIds: readonly string[]): BuildingFloor[] {
  const ordered: BuildingFloor[] = [];
  const seen = new Set<string>();
  for (const deviceId of hopIds) {
    const entry = findDevice(model, deviceId);
    if (!entry || seen.has(entry.floor.id)) continue;
    seen.add(entry.floor.id);
    ordered.push(entry.floor);
  }
  return ordered;
}

export type ContinuationDescriptor =
  | { readonly kind: 'up' | 'down' | 'to'; readonly floor: string }
  | { readonly kind: 'arrives'; readonly floor: string }
  | { readonly kind: 'from-to'; readonly from: string; readonly to: string };

/**
 * Typed continuation meaning for a cross-floor route on `floor`. Returns null for a floor that is
 * not part of the hop order or when the route stays on one floor. Never invents intermediate floors.
 */
export function continuationDescriptor(
  model: BuildingModel,
  hopIds: readonly string[],
  floor: BuildingFloor,
): ContinuationDescriptor | null {
  const floors = evidenceFloorOrder(model, hopIds);
  const index = floors.findIndex((candidate) => candidate.id === floor.id);
  if (index < 0 || floors.length < 2) return null;
  const before = floors.slice(0, index);
  const after = floors.slice(index + 1);
  if (after.length > 0 && before.length === 0) {
    const destination = after[after.length - 1];
    const kind = destination.level > floor.level ? 'up' : destination.level < floor.level ? 'down' : 'to';
    return { kind, floor: destination.shortName };
  }
  if (before.length > 0 && after.length === 0) {
    const origin = before[0];
    return { kind: 'arrives', floor: origin.shortName };
  }
  const origin = before[0];
  const destination = after[after.length - 1];
  return { kind: 'from-to', from: origin.shortName, to: destination.shortName };
}

/** Canonical EN continuation wording used by the print export. */
export function continuationLabel(model: BuildingModel, hopIds: readonly string[], floor: BuildingFloor): string | null {
  const descriptor = continuationDescriptor(model, hopIds, floor);
  if (!descriptor) return null;
  if (descriptor.kind === 'from-to') {
    return `Continues from ${descriptor.from} to ${descriptor.to} via riser`;
  }
  if (descriptor.kind === 'arrives') return `Arrives from ${descriptor.floor} via riser`;
  const direction = descriptor.kind === 'to' ? '' : `${descriptor.kind} `;
  return `Continues ${direction}to ${descriptor.floor} via riser`;
}

/** World-y band used for one floor; identical to the 3D scene's floor scoping. */
export function floorEvidenceBand(model: BuildingModel, floor: BuildingFloor): { minY: number; maxY: number } {
  return {
    minY: floor.elevation + 0.03,
    maxY: floor.elevation + model.bounds.floorSpacing - 0.22,
  };
}

function planarLength(points: readonly Point2[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return total;
}

/**
 * Clips validated world-space route points to the selected floor band and projects only the
 * resulting contiguous pieces. Gaps across floors stay gaps; vertical riser runs collapse to a
 * point and are dropped rather than drawn as a fabricated horizontal line.
 */
export function projectRouteOnFloor(
  model: BuildingModel,
  floor: BuildingFloor,
  transform: FloorTransform,
  points: readonly BuildingPoint[],
): Point2[][] {
  const { minY, maxY } = floorEvidenceBand(model, floor);
  const pieces = clipPolylineToPieces(points, minY, maxY);
  const projected: Point2[][] = [];
  for (const piece of pieces) {
    const line: Point2[] = [];
    for (const point of piece) {
      const next = transform.toPoint(point.x, point.z);
      const previous = line[line.length - 1];
      if (!previous || Math.hypot(next.x - previous.x, next.y - previous.y) > 1e-4) line.push(next);
    }
    if (line.length >= 2 && planarLength(line) > 0.05) projected.push(line);
  }
  return projected;
}

/** Validated route view for a floor; callers must pass a canonical `resolveEvidence` result. */
export function routeViewForFloor(
  model: BuildingModel,
  floor: BuildingFloor,
  resolved: ResolvedEvidence,
): { pieces: Point2[][]; continuation: string | null; onFloor: boolean } {
  const hopIds = resolved.hopDeviceIds ?? [];
  const floors = evidenceFloorOrder(model, hopIds);
  const onFloor = floors.some((candidate) => candidate.id === floor.id);
  const points = resolved.points ?? [];
  const pieces = onFloor ? projectRouteOnFloor(model, floor, createFloorTransform(floor), points) : [];
  return {
    pieces,
    continuation: onFloor ? continuationLabel(model, hopIds, floor) : null,
    onFloor,
  };
}

/** True when `event` is a validated catalog record for `model` (no route before validation). */
export function isTrustedRoute(resolved: ResolvedEvidence): resolved is ResolvedEvidence & {
  event: BuildingEvidenceEvent;
  routeId: string;
  severity: NonNullable<ResolvedEvidence['severity']>;
  hopDeviceIds: readonly string[];
  points: readonly BuildingPoint[];
} {
  return (
    resolved.result.status === 'shown' &&
    Boolean(resolved.event) &&
    typeof resolved.routeId === 'string' &&
    Boolean(resolved.severity) &&
    Array.isArray(resolved.hopDeviceIds) &&
    resolved.hopDeviceIds.length > 0 &&
    Array.isArray(resolved.points) &&
    resolved.points.length >= 2
  );
}
