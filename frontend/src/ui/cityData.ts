/**
 * Authored model for the optional City simulation view.
 *
 * Northspar is a fictional campus. Every building, floor and event below is invented for this
 * view; Aster Tower's 40 relative floors are generated from its authored floor-use groups. Nothing
 * is read from the API, the room scene, the inventory, the real Office model or browser storage. Events
 * describe logical relationships in that synthetic record, never observed traffic, real places,
 * network topology, ingress details or operational techniques.
 */
import {
  sanitizeCityCamera,
  type CityCameraState,
} from './cityCamera';

export type CityCategoryId = 'probe' | 'access' | 'transfer' | 'disruption' | 'policy';
export type CityBuildingId = 'archive' | 'signal' | 'relay' | 'grid' | 'clinic' | 'transit' | 'permit' | 'aster';
export type CityTimeWindowId = 'all' | 'evening' | 'late' | 'dawn';
export type CitySceneStyle = 'tower' | 'dishes' | 'vault' | 'stacks' | 'cross' | 'barrel' | 'stepped' | 'highrise';
export type CityShape = 'circle' | 'diamond' | 'square' | 'triangle' | 'ring';

export interface CityCategory {
  id: CityCategoryId;
  label: string;
  color: string;
  shape: CityShape;
  /** SVG stroke-dasharray; empty means solid. */
  dash: string;
}

export interface CityTimeWindow {
  id: CityTimeWindowId;
  label: string;
  from: number;
  to: number | null;
  ariaLabel: string;
}

export interface CityFloor {
  level: string;
  name: string;
}

/** Authored floor-use stack for Aster Tower. Covers all 40 floors with no gaps or overlaps. */
export interface CityFloorGroup {
  id: string;
  from: number;
  to: number;
  use: string;
}

export interface CityBuilding {
  id: CityBuildingId;
  index: number;
  name: string;
  shortName: string;
  kind: string;
  summary: string;
  style: CitySceneStyle;
  gx: number;
  gy: number;
  width: number;
  depth: number;
  anchorZ: number;
  label: { x: number; y: number };
  /** Optional short suffix for the map label, e.g. the tower's floor count. */
  labelDetail?: string;
  /** Bottom to top. */
  floors: readonly CityFloor[];
}

export interface CityEvent {
  id: string;
  /** Minutes after 20:00 in the authored evening window. */
  minute: number;
  category: CityCategoryId;
  sourceId: CityBuildingId;
  sourceFloor: string;
  targetId: CityBuildingId;
  targetFloor: string;
  note: string;
}

/** First clock value of the synthetic window (20:00). */
export const CITY_START_OF_DAY = 20 * 60;
/** Length of the synthetic window: 20:00 to 05:30 next day. */
export const CITY_WINDOW_MINUTES = 570;
export const CITY_WINDOW_LABEL = '20:00–05:30';
/** Ordinary building route: the whole synthetic office, unchanged. */
export const CITY_BUILDING_LINK = '#/building';
/** Narrow Aster floor route prefix; levels are allowlisted through `cityAsterFloorLink`. */
export const CITY_ASTER_FLOOR_ROUTE_PREFIX = '#/building/aster/';

/** Build the exact Aster floor hash for an existing City floor, else fall back to #/building. */
export function cityAsterFloorLink(level: string): string {
  return ASTER_FLOORS.some((floor) => floor.level === level)
    ? `${CITY_ASTER_FLOOR_ROUTE_PREFIX}${level}`
    : CITY_BUILDING_LINK;
}

/** Scene coordinates in the 1000 × 580 desktop viewBox. */
export const CITY_VIEWBOX = { x: 0, y: 0, width: 1000, height: 580 } as const;
/** Tighter crop for narrow screens so the campus stays legible at 320 px. */
export const CITY_COMPACT_VIEWBOX = { x: 205, y: 30, width: 680, height: 500 } as const;
export const CITY_ISO = { originX: 500, originY: 320, x: 27, y: 13.5, z: 28 } as const;

export interface CityPoint {
  x: number;
  y: number;
}

/** Project a campus grid point (gx, gy, z) into the scene's isometric viewBox. */
export function cityIso(gx: number, gy: number, z = 0): CityPoint {
  return {
    x: CITY_ISO.originX + (gx - gy) * CITY_ISO.x,
    y: CITY_ISO.originY + (gx + gy) * CITY_ISO.y - z * CITY_ISO.z,
  };
}

