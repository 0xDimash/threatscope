/**
 * Pure data boundaries for the shell-owned synthetic building page.
 *
 * The building scene module (`src/scene/building.ts`) is built in parallel and can change shape
 * before it lands. Everything read from it goes through these guards so a missing field degrades
 * to a neutral label instead of throwing or printing "[object Object]". No real telemetry is
 * mapped into the office; the only events shown here are the module's own demo fixtures.
 */
export type LooseRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is LooseRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmpty(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text ? text : null;
}

function firstString(record: LooseRecord, keys: readonly string[]): string | null {
  for (const key of keys) {
    const text = nonEmpty(record[key]);
    if (text) return text;
  }
  return null;
}

// ---------- building view + model ----------

export type BuildingView =
  | { kind: 'building' }
  | { kind: 'floor'; floorId: string }
  | { kind: 'room'; floorId: string; roomId: string };

export interface BuildingDevice {
  id: string;
  name: string;
  kind: string;
  roomId: string | null;
}

export interface BuildingRoom {
  id: string;
  name: string;
  devices: BuildingDevice[];
}

export interface BuildingFloor {
  id: string;
  name: string;
  rooms: BuildingRoom[];
  devices: BuildingDevice[];
}

export interface BuildingModel {
  floors: BuildingFloor[];
}

function parseDevices(raw: unknown): BuildingDevice[] {
  if (!Array.isArray(raw)) return [];
  const devices: BuildingDevice[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = firstString(item, ['id', 'deviceId', 'device_id']);
    if (!id) continue;
    devices.push({
      id,
      name: firstString(item, ['name', 'label', 'title']) ?? id,
      kind: firstString(item, ['kind', 'type', 'category']) ?? 'device',
      roomId: firstString(item, ['roomId', 'room_id']),
    });
  }
  return devices;
}

function parseRooms(raw: unknown): BuildingRoom[] {
  if (!Array.isArray(raw)) return [];
  const rooms: BuildingRoom[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = firstString(item, ['id', 'roomId', 'room_id']);
    if (!id) continue;
    rooms.push({
      id,
      name: firstString(item, ['name', 'label', 'title']) ?? id,
      devices: parseDevices(item.devices),
    });
  }
  return rooms;
}

/** Tolerant model normalisation: invalid entries are dropped, never guessed. */
export function parseBuildingModel(raw: unknown): BuildingModel {
  if (!isRecord(raw) || !Array.isArray(raw.floors)) return { floors: [] };
  const floors: BuildingFloor[] = [];
  for (const item of raw.floors) {
    if (!isRecord(item)) continue;
    const id = firstString(item, ['id', 'floorId', 'floor_id']);
    if (!id) continue;
    const rooms = parseRooms(item.rooms);
    const floorDevices = parseDevices(item.devices);
    // A worker may put devices on the floor with a roomId instead of nesting them in the room.
    for (const device of floorDevices) {
      if (!device.roomId) continue;
      const room = rooms.find((candidate) => candidate.id === device.roomId);
      if (room && !room.devices.some((existing) => existing.id === device.id)) room.devices.push(device);
    }
    floors.push({
      id,
      name: firstString(item, ['name', 'label', 'title']) ?? id,
      rooms,
      devices: floorDevices,
    });
  }
  return { floors };
}

export function floorDeviceCount(floor: BuildingFloor): number {
  const ids = new Set<string>();
  for (const device of floor.devices) ids.add(device.id);
  for (const room of floor.rooms) for (const device of room.devices) ids.add(device.id);
  return ids.size;
}

export function parseBuildingView(raw: unknown): BuildingView | null {
  if (!isRecord(raw)) return null;
  const kind = nonEmpty(raw.kind);
  if (kind === 'building') return { kind: 'building' };
  const floorId = firstString(raw, ['floorId', 'floor_id']);
  const roomId = firstString(raw, ['roomId', 'room_id']);
  if (kind === 'floor' && floorId) return { kind: 'floor', floorId };
  if (kind === 'room' && floorId && roomId) return { kind: 'room', floorId, roomId };
  return null;
}

export function viewKey(view: BuildingView): string {
  if (view.kind === 'building') return 'building';
  if (view.kind === 'floor') return `floor:${view.floorId}`;
  return `room:${view.floorId}/${view.roomId}`;
}

export function viewLabel(view: BuildingView, model: BuildingModel): string {
  if (view.kind === 'building') return 'Whole building';
  const floor = model.floors.find((item) => item.id === view.floorId);
  if (view.kind === 'floor') return floor?.name ?? view.floorId;
  const room = floor?.rooms.find((item) => item.id === view.roomId);
  return `${floor?.name ?? view.floorId} · ${room?.name ?? view.roomId}`;
}

export function findFloor(model: BuildingModel, id: string): BuildingFloor | undefined {
  return model.floors.find((floor) => floor.id === id);
}

