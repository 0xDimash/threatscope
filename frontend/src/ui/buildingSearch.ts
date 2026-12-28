/**
 * Pure, model-only search for the synthetic building.
 *
 * Everything here works on the already parsed `BuildingModel` from `buildingData.ts`.
 * No DOM, no scene calls, no network. Results only point at a floor, a room, or a device that
 * the model already places in a known room; an unplaced floor-level device is skipped rather
 * than guessed into a room.
 */
import type { BuildingDevice, BuildingModel, BuildingView } from './buildingData';

export type BuildingSearchKind = 'floor' | 'room' | 'device';
export type BuildingSearchFilterKind = 'all' | BuildingSearchKind;

export interface BuildingSearchResult {
  kind: BuildingSearchKind;
  id: string;
  title: string;
  context: string;
  view: BuildingView;
  deviceId?: string;
}

export interface BuildingSearchFilters {
  kind: BuildingSearchFilterKind;
  floorId: string | null;
}

export interface BuildingFloorOption {
  id: string;
  name: string;
}

interface IndexedBuildingEntry {
  result: BuildingSearchResult;
  floorId: string;
  titleNorm: string;
  titleCompact: string;
  titleTokens: readonly string[];
  idNorm: string;
  idCompact: string;
  idTokens: readonly string[];
  kindContextTokens: readonly string[];
  allTokens: readonly string[];
}

export interface BuildingSearchIndex {
  entries: readonly IndexedBuildingEntry[];
  floors: readonly BuildingFloorOption[];
  counts: { readonly floor: number; readonly room: number; readonly device: number };
}

export interface BuildingSearchOptions extends Partial<BuildingSearchFilters> {
  /** Maximum results to return; `total` always counts every match. */
  limit?: number;
}

export interface BuildingSearchOutcome {
  query: string;
  results: BuildingSearchResult[];
  total: number;
  hasCriteria: boolean;
}

export interface BuildingViewSuggestion {
  label: string;
  results: BuildingSearchResult[];
  remaining: number;
}

export const DEFAULT_BUILDING_FILTERS: BuildingSearchFilters = { kind: 'all', floorId: null };

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function splitNormalized(normalized: string): string[] {
  if (!normalized) return [];
  return [...new Set(normalized.split(' '))];
}