export const CITY_CATEGORIES: readonly CityCategory[] = [
  { id: 'probe', label: 'Probe', color: '#9db4c9', shape: 'circle', dash: '1 5' },
  { id: 'access', label: 'Access', color: '#e9b45c', shape: 'diamond', dash: '5 4' },
  { id: 'transfer', label: 'Transfer', color: '#7cd9bd', shape: 'square', dash: '' },
  { id: 'disruption', label: 'Disruption', color: '#ff8f7d', shape: 'triangle', dash: '12 5' },
  { id: 'policy', label: 'Policy', color: '#c7b6ef', shape: 'ring', dash: '9 4 2 4' },
];

export const CITY_CATEGORIES_BY_ID: Readonly<Record<CityCategoryId, CityCategory>> = {
  probe: CITY_CATEGORIES[0],
  access: CITY_CATEGORIES[1],
  transfer: CITY_CATEGORIES[2],
  disruption: CITY_CATEGORIES[3],
  policy: CITY_CATEGORIES[4],
};

export const CITY_WINDOWS: readonly CityTimeWindow[] = [
  { id: 'all', label: 'Full night', from: 0, to: null, ariaLabel: 'Full night, 20:00 to 05:30' },
  { id: 'evening', label: '20:00–23:00', from: 0, to: 180, ariaLabel: 'Time window 20:00 to 23:00' },
  { id: 'late', label: '23:00–02:00', from: 180, to: 360, ariaLabel: 'Time window 23:00 to 02:00' },
  { id: 'dawn', label: '02:00–05:30', from: 360, to: null, ariaLabel: 'Time window 02:00 to 05:30' },
];

/*
 * Aster floor alignment (static, no runtime import):
 * threatscope-midnight-tower40-20261229/frontend/src/scene/towerModel.ts
 * - L0 uses the Reception & Meeting floor; L1-L9 use the authored special floors;
 * - L10-L38 rotate UPPER_FLOOR_PROGRAMS[(level - 10) % 8];
 * - L39 is Sky Commons & Leadership (TOWER_FLOOR_COUNT - 1).
 * cityWorkspace.test.ts pins these 40 names against that exact model fixture.
 */
const ASTER_FOUNDATION_USES: readonly string[] = [
  'Reception & Meeting',
  'Design & Project',
  'Operations & Support',
  'Engineering & Research',
  'Client Projects & Planning',
  'Research & Records',
  'Operations & Engineering',
  'Design & Finance',
  'Operations & Research',
  'Equipment & Common',
];

const ASTER_UPPER_PROGRAM_USES: readonly string[] = [
  'Design & Studio',
  'Engineering & Research',
  'Operations & Planning',
  'Finance & Records',
  'Client Projects',
  'People & Workplace',
  'Research & Data',
  'Product & Delivery',
];

const ASTER_TOP_USE = 'Sky Commons & Leadership';

export function asterFloorLevel(floorNumber: number): string {
  return `L${floorNumber}`;
}

const ASTER_FLOORS: readonly CityFloor[] = [
  ...ASTER_FOUNDATION_USES.map((use, level) => ({ level: asterFloorLevel(level), name: use })),
  ...Array.from({ length: 29 }, (_, offset) => {
    const level = 10 + offset;
    return {
      level: asterFloorLevel(level),
      name: ASTER_UPPER_PROGRAM_USES[offset % ASTER_UPPER_PROGRAM_USES.length],
    };
  }),
  { level: asterFloorLevel(39), name: ASTER_TOP_USE },
];

const ASTER_BANDS = [
  { id: 'ground', from: 0, to: 9 },
  { id: 'cycle-1', from: 10, to: 17 },
  { id: 'cycle-2', from: 18, to: 25 },
  { id: 'cycle-3', from: 26, to: 33 },
  { id: 'cycle-4', from: 34, to: 38 },
  { id: 'top', from: 39, to: 39 },
] as const;

export const ASTER_FLOOR_GROUPS: readonly CityFloorGroup[] = ASTER_BANDS.map((band) => {
  const first = ASTER_FLOORS[band.from];
  const last = ASTER_FLOORS[band.to];
  return {
    ...band,
    use: first.name === last.name ? first.name : `${first.name} → ${last.name}`,
  };
});