/** Resolve a route floor level (L0-L39) to an existing model floor view, never guessing. */
export function floorViewForLevel(model: BuildingModel | null | undefined, level: string): BuildingView | null {
  if (!model || typeof level !== 'string' || !/^L(?:0|[1-9]|[1-3][0-9])$/.test(level)) return null;
  const floor = model.floors.find((candidate) => candidate.name === level || candidate.name.startsWith(`${level} · `));
  return floor ? { kind: 'floor', floorId: floor.id } : null;
}

export function findRoom(model: BuildingModel, floorId: string, roomId: string): BuildingRoom | undefined {
  return findFloor(model, floorId)?.rooms.find((room) => room.id === roomId);
}

export function findDevice(model: BuildingModel, id: string): { device: BuildingDevice; floor: BuildingFloor; room: BuildingRoom | null } | null {
  for (const floor of model.floors) {
    for (const device of floor.devices) {
      if (device.id !== id) continue;
      const room = device.roomId ? floor.rooms.find((item) => item.id === device.roomId) ?? null : null;
      return { device, floor, room };
    }
    for (const room of floor.rooms) {
      for (const device of room.devices) {
        if (device.id === id) return { device, floor, room };
      }
    }
  }
  return null;
}

// ---------- pick target ----------

export interface BuildingPick {
  kind: 'floor' | 'room' | 'device';
  floorId: string | null;
  roomId: string | null;
  deviceId: string | null;
}

export function parsePick(raw: unknown): BuildingPick | null {
  if (!isRecord(raw)) return null;
  const kind = nonEmpty(raw.kind);
  if (kind !== 'floor' && kind !== 'room' && kind !== 'device') return null;
  const floorId = firstString(raw, ['floorId', 'floor_id']);
  const roomId = firstString(raw, ['roomId', 'room_id']);
  const deviceId = firstString(raw, ['deviceId', 'device_id', 'id']);
  if (kind === 'floor' && !floorId) return null;
  if (kind === 'room' && (!floorId || !roomId)) return null;
  if (kind === 'device' && !deviceId) return null;
  return { kind, floorId, roomId, deviceId };
}

export interface PickDescription {
  kindLabel: string;
  title: string;
  context: string;
  /** View the page can jump to for this target, or null when it cannot be resolved. */
  view: BuildingView | null;
}

export function describePick(pick: BuildingPick, model: BuildingModel): PickDescription {
  if (pick.kind === 'device' && pick.deviceId) {
    const found = findDevice(model, pick.deviceId);
    if (found) {
      return {
        kindLabel: found.device.kind,
        title: found.device.name,
        context: `${found.floor.name}${found.room ? ` · ${found.room.name}` : ''}`,
        view: { kind: 'room', floorId: found.floor.id, roomId: found.room?.id ?? '' },
      };
    }
    return { kindLabel: 'Device', title: pick.deviceId, context: 'Not listed in the building model', view: null };
  }
  if (pick.kind === 'room' && pick.floorId && pick.roomId) {
    const floor = findFloor(model, pick.floorId);
    const room = findRoom(model, pick.floorId, pick.roomId);
    return {
      kindLabel: 'Room',
      title: room?.name ?? pick.roomId,
      context: floor?.name ?? pick.floorId,
      view: { kind: 'room', floorId: pick.floorId, roomId: pick.roomId },
    };
  }
  if (pick.kind === 'floor' && pick.floorId) {
    const floor = findFloor(model, pick.floorId);
    const rooms = floor?.rooms.length ?? 0;
    return {
      kindLabel: 'Floor',
      title: floor?.name ?? pick.floorId,
      context: rooms ? `${rooms} ${rooms === 1 ? 'room' : 'rooms'}` : 'Floor',
      view: { kind: 'floor', floorId: pick.floorId },
    };
  }
  return { kindLabel: 'Target', title: pick.deviceId ?? pick.roomId ?? pick.floorId ?? 'Unknown', context: '', view: null };
}

// ---------- synthetic evidence ----------

function endpointText(value: unknown): string | null {
  if (typeof value === 'string') return nonEmpty(value);
  if (!isRecord(value)) return null;
  return firstString(value, ['name', 'label', 'host', 'ip', 'id']);
}

