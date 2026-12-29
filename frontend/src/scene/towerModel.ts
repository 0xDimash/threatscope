/**
 * Deterministic, fictional high-rise model for the ThreatScope building visualization.
 *
 * "Aster Tower" is a synthetic 40-floor office tower prototype, not a real building, not a real
 * floor plan, and not derived from any observed network. Every id is prefixed
 * `demo-building-tower-`. The model is pure data (no DOM, no Three.js) and conforms to the
 * shared BuildingModel shape used by the existing generic building renderer.
 */
import {
  cleanPath,
  type BuildingBounds,
  type BuildingDevice,
  type BuildingDeviceKind,
  type BuildingDoor,
  type BuildingDoorSide,
  type BuildingFloor,
  type BuildingLink,
  type BuildingModel,
  type BuildingPoint,
  type BuildingRoom,
  type BuildingRoomKind,
  type BuildingSize,
} from './buildingModel';

export const TOWER_ID_PREFIX = 'demo-building-tower-';
export const TOWER_FLOOR_COUNT = 40;
export const TOWER_WIDTH = 14;
export const TOWER_DEPTH = 12;
export const TOWER_FLOOR_SPACING = 4.0;
export const TOWER_SLAB_THICKNESS = 0.3;
export const TOWER_WALL_HEIGHT = 0.85;

const DOOR_WIDTH = 1.1;
const CORRIDOR_MAX_X = 5.4;
const CORRIDOR_BOUNDS: BuildingBounds = { x: (CORRIDOR_MAX_X - TOWER_WIDTH / 2) / 2, z: 0, width: CORRIDOR_MAX_X + TOWER_WIDTH / 2, depth: 2.4 };
const RISER_BOUNDS: BuildingBounds = { x: (CORRIDOR_MAX_X + TOWER_WIDTH / 2) / 2, z: 0, width: TOWER_WIDTH / 2 - CORRIDOR_MAX_X, depth: 2.4 };

type SlotKey = 'sw' | 'se' | 'nw' | 'ne';