export function asterFloorRange(group: CityFloorGroup): string {
  const from = asterFloorLevel(group.from);
  return group.from === group.to ? from : `${from}–${asterFloorLevel(group.to)}`;
}

export const CITY_BUILDINGS: readonly CityBuilding[] = [
  {
    id: 'archive',
    index: 1,
    name: 'Archive Tower',
    shortName: 'Archive',
    kind: 'Civic archive',
    summary: 'Fictional records stack and reading rooms.',
    style: 'tower',
    gx: -2.3,
    gy: -6.0,
    width: 2.6,
    depth: 2.6,
    anchorZ: 4.35,
    label: { x: 655, y: 78 },
    floors: [
      { level: 'L01', name: 'Intake desk' },
      { level: 'L02', name: 'Records store' },
      { level: 'L03', name: 'Records store' },
      { level: 'L04', name: 'Index room' },
      { level: 'L05', name: 'Reading room' },
    ],
  },
  {
    id: 'signal',
    index: 2,
    name: 'Signal House',
    shortName: 'Signal',
    kind: 'Communications',
    summary: 'Fictional dispatch and relay rooms.',
    style: 'dishes',
    gx: 6.9,
    gy: -4.0,
    width: 2.4,
    depth: 2.6,
    anchorZ: 3.05,
    label: { x: 800, y: 228 },
    floors: [
      { level: 'L01', name: 'Equipment bay' },
      { level: 'L02', name: 'Relay room' },
      { level: 'L03', name: 'Dispatch desk' },
    ],
  },
  {
    id: 'relay',
    index: 3,
    name: 'Relay Vault',
    shortName: 'Relay',
    kind: 'Offline storage',
    summary: 'Fictional vault and loading bay.',
    style: 'vault',
    gx: -6.4,
    gy: -4.8,
    width: 2.8,
    depth: 2.4,
    anchorZ: 1.95,
    label: { x: 422, y: 104 },
    floors: [
      { level: 'L01', name: 'Loading bay' },
      { level: 'L02', name: 'Vault' },
    ],
  },
  {
    id: 'grid',
    index: 4,
    name: 'Grid Hall',
    shortName: 'Grid',
    kind: 'Utilities',
    summary: 'Fictional plant, switch room and control gallery.',
    style: 'stacks',
    gx: -6.2,
    gy: 1.4,
    width: 3.6,
    depth: 2.4,
    anchorZ: 2.0,
    label: { x: 268, y: 172 },
    floors: [
      { level: 'L01', name: 'Plant hall' },
      { level: 'L02', name: 'Switch room' },
      { level: 'L03', name: 'Control gallery' },
    ],
  },
  {
    id: 'clinic',
    index: 5,
    name: 'Clinic Block',
    shortName: 'Clinic',
    kind: 'Health services',
    summary: 'Fictional clinic, pharmacy and wards.',
    style: 'cross',
    gx: -1.2,
    gy: 3.4,
    width: 3.2,
    depth: 2.6,
    anchorZ: 2.95,
    label: { x: 350, y: 268 },
    floors: [
      { level: 'L01', name: 'Pharmacy' },
      { level: 'L02', name: 'Clinic' },
      { level: 'L03', name: 'Ward' },
      { level: 'L04', name: 'Ward' },
    ],
  },
  {
    id: 'transit',
    index: 6,
    name: 'Transit Shed',
    shortName: 'Transit',
    kind: 'Fleet depot',
    summary: 'Fictional vehicle hall and dispatch mezzanine.',
    style: 'barrel',
    gx: 3.8,
    gy: 1.0,
    width: 4.4,
    depth: 2.2,
    anchorZ: 1.82,
    label: { x: 612, y: 338 },
    floors: [
      { level: 'L01', name: 'Vehicle hall' },
      { level: 'L02', name: 'Dispatch mezzanine' },
    ],
  },
  {
    id: 'permit',
    index: 7,
    name: 'Permit Annex',
    shortName: 'Permit',
    kind: 'Public counter',
    summary: 'Fictional public hall, counters and hearing room.',
    style: 'stepped',
    gx: 7.4,
    gy: 5.0,
    width: 3.0,
    depth: 2.6,
    anchorZ: 2.7,
    label: { x: 606, y: 442 },
    floors: [
      { level: 'L01', name: 'Public hall' },
      { level: 'L02', name: 'Counters' },
      { level: 'L03', name: 'Hearing room' },
    ],
  },
  {
    id: 'aster',
    index: 8,
    name: 'Aster Tower',
    shortName: 'Aster',
    kind: 'Office tower',
    summary: 'Fictional 40-floor office tower; labels follow the authored model, height compressed on the map.',
    style: 'highrise',
    gx: 8.2,
    gy: 0.8,
    width: 1.9,
    depth: 1.9,
    anchorZ: 8.97,
    label: { x: 700, y: 170 },
    labelDetail: '40F',
    floors: ASTER_FLOORS,
  },
];

