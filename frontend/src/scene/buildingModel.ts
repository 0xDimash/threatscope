/**
 * Deterministic, fictional building model for the ThreatScope building visualization.
 *
 * This is a synthetic demonstration site ("Meridian House"), not a real building, not a real
 * inventory, and not derived from any observed network. Every id is prefixed `demo-building-`.
 * The model is pure data (no DOM, no Three.js) so the shell, tests, and handoff can rely on it
 * without a renderer.
 */

export type BuildingDeviceKind =
  | 'workstation'
  | 'display'
  | 'ap'
  | 'switch'
  | 'router'
  | 'server'
  | 'nas'
  | 'printer'
  | 'access-controller'
  | 'ups';

export type BuildingRoomKind =
  | 'reception'
  | 'office'
  | 'workspace'
  | 'meeting'
  | 'support'
  | 'storage'
  | 'equipment'
  | 'riser'
  | 'corridor';

export type BuildingDoorSide = 'north' | 'south' | 'east' | 'west';

export interface BuildingPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface BuildingSize {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Room / floor footprint: centre `x`,`z` and full `width` (x) and `depth` (z) in metres. */
export interface BuildingBounds {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

export interface BuildingDoor {
  readonly side: BuildingDoorSide;
  /** Metres from the centre of that side: along x for north/south, along z for east/west. */
  readonly offset: number;
  readonly width: number;
}

export interface BuildingDevice {
  readonly id: string;
  readonly name: string;
  readonly kind: BuildingDeviceKind;
  readonly floorId: string;
  readonly roomId: string;
  /** World `x`/`z` on the floor plan; `y` is the base height above the floor surface. */
  readonly position: BuildingPoint;
  readonly size: BuildingSize;
  readonly description: string;
}

export interface BuildingRoom {
  readonly id: string;
  readonly name: string;
  readonly kind: BuildingRoomKind;
  readonly floorId: string;
  readonly bounds: BuildingBounds;
  readonly door: BuildingDoor | null;
  readonly devices: readonly BuildingDevice[];
}

export interface BuildingFloor {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly level: number;
  /** World y of the floor surface (exploded stack spacing). */
  readonly elevation: number;
  readonly bounds: BuildingBounds;
  readonly rooms: readonly BuildingRoom[];
}

/** An explicit physical network cable with ordered route anchor coordinates (world space). */
export interface BuildingLink {
  readonly id: string;
  readonly name: string;
  readonly fromDeviceId: string;
  readonly toDeviceId: string;
  /** True when the cable climbs through the vertical service riser. */
  readonly riser: boolean;
  /** First point = anchor of `fromDeviceId`, last point = anchor of `toDeviceId`. */
  readonly path: readonly BuildingPoint[];
}

export interface BuildingModel {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly note: string;
  readonly bounds: {
    readonly width: number;
    readonly depth: number;
    readonly slabThickness: number;
    readonly wallHeight: number;
    readonly floorSpacing: number;
  };
  readonly riser: BuildingBounds;
  readonly floors: readonly BuildingFloor[];
  readonly links: readonly BuildingLink[];
}

export const BUILDING_ID_PREFIX = 'demo-building-';
export const BUILDING_WIDTH = 26;
export const BUILDING_DEPTH = 16;
export const BUILDING_FLOOR_SPACING = 5.0;
export const BUILDING_SLAB_THICKNESS = 0.3;
export const BUILDING_WALL_HEIGHT = 0.85;

const RISER_BOUNDS: BuildingBounds = { x: 11.8, z: 0, width: 2.4, depth: 2.4 };
const CORRIDOR_MAX_X = 10.6;
const DOOR_WIDTH = 1.1;

type DeviceSeed = {
  id: string;
  name: string;
  kind: BuildingDeviceKind;
  x: number;
  z: number;
  y?: number;
  size?: Partial<BuildingSize>;
  description: string;
};

type RoomSeed = {
  id: string;
  name: string;
  kind: BuildingRoomKind;
  x1: number;
  x2: number;
  z1: number;
  z2: number;
  door: BuildingDoor | null;
  devices: DeviceSeed[];
};

const DEFAULT_SIZE: Record<BuildingDeviceKind, BuildingSize> = {
  workstation: { x: 1.6, y: 1.3, z: 1.3 },
  display: { x: 1.9, y: 1.1, z: 0.14 },
  ap: { x: 0.36, y: 1.7, z: 0.36 },
  switch: { x: 0.9, y: 0.18, z: 0.5 },
  router: { x: 0.85, y: 0.7, z: 0.5 },
  server: { x: 0.7, y: 1.85, z: 0.8 },
  nas: { x: 0.65, y: 1.0, z: 0.62 },
  printer: { x: 0.8, y: 0.9, z: 0.64 },
  'access-controller': { x: 0.32, y: 0.44, z: 0.16 },
  ups: { x: 0.78, y: 1.15, z: 0.66 },
};

const DEFAULT_BASE_Y: Record<BuildingDeviceKind, number> = {
  workstation: 0,
  display: 0.78,
  ap: 0,
  switch: 1.05,
  router: 1.0,
  server: 0,
  nas: 0,
  printer: 0,
  'access-controller': 1.08,
  ups: 0,
};

function id(suffix: string): string {
  return `${BUILDING_ID_PREFIX}${suffix}`;
}

function rect(x1: number, x2: number, z1: number, z2: number): BuildingBounds {
  return { x: (x1 + x2) / 2, z: (z1 + z2) / 2, width: x2 - x1, depth: z2 - z1 };
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function point(x: number, y: number, z: number): BuildingPoint {
  return { x: round(x), y: round(y), z: round(z) };
}

function samePoint(a: BuildingPoint, b: BuildingPoint): boolean {
  return Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.z - b.z) < 1e-6;
}

/** Drops consecutive duplicate anchors while preserving order and endpoints. */
export function cleanPath(points: readonly BuildingPoint[]): readonly BuildingPoint[] {
  const out: BuildingPoint[] = [];
  for (const p of points) {
    if (out.length === 0 || !samePoint(out[out.length - 1], p)) {
      out.push(point(p.x, p.y, p.z));
    }
  }
  return out;
}

function deviceSize(seed: DeviceSeed): BuildingSize {
  const base = DEFAULT_SIZE[seed.kind];
  return {
    x: seed.size?.x ?? base.x,
    y: seed.size?.y ?? base.y,
    z: seed.size?.z ?? base.z,
  };
}

function makeRoom(floorId: string, seed: RoomSeed): BuildingRoom {
  const bounds = rect(seed.x1, seed.x2, seed.z1, seed.z2);
  const devices: BuildingDevice[] = seed.devices.map((d) => ({
    id: id(d.id),
    name: d.name,
    kind: d.kind,
    floorId,
    roomId: id(seed.id),
    position: point(d.x, d.y ?? DEFAULT_BASE_Y[d.kind], d.z),
    size: deviceSize(d),
    description: d.description,
  }));
  return {
    id: id(seed.id),
    name: seed.name,
    kind: seed.kind,
    floorId,
    bounds,
    door: seed.door,
    devices,
  };
}

function makeFloor(level: number, shortName: string, name: string, rooms: RoomSeed[]): BuildingFloor {
  const floorId = id(`floor-${level}`);
  const bounds = rect(-BUILDING_WIDTH / 2, BUILDING_WIDTH / 2, -BUILDING_DEPTH / 2, BUILDING_DEPTH / 2);
  return {
    id: floorId,
    name,
    shortName,
    level,
    elevation: level * BUILDING_FLOOR_SPACING,
    bounds,
    rooms: rooms.map((room) => makeRoom(floorId, room)),
  };
}

const SOUTH_BAND = { z1: -8, z2: -1.2 } as const;
const NORTH_BAND = { z1: 1.2, z2: 8 } as const;
const corridorSeed = (level: number): RoomSeed => ({
  id: `room-${level}-corridor`,
  name: 'Lobby & Circulation',
  kind: 'corridor',
  x1: -13,
  x2: CORRIDOR_MAX_X,
  z1: -1.2,
  z2: 1.2,
  door: null,
  devices: [],
});
const riserSeed = (level: number): RoomSeed => ({
  id: `room-${level}-riser`,
  name: 'Service Riser',
  kind: 'riser',
  x1: 10.6,
  x2: 13,
  z1: -1.2,
  z2: 1.2,
  door: { side: 'west', offset: 0, width: DOOR_WIDTH },
  devices: [
    {
      id: `dev-idf-${level}`,
      name: `Floor ${level} IDF Switch`,
      kind: 'switch',
      x: RISER_BOUNDS.x,
      z: 0,
      description: 'Synthetic floor distribution switch on the riser shelf.',
    },
  ],
});

const FLOOR_0: RoomSeed[] = [
  {
    id: 'room-0-reception',
    name: 'Reception',
    kind: 'reception',
    ...{ x1: -13, x2: -4.2, z1: SOUTH_BAND.z1, z2: SOUTH_BAND.z2 },
    door: { side: 'south', offset: 1.8, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-reception-terminal',
        name: 'Reception Terminal',
        kind: 'workstation',
        x: -10.6,
        z: -5.0,
        description: 'Synthetic reception desk terminal.',
      },
      {
        id: 'dev-reception-printer',
        name: 'Reception Printer',
        kind: 'printer',
        x: -5.4,
        z: -6.4,
        description: 'Synthetic visitor badge and document printer.',
      },
      {
        id: 'dev-lobby-controller',
        name: 'Lobby Access Controller',
        kind: 'access-controller',
        x: -12.55,
        z: -2.2,
        description: 'Synthetic door access controller (management only).',
      },
    ],
  },
  {
    id: 'room-0-meeting-a',
    name: 'Meeting Room A',
    kind: 'meeting',
    x1: -4.2,
    x2: 2.8,
    z1: SOUTH_BAND.z1,
    z2: SOUTH_BAND.z2,
    door: { side: 'south', offset: 0, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-meeting-a-display',
        name: 'Meeting A Display',
        kind: 'display',
        x: -0.7,
        z: -7.8,
        description: 'Synthetic wall display for Meeting Room A.',
      },
      {
        id: 'dev-meeting-a-ap',
        name: 'Meeting A AP',
        kind: 'ap',
        x: -0.7,
        z: -4.4,
        description: 'Synthetic wireless access point on a floor stand.',
      },
    ],
  },
  {
    id: 'room-0-collab',
    name: 'Collaboration Room',
    kind: 'meeting',
    x1: 2.8,
    x2: 8.6,
    z1: SOUTH_BAND.z1,
    z2: SOUTH_BAND.z2,
    door: { side: 'south', offset: 0, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-collab-display',
        name: 'Collaboration Display',
        kind: 'display',
        x: 5.7,
        z: -7.8,
        size: { x: 1.7, y: 1.0 },
        description: 'Synthetic wall display for the collaboration room.',
      },
    ],
  },
  {
    id: 'room-0-storage',
    name: 'Print & Archive',
    kind: 'storage',
    x1: 8.6,
    x2: 13,
    z1: SOUTH_BAND.z1,
    z2: SOUTH_BAND.z2,
    door: { side: 'south', offset: -0.8, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-archive-nas',
        name: 'Archive NAS',
        kind: 'nas',
        x: 11.9,
        z: -6.5,
        description: 'Synthetic archived-records storage appliance.',
      },
      {
        id: 'dev-floor-printer',
        name: 'Floor Printer',
        kind: 'printer',
        x: 9.5,
        z: -6.5,
        description: 'Synthetic shared floor printer.',
      },
    ],
  },
  corridorSeed(0),
  riserSeed(0),
  {
    id: 'room-0-workspace',
    name: 'Open Workspace',
    kind: 'workspace',
    x1: -13,
    x2: -1.4,
    ...NORTH_BAND,
    door: { side: 'north', offset: 0, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-ws0-1', name: 'Workspace WS-01', kind: 'workstation', x: -11.0, z: 3.9, description: 'Synthetic open-workspace workstation.' },
      { id: 'dev-ws0-2', name: 'Workspace WS-02', kind: 'workstation', x: -8.3, z: 3.9, description: 'Synthetic open-workspace workstation.' },
      { id: 'dev-ws0-3', name: 'Workspace WS-03', kind: 'workstation', x: -11.0, z: 6.3, description: 'Synthetic open-workspace workstation.' },
      { id: 'dev-ws0-4', name: 'Workspace WS-04', kind: 'workstation', x: -8.3, z: 6.3, description: 'Synthetic open-workspace workstation.' },
      { id: 'dev-ap-open-0', name: 'Workspace AP', kind: 'ap', x: -4.3, z: 5.6, description: 'Synthetic wireless access point.' },
    ],
  },
  {
    id: 'room-0-support',
    name: 'Support Office',
    kind: 'office',
    x1: -1.4,
    x2: 5.2,
    ...NORTH_BAND,
    door: { side: 'north', offset: 0, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-ws0-5', name: 'Support WS-05', kind: 'workstation', x: -0.2, z: 4.0, description: 'Synthetic support-office workstation.' },
      { id: 'dev-ws0-6', name: 'Support WS-06', kind: 'workstation', x: 2.6, z: 4.0, description: 'Synthetic support-office workstation.' },
    ],
  },
  {
    id: 'room-0-records',
    name: 'Records Office',
    kind: 'office',
    x1: 5.2,
    x2: 13,
    ...NORTH_BAND,
    door: { side: 'north', offset: 0, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-records-terminal', name: 'Records Terminal', kind: 'workstation', x: 7.4, z: 4.4, description: 'Synthetic records-office workstation.' },
      { id: 'dev-records-nas', name: 'Records NAS', kind: 'nas', x: 11.5, z: 6.4, description: 'Synthetic records-room storage appliance.' },
    ],
  },
];