export function humanizeKind(kind: string): string {
  const text = kind.replace(/[_-]+/g, ' ').trim();
  if (!text) return 'Device';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function countText(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Ids are kept verbatim so views and device focus match the scene model exactly. */
function idOf(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value : '';
}

function indexed(result: BuildingSearchResult, floorId: string, searchContext: string, kindLabel: string): IndexedBuildingEntry {
  const titleNorm = normalizeText(result.title);
  const idNorm = normalizeText(result.id);
  const kindNorm = normalizeText(kindLabel);
  const contextNorm = normalizeText(searchContext);
  return {
    result,
    floorId,
    titleNorm,
    titleCompact: titleNorm.replace(/ /g, ''),
    titleTokens: splitNormalized(titleNorm),
    idNorm,
    idCompact: idNorm.replace(/ /g, ''),
    idTokens: splitNormalized(idNorm),
    kindContextTokens: splitNormalized(`${kindNorm} ${contextNorm}`),
    allTokens: splitNormalized(`${titleNorm} ${idNorm} ${kindNorm} ${contextNorm}`),
  };
}

interface IndexedRoom {
  id: string;
  name: string;
  rawDevices: readonly unknown[];
}

/**
 * Flattens and deduplicates the model into floors, rooms and devices.
 * Device ids are unique across the whole building (the scene focuses devices by id), so the
 * first valid occurrence wins: nested room devices first, then floor-level devices whose
 * `roomId` names a room on the same floor. A nested device whose explicit `roomId` conflicts
 * with its enclosing room, and any device without a resolvable room, is omitted rather than
 * guessed into a room.
 */
export function buildBuildingSearchIndex(model: BuildingModel): BuildingSearchIndex {
  const rawFloors: unknown[] = model && Array.isArray(model.floors) ? model.floors : [];
  const indexedFloors: IndexedBuildingEntry[] = [];
  const indexedRooms: IndexedBuildingEntry[] = [];
  const indexedDevices: IndexedBuildingEntry[] = [];
  const floors: BuildingFloorOption[] = [];
  const seenFloors = new Set<string>();
  const seenDevices = new Set<string>();

  for (const rawFloor of rawFloors) {
    if (typeof rawFloor !== 'object' || rawFloor === null) continue;
    const floor = rawFloor as { id?: unknown; name?: unknown; rooms?: unknown; devices?: unknown };
    const floorId = idOf(floor.id);
    if (!floorId || seenFloors.has(floorId)) continue;
    seenFloors.add(floorId);
    const floorName = clean(floor.name) || floorId;
    floors.push({ id: floorId, name: floorName });

    const rawRooms: unknown[] = Array.isArray(floor.rooms) ? floor.rooms : [];
    const rooms: IndexedRoom[] = [];
    const roomById = new Map<string, IndexedRoom>();
    for (const rawRoom of rawRooms) {
      if (typeof rawRoom !== 'object' || rawRoom === null) continue;
      const room = rawRoom as { id?: unknown; name?: unknown; devices?: unknown };
      const roomId = idOf(room.id);
      if (!roomId || roomById.has(roomId)) continue;
      const entry: IndexedRoom = {
        id: roomId,
        name: clean(room.name) || roomId,
        rawDevices: Array.isArray(room.devices) ? room.devices : [],
      };
      rooms.push(entry);
      roomById.set(roomId, entry);
    }

    const devicesByRoom = new Map<string, BuildingDevice[]>();
    for (const room of rooms) {
      const devices: BuildingDevice[] = [];
      for (const rawDevice of room.rawDevices) {
        const device = usableDevice(rawDevice);
        if (!device) continue;
        // A nested device whose explicit roomId names a different room is invalid source:
        // skip it without consuming its id, rather than placing it in either room.
        if (device.roomId !== null && device.roomId !== room.id) continue;
        if (seenDevices.has(device.id)) continue;
        seenDevices.add(device.id);
        devices.push(device);
      }
      devicesByRoom.set(room.id, devices);
    }

    // Floor-level devices attach only through an explicit, known room id on this floor.
    const rawFloorDevices: unknown[] = Array.isArray(floor.devices) ? floor.devices : [];
    for (const rawDevice of rawFloorDevices) {
      const device = usableDevice(rawDevice);
      if (!device || seenDevices.has(device.id)) continue;
      const room = device.roomId ? roomById.get(device.roomId) : undefined;
      if (!room) continue;
      seenDevices.add(device.id);
      devicesByRoom.get(room.id)!.push(device);
    }

    let floorDeviceCount = 0;
    for (const room of rooms) floorDeviceCount += devicesByRoom.get(room.id)!.length;

    const floorResult: BuildingSearchResult = {
      kind: 'floor',
      id: floorId,
      title: floorName,
      context: `${countText(rooms.length, 'room', 'rooms')} · ${countText(floorDeviceCount, 'device', 'devices')}`,
      view: { kind: 'floor', floorId },
    };
    indexedFloors.push(indexed(floorResult, floorId, '', 'Floor'));

    for (const room of rooms) {
      const devices = devicesByRoom.get(room.id)!;
      const roomResult: BuildingSearchResult = {
        kind: 'room',
        id: room.id,
        title: room.name,
        context: `${floorName} · ${countText(devices.length, 'device', 'devices')}`,
        view: { kind: 'room', floorId, roomId: room.id },
      };
      indexedRooms.push(indexed(roomResult, floorId, floorName, 'Room'));
      for (const device of devices) {
        const deviceResult: BuildingSearchResult = {
          kind: 'device',
          id: device.id,
          title: device.name,
          context: `${floorName} · ${room.name}`,
          view: { kind: 'room', floorId, roomId: room.id },
          deviceId: device.id,
        };
        indexedDevices.push(indexed(deviceResult, floorId, `${floorName} ${room.name}`, `Device ${humanizeKind(device.kind)}`));
      }
    }
  }

  return {
    entries: [...indexedFloors, ...indexedRooms, ...indexedDevices],
    floors,
    counts: { floor: indexedFloors.length, room: indexedRooms.length, device: indexedDevices.length },
  };
}

function usableDevice(raw: unknown): BuildingDevice | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const device = raw as { id?: unknown; name?: unknown; kind?: unknown; roomId?: unknown };
  const id = idOf(device.id);
  if (!id) return null;
  return {
    id,
    name: clean(device.name) || id,
    kind: clean(device.kind) || 'device',
    roomId: idOf(device.roomId) || null,
  };
}

function scoreEntry(entry: IndexedBuildingEntry, qNorm: string, qCompact: string, qTokens: readonly string[], singleToken: boolean): number | null {
  if (entry.titleNorm === qNorm || (singleToken && entry.titleCompact === qCompact)) return 0;
  if (entry.idNorm === qNorm || (singleToken && entry.idCompact === qCompact)) return 1;
  if (entry.titleNorm.startsWith(qNorm) || (singleToken && qCompact && entry.titleCompact.startsWith(qCompact))) return 2;
  if (tokensMatch(qTokens, entry.titleTokens, 'exact')) return 3;
  if (entry.idNorm.startsWith(qNorm) || (singleToken && qCompact && entry.idCompact.startsWith(qCompact))) return 4;
  if (tokensMatch(qTokens, entry.idTokens, 'exact')) return 5;
  if (tokensMatch(qTokens, entry.titleTokens, 'prefix')) return 6;
  if (tokensMatch(qTokens, entry.idTokens, 'prefix')) return 7;
  if (entry.titleNorm.includes(qNorm) || (singleToken && qCompact && entry.titleCompact.includes(qCompact))) return 8;
  if (entry.idNorm.includes(qNorm) || (singleToken && qCompact && entry.idCompact.includes(qCompact))) return 9;
  if (tokensMatch(qTokens, entry.kindContextTokens, 'prefix')) return 10;
  if (tokensMatch(qTokens, entry.allTokens, 'prefix')) return 11;
  if (tokensMatch(qTokens, entry.allTokens, 'substring')) return 12;
  return null;
}

type TokenMode = 'exact' | 'prefix' | 'substring';

function tokensMatch(qTokens: readonly string[], tokens: readonly string[], mode: TokenMode): boolean {
  if (qTokens.length === 0) return false;
  return qTokens.every((queryToken) => tokens.some((token) => {
    if (mode === 'exact') return token === queryToken;
    if (mode === 'prefix') return token.startsWith(queryToken);
    return token.includes(queryToken);
  }));
}

function validKind(value: unknown): BuildingSearchFilterKind {
  return value === 'floor' || value === 'room' || value === 'device' ? value : 'all';
}

export function searchBuilding(
  index: BuildingSearchIndex,
  query: string,
  options: BuildingSearchOptions = {},
): BuildingSearchOutcome {
  const rawQuery = typeof query === 'string' ? query.trim() : '';
  const kind = validKind(options.kind);
  const floorId = typeof options.floorId === 'string' && options.floorId ? options.floorId : null;
  const hasQuery = rawQuery.length > 0;
  const hasCriteria = hasQuery || kind !== 'all' || floorId !== null;
  if (!hasCriteria) return { query: '', results: [], total: 0, hasCriteria: false };

  const limit = typeof options.limit === 'number' && Number.isFinite(options.limit) ? Math.max(0, Math.trunc(options.limit)) : null;
  const matchesFilter = (entry: IndexedBuildingEntry): boolean =>
    (kind === 'all' || entry.result.kind === kind) && (floorId === null || entry.floorId === floorId);

  if (!hasQuery) {
    const filtered = index.entries.filter(matchesFilter).map((entry) => entry.result);
    const results = limit === null ? filtered : filtered.slice(0, limit);
    return { query: '', results, total: filtered.length, hasCriteria: true };
  }

  const qNorm = normalizeText(rawQuery);
  const qTokens = splitNormalized(qNorm);
  if (qTokens.length === 0) return { query: rawQuery, results: [], total: 0, hasCriteria: true };
  const qCompact = qNorm.replace(/ /g, '');
  const singleToken = qTokens.length === 1;

  const scored: Array<{ entry: IndexedBuildingEntry; score: number; order: number }> = [];
  index.entries.forEach((entry, order) => {
    if (!matchesFilter(entry)) return;
    const score = scoreEntry(entry, qNorm, qCompact, qTokens, singleToken);
    if (score !== null) scored.push({ entry, score, order });
  });
  scored.sort((a, b) => a.score - b.score || a.order - b.order);
  const results = (limit === null ? scored : scored.slice(0, limit)).map((item) => item.entry.result);
  return { query: rawQuery, results, total: scored.length, hasCriteria: true };
}

/** Quick picks scoped to the view already on screen; never the full 94-entry tree. */
export function suggestionsForView(
  index: BuildingSearchIndex,
  view: BuildingView | null | undefined,
  limit = 4,
): BuildingViewSuggestion | null {
  if (!view || view.kind === 'building') return null;
  const max = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : 0;
  const pool = index.entries
    .filter((entry) => {
      const result = entry.result;
      if (result.view.kind !== 'room') return false;
      if (result.view.floorId !== view.floorId) return false;
      if (view.kind === 'room') {
        return result.kind === 'device' && result.view.roomId === view.roomId;
      }
      return result.kind === 'room';
    })
    .map((entry) => entry.result);
  const results = pool.slice(0, max);
  if (results.length === 0) return null;
  return {
    label: view.kind === 'room' ? 'Devices in this room' : 'Rooms on this floor',
    results,
    remaining: pool.length - results.length,
  };
}

/** Moves a list selection by `delta`, clamping at both ends. */
export function stepResultIndex(current: number, delta: number, count: number): number {
  if (!Number.isFinite(count) || count <= 0) return -1;
  const size = Math.trunc(count);
  const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  if (!Number.isFinite(current) || current < 0) return step >= 0 ? 0 : size - 1;
  return Math.min(size - 1, Math.max(0, Math.trunc(current) + step));
}
