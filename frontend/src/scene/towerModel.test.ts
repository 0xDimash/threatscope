/**
 * Tests for the deterministic fictional Aster Tower high-rise model.
 * Run from `frontend/`: npm test -- towerModel
 */
import {
  deviceAnchor,
  deviceAnchorFor,
  findDevice,
  findFloor,
  hasFloorAbove,
  type BuildingDevice,
  type BuildingFloor,
  type BuildingPoint,
  type BuildingRoom,
} from './buildingModel';
import {
  TOWER_FLOOR_COUNT,
  TOWER_ID_PREFIX,
  TOWER_MODEL,
  buildTowerModel,
} from './towerModel';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

function dist(a: BuildingPoint, b: BuildingPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function near(a: number, b: number, eps = 1e-6): boolean {
  return Math.abs(a - b) <= eps;
}

function deepFrozen(value: unknown): boolean {
  if (value && typeof value === 'object') {
    if (!Object.isFrozen(value)) return false;
    return Object.values(value as Record<string, unknown>).every(deepFrozen);
  }
  return true;
}

const EXPECTED_ROOM_KINDS = new Set([
  'reception', 'office', 'workspace', 'meeting', 'support', 'storage', 'equipment', 'riser', 'corridor',
]);
const EXPECTED_DEVICE_KINDS = new Set([
  'workstation', 'display', 'ap', 'switch', 'router', 'server', 'nas', 'printer', 'access-controller', 'ups',
]);

function doorThresholdOf(room: BuildingRoom): { x: number; z: number } | null {
  const door = room.door;
  if (!door) return null;
  const { x, z, width, depth } = room.bounds;
  if (door.side === 'north') return { x: x + door.offset, z: z - depth / 2 };
  if (door.side === 'south') return { x: x + door.offset, z: z + depth / 2 };
  if (door.side === 'west') return { x: x - width / 2, z: z + door.offset };
  return { x: x + width / 2, z: z + door.offset };
}

const m = TOWER_MODEL;

// Determinism, deep freeze, metadata and tower massing
{
  const freshA = buildTowerModel();
  const freshB = buildTowerModel();
  check('tower builder is deterministic', JSON.stringify(freshA) === JSON.stringify(freshB));
  check('TOWER_MODEL matches a fresh build', JSON.stringify(m) === JSON.stringify(freshA));
  check('model is deeply frozen at every level', deepFrozen(m) && Object.isFrozen(m.links[0].path[0]));
  let mutationRejected = false;
  try {
    (m.floors as unknown as BuildingFloor[]).push(m.floors[0]);
  } catch {
    mutationRejected = true;
  }
  check('frozen model rejects mutation', mutationRejected && m.floors.length === 40);
  check(
    'model exposes fictional tower identity and disclaimer',
    m.name === 'Aster Tower' &&
      m.title.includes(m.name) &&
      /fictional|synthetic/i.test(m.note) &&
      /not a real/i.test(m.note) &&
      !/almaty/i.test(`${m.name} ${m.title} ${m.note}`),
  );
  check(
    'model has forty floors L0..L39 with ordered levels and names',
    m.floors.length === TOWER_FLOOR_COUNT &&
      m.floors.length === 40 &&
      m.floors.every((f, i) => f.level === i && f.shortName === `L${i}` && f.name.includes(f.shortName)),
  );
  const spacing = m.bounds.floorSpacing;
  check(
    'tall narrow footprint and tower floor spacing',
    m.bounds.width === 14 &&
      m.bounds.depth === 12 &&
      spacing >= 3.8 &&
      spacing <= 4.2 &&
      m.bounds.slabThickness > 0 &&
      m.bounds.wallHeight > 0,
    `${m.bounds.width}x${m.bounds.depth}, spacing ${spacing}`,
  );
  check(
    'floor elevations follow level * spacing',
    m.floors.every((f) => near(f.elevation, f.level * spacing, 1e-9)),
  );
}

// IDs, supported kinds, room programme and bounded counts
{
  const allIds: string[] = [m.id];
  for (const floor of m.floors) {
    allIds.push(floor.id);
    for (const room of floor.rooms) {
      allIds.push(room.id);
      for (const device of room.devices) allIds.push(device.id);
    }
  }
  for (const link of m.links) allIds.push(link.id);
  check('all model ids are unique', new Set(allIds).size === allIds.length);
  check('all model ids use the tower prefix', allIds.every((value) => value.startsWith(TOWER_ID_PREFIX)));

  const devices = m.floors.flatMap((f) => f.rooms.flatMap((r) => r.devices));
  const deviceIds = devices.map((d) => d.id);
  check('device ids use the tower dev prefix and are unique', new Set(deviceIds).size === deviceIds.length && deviceIds.every((value) => value.startsWith(`${TOWER_ID_PREFIX}dev-`)));
  check('link ids use the tower link prefix and are unique', new Set(m.links.map((l) => l.id)).size === m.links.length && m.links.every((l) => l.id.startsWith(`${TOWER_ID_PREFIX}link-`)));
  check('device count is bounded for forty floors between 250 and 380', devices.length >= 250 && devices.length <= 380, `devices=${devices.length}, links=${m.links.length}`);
  check('forty floors each carry six rooms', m.floors.every((f) => f.rooms.length === 6));
  check('all rooms and devices use supported kinds',
    m.floors.every((f) => f.rooms.every((r) => EXPECTED_ROOM_KINDS.has(r.kind) && r.devices.every((d) => EXPECTED_DEVICE_KINDS.has(d.kind)))),
  );
  const usedKinds = new Set(devices.map((d) => d.kind));
  check('every supported device kind appears in the tower', [...EXPECTED_DEVICE_KINDS].every((kind) => usedKinds.has(kind as BuildingDevice['kind'])));

  const kindsOn = (level: number): Set<string> => new Set(m.floors[level].rooms.map((r) => r.kind));
  check('ground floor provides reception and meeting rooms', kindsOn(0).has('reception') && kindsOn(0).has('meeting'));
  check(
    'top floor L39 provides sky-common support, meeting and office/workspace rooms',
    kindsOn(39).has('support') &&
      kindsOn(39).has('meeting') &&
      (kindsOn(39).has('office') || kindsOn(39).has('workspace')),
  );
  check('L9 remains the mid-tower equipment hub', kindsOn(9).has('equipment') && kindsOn(9).has('support'));
  let upperProgrammeOk = true;
  for (let level = 1; level <= 38; level += 1) {
    const kinds = kindsOn(level);
    if (!(kinds.has('office') || kinds.has('workspace')) || !(kinds.has('support') || kinds.has('meeting'))) upperProgrammeOk = false;
  }
  check('upper floors combine offices/workspaces with support or project rooms', upperProgrammeOk);
  check('project rooms appear on upper floors', m.floors.slice(1).some((f) => f.rooms.some((r) => /project room/i.test(r.name) && r.kind === 'meeting')));
  const upperFloors = m.floors.slice(10);
  const upperThemes = new Set(upperFloors.map((f) => f.name.split('·')[1]?.trim() ?? ''));
  check('generated upper floors rotate through varied office categories', upperThemes.size >= 6, `${upperThemes.size} categories`);
  const upperDevices = upperFloors.flatMap((f) => f.rooms.flatMap((r) => r.devices));
  const upperKinds = new Set(upperDevices.map((d) => d.kind));
  check(
    'upper floors carry representative office devices, not only core equipment',
    ['workstation', 'display', 'ap', 'printer', 'nas', 'switch'].every((kind) => upperKinds.has(kind as BuildingDevice['kind'])) &&
      upperDevices.filter((d) => d.kind === 'workstation').length >= 30,
    `${upperDevices.length} upper devices`,
  );
  const legacyIds = [
    'floor-0', 'floor-9', 'room-0-sw', 'room-9-ne', 'room-9-corridor', 'room-9-riser',
    'dev-l0-reception-ws', 'dev-l5-research-ws', 'dev-l9-core-router', 'dev-l9-core-switch',
    'dev-l9-file-server', 'dev-idf-0', 'dev-idf-9',
  ].map((suffix) => `${TOWER_ID_PREFIX}${suffix}`);
  const modelIds = new Set(allIds);
  check('existing L0-L9 room/device fixture ids remain stable', legacyIds.every((value) => modelIds.has(value)));
  check(
    'existing L0-L9 evidence links remain stable',
    [
      'link-l0-reception-ws-to-idf-0',
      'link-l9-file-server-to-idf-9',
      'link-l9-core-router-to-core-switch',
      'link-l9-core-switch-to-idf-9',
      'link-idf-9-to-idf-8',
      'link-idf-1-to-idf-0',
      'link-idf-39-to-idf-38',
    ].every((suffix) => m.links.some((linkItem) => linkItem.id === `${TOWER_ID_PREFIX}${suffix}`)),
  );
}

// Geometry: floors tile without gaps/overlaps, doors open to the corridor, riser is vertical
{
  let roomsOk = true;
  let devicesOk = true;
  let doorsOk = true;
  let corridorsOk = true;
  let risersOk = true;
  let overlapsOk = true;
  const details: string[] = [];
  let firstCorridor: BuildingRoom['bounds'] | null = null;
  let corridorMinX = 0;
  let corridorMaxX = 0;
  let corridorMinZ = 0;
  let corridorMaxZ = 0;

  for (const floor of m.floors) {
    const fb = floor.bounds;
    const fx1 = fb.x - fb.width / 2;
    const fx2 = fb.x + fb.width / 2;
    const fz1 = fb.z - fb.depth / 2;
    const fz2 = fb.z + fb.depth / 2;
    const corridors = floor.rooms.filter((r) => r.kind === 'corridor');
    const risers = floor.rooms.filter((r) => r.kind === 'riser');
    const corridor = corridors[0];
    const riser = risers[0];
    if (corridors.length !== 1 || !corridor || corridor.door !== null || corridor.devices.length !== 0) {
      corridorsOk = false;
      details.push(`corridor L${floor.level}`);
    }
    if (corridor) {
      const cb = corridor.bounds;
      if (!firstCorridor) {
        firstCorridor = cb;
        corridorMinX = cb.x - cb.width / 2;
        corridorMaxX = cb.x + cb.width / 2;
        corridorMinZ = cb.z - cb.depth / 2;
        corridorMaxZ = cb.z + cb.depth / 2;
      } else if (
        !near(cb.x, firstCorridor.x) || !near(cb.z, firstCorridor.z) ||
        !near(cb.width, firstCorridor.width) || !near(cb.depth, firstCorridor.depth)
      ) {
        corridorsOk = false;
        details.push(`corridor alignment L${floor.level}`);
      }
    }
    if (risers.length !== 1 || !riser) {
      risersOk = false;
      details.push(`riser count L${floor.level}`);
    } else {
      const rb = riser.bounds;
      if (!near(rb.x, m.riser.x) || !near(rb.z, m.riser.z) || !near(rb.width, m.riser.width) || !near(rb.depth, m.riser.depth)) {
        risersOk = false;
        details.push(`riser bounds L${floor.level}`);
      }
      if (
        riser.door?.side !== 'west' || riser.door.offset !== 0 ||
        riser.devices.length !== 1 ||
        riser.devices[0].id !== `${TOWER_ID_PREFIX}dev-idf-${floor.level}` ||
        riser.devices[0].kind !== 'switch' ||
        riser.devices[0].roomId !== riser.id
      ) {
        risersOk = false;
        details.push(`riser equipment L${floor.level}`);
      }
    }

    let area = 0;
    for (const room of floor.rooms) {
      const rb = room.bounds;
      const rx1 = rb.x - rb.width / 2;
      const rx2 = rb.x + rb.width / 2;
      const rz1 = rb.z - rb.depth / 2;
      const rz2 = rb.z + rb.depth / 2;
      area += rb.width * rb.depth;
      if (rb.width <= 0 || rb.depth <= 0 || rx1 < fx1 - 1e-6 || rx2 > fx2 + 1e-6 || rz1 < fz1 - 1e-6 || rz2 > fz2 + 1e-6) {
        roomsOk = false;
        details.push(`room bounds ${room.id}`);
      }
      if (room.kind !== 'corridor' && !room.door) {
        doorsOk = false;
        details.push(`missing door ${room.id}`);
      }
      if (room.door) {
        const { side, offset, width } = room.door;
        const span = side === 'north' || side === 'south' ? rb.width : rb.depth;
        if (width <= 0 || width / 2 + Math.abs(offset) > span / 2 + 1e-6) {
          doorsOk = false;
          details.push(`door fit ${room.id}`);
        }
        const threshold = doorThresholdOf(room);
        if (
          !threshold ||
          threshold.x < corridorMinX - 1e-6 || threshold.x > corridorMaxX + 1e-6 ||
          threshold.z < corridorMinZ - 1e-6 || threshold.z > corridorMaxZ + 1e-6
        ) {
          doorsOk = false;
          details.push(`door off corridor ${room.id}`);
        } else if (room.kind === 'riser') {
          if (side !== 'west' || offset !== 0 || !near(threshold.x, corridorMaxX) || !near(threshold.z, (corridorMinZ + corridorMaxZ) / 2)) {
            doorsOk = false;
            details.push(`riser door ${room.id}`);
          }
        } else if (room.kind !== 'corridor') {
          const onCorridorEdgeZ = near(threshold.z, corridorMinZ) || near(threshold.z, corridorMaxZ);
          if ((side !== 'north' && side !== 'south') || !onCorridorEdgeZ) {
            doorsOk = false;
            details.push(`room door ${room.id}`);
          }
        }
      }
      for (const device of room.devices) {
        const { x, y, z } = device.position;
        const { x: sx, y: sy, z: sz } = device.size;
        if (sx <= 0 || sy <= 0 || sz <= 0) devicesOk = false;
        if (
          x - sx / 2 < rx1 - 1e-6 || x + sx / 2 > rx2 + 1e-6 ||
          z - sz / 2 < rz1 - 1e-6 || z + sz / 2 > rz2 + 1e-6
        ) {
          devicesOk = false;
          details.push(`device outside room ${device.id}`);
        }
        if (y < -1e-9 || y + sy > 2.8 + 1e-6) {
          devicesOk = false;
          details.push(`device height ${device.id}`);
        }
        if (device.floorId !== floor.id || device.roomId !== room.id) {
          devicesOk = false;
          details.push(`device ownership ${device.id}`);
        }
      }
    }
    if (!near(area, fb.width * fb.depth)) {
      roomsOk = false;
      details.push(`floor tiling L${floor.level}`);
    }
    for (let i = 0; i < floor.rooms.length; i += 1) {
      for (let j = i + 1; j < floor.rooms.length; j += 1) {
        const a = floor.rooms[i].bounds;
        const b = floor.rooms[j].bounds;
        const overlapX = Math.min(a.x + a.width / 2, b.x + b.width / 2) - Math.max(a.x - a.width / 2, b.x - b.width / 2);
        const overlapZ = Math.min(a.z + a.depth / 2, b.z + b.depth / 2) - Math.max(a.z - a.depth / 2, b.z - b.depth / 2);
        if (overlapX > 1e-6 && overlapZ > 1e-6) {
          roomsOk = false;
          details.push(`room overlap L${floor.level}`);
        }
      }
    }
    const floorDevices = floor.rooms.flatMap((r) => r.devices);
    for (let i = 0; i < floorDevices.length; i += 1) {
      for (let j = i + 1; j < floorDevices.length; j += 1) {
        const a = floorDevices[i];
        const b = floorDevices[j];
        const overlapX = Math.min(a.position.x + a.size.x / 2, b.position.x + b.size.x / 2) - Math.max(a.position.x - a.size.x / 2, b.position.x - b.size.x / 2);
        const overlapY = Math.min(a.position.y + a.size.y, b.position.y + b.size.y) - Math.max(a.position.y, b.position.y);
        const overlapZ = Math.min(a.position.z + a.size.z / 2, b.position.z + b.size.z / 2) - Math.max(a.position.z - a.size.z / 2, b.position.z - b.size.z / 2);
        if (overlapX > 1e-6 && overlapY > 1e-6 && overlapZ > 1e-6) {
          overlapsOk = false;
          details.push(`device overlap ${a.id}/${b.id}`);
        }
      }
    }
  }
  check('rooms tile each floor without gaps or overlaps', roomsOk && overlapsOk, details.slice(0, 5).join('; '));
  check('every device sits inside its room footprint and believable height', devicesOk, details.slice(0, 5).join('; '));
  check('every room door fits its wall and opens onto the corridor', doorsOk, details.slice(0, 5).join('; '));
  check('each floor has one aligned corridor room', corridorsOk, details.slice(0, 5).join('; '));
  check('each floor has one aligned riser with a floor IDF switch and west door', risersOk, details.slice(0, 5).join('; '));
}

// Link geometry: exact anchors, continuity, corridor routing, monotonically ordered floor paths, shared riser
{
  const entryById = new Map<string, { floor: BuildingFloor; room: BuildingRoom; device: BuildingDevice }>();
  for (const floor of m.floors) {
    for (const room of floor.rooms) {
      for (const device of room.devices) entryById.set(device.id, { floor, room, device });
    }
  }
  const anchorOf = (deviceId: string): BuildingPoint | null => {
    const entry = entryById.get(deviceId);
    return entry ? deviceAnchorFor(entry.floor, entry.device) : null;
  };

  let endpointsOk = true;
  let anchorsOk = true;
  let finiteOk = true;
  let orderOk = true;
  let localBoundsOk = true;
  let monotonicOk = true;
  let riserLinksOk = true;
  let riserGeometryOk = true;
  const details: string[] = [];
  const riserLinks = m.links.filter((l) => l.riser);

  for (const link of m.links) {
    const from = entryById.get(link.fromDeviceId);
    const to = entryById.get(link.toDeviceId);
    if (!from || !to || link.fromDeviceId === link.toDeviceId) {
      endpointsOk = false;
      details.push(`endpoints ${link.id}`);
      continue;
    }
    const fromAnchor = deviceAnchorFor(from.floor, from.device);
    const toAnchor = deviceAnchorFor(to.floor, to.device);
    const modelFrom = deviceAnchor(m, link.fromDeviceId);
    const modelTo = deviceAnchor(m, link.toDeviceId);
    if (!modelFrom || !modelTo || dist(modelFrom, fromAnchor) > 1e-9 || dist(modelTo, toAnchor) > 1e-9) {
      anchorsOk = false;
      details.push(`model anchor mismatch ${link.id}`);
    }
    if (link.path.length < 2) {
      anchorsOk = false;
      details.push(`short path ${link.id}`);
      continue;
    }
    const first = link.path[0];
    const last = link.path[link.path.length - 1];
    if (dist(first, fromAnchor) > 1e-9 || dist(last, toAnchor) > 1e-9) {
      anchorsOk = false;
      details.push(`path anchor mismatch ${link.id}`);
    }
    for (let i = 0; i < link.path.length; i += 1) {
      const p = link.path[i];
      if (![p.x, p.y, p.z].every(Number.isFinite)) {
        finiteOk = false;
        details.push(`non-finite ${link.id}`);
      }
      if (i > 0 && dist(p, link.path[i - 1]) < 1e-6) {
        orderOk = false;
        details.push(`duplicate anchor ${link.id}`);
      }
      if (i > 0 && p.x < link.path[i - 1].x - 1e-6) {
        monotonicOk = false;
        details.push(`backtrack x ${link.id}`);
      }
    }
    if (link.riser) {
      const fromIsIdf = from.device.kind === 'switch' && new RegExp(`^${TOWER_ID_PREFIX}dev-idf-\\d+$`).test(from.device.id);
      const toIsIdf = to.device.kind === 'switch' && new RegExp(`^${TOWER_ID_PREFIX}dev-idf-\\d+$`).test(to.device.id);
      if (!fromIsIdf || !toIsIdf || from.floor.level !== to.floor.level + 1) {
        riserLinksOk = false;
        details.push(`riser endpoints ${link.id}`);
      }
      // Vertical riser links keep constant x/z on the shared schematic riser axis and move monotonically in y.
      const ys = link.path.map((p) => p.y);
      let monotonicY = true;
      for (let i = 1; i < ys.length; i += 1) {
        if (Math.abs(ys[i] - ys[i - 1]) < 1e-6 || Math.sign(ys[i] - ys[i - 1]) !== Math.sign(ys[1] - ys[0])) monotonicY = false;
      }
      const rd = m.riser;
      const insideRiser = link.path.every((p) =>
        Math.abs(p.x - rd.x) <= 1e-6 &&
        Math.abs(p.z - rd.z) <= 1e-6 &&
        p.x >= rd.x - rd.width / 2 - 1e-6 && p.x <= rd.x + rd.width / 2 + 1e-6 &&
        p.z >= rd.z - rd.depth / 2 - 1e-6 && p.z <= rd.z + rd.depth / 2 + 1e-6,
      );
      const span = Math.max(...ys) - Math.min(...ys);
      if (!monotonicY || !insideRiser || span < m.bounds.floorSpacing - 1e-6) {
        riserGeometryOk = false;
        details.push(`riser geometry ${link.id}`);
      }
    } else {
      if (from.floor.level !== to.floor.level) {
        localBoundsOk = false;
        details.push(`floor-local crosses floor ${link.id}`);
      }
      const fb = from.floor.bounds;
      const elev = from.floor.elevation;
      for (const p of link.path) {
        if (
          p.x < fb.x - fb.width / 2 - 1e-6 || p.x > fb.x + fb.width / 2 + 1e-6 ||
          p.z < fb.z - fb.depth / 2 - 1e-6 || p.z > fb.z + fb.depth / 2 + 1e-6 ||
          p.y < elev - 1e-6 || p.y > elev + 2.8 + 1e-6
        ) {
          localBoundsOk = false;
          details.push(`floor-local bounds ${link.id}`);
        }
      }
    }
  }
  check('every link has distinct known endpoints', endpointsOk, details.slice(0, 5).join('; '));
  check('every link path starts and ends exactly on deviceAnchorFor anchors', anchorsOk && finiteOk, details.slice(0, 5).join('; '));
  check('every path is ordered, continuous and free of consecutive duplicates', orderOk);
  check('floor-local paths stay inside their floor and x never backtracks', localBoundsOk && monotonicOk, details.slice(0, 5).join('; '));
  check('riser links climb consecutive IDF switches on the shared riser axis', riserLinksOk && riserGeometryOk && riserLinks.length === TOWER_FLOOR_COUNT - 1, `riserLinks=${riserLinks.length}`);

  const linkedDevices = new Set<string>();
  for (const link of m.links) {
    linkedDevices.add(link.fromDeviceId);
    linkedDevices.add(link.toDeviceId);
  }
  check('every device participates in at least one explicit link', [...entryById.keys()].every((deviceId) => linkedDevices.has(deviceId)));

  // Each end device has one explicit cable through its room door and corridor to its floor IDF.
  let autoLinksOk = true;
  let autoCount = 0;
  for (const floor of m.floors) {
    const idfId = `${TOWER_ID_PREFIX}dev-idf-${floor.level}`;
    const idfAnchor = anchorOf(idfId);
    for (const room of floor.rooms) {
      if (room.kind === 'riser' || room.kind === 'corridor') continue;
      for (const device of room.devices) {
        if (device.kind === 'switch' || device.kind === 'router') continue;
        const matches = m.links.filter((l) => l.fromDeviceId === device.id && l.toDeviceId === idfId && !l.riser);
        if (matches.length !== 1 || !idfAnchor) {
          autoLinksOk = false;
          details.push(`auto link ${device.id}`);
          continue;
        }
        autoCount += 1;
        const link = matches[0];
        const door = doorThresholdOf(room);
        const floorY = floor.elevation + 0.07;
        if (!door || link.path.length < 5) {
          autoLinksOk = false;
          details.push(`auto path short ${device.id}`);
          continue;
        }
        const deviceCenterFloor = { x: device.position.x, y: floorY, z: device.position.z };
        const doorPoint = { x: door.x, y: floorY, z: door.z };
        const corridorEntry = { x: door.x, y: floorY, z: 0 };
        const riserApproach = link.path[link.path.length - 2];
        if (
          dist(link.path[0], deviceAnchorFor(floor, device)) > 1e-9 ||
          dist(link.path[1], deviceCenterFloor) > 1e-9 ||
          dist(link.path[2], doorPoint) > 1e-9 ||
          dist(link.path[3], corridorEntry) > 1e-9 ||
          device.position.x > door.x + 1e-9 ||
          !near(riserApproach.x, m.riser.x) || !near(riserApproach.y, floorY) || !near(riserApproach.z, 0) ||
          dist(link.path[link.path.length - 1], idfAnchor) > 1e-9
        ) {
          autoLinksOk = false;
          details.push(`auto path route ${device.id}`);
        }
        for (let i = 3; i < link.path.length - 1; i += 1) {
          const p = link.path[i];
          if (!near(p.y, floorY) || !near(p.z, 0) || p.x < door.x - 1e-6 || p.x > m.riser.x + 1e-6) {
            autoLinksOk = false;
            details.push(`auto corridor point ${device.id}`);
          }
        }
      }
    }
  }
  check('every end device has one explicit corridor/door link to its floor IDF', autoLinksOk && autoCount >= 270, `autoLinks=${autoCount}; ${details.slice(0, 5).join('; ')}`);

  const routerId = `${TOWER_ID_PREFIX}dev-l9-core-router`;
  const coreSwitchId = `${TOWER_ID_PREFIX}dev-l9-core-switch`;
  const idf9Id = `${TOWER_ID_PREFIX}dev-idf-9`;
  const routerToSwitch = m.links.find((l) => l.fromDeviceId === routerId && l.toDeviceId === coreSwitchId && !l.riser);
  const switchToIdf = m.links.find((l) => l.fromDeviceId === coreSwitchId && l.toDeviceId === idf9Id && !l.riser);
  const routerAnchor = anchorOf(routerId);
  const coreSwitchAnchor = anchorOf(coreSwitchId);
  const idf9Anchor = anchorOf(idf9Id);
  check(
    'L9 equipment hub has explicit router → core switch → IDF cables',
    Boolean(
      routerToSwitch && switchToIdf && routerAnchor && coreSwitchAnchor && idf9Anchor &&
        routerToSwitch.path.length >= 3 &&
        dist(routerToSwitch.path[0], routerAnchor) <= 1e-9 &&
        dist(routerToSwitch.path[routerToSwitch.path.length - 1], coreSwitchAnchor) <= 1e-9 &&
        dist(switchToIdf.path[0], coreSwitchAnchor) <= 1e-9 &&
        dist(switchToIdf.path[switchToIdf.path.length - 1], idf9Anchor) <= 1e-9,
    ),
  );
}

// Existing generic lookups still work with the tower model
{
  const floor9 = findFloor(m, `${TOWER_ID_PREFIX}floor-9`);
  check('findFloor locates L9 with preserved elevation metadata', Boolean(floor9 && floor9.level === 9 && floor9.shortName === 'L9' && floor9.elevation === 36));
  const floor19 = findFloor(m, `${TOWER_ID_PREFIX}floor-19`);
  const floor39 = findFloor(m, `${TOWER_ID_PREFIX}floor-39`);
  check(
    'findFloor locates L19 and top floor L39 at forty-floor elevations',
    Boolean(
      floor19 && floor19.level === 19 && floor19.shortName === 'L19' && floor19.elevation === 76 &&
        floor39 && floor39.level === 39 && floor39.shortName === 'L39' && floor39.elevation === 156,
    ),
  );
  const topIdf = findDevice(m, `${TOWER_ID_PREFIX}dev-idf-39`);
  check('findDevice locates the L39 riser switch', Boolean(topIdf && topIdf.floor.level === 39 && topIdf.room.kind === 'riser' && topIdf.device.kind === 'switch'));
  const anchor = deviceAnchor(m, `${TOWER_ID_PREFIX}dev-idf-39`);
  const exact = topIdf ? deviceAnchorFor(topIdf.floor, topIdf.device) : null;
  check('generic deviceAnchor agrees with deviceAnchorFor', Boolean(anchor && exact && dist(anchor, exact) <= 1e-9));
  check('hasFloorAbove reflects the forty-floor stack', hasFloorAbove(m, 0) && hasFloorAbove(m, 19) && hasFloorAbove(m, 38) && !hasFloorAbove(m, 39));
}

if (failures > 0) throw new Error(`${failures} tower model test(s) failed`);
console.log('all tower model checks passed');