const FLOOR_1: RoomSeed[] = [
  {
    id: 'room-1-design',
    name: 'Design Studio',
    kind: 'workspace',
    x1: -13,
    x2: -4.0,
    ...SOUTH_BAND,
    door: { side: 'south', offset: 0, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-ws1-1', name: 'Studio WS-11', kind: 'workstation', x: -11.2, z: -5.9, description: 'Synthetic design-studio workstation.' },
      { id: 'dev-ws1-2', name: 'Studio WS-12', kind: 'workstation', x: -8.5, z: -5.9, description: 'Synthetic design-studio workstation.' },
      { id: 'dev-ws1-3', name: 'Studio WS-13', kind: 'workstation', x: -11.2, z: -3.4, description: 'Synthetic design-studio workstation.' },
      { id: 'dev-ws1-4', name: 'Studio WS-14', kind: 'workstation', x: -8.5, z: -3.4, description: 'Synthetic design-studio workstation.' },
      { id: 'dev-ap-design-1', name: 'Studio AP', kind: 'ap', x: -6.0, z: -4.6, description: 'Synthetic wireless access point.' },
    ],
  },
  {
    id: 'room-1-project',
    name: 'Project Room',
    kind: 'meeting',
    x1: -4.0,
    x2: 2.4,
    ...SOUTH_BAND,
    door: { side: 'south', offset: 0, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-project-display',
        name: 'Project Room Display',
        kind: 'display',
        x: -0.8,
        z: -7.8,
        description: 'Synthetic wall display for the project room.',
      },
      { id: 'dev-project-ap', name: 'Project Room AP', kind: 'ap', x: -0.8, z: -4.5, description: 'Synthetic wireless access point.' },
    ],
  },
  {
    id: 'room-1-finance',
    name: 'Finance Office',
    kind: 'office',
    x1: 2.4,
    x2: 8.6,
    ...SOUTH_BAND,
    door: { side: 'south', offset: 0, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-ws1-5', name: 'Finance WS-15', kind: 'workstation', x: 4.0, z: -5.2, description: 'Synthetic finance-office workstation.' },
      { id: 'dev-ws1-6', name: 'Finance WS-16', kind: 'workstation', x: 6.2, z: -5.2, description: 'Synthetic finance-office workstation.' },
      { id: 'dev-finance-printer', name: 'Finance Printer', kind: 'printer', x: 7.6, z: -6.8, description: 'Synthetic office printer.' },
    ],
  },
  {
    id: 'room-1-archive',
    name: 'Archive Room',
    kind: 'storage',
    x1: 8.6,
    x2: 13,
    ...SOUTH_BAND,
    door: { side: 'south', offset: -0.8, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-archive-nas-1', name: 'Studio Archive NAS', kind: 'nas', x: 11.9, z: -5.8, description: 'Synthetic studio archive appliance.' },
    ],
  },
  {
    id: 'room-1-open',
    name: 'Open Studio',
    kind: 'workspace',
    x1: -13,
    x2: -3.2,
    ...NORTH_BAND,
    door: { side: 'north', offset: 0, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-ws1-7', name: 'Open Studio WS-17', kind: 'workstation', x: -11.2, z: 3.9, description: 'Synthetic open-studio workstation.' },
      { id: 'dev-ws1-8', name: 'Open Studio WS-18', kind: 'workstation', x: -8.6, z: 3.9, description: 'Synthetic open-studio workstation.' },
      { id: 'dev-ws1-9', name: 'Open Studio WS-19', kind: 'workstation', x: -11.2, z: 6.3, description: 'Synthetic open-studio workstation.' },
      { id: 'dev-ws1-10', name: 'Open Studio WS-20', kind: 'workstation', x: -8.6, z: 6.3, description: 'Synthetic open-studio workstation.' },
      { id: 'dev-ap-open-1', name: 'Open Studio AP', kind: 'ap', x: -5.2, z: 5.8, description: 'Synthetic wireless access point.' },
    ],
  },
  {
    id: 'room-1-meeting',
    name: 'Meeting Room B',
    kind: 'meeting',
    x1: -3.2,
    x2: 3.0,
    ...NORTH_BAND,
    door: { side: 'north', offset: 0, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-meeting-1-display',
        name: 'Meeting B Display',
        kind: 'display',
        x: -0.1,
        z: 1.48,
        description: 'Synthetic wall display for Meeting Room B.',
      },
      { id: 'dev-meeting-1-ap', name: 'Meeting B AP', kind: 'ap', x: -0.1, z: 4.6, description: 'Synthetic wireless access point.' },
    ],
  },
  {
    id: 'room-1-break',
    name: 'Break Room',
    kind: 'support',
    x1: 3.0,
    x2: 8.0,
    ...NORTH_BAND,
    door: { side: 'north', offset: 0, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-break-display',
        name: 'Break Room Display',
        kind: 'display',
        x: 5.5,
        z: 1.48,
        y: 0.9,
        size: { x: 1.3, y: 0.78 },
        description: 'Synthetic wall display in the break room.',
      },
    ],
  },
  {
    id: 'room-1-support',
    name: 'Support Desk',
    kind: 'support',
    x1: 8.0,
    x2: 13,
    ...NORTH_BAND,
    door: { side: 'north', offset: -0.6, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-ws1-11', name: 'Support Desk WS-21', kind: 'workstation', x: 9.4, z: 4.2, description: 'Synthetic support-desk workstation.' },
      { id: 'dev-ws1-12', name: 'Support Desk WS-22', kind: 'workstation', x: 11.6, z: 4.2, description: 'Synthetic support-desk workstation.' },
    ],
  },
  corridorSeed(1),
  riserSeed(1),
];