export const CITY_BUILDINGS_BY_ID: Readonly<Record<CityBuildingId, CityBuilding>> = {
  archive: CITY_BUILDINGS[0],
  signal: CITY_BUILDINGS[1],
  relay: CITY_BUILDINGS[2],
  grid: CITY_BUILDINGS[3],
  clinic: CITY_BUILDINGS[4],
  transit: CITY_BUILDINGS[5],
  permit: CITY_BUILDINGS[6],
  aster: CITY_BUILDINGS[7],
};

export const CITY_EVENTS: readonly CityEvent[] = [
  { id: 'SIM-001', minute: 12, category: 'probe', sourceId: 'relay', sourceFloor: 'L02', targetId: 'archive', targetFloor: 'L04', note: 'Authored directory poll from the fictional vault to the archive index.' },
  { id: 'SIM-002', minute: 38, category: 'access', sourceId: 'permit', sourceFloor: 'L02', targetId: 'clinic', targetFloor: 'L02', note: 'Synthetic sign-in record between two fictional public counters.' },
  { id: 'SIM-003', minute: 55, category: 'transfer', sourceId: 'archive', sourceFloor: 'L04', targetId: 'relay', targetFloor: 'L02', note: 'Authored catalogue batch sent from the archive index to the vault.' },
  { id: 'SIM-004', minute: 65, category: 'probe', sourceId: 'grid', sourceFloor: 'L03', targetId: 'signal', targetFloor: 'L02', note: 'Synthetic status poll between utilities and dispatch.' },
  { id: 'SIM-005', minute: 82, category: 'disruption', sourceId: 'grid', sourceFloor: 'L02', targetId: 'clinic', targetFloor: 'L03', note: 'Fictional cooling-check gap logged from the switch room to the ward.' },
  { id: 'SIM-006', minute: 108, category: 'access', sourceId: 'transit', sourceFloor: 'L02', targetId: 'grid', targetFloor: 'L01', note: 'Synthetic depot sign-in recorded at the plant hall.' },
  { id: 'SIM-007', minute: 130, category: 'transfer', sourceId: 'clinic', sourceFloor: 'L03', targetId: 'archive', targetFloor: 'L03', note: 'Authored ward supply list copied to the records store.' },
  { id: 'SIM-008', minute: 154, category: 'disruption', sourceId: 'transit', sourceFloor: 'L01', targetId: 'permit', targetFloor: 'L02', note: 'Fictional counter outage noted from the vehicle hall.' },
  { id: 'SIM-009', minute: 172, category: 'policy', sourceId: 'archive', sourceFloor: 'L04', targetId: 'permit', targetFloor: 'L03', note: 'Authored retention flag attached to a hearing-room copy.' },
  { id: 'SIM-010', minute: 200, category: 'probe', sourceId: 'signal', sourceFloor: 'L02', targetId: 'relay', targetFloor: 'L02', note: 'Synthetic directory poll from dispatch to the vault.' },
  { id: 'SIM-011', minute: 228, category: 'access', sourceId: 'clinic', sourceFloor: 'L01', targetId: 'archive', targetFloor: 'L02', note: 'Fictional pharmacy sign-in recorded at the records store.' },
  { id: 'SIM-012', minute: 255, category: 'transfer', sourceId: 'signal', sourceFloor: 'L03', targetId: 'transit', targetFloor: 'L02', note: 'Authored dispatch manifest sent to the mezzanine.' },
  { id: 'SIM-013', minute: 292, category: 'disruption', sourceId: 'grid', sourceFloor: 'L03', targetId: 'relay', targetFloor: 'L02', note: 'Fictional power-check gap recorded by the vault.' },
  { id: 'SIM-014', minute: 318, category: 'policy', sourceId: 'relay', sourceFloor: 'L02', targetId: 'archive', targetFloor: 'L03', note: 'Authored backup-copy flag from the vault to records.' },
  { id: 'SIM-015', minute: 342, category: 'policy', sourceId: 'relay', sourceFloor: 'L02', targetId: 'permit', targetFloor: 'L01', note: 'Fictional retention hold placed between the vault and public hall.' },
  { id: 'SIM-016', minute: 358, category: 'policy', sourceId: 'clinic', sourceFloor: 'L02', targetId: 'transit', targetFloor: 'L02', note: 'Fictional courier-list flag from the clinic to dispatch.' },
  { id: 'SIM-017', minute: 430, category: 'probe', sourceId: 'archive', sourceFloor: 'L02', targetId: 'grid', targetFloor: 'L02', note: 'Synthetic catalogue poll from records to the switch room.' },
  { id: 'SIM-018', minute: 464, category: 'access', sourceId: 'archive', sourceFloor: 'L05', targetId: 'permit', targetFloor: 'L03', note: 'Synthetic reading-room sign-in recorded at the hearing room.' },
  { id: 'SIM-019', minute: 498, category: 'transfer', sourceId: 'permit', sourceFloor: 'L01', targetId: 'transit', targetFloor: 'L02', note: 'Authored permit batch sent from the public hall to dispatch.' },
  { id: 'SIM-020', minute: 520, category: 'disruption', sourceId: 'signal', sourceFloor: 'L01', targetId: 'grid', targetFloor: 'L03', note: 'Fictional equipment-bay silence flagged to the control gallery.' },
  { id: 'SIM-021', minute: 532, category: 'transfer', sourceId: 'aster', sourceFloor: 'L28', targetId: 'archive', targetFloor: 'L04', note: 'Authored operations-index batch from the fictional tower to the archive.' },
  { id: 'SIM-022', minute: 544, category: 'probe', sourceId: 'signal', sourceFloor: 'L02', targetId: 'aster', targetFloor: 'L39', note: 'Synthetic sky-commons poll from dispatch to the fictional tower.' },
  { id: 'SIM-023', minute: 556, category: 'disruption', sourceId: 'aster', sourceFloor: 'L12', targetId: 'grid', targetFloor: 'L03', note: 'Fictional power-check gap flagged from the tower operations floor to the control gallery.' },
];

