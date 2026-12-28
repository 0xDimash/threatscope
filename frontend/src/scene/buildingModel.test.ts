/**
 * Tests for the deterministic fictional building model and geometry.
 * Run from `frontend/`: npm test
 */
import {
  BUILDING_MODEL,
  BUILDING_ID_PREFIX,
  buildBuildingModel,
  deviceAnchor,
  findDevice,
  findFloor,
  findRoom,
  hasFloorAbove,
  type BuildingPoint,
} from './buildingModel';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

function dist(a: BuildingPoint, b: BuildingPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

// Determinism and shape
{
  const a = buildBuildingModel();
  const b = buildBuildingModel();
  check('model builder is deterministic', JSON.stringify(a) === JSON.stringify(b));
  check('model exposes name and title', a.name.length > 0 && a.title.includes(a.name));
  check('model has three floors L0..L2', a.floors.length === 3 && a.floors.every((f, i) => f.level === i));
  check('floor elevations follow spacing', a.floors.every((f) => Math.abs(f.elevation - f.level * a.bounds.floorSpacing) < 1e-9));
  check('fictional disclaimer present', /fictional|synthetic/i.test(a.note));
}

// IDs: unique and demo-prefixed
{
  const m = BUILDING_MODEL;
  const ids: string[] = [m.id];
  for (const floor of m.floors) {
    ids.push(floor.id);
    for (const room of floor.rooms) {
      ids.push(room.id);
      for (const device of room.devices) ids.push(device.id);
    }
  }
  for (const link of m.links) ids.push(link.id);
  check('all model ids are unique', new Set(ids).size === ids.length);
  check('all model ids use the demo-building prefix', ids.every((id) => id.startsWith(BUILDING_ID_PREFIX)));
  const deviceIds = m.floors.flatMap((f) => f.rooms.flatMap((r) => r.devices.map((d) => d.id)));
  check('device ids all start with demo-building-dev-', deviceIds.every((id) => id.startsWith(`${BUILDING_ID_PREFIX}dev-`)));
  check('model has a useful number of rooms and devices', m.floors.every((f) => f.rooms.length >= 9) && deviceIds.length >= 50);
}

// Physical coherence: rooms tile floor, devices inside their rooms
{
  const m = BUILDING_MODEL;
  let roomsOk = true;
  let devicesOk = true;
  let wallsOk = true;
  let floorsOk = true;
  for (const floor of m.floors) {
    const fb = floor.bounds;
    const fx1 = fb.x - fb.width / 2;
    const fx2 = fb.x + fb.width / 2;
    const fz1 = fb.z - fb.depth / 2;
    const fz2 = fb.z + fb.depth / 2;
    let area = 0;
    for (const room of floor.rooms) {
      const rx1 = room.bounds.x - room.bounds.width / 2;
      const rx2 = room.bounds.x + room.bounds.width / 2;
      const rz1 = room.bounds.z - room.bounds.depth / 2;
      const rz2 = room.bounds.z + room.bounds.depth / 2;
      area += room.bounds.width * room.bounds.depth;
      if (room.bounds.width <= 0 || room.bounds.depth <= 0) wallsOk = false;
      if (rx1 < fx1 - 1e-6 || rx2 > fx2 + 1e-6 || rz1 < fz1 - 1e-6 || rz2 > fz2 + 1e-6) roomsOk = false;
      if (room.door) {
        const { side, offset, width } = room.door;
        const span = side === 'north' || side === 'south' ? room.bounds.width : room.bounds.depth;
        if (width <= 0 || Math.abs(offset) + width / 2 > span / 2 + 1e-6) wallsOk = false;
      }
      for (const device of room.devices) {
        const { x, y, z } = device.position;
        const { x: sx, y: sy, z: sz } = device.size;
        if (x - sx / 2 < rx1 - 1e-6 || x + sx / 2 > rx2 + 1e-6 || z - sz / 2 < rz1 - 1e-6 || z + sz / 2 > rz2 + 1e-6) {
          devicesOk = false;
        }
        if (y < 0 || y + sy > 2.8) floorsOk = false;
        if (device.floorId !== floor.id || device.roomId !== room.id) devicesOk = false;
      }
    }
    if (Math.abs(area - fb.width * fb.depth) > 1e-6) roomsOk = false;
    // No two rooms on a floor overlap.
    for (let i = 0; i < floor.rooms.length; i += 1) {
      for (let j = i + 1; j < floor.rooms.length; j += 1) {
        const a = floor.rooms[i].bounds;
        const b = floor.rooms[j].bounds;
        const overlapX = Math.min(a.x + a.width / 2, b.x + b.width / 2) - Math.max(a.x - a.width / 2, b.x - b.width / 2);
        const overlapZ = Math.min(a.z + a.depth / 2, b.z + b.depth / 2) - Math.max(a.z - a.depth / 2, b.z - b.depth / 2);
        if (overlapX > 1e-6 && overlapZ > 1e-6) roomsOk = false;
      }
    }
  }
  check('rooms tile their floor without gaps or overlaps', roomsOk);
  check('every device sits inside its room footprint', devicesOk);
  check('doors fit their walls and devices sit within believable heights', wallsOk && floorsOk);
}

// Riser column is vertically aligned on all three floors and holds an IDF switch per floor.
{
  const m = BUILDING_MODEL;
  const riserRooms = m.floors.map((f) => f.rooms.find((r) => r.kind === 'riser'));
  check('every floor has one riser room', riserRooms.every(Boolean));
  check('riser rooms share the same plan position', riserRooms.every((r) => r && r.bounds.x === m.riser.x && r.bounds.z === m.riser.z));
  check('riser rooms each carry their floor IDF switch', riserRooms.every((r, i) => r && r.devices.length === 1 && r.devices[0].id === `${BUILDING_ID_PREFIX}dev-idf-${i}`));
}

// Links: explicit cable anchors match device anchors, endpoints exist, path is continuous and finite
{
  const m = BUILDING_MODEL;
  const deviceIds = new Set(m.floors.flatMap((f) => f.rooms.flatMap((r) => r.devices.map((d) => d.id))));
  let endpointsOk = true;
  let anchorsOk = true;
  let finiteOk = true;
  let orderOk = true;
  for (const link of m.links) {
    if (!deviceIds.has(link.fromDeviceId) || !deviceIds.has(link.toDeviceId) || link.fromDeviceId === link.toDeviceId) endpointsOk = false;
    if (link.path.length < 2) anchorsOk = false;
    const first = link.path[0];
    const last = link.path[link.path.length - 1];
    const from = deviceAnchor(m, link.fromDeviceId);
    const to = deviceAnchor(m, link.toDeviceId);
    if (!from || !to || !first || !last || dist(first, from) > 1e-6 || dist(last, to) > 1e-6) anchorsOk = false;
    for (let i = 0; i < link.path.length; i += 1) {
      const p = link.path[i];
      if (![p.x, p.y, p.z].every(Number.isFinite)) finiteOk = false;
      if (i > 0 && dist(p, link.path[i - 1]) < 1e-6) orderOk = false;
    }
  }
  check('every link id is unique and endpoints are distinct known devices', new Set(m.links.map((l) => l.id)).size === m.links.length && endpointsOk);
  check('every cable path starts and ends on its device anchors', anchorsOk);
  check('all route anchors are finite, deduplicated, and ordered', finiteOk && orderOk);
  const riserLinks = m.links.filter((l) => l.riser);
  check('explicit riser links climb between the IDF switches', riserLinks.length >= 2 && riserLinks.every((l) => l.path.some((p) => Math.abs(p.x - 12.4) < 1e-6)));
  const vertical = riserLinks.filter((l) => Math.max(...l.path.map((p) => p.y)) - Math.min(...l.path.map((p) => p.y)) > 3);
  check('riser links span floors vertically', vertical.length === 2);
}

// Lookups and anchors
{
  const m = BUILDING_MODEL;
  const floor = findFloor(m, `${BUILDING_ID_PREFIX}floor-1`);
  check('findFloor returns the requested floor', Boolean(floor && floor.level === 1));
  check('findFloor rejects unknown ids', findFloor(m, 'demo-building-floor-9') === null);
  const room = findRoom(m, `${BUILDING_ID_PREFIX}floor-1`, `${BUILDING_ID_PREFIX}room-1-design`);
  check('findRoom returns the room on that floor', Boolean(room && room.kind === 'workspace'));
  check('findRoom rejects mismatched floor/room', findRoom(m, `${BUILDING_ID_PREFIX}floor-0`, `${BUILDING_ID_PREFIX}room-1-design`) === null);
  const found = findDevice(m, `${BUILDING_ID_PREFIX}dev-core-switch`);
  check('findDevice locates floor, room, device', Boolean(found && found.floor.level === 2 && found.device.kind === 'switch'));
  check('deviceAnchor returns null for unknown device', deviceAnchor(m, 'nope') === null);
  const anchor = deviceAnchor(m, `${BUILDING_ID_PREFIX}dev-idf-0`);
  check('deviceAnchor includes floor elevation', Boolean(anchor && Math.abs(anchor.y - (1.05 + 0.18)) < 1e-6));
  check('frozen model rejects mutation', Object.isFrozen(m) && Object.isFrozen(m.floors[0].rooms[0].devices[0]));
  check('hasFloorAbove reflects the three-floor stack', hasFloorAbove(m, 0) && hasFloorAbove(m, 1) && !hasFloorAbove(m, 2));
}

// Room doors open onto the corridor (never into the riser), and routed cables never backtrack.
{
  const m = BUILDING_MODEL;
  let doorsOnCorridor = true;
  let cablesMonotonic = true;
  let corridorPointOk = true;
  const details: string[] = [];
  for (const floor of m.floors) {
    const corridor = floor.rooms.find((r) => r.kind === 'corridor');
    if (!corridor) {
      doorsOnCorridor = false;
      continue;
    }
    const corridorMinX = corridor.bounds.x - corridor.bounds.width / 2;
    const corridorMaxX = corridor.bounds.x + corridor.bounds.width / 2;
    for (const room of floor.rooms) {
      const door = room.door;
      if (!door || room.kind === 'corridor') continue;
      const thresholdX = room.bounds.x + (door.side === 'north' || door.side === 'south' ? door.offset : 0);
      const thresholdZ = room.bounds.z + (door.side === 'east' || door.side === 'west' ? door.offset : 0);
      if (room.kind === 'riser') {
        // Riser opens west onto the corridor end at x = corridorMaxX, z inside the corridor.
        if (door.side !== 'west' || Math.abs(room.bounds.x - room.bounds.width / 2 - corridorMaxX) > 1e-6 || Math.abs(thresholdZ - corridor.bounds.z) > 1e-6) {
          doorsOnCorridor = false;
          details.push(`riser door ${room.id}`);
        }
        continue;
      }
      if (door.side === 'north' || door.side === 'south') {
        if (thresholdX > corridorMaxX - 0.25 || thresholdX < corridorMinX) {
          doorsOnCorridor = false;
          details.push(`${room.id} door x=${thresholdX}`);
        }
      }
    }
  }
  for (const link of m.links) {
    const to = findDevice(m, link.toDeviceId);
    if (!to || to.device.kind !== 'switch' || !to.device.id.includes('idf-') || link.fromDeviceId === link.toDeviceId) continue;
    const from = findDevice(m, link.fromDeviceId);
    if (!from || from.device.kind === 'switch' || from.device.kind === 'router') continue;
    const floorY = from.floor.elevation + 0.07;
    const floorPoints = link.path.filter((p) => Math.abs(p.y - floorY) < 1e-6);
    if (floorPoints.length < 3) {
      cablesMonotonic = false;
      details.push(`${link.id} missing floor segments`);
      continue;
    }
    // After the vertical drop from the device, the horizontal route (door -> corridor -> riser)
    // must move monotonically toward the riser at +x, never enter and exit it backwards.
    // floorPoints[0] is under the device; from the door threshold onward the path must move
    // monotonically toward the riser at +x (door -> corridor -> riser -> IDF), never backtrack.
    for (let i = 2; i < floorPoints.length; i += 1) {
      if (floorPoints[i].x < floorPoints[i - 1].x - 1e-6) {
        cablesMonotonic = false;
        details.push(`${link.id} backtracks at ${floorPoints[i - 1].x}->${floorPoints[i].x}`);
      }
    }
    const doorPoint = floorPoints[1];
    if (!doorPoint || doorPoint.x > 10.6 + 1e-6 || Math.abs(doorPoint.z) > 1.21) {
      corridorPointOk = false;
      details.push(`${link.id} corridor door ${doorPoint?.x},${doorPoint?.z}`);
    }
  }
  check('every room door opens onto the corridor, not the riser', doorsOnCorridor, details.join('; '));
  check('device-to-IDF cable paths move monotonically through the corridor into the riser', cablesMonotonic, details.join('; '));
  check('corridor door points stay inside the corridor span', corridorPointOk, details.join('; '));
}

if (failures > 0) throw new Error(`${failures} building model test(s) failed`);
console.log('all building model checks passed');