const FLOOR_2: RoomSeed[] = [
  {
    id: 'room-2-network-ops',
    name: 'Network Operations',
    kind: 'workspace',
    x1: -13,
    x2: -4.6,
    ...SOUTH_BAND,
    door: { side: 'south', offset: 0, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-ws2-1', name: 'Operations WS-31', kind: 'workstation', x: -11.2, z: -5.8, description: 'Synthetic operations workstation.' },
      { id: 'dev-ws2-2', name: 'Operations WS-32', kind: 'workstation', x: -8.8, z: -5.8, description: 'Synthetic operations workstation.' },
      { id: 'dev-ws2-3', name: 'Operations WS-33', kind: 'workstation', x: -11.2, z: -3.4, description: 'Synthetic operations workstation.' },
      {
        id: 'dev-ops-display',
        name: 'Operations Status Display',
        kind: 'display',
        x: -8.8,
        z: -7.8,
        y: 0.95,
        size: { x: 2.3, y: 1.25 },
        description: 'Synthetic wall display for operations status.',
      },
      { id: 'dev-ap-ops', name: 'Operations AP', kind: 'ap', x: -5.9, z: -4.0, description: 'Synthetic wireless access point.' },
    ],
  },
  {
    id: 'room-2-ops-office',
    name: 'Operations Office',
    kind: 'office',
    x1: -4.6,
    x2: 1.6,
    ...SOUTH_BAND,
    door: { side: 'south', offset: 0, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-ws2-4', name: 'Ops Office WS-34', kind: 'workstation', x: -3.0, z: -5.2, description: 'Synthetic operations-office workstation.' },
      { id: 'dev-ws2-5', name: 'Ops Office WS-35', kind: 'workstation', x: 0.0, z: -5.2, description: 'Synthetic operations-office workstation.' },
    ],
  },
  {
    id: 'room-2-equipment',
    name: 'Equipment Room',
    kind: 'equipment',
    x1: 1.6,
    x2: 8.6,
    ...SOUTH_BAND,
    door: { side: 'south', offset: 0, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-core-router',
        name: 'Core Router',
        kind: 'router',
        x: 2.9,
        z: -7.0,
        description: 'Synthetic demonstration core router.',
      },
      {
        id: 'dev-core-switch',
        name: 'Core Switch',
        kind: 'switch',
        x: 4.2,
        z: -7.0,
        description: 'Synthetic demonstration core switch.',
      },
      {
        id: 'dev-file-server',
        name: 'File Server',
        kind: 'server',
        x: 5.8,
        z: -6.6,
        description: 'Synthetic demonstration file server.',
      },
      {
        id: 'dev-backup-nas',
        name: 'Backup NAS',
        kind: 'nas',
        x: 7.4,
        z: -6.6,
        description: 'Synthetic backup storage appliance.',
      },
    ],
  },
  {
    id: 'room-2-ups',
    name: 'Power & UPS',
    kind: 'storage',
    x1: 8.6,
    x2: 13,
    ...SOUTH_BAND,
    door: { side: 'south', offset: -0.8, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-ups-controller',
        name: 'UPS Controller',
        kind: 'ups',
        x: 11.5,
        z: -6.4,
        description: 'Synthetic UPS management controller.',
      },
    ],
  },
  {
    id: 'room-2-training',
    name: 'Training Room',
    kind: 'meeting',
    x1: -13,
    x2: -5.4,
    ...NORTH_BAND,
    door: { side: 'north', offset: 1.0, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-training-display',
        name: 'Training Display',
        kind: 'display',
        x: -10.6,
        z: 1.48,
        description: 'Synthetic wall display for the training room.',
      },
      {
        id: 'dev-ws2-6',
        name: 'Training WS-36',
        kind: 'workstation',
        x: -7.2,
        z: 4.6,
        description: 'Synthetic training-room workstation.',
      },
      { id: 'dev-ap-training', name: 'Training AP', kind: 'ap', x: -10.6, z: 5.8, description: 'Synthetic wireless access point.' },
    ],
  },
  {
    id: 'room-2-meeting-2',
    name: 'Meeting Room C',
    kind: 'meeting',
    x1: -5.4,
    x2: 1.6,
    ...NORTH_BAND,
    door: { side: 'north', offset: 0, width: DOOR_WIDTH },
    devices: [
      {
        id: 'dev-meeting-2-display',
        name: 'Meeting C Display',
        kind: 'display',
        x: -1.9,
        z: 1.48,
        description: 'Synthetic wall display for Meeting Room C.',
      },
      { id: 'dev-meeting-2-ap', name: 'Meeting C AP', kind: 'ap', x: -1.9, z: 4.6, description: 'Synthetic wireless access point.' },
    ],
  },
  {
    id: 'room-2-engineering',
    name: 'Engineering Lab',
    kind: 'office',
    x1: 1.6,
    x2: 7.4,
    ...NORTH_BAND,
    door: { side: 'north', offset: 0, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-ws2-7', name: 'Lab WS-37', kind: 'workstation', x: 2.9, z: 4.2, description: 'Synthetic engineering-lab workstation.' },
      { id: 'dev-ws2-8', name: 'Lab WS-38', kind: 'workstation', x: 5.8, z: 4.2, description: 'Synthetic engineering-lab workstation.' },
    ],
  },
  {
    id: 'room-2-facilities',
    name: 'Facilities Office',
    kind: 'office',
    x1: 7.4,
    x2: 13,
    ...NORTH_BAND,
    door: { side: 'north', offset: -0.6, width: DOOR_WIDTH },
    devices: [
      { id: 'dev-ws2-9', name: 'Facilities WS-39', kind: 'workstation', x: 8.9, z: 4.4, description: 'Synthetic facilities-office workstation.' },
      { id: 'dev-facilities-printer', name: 'Facilities Printer', kind: 'printer', x: 11.4, z: 6.2, description: 'Synthetic facilities printer.' },
    ],
  },
  corridorSeed(2),
  riserSeed(2),
];