/** South/north bands flank the central corridor; every room door opens onto the corridor. */
const SLOT_BOUNDS: Record<SlotKey, { x1: number; x2: number; z1: number; z2: number; doorSide: BuildingDoorSide; doorOffset: number }> = {
  sw: { x1: -7, x2: 0, z1: -6, z2: -1.2, doorSide: 'south', doorOffset: 2.3 },
  se: { x1: 0, x2: 7, z1: -6, z2: -1.2, doorSide: 'south', doorOffset: 1.5 },
  nw: { x1: -7, x2: 0, z1: 1.2, z2: 6, doorSide: 'north', doorOffset: 2.3 },
  ne: { x1: 0, x2: 7, z1: 1.2, z2: 6, doorSide: 'north', doorOffset: 1.5 },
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

const PLACEMENT: Record<SlotKey, Partial<Record<BuildingDeviceKind, { x: number; z: number }>>> = {
  sw: {
    workstation: { x: -4.2, z: -3.8 },
    printer: { x: -5.8, z: -4.8 },
    display: { x: -3.5, z: -5.8 },
    ap: { x: -4.2, z: -2.4 },
    'access-controller': { x: -1.7, z: -1.45 },
  },
  se: {
    workstation: { x: 2.6, z: -3.8 },
    printer: { x: 1.2, z: -4.8 },
    display: { x: 3.2, z: -5.8 },
    ap: { x: 2.4, z: -2.4 },
  },
  nw: {
    workstation: { x: -4.2, z: 3.8 },
    printer: { x: -5.8, z: 4.8 },
    display: { x: -3.5, z: 5.8 },
    ap: { x: -4.2, z: 2.4 },
  },
  ne: {
    workstation: { x: 2.6, z: 3.8 },
    printer: { x: 1.2, z: 4.8 },
    display: { x: 3.2, z: 5.8 },
    ap: { x: 2.4, z: 2.4 },
  },
};

type DeviceSeed = {
  suffix: string;
  name: string;
  kind: BuildingDeviceKind;
  x: number;
  z: number;
  y?: number;
  size?: Partial<BuildingSize>;
  description: string;
};

type RoomSpec = {
  name: string;
  kind: BuildingRoomKind;
  devices: DeviceSeed[];
};

type UpperDeviceKind = 'workstation' | 'display' | 'ap' | 'printer' | 'nas';

type ProgramRoomSpec = {
  name: string;
  kind: BuildingRoomKind;
  devices: UpperDeviceKind[];
};

type FloorProgram = {
  theme: string;
  rooms: Record<SlotKey, ProgramRoomSpec>;
};

const UPPER_DEVICE_LABEL: Record<UpperDeviceKind, string> = {
  workstation: 'Workstation',
  display: 'Display',
  ap: 'AP',
  printer: 'Printer',
  nas: 'NAS',
};

const UPPER_DEVICE_SUFFIX: Record<UpperDeviceKind, string> = {
  workstation: 'ws',
  display: 'display',
  ap: 'ap',
  printer: 'printer',
  nas: 'nas',
};

/** Safe wall-side spot for archive NAS appliances in generated upper-floor rooms. */
const NAS_PLACEMENT: Partial<Record<SlotKey, { x: number; z: number }>> = {
  se: { x: 4.8, z: -4.4 },
  nw: { x: -1.6, z: 4.4 },
  ne: { x: 4.8, z: 4.4 },
};

/** Rotating fictional office programmes for the upper tower; not a real tenant or floor plan. */
const UPPER_FLOOR_PROGRAMS: readonly FloorProgram[] = [
  {
    theme: 'Design & Studio',
    rooms: {
      sw: { name: 'Design Studio', kind: 'workspace', devices: ['workstation', 'ap', 'display'] },
      se: { name: 'Critique Room', kind: 'meeting', devices: ['display', 'ap'] },
      nw: { name: 'Design Office', kind: 'office', devices: ['workstation', 'printer'] },
      ne: { name: 'Studio Support', kind: 'support', devices: ['workstation'] },
    },
  },
  {
    theme: 'Engineering & Research',
    rooms: {
      sw: { name: 'Engineering Office', kind: 'office', devices: ['workstation', 'display'] },
      se: { name: 'Lab Review Room', kind: 'meeting', devices: ['display', 'ap'] },
      nw: { name: 'Research Office', kind: 'office', devices: ['workstation', 'ap'] },
      ne: { name: 'Prototype Lab', kind: 'workspace', devices: ['workstation', 'printer'] },
    },
  },
  {
    theme: 'Operations & Planning',
    rooms: {
      sw: { name: 'Operations Office', kind: 'office', devices: ['workstation', 'display', 'ap'] },
      se: { name: 'Planning Room', kind: 'meeting', devices: ['display'] },
      nw: { name: 'Planning Office', kind: 'office', devices: ['workstation', 'printer'] },
      ne: { name: 'Operations Support', kind: 'support', devices: ['workstation'] },
    },
  },
  {
    theme: 'Finance & Records',
    rooms: {
      sw: { name: 'Finance Office', kind: 'office', devices: ['workstation', 'printer'] },
      se: { name: 'Boardroom', kind: 'meeting', devices: ['display', 'ap'] },
      nw: { name: 'Records Store', kind: 'storage', devices: ['nas'] },
      ne: { name: 'Finance Support', kind: 'support', devices: ['workstation'] },
    },
  },
  {
    theme: 'Client Projects',
    rooms: {
      sw: { name: 'Client Studio', kind: 'workspace', devices: ['workstation', 'ap'] },
      se: { name: 'Client Room', kind: 'meeting', devices: ['display', 'ap'] },
      nw: { name: 'Project Office', kind: 'office', devices: ['workstation', 'printer'] },
      ne: { name: 'Project Desk', kind: 'support', devices: ['workstation'] },
    },
  },
  {
    theme: 'People & Workplace',
    rooms: {
      sw: { name: 'People Desk', kind: 'support', devices: ['workstation', 'printer'] },
      se: { name: 'Interview Room', kind: 'meeting', devices: ['display', 'ap'] },
      nw: { name: 'Workplace Office', kind: 'office', devices: ['workstation'] },
      ne: { name: 'Team Studio', kind: 'workspace', devices: ['workstation', 'ap', 'display'] },
    },
  },
  {
    theme: 'Research & Data',
    rooms: {
      sw: { name: 'Research Lab', kind: 'office', devices: ['workstation', 'display'] },
      se: { name: 'Seminar Room', kind: 'meeting', devices: ['display', 'ap'] },
      nw: { name: 'Data Office', kind: 'office', devices: ['workstation', 'ap'] },
      ne: { name: 'Data Archive', kind: 'storage', devices: ['nas'] },
    },
  },
  {
    theme: 'Product & Delivery',
    rooms: {
      sw: { name: 'Product Studio', kind: 'workspace', devices: ['workstation', 'ap', 'display'] },
      se: { name: 'Delivery Room', kind: 'meeting', devices: ['display'] },
      nw: { name: 'Product Office', kind: 'office', devices: ['workstation', 'printer'] },
      ne: { name: 'Release Desk', kind: 'support', devices: ['workstation'] },
    },
  },
];

function id(suffix: string): string {
  return `${TOWER_ID_PREFIX}${suffix}`;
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

function dev(
  slot: SlotKey,
  suffix: string,
  name: string,
  kind: BuildingDeviceKind,
  description: string,
  override?: { x: number; z: number },
): DeviceSeed {
  const base = override ?? PLACEMENT[slot][kind];
  if (!base) throw new Error(`missing tower placement for ${kind} in ${slot}`);
  return { suffix, name, kind, x: base.x, z: base.z, description };
}

function deviceSize(seed: DeviceSeed): BuildingSize {
  const base = DEFAULT_SIZE[seed.kind];
  return {
    x: seed.size?.x ?? base.x,
    y: seed.size?.y ?? base.y,
    z: seed.size?.z ?? base.z,
  };
}

function makeDevice(floorId: string, roomId: string, seed: DeviceSeed): BuildingDevice {
  return {
    id: id(`dev-${seed.suffix}`),
    name: seed.name,
    kind: seed.kind,
    floorId,
    roomId,
    position: point(seed.x, seed.y ?? DEFAULT_BASE_Y[seed.kind], seed.z),
    size: deviceSize(seed),
    description: seed.description,
  };
}

function makeSlotRoom(floorId: string, level: number, slot: SlotKey, spec: RoomSpec): BuildingRoom {
  const geo = SLOT_BOUNDS[slot];
  const roomId = id(`room-${level}-${slot}`);
  return {
    id: roomId,
    name: spec.name,
    kind: spec.kind,
    floorId,
    bounds: rect(geo.x1, geo.x2, geo.z1, geo.z2),
    door: { side: geo.doorSide, offset: geo.doorOffset, width: DOOR_WIDTH },
    devices: spec.devices.map((seed) => makeDevice(floorId, roomId, seed)),
  };
}

function makeCorridor(floorId: string, level: number): BuildingRoom {
  return {
    id: id(`room-${level}-corridor`),
    name: level === 0 ? 'L0 Lobby & Circulation' : `L${level} Corridor`,
    kind: 'corridor',
    floorId,
    bounds: { ...CORRIDOR_BOUNDS },
    door: null,
    devices: [],
  };
}

function makeRiser(floorId: string, level: number): BuildingRoom {
  const roomId = id(`room-${level}-riser`);
  const seed: DeviceSeed = {
    suffix: `idf-${level}`,
    name: `L${level} IDF Switch`,
    kind: 'switch',
    x: RISER_BOUNDS.x,
    z: RISER_BOUNDS.z,
    description: `Synthetic L${level} service-riser distribution switch.`,
  };
  return {
    id: roomId,
    name: `L${level} Service Riser`,
    kind: 'riser',
    floorId,
    bounds: { ...RISER_BOUNDS },
    door: { side: 'west', offset: 0, width: DOOR_WIDTH },
    devices: [makeDevice(floorId, roomId, seed)],
  };
}

function makeFloor(level: number, shortName: string, name: string, specs: Record<SlotKey, RoomSpec>): BuildingFloor {
  const floorId = id(`floor-${level}`);
  const floorBounds = rect(-TOWER_WIDTH / 2, TOWER_WIDTH / 2, -TOWER_DEPTH / 2, TOWER_DEPTH / 2);
  return {
    id: floorId,
    name,
    shortName,
    level,
    elevation: level * TOWER_FLOOR_SPACING,
    bounds: floorBounds,
    rooms: [
      makeSlotRoom(floorId, level, 'sw', specs.sw),
      makeSlotRoom(floorId, level, 'se', specs.se),
      makeCorridor(floorId, level),
      makeRiser(floorId, level),
      makeSlotRoom(floorId, level, 'nw', specs.nw),
      makeSlotRoom(floorId, level, 'ne', specs.ne),
    ],
  };
}

function makeProgramFloor(level: number, program: FloorProgram): BuildingFloor {
  const specs = (Object.keys(program.rooms) as SlotKey[]).reduce<Record<SlotKey, RoomSpec>>((acc, slot) => {
    const spec = program.rooms[slot];
    const roomName = `L${level} ${spec.name}`;
    acc[slot] = {
      name: roomName,
      kind: spec.kind,
      devices: spec.devices.map((kind) => {
        const suffix = `l${level}-${slot}-${UPPER_DEVICE_SUFFIX[kind]}`;
        const label = UPPER_DEVICE_LABEL[kind];
        const override = kind === 'nas' ? NAS_PLACEMENT[slot] : undefined;
        return dev(
          slot,
          suffix,
          `${roomName} ${label}`,
          kind,
          `Synthetic ${roomName} ${label.toLowerCase()}.`,
          override,
        );
      }),
    };
    return acc;
  }, {} as Record<SlotKey, RoomSpec>);
  return makeFloor(level, `L${level}`, `L${level} · ${program.theme}`, specs);
}

function makeFloors(): BuildingFloor[] {
  const floors: BuildingFloor[] = [
    makeFloor(0, 'L0', 'L0 · Reception & Meeting', {
      sw: {
        name: 'L0 Reception',
        kind: 'reception',
        devices: [
          dev('sw', 'l0-reception-ws', 'L0 Reception Terminal', 'workstation', 'Synthetic reception-desk workstation.'),
          dev('sw', 'l0-reception-printer', 'L0 Reception Printer', 'printer', 'Synthetic reception badge and document printer.'),
          dev('sw', 'l0-reception-access', 'L0 Lobby Access Controller', 'access-controller', 'Synthetic door-access controller (management only).'),
        ],
      },
      se: {
        name: 'L0 Meeting Room A',
        kind: 'meeting',
        devices: [
          dev('se', 'l0-meeting-a-display', 'L0 Meeting A Display', 'display', 'Synthetic wall display for Meeting Room A.'),
          dev('se', 'l0-meeting-a-ap', 'L0 Meeting A AP', 'ap', 'Synthetic wireless access point for Meeting Room A.'),
        ],
      },
      nw: {
        name: 'L0 Support Desk',
        kind: 'support',
        devices: [
          dev('nw', 'l0-support-ws', 'L0 Support Desk Workstation', 'workstation', 'Synthetic support-desk workstation.'),
        ],
      },
      ne: {
        name: 'L0 Meeting Room B',
        kind: 'meeting',
        devices: [
          dev('ne', 'l0-meeting-b-display', 'L0 Meeting B Display', 'display', 'Synthetic wall display for Meeting Room B.'),
        ],
      },
    }),
    makeFloor(1, 'L1', 'L1 · Design & Project', {
      sw: {
        name: 'L1 Design Studio',
        kind: 'workspace',
        devices: [
          dev('sw', 'l1-design-ws', 'L1 Design Studio Workstation', 'workstation', 'Synthetic design-studio workstation.'),
          dev('sw', 'l1-design-ap', 'L1 Design Studio AP', 'ap', 'Synthetic wireless access point for the design studio.'),
        ],
      },
      se: {
        name: 'L1 Project Room',
        kind: 'meeting',
        devices: [
          dev('se', 'l1-project-display', 'L1 Project Room Display', 'display', 'Synthetic wall display for the project room.'),
        ],
      },
      nw: {
        name: 'L1 Finance Office',
        kind: 'office',
        devices: [
          dev('nw', 'l1-finance-ws', 'L1 Finance Workstation', 'workstation', 'Synthetic finance-office workstation.'),
          dev('nw', 'l1-finance-printer', 'L1 Finance Printer', 'printer', 'Synthetic finance-office printer.'),
        ],
      },
      ne: {
        name: 'L1 Support Office',
        kind: 'support',
        devices: [
          dev('ne', 'l1-support-ws', 'L1 Support Office Workstation', 'workstation', 'Synthetic support-office workstation.'),
        ],
      },
    }),
    makeFloor(2, 'L2', 'L2 · Operations & Support', {
      sw: {
        name: 'L2 Operations Office',
        kind: 'office',
        devices: [
          dev('sw', 'l2-ops-ws', 'L2 Operations Workstation', 'workstation', 'Synthetic operations-office workstation.'),
          dev('sw', 'l2-ops-display', 'L2 Operations Display', 'display', 'Synthetic wall display for the operations office.'),
        ],
      },
      se: {
        name: 'L2 Meeting Room C',
        kind: 'meeting',
        devices: [
          dev('se', 'l2-meeting-c-display', 'L2 Meeting C Display', 'display', 'Synthetic wall display for Meeting Room C.'),
        ],
      },
      nw: {
        name: 'L2 Finance & Records Office',
        kind: 'office',
        devices: [
          dev('nw', 'l2-records-ws', 'L2 Records Workstation', 'workstation', 'Synthetic records-office workstation.'),
        ],
      },
      ne: {
        name: 'L2 Support Desk',
        kind: 'support',
        devices: [
          dev('ne', 'l2-support-ws', 'L2 Support Desk Workstation', 'workstation', 'Synthetic support-desk workstation.'),
        ],
      },
    }),
    makeFloor(3, 'L3', 'L3 · Engineering & Research', {
      sw: {
        name: 'L3 Engineering Office',
        kind: 'office',
        devices: [
          dev('sw', 'l3-engineering-ws', 'L3 Engineering Workstation', 'workstation', 'Synthetic engineering-office workstation.'),
        ],
      },
      se: {
        name: 'L3 Project Room',
        kind: 'meeting',
        devices: [
          dev('se', 'l3-project-display', 'L3 Project Room Display', 'display', 'Synthetic wall display for the project room.'),
        ],
      },
      nw: {
        name: 'L3 Research Office',
        kind: 'office',
        devices: [
          dev('nw', 'l3-research-ws', 'L3 Research Workstation', 'workstation', 'Synthetic research-office workstation.'),
        ],
      },
      ne: {
        name: 'L3 Support Office',
        kind: 'support',
        devices: [
          dev('ne', 'l3-support-ws', 'L3 Support Office Workstation', 'workstation', 'Synthetic support-office workstation.'),
        ],
      },
    }),
    makeFloor(4, 'L4', 'L4 · Client Projects & Planning', {
      sw: {
        name: 'L4 Client Studio',
        kind: 'workspace',
        devices: [
          dev('sw', 'l4-client-ws', 'L4 Client Studio Workstation', 'workstation', 'Synthetic client-studio workstation.'),
          dev('sw', 'l4-client-ap', 'L4 Client Studio AP', 'ap', 'Synthetic wireless access point for the client studio.'),
        ],
      },
      se: {
        name: 'L4 Meeting Room D',
        kind: 'meeting',
        devices: [
          dev('se', 'l4-meeting-d-display', 'L4 Meeting D Display', 'display', 'Synthetic wall display for Meeting Room D.'),
        ],
      },
      nw: {
        name: 'L4 Planning Office',
        kind: 'office',
        devices: [
          dev('nw', 'l4-planning-ws', 'L4 Planning Workstation', 'workstation', 'Synthetic planning-office workstation.'),
          dev('nw', 'l4-planning-printer', 'L4 Planning Printer', 'printer', 'Synthetic planning-office printer.'),
        ],
      },
      ne: {
        name: 'L4 Support Desk',
        kind: 'support',
        devices: [
          dev('ne', 'l4-support-ws', 'L4 Support Desk Workstation', 'workstation', 'Synthetic support-desk workstation.'),
        ],
      },
    }),
    makeFloor(5, 'L5', 'L5 · Research & Records', {
      sw: {
        name: 'L5 Research Lab',
        kind: 'office',
        devices: [
          dev('sw', 'l5-research-ws', 'L5 Research Lab Workstation', 'workstation', 'Synthetic research-lab workstation.'),
        ],
      },
      se: {
        name: 'L5 Project Room',
        kind: 'meeting',
        devices: [
          dev('se', 'l5-project-display', 'L5 Project Room Display', 'display', 'Synthetic wall display for the project room.'),
        ],
      },
      nw: {
        name: 'L5 Records Office',
        kind: 'office',
        devices: [
          dev('nw', 'l5-records-ws', 'L5 Records Workstation', 'workstation', 'Synthetic records-office workstation.'),
        ],
      },
      ne: {
        name: 'L5 Support Office',
        kind: 'support',
        devices: [
          dev('ne', 'l5-support-ws', 'L5 Support Office Workstation', 'workstation', 'Synthetic support-office workstation.'),
        ],
      },
    }),
    makeFloor(6, 'L6', 'L6 · Operations & Engineering', {
      sw: {
        name: 'L6 Operations Studio',
        kind: 'workspace',
        devices: [
          dev('sw', 'l6-ops-ws', 'L6 Operations Studio Workstation', 'workstation', 'Synthetic operations-studio workstation.'),
          dev('sw', 'l6-ops-display', 'L6 Operations Studio Display', 'display', 'Synthetic wall display for the operations studio.'),
        ],
      },
      se: {
        name: 'L6 Meeting Room E',
        kind: 'meeting',
        devices: [
          dev('se', 'l6-meeting-e-display', 'L6 Meeting E Display', 'display', 'Synthetic wall display for Meeting Room E.'),
        ],
      },
      nw: {
        name: 'L6 Engineering Office',
        kind: 'office',
        devices: [
          dev('nw', 'l6-engineering-ws', 'L6 Engineering Workstation', 'workstation', 'Synthetic engineering-office workstation.'),
        ],
      },
      ne: {
        name: 'L6 Support Desk',
        kind: 'support',
        devices: [
          dev('ne', 'l6-support-ws', 'L6 Support Desk Workstation', 'workstation', 'Synthetic support-desk workstation.'),
        ],
      },
    }),
    makeFloor(7, 'L7', 'L7 · Design & Finance', {
      sw: {
        name: 'L7 Design Office',
        kind: 'office',
        devices: [
          dev('sw', 'l7-design-ws', 'L7 Design Workstation', 'workstation', 'Synthetic design-office workstation.'),
          dev('sw', 'l7-design-ap', 'L7 Design Office AP', 'ap', 'Synthetic wireless access point for the design office.'),
        ],
      },
      se: {
        name: 'L7 Project Room',
        kind: 'meeting',
        devices: [
          dev('se', 'l7-project-display', 'L7 Project Room Display', 'display', 'Synthetic wall display for the project room.'),
        ],
      },
      nw: {
        name: 'L7 Finance Office',
        kind: 'office',
        devices: [
          dev('nw', 'l7-finance-ws', 'L7 Finance Workstation', 'workstation', 'Synthetic finance-office workstation.'),
          dev('nw', 'l7-finance-printer', 'L7 Finance Printer', 'printer', 'Synthetic finance-office printer.'),
        ],
      },
      ne: {
        name: 'L7 Planning Office',
        kind: 'office',
        devices: [
          dev('ne', 'l7-planning-ws', 'L7 Planning Workstation', 'workstation', 'Synthetic planning-office workstation.'),
        ],
      },
    }),
    makeFloor(8, 'L8', 'L8 · Operations & Research', {
      sw: {
        name: 'L8 Operations Office',
        kind: 'office',
        devices: [
          dev('sw', 'l8-ops-ws', 'L8 Operations Workstation', 'workstation', 'Synthetic operations-office workstation.'),
          dev('sw', 'l8-ops-display', 'L8 Operations Display', 'display', 'Synthetic wall display for the operations office.'),
        ],
      },
      se: {
        name: 'L8 Meeting Room F',
        kind: 'meeting',
        devices: [
          dev('se', 'l8-meeting-f-display', 'L8 Meeting F Display', 'display', 'Synthetic wall display for Meeting Room F.'),
        ],
      },
      nw: {
        name: 'L8 Research Office',
        kind: 'office',
        devices: [
          dev('nw', 'l8-research-ws', 'L8 Research Workstation', 'workstation', 'Synthetic research-office workstation.'),
        ],
      },
      ne: {
        name: 'L8 Support Desk',
        kind: 'support',
        devices: [
          dev('ne', 'l8-support-ws', 'L8 Support Desk Workstation', 'workstation', 'Synthetic support-desk workstation.'),
        ],
      },
    }),
    makeFloor(9, 'L9', 'L9 · Equipment & Common', {
      sw: {
        name: 'L9 Equipment Room',
        kind: 'equipment',
        devices: [
          dev('sw', 'l9-core-router', 'L9 Core Router', 'router', 'Synthetic demonstration core router.', { x: -5.6, z: -5.2 }),
          dev('sw', 'l9-core-switch', 'L9 Core Switch', 'switch', 'Synthetic demonstration core switch.', { x: -5.6, z: -4.2 }),
          dev('sw', 'l9-file-server', 'L9 File Server', 'server', 'Synthetic demonstration file server.', { x: -4.2, z: -5.2 }),
          dev('sw', 'l9-ups', 'L9 UPS Controller', 'ups', 'Synthetic demonstration UPS management controller.', { x: -3.0, z: -5.2 }),
          dev('sw', 'l9-backup-nas', 'L9 Backup NAS', 'nas', 'Synthetic demonstration backup storage appliance.', { x: -1.9, z: -5.2 }),
        ],
      },
      se: {
        name: 'L9 Common Lounge',
        kind: 'support',
        devices: [
          dev('se', 'l9-common-display', 'L9 Common Lounge Display', 'display', 'Synthetic wall display for the common lounge.'),
          dev('se', 'l9-common-ap', 'L9 Common Lounge AP', 'ap', 'Synthetic wireless access point for the common lounge.'),
        ],
      },
      nw: {
        name: 'L9 Facilities Office',
        kind: 'office',
        devices: [
          dev('nw', 'l9-facilities-ws', 'L9 Facilities Workstation', 'workstation', 'Synthetic facilities-office workstation.'),
        ],
      },
      ne: {
        name: 'L9 Meeting Room G',
        kind: 'meeting',
        devices: [
          dev('ne', 'l9-meeting-g-display', 'L9 Meeting G Display', 'display', 'Synthetic wall display for Meeting Room G.'),
        ],
      },
    }),
  ];
  for (let level = 10; level < TOWER_FLOOR_COUNT - 1; level += 1) {
    floors.push(makeProgramFloor(level, UPPER_FLOOR_PROGRAMS[(level - 10) % UPPER_FLOOR_PROGRAMS.length]));
  }
  floors.push(
    makeFloor(TOWER_FLOOR_COUNT - 1, `L${TOWER_FLOOR_COUNT - 1}`, 'L39 · Sky Commons & Leadership', {
      sw: {
        name: 'L39 Strategy Studio',
        kind: 'workspace',
        devices: [
          dev('sw', 'l39-strategy-ws', 'L39 Strategy Studio Workstation', 'workstation', 'Synthetic strategy-studio workstation.'),
          dev('sw', 'l39-strategy-display', 'L39 Strategy Studio Display', 'display', 'Synthetic wall display for the strategy studio.'),
          dev('sw', 'l39-strategy-ap', 'L39 Strategy Studio AP', 'ap', 'Synthetic wireless access point for the strategy studio.'),
        ],
      },
      se: {
        name: 'L39 Sky Boardroom',
        kind: 'meeting',
        devices: [
          dev('se', 'l39-boardroom-display', 'L39 Sky Boardroom Display', 'display', 'Synthetic wall display for the sky boardroom.'),
          dev('se', 'l39-boardroom-ap', 'L39 Sky Boardroom AP', 'ap', 'Synthetic wireless access point for the sky boardroom.'),
        ],
      },
      nw: {
        name: 'L39 Leadership Office',
        kind: 'office',
        devices: [
          dev('nw', 'l39-leadership-ws', 'L39 Leadership Workstation', 'workstation', 'Synthetic leadership-office workstation.'),
          dev('nw', 'l39-leadership-printer', 'L39 Leadership Printer', 'printer', 'Synthetic leadership-office printer.'),
        ],
      },
      ne: {
        name: 'L39 Sky Lounge',
        kind: 'support',
        devices: [
          dev('ne', 'l39-lounge-display', 'L39 Sky Lounge Display', 'display', 'Synthetic wall display for the sky lounge.'),
          dev('ne', 'l39-lounge-ap', 'L39 Sky Lounge AP', 'ap', 'Synthetic wireless access point for the sky lounge.'),
        ],
      },
    }),
  );
  return floors;
}

function deviceAnchorOf(floor: BuildingFloor, device: BuildingDevice): BuildingPoint {
  return point(device.position.x, floor.elevation + device.position.y + device.size.y, device.position.z);
}

function doorThreshold(room: BuildingRoom): { x: number; z: number } | null {
  const door: BuildingDoor | null = room.door;
  if (!door) return null;
  const { x, z, width, depth } = room.bounds;
  switch (door.side) {
    case 'north':
      return { x: x + door.offset, z: z - depth / 2 };
    case 'south':
      return { x: x + door.offset, z: z + depth / 2 };
    case 'west':
      return { x: x - width / 2, z: z + door.offset };
    case 'east':
      return { x: x + width / 2, z: z + door.offset };
  }
}

function makeLinks(floors: readonly BuildingFloor[]): BuildingLink[] {
  const links: BuildingLink[] = [];
  const entryById = new Map<string, { floor: BuildingFloor; room: BuildingRoom; device: BuildingDevice }>();
  for (const floor of floors) {
    for (const room of floor.rooms) {
      for (const device of room.devices) entryById.set(device.id, { floor, room, device });
    }
  }
  const anchorFor = (deviceId: string): BuildingPoint => {
    const entry = entryById.get(deviceId);
    if (!entry) throw new Error(`missing tower device ${deviceId}`);
    return deviceAnchorOf(entry.floor, entry.device);
  };
  const idfId = (level: number): string => id(`dev-idf-${level}`);
  const addLink = (
    suffix: string,
    name: string,
    fromDeviceId: string,
    toDeviceId: string,
    path: readonly BuildingPoint[],
    riser = false,
  ): void => {
    links.push({
      id: id(`link-${suffix}`),
      name,
      fromDeviceId,
      toDeviceId,
      riser,
      path: cleanPath(path),
    });
  };

  // One explicit floor-local cable from each end device to its floor IDF through its room door.
  for (const floor of floors) {
    const level = floor.level;
    const idf = idfId(level);
    for (const room of floor.rooms) {
      if (room.kind === 'riser' || room.kind === 'corridor') continue;
      for (const device of room.devices) {
        if (device.kind === 'switch' || device.kind === 'router') continue;
        const door = doorThreshold(room);
        if (!door) continue;
        const floorY = floor.elevation + 0.07;
        const suffix = device.id.slice(id('dev-').length);
        addLink(
          `${suffix}-to-idf-${level}`,
          `${device.name} → L${level} IDF Switch`,
          device.id,
          idf,
          [
            anchorFor(device.id),
            point(device.position.x, floorY, device.position.z),
            point(door.x, floorY, door.z),
            point(door.x, floorY, 0),
            point(CORRIDOR_MAX_X - 0.35, floorY, 0),
            point(RISER_BOUNDS.x, floorY, 0),
            anchorFor(idf),
          ],
        );
      }
    }
  }

  // L9 equipment-room hub links: router → core switch → L9 IDF. L9 is a mid-tower hub in the
  // 40-floor stack; use its own elevation rather than the top floor's.
  const router = id('dev-l9-core-router');
  const coreSwitch = id('dev-l9-core-switch');
  const equipmentFloor = entryById.get(router)?.floor ?? floors[floors.length - 1];
  const topElevation = equipmentFloor.elevation;
  addLink(
    'l9-core-router-to-core-switch',
    'L9 Core Router → L9 Core Switch',
    router,
    coreSwitch,
    [
      anchorFor(router),
      point(-5.6, topElevation + 1.55, -5.2),
      point(-5.6, topElevation + 1.55, -4.2),
      anchorFor(coreSwitch),
    ],
  );
  addLink(
    'l9-core-switch-to-idf-9',
    'L9 Core Switch → L9 IDF Switch',
    coreSwitch,
    idfId(9),
    [
      anchorFor(coreSwitch),
      point(-5.6, topElevation + 0.62, -4.2),
      point(-1.2, topElevation + 0.62, -1.2),
      point(-1.2, topElevation + 0.62, 0),
      point(CORRIDOR_MAX_X - 0.35, topElevation + 0.62, 0),
      point(RISER_BOUNDS.x, topElevation + 0.62, 0),
      anchorFor(idfId(9)),
    ],
  );

  // Vertical riser cables join consecutive floor IDF switches along the same riser axis.
  for (let level = floors.length - 1; level >= 1; level -= 1) {
    const higher = idfId(level);
    const lower = idfId(level - 1);
    addLink(
      `idf-${level}-to-idf-${level - 1}`,
      `L${level} IDF → L${level - 1} IDF (riser)`,
      higher,
      lower,
      [anchorFor(higher), anchorFor(lower)],
      true,
    );
  }

  return links;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

/** Builds a fresh deterministic, deeply frozen Aster Tower model instance. */
export function buildTowerModel(): BuildingModel {
  const floors = makeFloors();
  const links = makeLinks(floors);
  const model: BuildingModel = {
    id: id('aster-tower'),
    name: 'Aster Tower',
    title: 'Aster Tower — Fictional High-Rise Demonstration',
    note: 'Fictional 40-floor office tower and synthetic inventory for visualization. Not a real building, not a real site, and not an actual floor plan or network.',
    bounds: {
      width: TOWER_WIDTH,
      depth: TOWER_DEPTH,
      slabThickness: TOWER_SLAB_THICKNESS,
      wallHeight: TOWER_WALL_HEIGHT,
      floorSpacing: TOWER_FLOOR_SPACING,
    },
    riser: { ...RISER_BOUNDS },
    floors,
    links,
  };
  return deepFreeze(model);
}

export const TOWER_MODEL: BuildingModel = buildTowerModel();