export type CityCategoryFilter = CityCategoryId | 'all';

export function cityClock(minute: number): string {
  const day = ((CITY_START_OF_DAY + minute) % 1440 + 1440) % 1440;
  return `${String(Math.floor(day / 60)).padStart(2, '0')}:${String(day % 60).padStart(2, '0')}`;
}

export function cityTimeWindow(id: CityTimeWindowId): CityTimeWindow {
  return CITY_WINDOWS.find((window) => window.id === id) ?? CITY_WINDOWS[0];
}

export function cityClockInWindow(minute: number, id: CityTimeWindowId): boolean {
  const window = cityTimeWindow(id);
  return minute >= window.from && (window.to === null || minute < window.to);
}

export function filterCityEvents(
  events: readonly CityEvent[],
  category: CityCategoryFilter,
  windowId: CityTimeWindowId,
): CityEvent[] {
  return events.filter(
    (event) =>
      (category === 'all' || event.category === category) &&
      cityClockInWindow(event.minute, windowId),
  );
}

export function countCityEvents(events: readonly CityEvent[], category: CityCategoryId): number {
  return events.filter((event) => event.category === category).length;
}

export function touchesBuilding(event: CityEvent, buildingId: CityBuildingId): boolean {
  return event.sourceId === buildingId || event.targetId === buildingId;
}

export function buildingEventCount(buildingId: CityBuildingId, events: readonly CityEvent[]): number {
  return events.filter((event) => touchesBuilding(event, buildingId)).length;
}