function makeFloors(): BuildingFloor[] {
  return [
    makeFloor(0, 'L0', 'L0 · Reception & Meeting', FLOOR_0),
    makeFloor(1, 'L1', 'L1 · Studio & Support', FLOOR_1),
    makeFloor(2, 'L2', 'L2 · Operations & Equipment', FLOOR_2),
  ];
}

function deviceAnchorOf(floor: BuildingFloor, device: BuildingDevice): BuildingPoint {
  return point(
    device.position.x,
    floor.elevation + device.position.y + device.size.y,
    device.position.z,
  );
}

function doorThreshold(room: BuildingRoom): { x: number; z: number; side: BuildingDoorSide } | null {
  if (!room.door) return null;
  const { x, z, width, depth } = room.bounds;
  const { side, offset } = room.door;
  switch (side) {
    case 'north':
      return { x: x + offset, z: z - depth / 2, side };
    case 'south':
      return { x: x + offset, z: z + depth / 2, side };
    case 'west':
      return { x: x - width / 2, z: z + offset, side };
    case 'east':
      return { x: x + width / 2, z: z + offset, side };
  }
}

function makeLinks(floors: readonly BuildingFloor[]): BuildingLink[] {
  const links: BuildingLink[] = [];
  const deviceById = new Map<string, { floor: BuildingFloor; room: BuildingRoom; device: BuildingDevice }>();
  for (const floor of floors) {
    for (const room of floor.rooms) {
      for (const device of room.devices) deviceById.set(device.id, { floor, room, device });
    }
  }
  const anchor = (deviceId: string): BuildingPoint => {
    const entry = deviceById.get(deviceId);
    if (!entry) throw new Error(`missing device ${deviceId}`);
    return deviceAnchorOf(entry.floor, entry.device);
  };
  const idfOfFloor = (level: number): { id: string; anchor: BuildingPoint } => {
    const deviceId = id(`dev-idf-${level}`);
    return { id: deviceId, anchor: anchor(deviceId) };
  };

  const addLink = (suffix: string, name: string, fromDeviceId: string, toDeviceId: string, path: readonly BuildingPoint[], riser = false): void => {
    links.push({
      id: id(`link-${suffix}`),
      name,
      fromDeviceId,
      toDeviceId,
      riser,
      path: cleanPath(path),
    });
  };

  // One explicit cable per end device to its floor IDF, routed through the room door and corridor.
  for (const floor of floors) {
    const idf = idfOfFloor(floor.level);
    for (const room of floor.rooms) {
      if (room.kind === 'riser') continue;
      for (const device of room.devices) {
        const equipmentCore = floor.level === 2 && room.id === id('room-2-equipment');
        if (equipmentCore) continue; // wired explicitly to the core switch below
        if (device.kind === 'switch' || device.kind === 'router') continue;
        const doorPoint = doorThreshold(room);
        if (!doorPoint) continue;
        const start = anchor(device.id);
        const floorY = floor.elevation + 0.07;
        const path: BuildingPoint[] = [
          start,
          point(device.position.x, floorY, device.position.z),
          point(doorPoint.x, floorY, doorPoint.z),
          point(doorPoint.x, floorY, 0),
          point(CORRIDOR_MAX_X - 0.35, floorY, 0),
          point(RISER_BOUNDS.x - 0.9, floorY, 0),
          point(RISER_BOUNDS.x, floorY, 0),
          idf.anchor,
        ];
        const suffix = `${device.id.replace(id('dev-'), '')}-to-idf-${floor.level}`;
        addLink(suffix, `${device.name} → Floor ${floor.level} IDF`, device.id, idf.id, path);
      }
    }
  }

  // Equipment room / core / riser backbone.
  const router = id('dev-core-router');
  const core = id('dev-core-switch');
  const fileServer = id('dev-file-server');
  const backup = id('dev-backup-nas');
  const idf2 = idfOfFloor(2);
  const idf1 = idfOfFloor(1);
  const idf0 = idfOfFloor(0);
  const coreFloorY = 2 * BUILDING_FLOOR_SPACING;
  addLink(
    'router-to-core',
    'Core Router → Core Switch',
    router,
    core,
    [
      anchor(router),
      point(2.9, coreFloorY + 1.55, -7.0),
      point(4.2, coreFloorY + 1.55, -7.0),
      anchor(core),
    ],
  );
  addLink(
    'core-to-idf-2',
    'Core Switch → Floor 2 IDF',
    core,
    idf2.id,
    [
      anchor(core),
      point(4.2, coreFloorY + 0.62, -7.0),
      point(4.2, coreFloorY + 0.62, -2.2),
      point(5.1, coreFloorY + 0.62, -1.2),
      point(5.1, coreFloorY + 0.62, 0),
      point(CORRIDOR_MAX_X - 0.25, coreFloorY + 0.62, 0),
      point(RISER_BOUNDS.x, coreFloorY + 0.62, 0),
      idf2.anchor,
    ],
  );
  addLink(
    'core-to-file-server',
    'Core Switch → File Server',
    core,
    fileServer,
    [
      anchor(core),
      point(4.2, coreFloorY + 1.5, -7.0),
      point(5.8, coreFloorY + 1.5, -6.8),
      anchor(fileServer),
    ],
  );
  addLink(
    'core-to-backup-nas',
    'Core Switch → Backup NAS',
    core,
    backup,
    [
      anchor(core),
      point(4.2, coreFloorY + 1.42, -7.0),
      point(7.4, coreFloorY + 1.42, -6.8),
      anchor(backup),
    ],
  );
  addLink(
    'idf-2-to-idf-1',
    'Floor 2 IDF → Floor 1 IDF (riser)',
    idf2.id,
    idf1.id,
    [
      idf2.anchor,
      point(12.4, idf2.anchor.y, 0),
      point(12.4, idf1.anchor.y, 0),
      idf1.anchor,
    ],
    true,
  );
  addLink(
    'idf-1-to-idf-0',
    'Floor 1 IDF → Floor 0 IDF (riser)',
    idf1.id,
    idf0.id,
    [
      idf1.anchor,
      point(12.4, idf1.anchor.y, 0),
      point(12.4, idf0.anchor.y, 0),
      idf0.anchor,
    ],
    true,
  );

  return links;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

/** Builds a fresh deterministic model instance (useful for tests). */
export function buildBuildingModel(): BuildingModel {
  const floors = makeFloors();
  const links = makeLinks(floors);
  const model: BuildingModel = {
    id: id('meridian-house'),
    name: 'Meridian House',
    title: 'Meridian House — Synthetic Demonstration Building',
    note: 'Fictional building and synthetic inventory for visualization. Not a real site or real asset inventory.',
    bounds: {
      width: BUILDING_WIDTH,
      depth: BUILDING_DEPTH,
      slabThickness: BUILDING_SLAB_THICKNESS,
      wallHeight: BUILDING_WALL_HEIGHT,
      floorSpacing: BUILDING_FLOOR_SPACING,
    },
    riser: RISER_BOUNDS,
    floors,
    links,
  };
  return deepFreeze(model);
}

export const BUILDING_MODEL: BuildingModel = buildBuildingModel();

export interface DeviceLookup {
  readonly floor: BuildingFloor;
  readonly room: BuildingRoom;
  readonly device: BuildingDevice;
}

export function findFloor(model: BuildingModel, floorId: string): BuildingFloor | null {
  return model.floors.find((floor) => floor.id === floorId) ?? null;
}

/** True when the model stacks at least one floor above `level` (used by overview ghosting). */
export function hasFloorAbove(model: BuildingModel, level: number): boolean {
  return model.floors.some((floor) => floor.level > level);
}

export function findRoom(model: BuildingModel, floorId: string, roomId: string): BuildingRoom | null {
  return findFloor(model, floorId)?.rooms.find((room) => room.id === roomId) ?? null;
}

export function findDevice(model: BuildingModel, deviceId: string): DeviceLookup | null {
  for (const floor of model.floors) {
    for (const room of floor.rooms) {
      const device = room.devices.find((candidate) => candidate.id === deviceId);
      if (device) return { floor, room, device };
    }
  }
  return null;
}

/** World-space anchor at the top centre of a device (cable endpoints and labels use this). */
export function deviceAnchor(model: BuildingModel, deviceId: string): BuildingPoint | null {
  const entry = findDevice(model, deviceId);
  return entry ? deviceAnchorOf(entry.floor, entry.device) : null;
}

/** World-space centre of a device body. */
export function deviceCenter(model: BuildingModel, deviceId: string): BuildingPoint | null {
  const entry = findDevice(model, deviceId);
  if (!entry) return null;
  const { floor, device } = entry;
  return point(
    device.position.x,
    floor.elevation + device.position.y + device.size.y / 2,
    device.position.z,
  );
}

export function roomWorldBounds(room: BuildingRoom): { minX: number; maxX: number; minZ: number; maxZ: number } {
  return {
    minX: room.bounds.x - room.bounds.width / 2,
    maxX: room.bounds.x + room.bounds.width / 2,
    minZ: room.bounds.z - room.bounds.depth / 2,
    maxZ: room.bounds.z + room.bounds.depth / 2,
  };
}

export function deviceAnchorFor(floor: BuildingFloor, device: BuildingDevice): BuildingPoint {
  return deviceAnchorOf(floor, device);
}