function timeText(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
  }
  const text = nonEmpty(value);
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) return `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
  }
  return text;
}

function humanKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
}

const PRIMARY_KEYS = ['label', 'title', 'name', 'type', 'kind', 'eventType', 'event_type', 'summary', 'description'];
const SKIP_META = new Set([
  'label', 'title', 'name', 'summary', 'description', 'type', 'kind', 'eventType', 'event_type',
  'ts', 'timestamp', 'time', 'at', 'severity', 'level', 'src', 'source', 'dst', 'target',
  'id', 'eventId', 'event_id',
]);

export interface EvidenceDescription {
  label: string;
  eventId: string | null;
  time: string | null;
  severity: string | null;
  source: string | null;
  target: string | null;
  meta: Array<{ label: string; value: string }>;
}

function scalarText(value: unknown): string | null {
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return null;
    return text.length > 120 ? `${text.slice(0, 117)}…` : text;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return null;
}

/** Human-readable view of one synthetic fixture event; the original object is what is passed back. */
export function describeEvidence(raw: unknown, index = 0): EvidenceDescription {
  if (!isRecord(raw)) {
    return {
      label: typeof raw === 'string' && raw.trim() ? raw.trim() : `Synthetic event ${index + 1}`,
      eventId: null,
      time: null,
      severity: null,
      source: null,
      target: null,
      meta: [],
    };
  }
  const label = firstString(raw, PRIMARY_KEYS) ?? `Synthetic event ${index + 1}`;
  const time = timeText(raw.ts ?? raw.timestamp ?? raw.time ?? raw.at);
  const severity = firstString(raw, ['severity', 'level']);
  const source = endpointText(raw.src ?? raw.source);
  const target = endpointText(raw.dst ?? raw.target);
  const meta: Array<{ label: string; value: string }> = [];
  for (const [key, value] of Object.entries(raw)) {
    if (SKIP_META.has(key)) continue;
    if (meta.length >= 6) break;
    const text = scalarText(value);
    if (text) meta.push({ label: humanKey(key), value: text });
  }
  return {
    label,
    eventId: firstString(raw, ['id', 'eventId', 'event_id']),
    time,
    severity,
    source,
    target,
    meta,
  };
}

export function demoEventsFrom(raw: unknown): unknown[] {
  return Array.isArray(raw) ? raw.filter((item) => isRecord(item) || typeof item === 'string') : [];
}

/** Interpret the generic result of `showEvidence` without assuming one worker shape. */
export function describeEvidenceResult(raw: unknown): { ok: boolean; message: string | null } {
  if (raw === undefined || raw === null) return { ok: true, message: null };
  if (typeof raw === 'boolean') return { ok: raw, message: null };
  if (!isRecord(raw)) return { ok: true, message: null };
  const flags = ['ok', 'success', 'shown', 'found', 'visible', 'matched'];
  let ok = true;
  for (const key of flags) {
    if (raw[key] === false) ok = false;
  }
  const message = firstString(raw, ['message', 'reason', 'error', 'note', 'status']);
  return { ok, message };
}

// ---------- fallback copy ----------

export type BuildingFallbackKind = 'missing' | 'load-error' | 'invalid' | 'render-error' | 'schematic-error';

export interface BuildingFallbackCopy {
  eyebrow: string;
  title: string;
  body: string;
  note: string;
  source: string;
}

/**
 * "Module not available in this build" is reserved for a genuinely absent module (missing).
 * A module that throws while creating or starting the scene is a 3D rendering failure instead.
 */
export function buildingFallbackCopy(kind: BuildingFallbackKind): BuildingFallbackCopy {
  switch (kind) {
    case 'missing':
      return {
        eyebrow: 'Building · Synthetic demonstration',
        title: 'Office building module not available in this build',
        body: 'The shell route #/building is ready, but frontend/src/scene/building.ts is not part of this build yet. No telemetry or room data is loaded here.',
        note: 'When the building scene module is merged, the interactive synthetic office, floor/room controls and demo evidence appear on this page.',
        source: 'Shell-owned fallback · synthetic office not loaded',
      };
    case 'load-error':
      return {
        eyebrow: 'Building · Synthetic demonstration',
        title: 'Office building could not be loaded',
        body: 'The building scene module failed to load, so the synthetic office is not shown. No telemetry or room data is loaded here.',
        note: 'Check the connection and reload; the rest of the workspace still works.',
        source: 'Shell-owned fallback · module failed to load',
      };
    case 'invalid':
      return {
        eyebrow: 'Building · Synthetic demonstration',
        title: 'Office building module has an unexpected interface',
        body: 'The building scene module is present but did not expose the expected scene interface, so the synthetic office is not shown.',
        note: 'No telemetry or room data is loaded here.',
        source: 'Shell-owned fallback · incompatible module',
      };
    case 'render-error':
      return {
        eyebrow: 'Building · 3D rendering',
        title: '3D rendering could not start',
        body: 'The synthetic office scene could not start in this browser, usually because WebGL is disabled or unsupported. The workspace, log import and AI tools still work.',
        note: 'Enable WebGL or hardware acceleration in this browser, then reload to try the office again.',
        source: 'Shell-owned fallback · 3D scene could not start',
      };
    default:
      return {
        eyebrow: 'Building · 2D schematic',
        title: 'Floor plan could not be shown',
        body: 'The 2D schematic view could not start in this browser. The workspace, log import and AI tools still work.',
        note: 'Reload to try the synthetic office again, or go back to the workspace.',
        source: 'Shell-owned fallback · 2D schematic could not start',
      };
  }
}