/** One entry for every authored floor, including floors with no visible events. */
export function buildingFloorCounts(
  buildingId: CityBuildingId,
  events: readonly CityEvent[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const floor of CITY_BUILDINGS_BY_ID[buildingId].floors) counts[floor.level] = 0;
  for (const event of events) {
    if (event.sourceId === buildingId && event.sourceFloor in counts) counts[event.sourceFloor] += 1;
    if (event.targetId === buildingId && event.targetFloor in counts) counts[event.targetFloor] += 1;
  }
  return counts;
}

export function cityFloor(buildingId: CityBuildingId, level: string): CityFloor | undefined {
  return CITY_BUILDINGS_BY_ID[buildingId].floors.find((floor) => floor.level === level);
}

/** Visible synthetic-event counts for each authored Aster Tower floor-use group. */
export function asterGroupEventCounts(events: readonly CityEvent[]): Record<string, number> {
  const floorCounts = buildingFloorCounts('aster', events);
  const counts: Record<string, number> = {};
  for (const group of ASTER_FLOOR_GROUPS) {
    let total = 0;
    for (let floor = group.from; floor <= group.to; floor += 1) {
      total += floorCounts[asterFloorLevel(floor)] ?? 0;
    }
    counts[group.id] = total;
  }
  return counts;
}

export function cityAnchor(buildingId: CityBuildingId): CityPoint {
  const building = CITY_BUILDINGS_BY_ID[buildingId];
  return cityIso(building.gx, building.gy, building.anchorZ);
}

// ---------- Bounded module-memory state (never browser storage) ----------

export interface CityMemoryState {
  category: CityCategoryFilter;
  windowId: CityTimeWindowId;
  selectedBuildingId: CityBuildingId | null;
  activeEventId: string | null;
  asterFloor: string;
  camera: CityCameraState | null;
}

export const CITY_DEFAULT_MEMORY: Readonly<CityMemoryState> = {
  category: 'all',
  windowId: 'all',
  selectedBuildingId: null,
  activeEventId: null,
  asterFloor: 'L0',
  camera: null,
};

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

/** Accept only state that exists in this static model and is internally consistent. */
export function sanitizeCityMemory(raw: unknown): CityMemoryState {
  const fallback: CityMemoryState = { ...CITY_DEFAULT_MEMORY };
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const data = raw as Record<string, unknown>;

  const category: CityCategoryFilter =
    data.category === 'all' || (typeof data.category === 'string' && hasOwn(CITY_CATEGORIES_BY_ID, data.category))
      ? (data.category as CityCategoryFilter)
      : fallback.category;
  const windowId: CityTimeWindowId =
    typeof data.windowId === 'string' && CITY_WINDOWS.some((window) => window.id === data.windowId)
      ? (data.windowId as CityTimeWindowId)
      : fallback.windowId;
  const selectedBuildingId: CityBuildingId | null =
    typeof data.selectedBuildingId === 'string' && hasOwn(CITY_BUILDINGS_BY_ID, data.selectedBuildingId)
      ? (data.selectedBuildingId as CityBuildingId)
      : fallback.selectedBuildingId;
  const asterFloor: string =
    typeof data.asterFloor === 'string' && ASTER_FLOORS.some((floor) => floor.level === data.asterFloor)
      ? data.asterFloor
      : fallback.asterFloor;

  let activeEventId: string | null = null;
  if (typeof data.activeEventId === 'string') {
    const event = CITY_EVENTS.find((item) => item.id === data.activeEventId);
    if (
      event &&
      event.targetId === selectedBuildingId &&
      (category === 'all' || event.category === category) &&
      cityClockInWindow(event.minute, windowId)
    ) {
      activeEventId = event.id;
    }
  }

  const camera = sanitizeCityCamera(data.camera, CITY_VIEWBOX);

  return { category, windowId, selectedBuildingId, activeEventId, asterFloor, camera };
}

export function isDefaultCityMemory(state: CityMemoryState): boolean {
  return (
    state.category === CITY_DEFAULT_MEMORY.category &&
    state.windowId === CITY_DEFAULT_MEMORY.windowId &&
    state.selectedBuildingId === CITY_DEFAULT_MEMORY.selectedBuildingId &&
    state.activeEventId === CITY_DEFAULT_MEMORY.activeEventId &&
    state.asterFloor === CITY_DEFAULT_MEMORY.asterFloor &&
    state.camera === null
  );
}
