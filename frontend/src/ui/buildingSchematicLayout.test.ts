/**
 * Pure tests for the 2D schematic layout, route projection and state session.
 * No DOM or Three.js: run from frontend/ with `npm test`.
 */
import { DEMO_BUILDING_EVENTS, resolveEvidence, type BuildingEvidenceEvent } from '../scene/buildingEvidence';
import {
  BUILDING_MODEL,
  findFloor,
  findRoom,
  type BuildingFloor,
  type BuildingModel,
} from '../scene/buildingModel';
import { TOWER_DEMO_EVENTS } from '../scene/towerEvidence';
import { TOWER_MODEL } from '../scene/towerModel';
import {
  SCHEMATIC_VIEWBOX_WIDTH,
  continuationDescriptor,
  continuationLabel,
  createFloorTransform,
  evidenceFloorOrder,
  isTrustedRoute,
  layoutBuildingOverview,
  layoutFloor,
  placeDeviceCallout,
  projectRouteOnFloor,
  routeViewForFloor,
  wrapLabel,
  type Rect,
} from './buildingSchematicLayout';
import {
  createSchematicSession,
  initialSchematicView,
  schematicProfile,
  validateSchematicView,
} from './buildingSchematicSession';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) {
    failures += 1;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    console.log(`ok   ${name}`);
  }
}
function eq(actual: unknown, expected: unknown, name: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(name, a === e, `expected ${e}, got ${a}`);
}
function near(a: number, b: number, eps = 1e-3): boolean {
  return Math.abs(a - b) <= eps;
}
function rectInside(inner: Rect, outer: Rect, eps = 1e-3): boolean {
  return (
    inner.x >= outer.x - eps &&
    inner.y >= outer.y - eps &&
    inner.x + inner.width <= outer.x + outer.width + eps &&
    inner.y + inner.height <= outer.y + outer.height + eps
  );
}
function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}
const MODELS: Array<{ name: string; model: BuildingModel; catalog: readonly BuildingEvidenceEvent[] }> = [
  { name: 'Meridian House', model: BUILDING_MODEL, catalog: DEMO_BUILDING_EVENTS },
  { name: 'Aster Tower', model: TOWER_MODEL, catalog: TOWER_DEMO_EVENTS },
];

// ---------- exact proportional geometry ----------
{
  const meridian = createFloorTransform(BUILDING_MODEL.floors[0]);
  const scaleM = SCHEMATIC_VIEWBOX_WIDTH / (26 + 1.2);
  check('Meridian transform width is the fixed 600-unit viewBox', meridian.width === 600);
  check('Meridian scale is proportional to floor bounds + padding', near(meridian.scale, scaleM, 1e-9));
  check('Meridian viewBox height preserves floor aspect ratio', near(meridian.height, (16 + 1.2) * scaleM, 1e-3));
  const padPx = 0.6 * scaleM;
  const floorRectM = meridian.toRect(BUILDING_MODEL.floors[0].bounds);
  check('Meridian floor rect starts after padding', near(floorRectM.x, padPx, 1e-3) && near(floorRectM.y, padPx, 1e-3));
  check('Meridian floor rect spans width − 2·padding', near(floorRectM.width, 600 - 2 * padPx, 1e-2) && near(floorRectM.height, meridian.height - 2 * padPx, 1e-2));
  const terminal = meridian.toPoint(-10.6, -5.0);
  check('Meridian world x/z maps proportionally (exact sample)', near(terminal.x, 3.0 * scaleM, 1e-3) && near(terminal.y, 13.6 * scaleM, 1e-3), JSON.stringify(terminal));
  check('world max z maps to the top of the viewBox', near(meridian.toPoint(0, 8).y, padPx, 1e-3) && near(meridian.toPoint(0, -8).y, meridian.height - padPx, 1e-2));

  const tower = createFloorTransform(TOWER_MODEL.floors[9]);
  const scaleT = SCHEMATIC_VIEWBOX_WIDTH / (14 + 1.2);
  check('Tower scale is proportional to its own floor bounds', near(tower.scale, scaleT, 1e-9));
  check('Tower viewBox height preserves its taller aspect ratio', near(tower.height, (12 + 1.2) * scaleT, 1e-3) && tower.height > meridian.height);
  const router = tower.toPoint(-5.6, -5.2);
  check('Tower core router maps exactly', near(router.x, 2.0 * scaleT, 1e-3) && near(router.y, 11.8 * scaleT, 1e-3), JSON.stringify(router));
}

// ---------- rooms, walls, doors, devices and labels for every floor of both models ----------
for (const { name, model } of MODELS) {
  let deterministic = true;
  let roomsInsideFloor = true;
  let devicesInsideRooms = true;
  let footprintsExact = true;
  let labelsBounded = true;
  let labelsClear = true;
  let wallsOk = true;
  let doorsOk = true;
  let calloutsBounded = true;
  let markersBounded = true;
  let markersClear = true;
  let markerNumbers = true;
  let labelCount = 0;
  let markerCount = 0;
  let doorCount = 0;
  let wallSegments = 0;

  for (const floor of model.floors) {
    const layout = layoutFloor(model, floor.id);
    deterministic &&= JSON.stringify(layout) === JSON.stringify(layoutFloor(model, floor));
    deterministic &&= JSON.stringify(layout) === JSON.stringify(layoutFloor(model, floor.id));
    const transform = layout.transform;
    const deviceById = new Map(layout.devices.map((device) => [device.deviceId, device]));
    deterministic &&= deviceById.size === layout.devices.length;

    for (const room of layout.rooms) {
      roomsInsideFloor &&= rectInside(room.rect, layout.floorRect, 1e-2);
      const rect = room.rect;
      wallSegments += room.walls.length;

      // Expected wall coverage: each side is full length except the door gap.
      const covered = room.walls.reduce((sum, wall) => sum + Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1), 0);
      const perimeter = 2 * (rect.width + rect.height);
      if (room.door) {
        doorCount += 1;
        const gap = room.door;
        doorsOk &&= gap.length > 0 && gap.length <= Math.min(rect.width, rect.height) + 1e-3;
        doorsOk &&= near(covered + gap.length, perimeter, 1e-2);
        doorsOk &&= gap.gapStart.x >= rect.x - 1e-3 && gap.gapStart.x <= rect.x + rect.width + 1e-3;
        doorsOk &&= gap.gapStart.y >= rect.y - 1e-3 && gap.gapStart.y <= rect.y + rect.height + 1e-3;
        doorsOk &&= gap.gapEnd.x >= rect.x - 1e-3 && gap.gapEnd.x <= rect.x + rect.width + 1e-3;
        doorsOk &&= gap.gapEnd.y >= rect.y - 1e-3 && gap.gapEnd.y <= rect.y + rect.height + 1e-3;
        const c = gap.center;
        const horizontal = gap.side === 'north' || gap.side === 'south';
        doorsOk &&= near(horizontal ? gap.gapStart.y : gap.gapStart.x, horizontal ? gap.gapEnd.y : gap.gapEnd.x, 1e-3);
        // Gap sits on the room wall and is clamped to that side.
        if (gap.side === 'south') doorsOk &&= near(c.y, rect.y, 1e-3);
        if (gap.side === 'north') doorsOk &&= near(c.y, rect.y + rect.height, 1e-3);
        if (gap.side === 'west') doorsOk &&= near(c.x, rect.x, 1e-3);
        if (gap.side === 'east') doorsOk &&= near(c.x, rect.x + rect.width, 1e-3);
        // Model offset vs projected gap centre (horizontal sides along x, vertical along z).
        const modelRoomDoor = floor.rooms.find((item) => item.id === room.roomId)!;
        const door = modelRoomDoor.door!;
        if (horizontal) {
          const expectedX = transform.toPoint(modelRoomDoor.bounds.x + door.offset, modelRoomDoor.bounds.z).x;
          doorsOk &&= near(c.x, Math.min(rect.x + rect.width, Math.max(rect.x, expectedX)), 1e-2);
          doorsOk &&= near(gap.length, Math.min(door.width * transform.scale, rect.width), 1e-2);
        } else {
          const expectedY = transform.toPoint(modelRoomDoor.bounds.x, modelRoomDoor.bounds.z + door.offset).y;
          doorsOk &&= near(c.y, Math.min(rect.y + rect.height, Math.max(rect.y, expectedY)), 1e-2);
          doorsOk &&= near(gap.length, Math.min(door.width * transform.scale, rect.height), 1e-2);
        }
        // No wall segment crosses the interior of the door gap.
        const gapA = horizontal ? gap.gapStart.x : gap.gapStart.y;
        const gapB = horizontal ? gap.gapEnd.x : gap.gapEnd.y;
        for (const wall of room.walls) {
          const horizontalWall = near(wall.y1, wall.y2, 1e-6);
          if (horizontalWall !== horizontal) continue;
          const fixed = horizontal ? wall.y1 : wall.x1;
          const wallFixed = horizontal ? c.y : c.x;
          if (!near(fixed, wallFixed, 1e-2)) continue;
          const wallA = Math.min(horizontal ? wall.x1 : wall.y1, horizontal ? wall.x2 : wall.y2);
          const wallB = Math.max(horizontal ? wall.x1 : wall.y1, horizontal ? wall.x2 : wall.y2);
          doorsOk &&= wallB <= gapA + 1e-2 || wallA >= gapB - 1e-2;
        }
      } else {
        doorsOk &&= near(covered, perimeter, 1e-2) && room.walls.length === 4;
      }
      for (const wall of room.walls) {
        wallsOk &&= Number.isFinite(wall.x1 + wall.y1 + wall.x2 + wall.y2);
        wallsOk &&= wall.x1 >= rect.x - 1e-3 && wall.x1 <= rect.x + rect.width + 1e-3;
        wallsOk &&= wall.x2 >= rect.x - 1e-3 && wall.x2 <= rect.x + rect.width + 1e-3;
        wallsOk &&= wall.y1 >= rect.y - 1e-3 && wall.y1 <= rect.y + rect.height + 1e-3;
        wallsOk &&= wall.y2 >= rect.y - 1e-3 && wall.y2 <= rect.y + rect.height + 1e-3;
      }

      // Labels are bounded by their room and clear of the room's device symbols.
      if (room.label) {
        labelCount += 1;
        labelsBounded &&= rectInside(room.label.rect, rect, 1e-2);
        labelsBounded &&= room.label.lines.length > 0 && room.label.firstBaseline > room.label.rect.y;
        labelsBounded &&= room.label.lines.every((line) => line.length > 0);
        for (const device of layout.devices) {
          if (device.roomId !== room.roomId) continue;
          const marker: Rect = {
            x: device.center.x - device.markerRadius,
            y: device.center.y - device.markerRadius,
            width: device.markerRadius * 2,
            height: device.markerRadius * 2,
          };
          labelsClear &&= !rectsOverlap(room.label.rect, marker);
        }
      } else {
        // Only tiny rooms may omit a label.
        labelsBounded &&= rect.width < 110 || rect.height < 40;
      }

      // Compact room marker: deterministic 1-based number, inside the room and clear of devices.
      markerCount += 1;
      const expectedNumber = layout.rooms.findIndex((item) => item.roomId === room.roomId) + 1;
      markerNumbers &&= room.marker.number === expectedNumber && room.number === expectedNumber;
      const markerRect: Rect = {
        x: room.marker.x - room.marker.radius,
        y: room.marker.y - room.marker.radius,
        width: room.marker.radius * 2,
        height: room.marker.radius * 2,
      };
      markersBounded &&= rectInside(markerRect, rect, 1e-2) && room.marker.fontSize >= 23 && room.marker.radius >= 16;
      for (const device of layout.devices) {
        if (device.roomId !== room.roomId) continue;
        // A riser closet is smaller than marker + IDF symbol, so its marker sits above the symbol;
        // every normal room keeps its numbered marker completely clear of devices.
        if (room.kind === 'riser') continue;
        markersClear &&= Math.hypot(room.marker.x - device.center.x, room.marker.y - device.center.y) >= room.marker.radius + device.markerRadius - 1e-2;
      }

      // Devices in this room: exact footprint from model size.x × size.z.
      for (const device of layout.devices) {
        if (device.roomId !== room.roomId) continue;
        devicesInsideRooms &&= device.center.x > rect.x && device.center.x < rect.x + rect.width && device.center.y > rect.y && device.center.y < rect.y + rect.height;
        const modelRoom = findRoom(model, floor.id, room.roomId)!;
        const seed = modelRoom.devices.find((item) => item.id === device.deviceId)!;
        const expectedCenter = transform.toPoint(seed.position.x, seed.position.z);
        footprintsExact &&= near(device.center.x, expectedCenter.x, 1e-3) && near(device.center.y, expectedCenter.y, 1e-3);
        footprintsExact &&= near(device.footprint.width, seed.size.x * transform.scale, 1e-2);
        footprintsExact &&= near(device.footprint.height, seed.size.z * transform.scale, 1e-2);
        footprintsExact &&= near(device.footprint.x + device.footprint.width / 2, device.center.x, 1e-2);
        footprintsExact &&= near(device.footprint.y + device.footprint.height / 2, device.center.y, 1e-2);
        const callout = placeDeviceCallout(transform.width, transform.height, device.center, device.name);
        calloutsBounded &&= rectInside(callout.rect, { x: 0, y: 0, width: transform.width, height: transform.height }, 1e-2);
      }
    }
  }

  check(`${name}: layout is deterministic`, deterministic);
  check(`${name}: every room lies inside the floor outline`, roomsInsideFloor);
  check(`${name}: every device centre lies inside its own room bounds`, devicesInsideRooms);
  check(`${name}: device footprints match model size.x × size.z proportionally`, footprintsExact);
  check(`${name}: walls are finite and confined to room bounds`, wallsOk && wallSegments > 0);
  check(`${name}: door openings have accurate width and leave real wall gaps`, doorsOk && doorCount > 0);
  check(`${name}: room labels stay inside their room`, labelsBounded);
  check(`${name}: room labels never collide with device symbols`, labelsClear);
  check(`${name}: compact room markers are numbered sequentially and inside their room`, markersBounded && markerNumbers && markerCount > 0);
  check(`${name}: compact room markers (outside tiny riser closets) never collide with device symbols`, markersClear);
  check(`${name}: both models get readable room labels`, labelCount >= 20, `labels=${labelCount}`);
  check(`${name}: device callouts stay inside the viewBox`, calloutsBounded);
}

// ---------- overview directory (no fake elevation) ----------
{
  const tower = layoutBuildingOverview(TOWER_MODEL);
  const meridian = layoutBuildingOverview(BUILDING_MODEL);
  check('Tower overview lists all 40 floors top floor first', tower.length === 40 && tower[0].shortName === 'L39' && tower[39].shortName === 'L0');
  check('Meridian overview lists its 3 floors top floor first', meridian.length === 3 && meridian[0].shortName === 'L2' && meridian[2].shortName === 'L0');
  const totalDevices = (model: BuildingModel): number => model.floors.reduce((sum, floor) => sum + floor.rooms.reduce((s, room) => s + room.devices.length, 0), 0);
  check('Overview device counts equal the model inventory', tower.reduce((sum, floor) => sum + floor.deviceCount, 0) === totalDevices(TOWER_MODEL));
  check('Overview room counts equal the model rooms', meridian.reduce((sum, floor) => sum + floor.roomCount, 0) === BUILDING_MODEL.floors.reduce((sum, floor) => sum + floor.rooms.length, 0));
  check('Overview floor name and level come straight from the model', tower[0].name === TOWER_MODEL.floors[39].name && tower[0].level === 39);
  check('Overview entries are deterministic', JSON.stringify(tower) === JSON.stringify(layoutBuildingOverview(TOWER_MODEL)));
}

// ---------- cross-floor evidence projection and continuation wording ----------
{
  const towerEvent = TOWER_DEMO_EVENTS[1];
  const resolvedTower = resolveEvidence(towerEvent, TOWER_MODEL, TOWER_DEMO_EVENTS);
  check('Tower cross-floor fixture resolves through canonical resolver', isTrustedRoute(resolvedTower) && resolvedTower.hopDeviceIds.length === 11);
  const floorOf = (id: string): BuildingFloor => findFloor(TOWER_MODEL, id)!;
  const l9 = routeViewForFloor(TOWER_MODEL, floorOf('demo-building-tower-floor-9'), resolvedTower);
  const l8 = routeViewForFloor(TOWER_MODEL, floorOf('demo-building-tower-floor-8'), resolvedTower);
  const l0 = routeViewForFloor(TOWER_MODEL, floorOf('demo-building-tower-floor-0'), resolvedTower);
  check('Tower L9 route draws exactly the validated floor-local cable piece', l9.pieces.length === 1 && l9.pieces[0].length >= 2 && l9.onFloor);
  check('Tower L9 continuation names the final direction/floor', l9.continuation === 'Continues down to L0 via riser', String(l9.continuation));
  check('Tower L8 intermediate floor fabricates no horizontal cable', l8.pieces.length === 0 && l8.onFloor);
  check('Tower L8 continuation names origin and destination', l8.continuation === 'Continues from L9 to L0 via riser', String(l8.continuation));
  check('Tower L0 arrival fabricates no cable across the riser gap', l0.pieces.length === 0 && l0.onFloor);
  check('Tower L0 continuation names arrival from L9', l0.continuation === 'Arrives from L9 via riser', String(l0.continuation));

  // A route that never touches the selected floor shows nothing on that floor.
  const towerShort = resolveEvidence(TOWER_DEMO_EVENTS[2], TOWER_MODEL, TOWER_DEMO_EVENTS);
  const offRoute = routeViewForFloor(TOWER_MODEL, floorOf('demo-building-tower-floor-0'), towerShort);
  check('Floor outside the hop order has no route pieces and no continuation', offRoute.onFloor === false && offRoute.pieces.length === 0 && offRoute.continuation === null);
  check('Tower L5 forward continuation stops at L3', continuationLabel(TOWER_MODEL, towerShort.hopDeviceIds!, floorOf('demo-building-tower-floor-5')) === 'Continues down to L3 via riser');
  check('Tower L3 arrival continuation comes from L5', continuationLabel(TOWER_MODEL, towerShort.hopDeviceIds!, floorOf('demo-building-tower-floor-3')) === 'Arrives from L5 via riser');
  eq(continuationDescriptor(TOWER_MODEL, towerShort.hopDeviceIds!, floorOf('demo-building-tower-floor-5')), { kind: 'down', floor: 'L3' }, 'Tower L5 typed continuation descriptor matches wording');
  eq(continuationDescriptor(TOWER_MODEL, towerShort.hopDeviceIds!, floorOf('demo-building-tower-floor-4')), { kind: 'from-to', from: 'L5', to: 'L3' }, 'Tower L4 typed continuation descriptor names origin/destination');
  eq(continuationDescriptor(TOWER_MODEL, towerShort.hopDeviceIds!, floorOf('demo-building-tower-floor-3')), { kind: 'arrives', floor: 'L5' }, 'Tower L3 typed arrival descriptor matches wording');
  const localTower = resolveEvidence(TOWER_DEMO_EVENTS[0], TOWER_MODEL, TOWER_DEMO_EVENTS);
  const l0Local = routeViewForFloor(TOWER_MODEL, floorOf('demo-building-tower-floor-0'), localTower);
  check('Single-floor fixture has a floor piece and no continuation label', l0Local.pieces.length === 1 && l0Local.continuation === null && l0Local.onFloor);
  check('Tower hop floor order is source→target order without repeats', evidenceFloorOrder(TOWER_MODEL, towerShort.hopDeviceIds!).map((f) => f.shortName).join(',') === 'L5,L4,L3');

  // Meridian cross-floor fixture: L1 continues up to L2; L2 arrives and keeps its floor cable.
  const meridianEvent = DEMO_BUILDING_EVENTS[2];
  const resolvedMeridian = resolveEvidence(meridianEvent, BUILDING_MODEL, DEMO_BUILDING_EVENTS);
  const m1 = routeViewForFloor(BUILDING_MODEL, findFloor(BUILDING_MODEL, 'demo-building-floor-1')!, resolvedMeridian);
  const m2 = routeViewForFloor(BUILDING_MODEL, findFloor(BUILDING_MODEL, 'demo-building-floor-2')!, resolvedMeridian);
  const m0 = routeViewForFloor(BUILDING_MODEL, findFloor(BUILDING_MODEL, 'demo-building-floor-0')!, resolvedMeridian);
  check('Meridian L1 cross-floor route has a floor cable and continues up to L2', m1.pieces.length >= 1 && m1.continuation === 'Continues up to L2 via riser' && m1.onFloor);
  check('Meridian L2 arrival has its own floor cable and arrives from L1', m2.pieces.length >= 1 && m2.continuation === 'Arrives from L1 via riser' && m2.onFloor);
  check('Meridian L0 not on the route shows nothing', m0.pieces.length === 0 && m0.onFloor === false && m0.continuation === null);
  // Direct floor projection matches routeViewForFloor and leaves gaps as separate pieces.
  const transform1 = createFloorTransform(BUILDING_MODEL.floors[1]);
  const direct = projectRouteOnFloor(BUILDING_MODEL, BUILDING_MODEL.floors[1], transform1, resolvedMeridian.points!);
  check('Direct projection matches route view pieces', JSON.stringify(direct) === JSON.stringify(m1.pieces));
  check('Every projected piece has ≥2 finite points inside the viewBox', m1.pieces.every((piece) => piece.length >= 2 && piece.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= transform1.width && p.y >= 0 && p.y <= transform1.height)));
  check('Projected cable endpoints stay inside the floor rect (corridor route)', m1.pieces.every((piece) => piece.every((p) => p.y >= 0 && p.y <= transform1.height)));

  const sameFloorMeridian = routeViewForFloor(BUILDING_MODEL, findFloor(BUILDING_MODEL, 'demo-building-floor-0')!, resolveEvidence(DEMO_BUILDING_EVENTS[1], BUILDING_MODEL, DEMO_BUILDING_EVENTS));
  check('Meridian same-floor fixture draws its cable with no continuation', sameFloorMeridian.pieces.length >= 1 && sameFloorMeridian.continuation === null && sameFloorMeridian.onFloor);
}

// ---------- label/callout helpers ----------
{
  check('wrapLabel preserves word order and wraps greedily', JSON.stringify(wrapLabel('L9 Equipment Room', 10)) === JSON.stringify(['L9', 'Equipment', 'Room']));
  check('wrapLabel handles empty input', wrapLabel('   ', 8).length === 0);
  const callout = placeDeviceCallout(600, 400, { x: 595, y: 200 }, 'Edge Device');
  check('Callout clamps to right edge with end anchor', callout.rect.x + callout.rect.width <= 600 && callout.anchor === 'end');
  const left = placeDeviceCallout(600, 400, { x: 2, y: 200 }, 'Edge Device');
  check('Callout clamps to left edge with start anchor', left.rect.x >= 0 && left.anchor === 'start');
  const top = placeDeviceCallout(600, 400, { x: 300, y: 4 }, 'Top Device');
  check('Callout flips below markers near the top edge', top.rect.y > 4 && top.rect.y + top.rect.height <= 400);
}

// ---------- session: views, picks, evidence rejection, dispose ----------
{
  const profile = schematicProfile('tower');
  check('schematicProfile tower uses the canonical tower model and catalog', profile.model === TOWER_MODEL && profile.catalog === TOWER_DEMO_EVENTS);
  check('schematicProfile defaults to canonical Meridian model', schematicProfile('unknown').model === BUILDING_MODEL);
  check('initialSchematicView respects startFocusedFloor for the tower only', JSON.stringify(initialSchematicView(profile, true)) === JSON.stringify({ kind: 'floor', floorId: 'demo-building-tower-floor-0' }));
  check('initialSchematicView defaults to whole building', initialSchematicView(profile, false).kind === 'building' && initialSchematicView(schematicProfile('meridian'), true).kind === 'building');
  check('validateSchematicView rejects unknown floors/rooms and malformed input', validateSchematicView(TOWER_MODEL, { kind: 'floor', floorId: 'nope' }) === null && validateSchematicView(TOWER_MODEL, { kind: 'room', floorId: 'demo-building-tower-floor-0', roomId: 'nope' }) === null && validateSchematicView(TOWER_MODEL, null) === null && validateSchematicView(TOWER_MODEL, { kind: 'room', floorId: 'demo-building-floor-0', roomId: 'demo-building-room-0-reception' }) === null);

  const session = createSchematicSession(profile);
  let snap = session.getSnapshot()!;
  check('fresh tower session is the whole-building overview directory', snap.view.kind === 'building' && snap.floor === null && snap.overview?.length === 40 && snap.selected === null && snap.evidence === null);
  check('initial session has no schematic floor geometry until a floor is chosen', snap.floor === null);
  check('unknown view is rejected without changing the current view', session.setView({ kind: 'floor', floorId: 'missing' }) === false && session.setView({ kind: 'room', floorId: 'demo-building-tower-floor-0', roomId: 'missing' }) === false && session.setView('floor') === false && session.getView().kind === 'building');
  check('valid view switches deterministically', session.setView({ kind: 'floor', floorId: 'demo-building-tower-floor-9' }) === true && JSON.stringify(session.getView()) === JSON.stringify({ kind: 'floor', floorId: 'demo-building-tower-floor-9' }));
  snap = session.getSnapshot()!;
  check('floor snapshot carries exact floor layout from the model', snap.floor?.floorId === 'demo-building-tower-floor-9' && snap.floor?.rooms.length === 6 && snap.floor?.devices.length === 10);
  check('snapshot is deterministic across calls', JSON.stringify(session.getSnapshot()) === JSON.stringify(snap));

  // Picks are exact typed ui BuildingPick objects.
  const floorPick = session.pickFloor('demo-building-tower-floor-9');
  check('pickFloor returns an exact typed floor pick', JSON.stringify(floorPick) === JSON.stringify({ kind: 'floor', floorId: 'demo-building-tower-floor-9', roomId: null, deviceId: null }));
  const roomPick = session.pickRoom('demo-building-tower-floor-9', 'demo-building-tower-room-9-sw');
  check('pickRoom returns an exact typed room pick and room view', JSON.stringify(roomPick) === JSON.stringify({ kind: 'room', floorId: 'demo-building-tower-floor-9', roomId: 'demo-building-tower-room-9-sw', deviceId: null }) && JSON.stringify(session.getView()) === JSON.stringify({ kind: 'room', floorId: 'demo-building-tower-floor-9', roomId: 'demo-building-tower-room-9-sw' }));
  const deviceId = 'demo-building-tower-dev-l9-core-router';
  const devicePick = session.pickDevice(deviceId);
  check('pickDevice returns an exact typed device pick', JSON.stringify(devicePick) === JSON.stringify({ kind: 'device', floorId: 'demo-building-tower-floor-9', roomId: 'demo-building-tower-room-9-sw', deviceId }));
  check('pickDevice sets the room view', JSON.stringify(session.getView()) === JSON.stringify({ kind: 'room', floorId: 'demo-building-tower-floor-9', roomId: 'demo-building-tower-room-9-sw' }));
  check('unknown picks return null and do not change selection', session.pickDevice('missing') === null && session.pickRoom('demo-building-tower-floor-9', 'missing') === null && session.pickFloor('missing') === null && JSON.stringify(session.getSelected()) === JSON.stringify(devicePick));
  check('focusAsset rejects unknown/non-string ids without changing state', session.focusAsset('missing') === false && session.focusAsset(null) === false && session.focusAsset(7) === false && JSON.stringify(session.getSelected()) === JSON.stringify(devicePick));
  check('focusAsset on a valid device moves to its room and selects it', session.focusAsset('demo-building-tower-dev-l9-file-server') === true && JSON.stringify(session.getView()) === JSON.stringify({ kind: 'room', floorId: 'demo-building-tower-floor-9', roomId: 'demo-building-tower-room-9-sw' }) && session.getSelected()?.deviceId === 'demo-building-tower-dev-l9-file-server');
  const selectedBefore = session.getSelected();
  check('setView to another floor clears a selection that is no longer on that floor', session.setView({ kind: 'floor', floorId: 'demo-building-tower-floor-0' }) === true && session.getSelected() === null && selectedBefore?.deviceId === 'demo-building-tower-dev-l9-file-server');
  session.setView({ kind: 'room', floorId: 'demo-building-tower-floor-0', roomId: 'demo-building-tower-room-0-sw' });
  session.pickDevice('demo-building-tower-dev-l0-reception-ws');
  check('setView to another room on the same floor clears the old room device selection', session.setView({ kind: 'room', floorId: 'demo-building-tower-floor-0', roomId: 'demo-building-tower-room-0-se' }) === true && session.getSelected() === null);

  // Evidence validation: only canonical catalog records resolve; everything else clears and draws nothing.
  session.setView({ kind: 'floor', floorId: 'demo-building-tower-floor-9' });
  const good = TOWER_DEMO_EVENTS[1];
  const shown = session.showEvidence(good);
  check('canonical tower fixture resolves as shown', shown.status === 'shown' && shown.routeId === good.route?.routeId);
  snap = session.getSnapshot()!;
  check('shown evidence snapshot carries validated L9 pieces + continuation + hop order', snap.evidence?.pieces.length === 1 && snap.evidence?.continuation === 'Continues down to L0 via riser' && snap.evidence?.logicalHops.length === 11 && snap.evidence?.logicalHops[0].deviceId === good.route?.hopDeviceIds[0] && snap.evidence?.logicalHops[10].deviceId === good.route?.hopDeviceIds[10]);
  check('evidence route floors include every L9→L0 hop floor in order', snap.evidence?.routeFloorIds.join(',') === TOWER_MODEL.floors.slice(0, 10).map((f) => f.id).reverse().join(','));
  check('snapshot does not expose any unvalidated raw event', !('event' in (snap.evidence ?? {})));

  const rejectedCases: Array<[string, unknown]> = [
    ['imported source', { ...good, source: 'imported' }],
    ['forged target endpoint', { ...good, targetDeviceId: 'demo-building-tower-dev-idf-8' }],
    ['forged source endpoint', { ...good, sourceDeviceId: 'demo-building-tower-dev-idf-8' }],
    ['unknown fixture id', { ...good, id: 'demo-building-tower-event-unknown' }],
    ['mismatched severity', { ...good, severity: 'low' }],
    ['missing route metadata', { ...good, route: undefined }],
    ['cross-model Meridian fixture', DEMO_BUILDING_EVENTS[0]],
    ['non-object record', 'demo-building-tower-event' as unknown],
    ['array record', [good] as unknown],
  ];
  for (const [label, bad] of rejectedCases) {
    // Re-show the valid route first so each rejection proves it clears a live route.
    session.showEvidence(good);
    const before = session.getSnapshot()?.evidence?.pieces.length ?? 0;
    const result = session.showEvidence(bad);
    const after = session.getSnapshot()!;
    check(`evidence rejection (${label}): unmapped, cleared, no line`, before === 1 && result.status === 'unmapped' && after.evidence === null);
  }
  const cleared = session.showEvidence(null);
  check('null evidence clears with clear status and removes the route', cleared.status === 'clear' && session.getSnapshot()?.evidence === null);

  // Overview evidence keeps logical hops + route floor markers, never draws a line.
  session.showEvidence(good);
  session.setView({ kind: 'building' });
  const overviewSnap = session.getSnapshot()!;
  check('overview evidence lists hops and route floors but no floor geometry/pieces', overviewSnap.floor === null && overviewSnap.evidence?.pieces.length === 0 && overviewSnap.evidence?.logicalHops.length === 11 && overviewSnap.evidence?.routeFloorIds.length === 10);

  // Meridian session rejects tower fixtures and resolves its own.
  const meridian = createSchematicSession(schematicProfile('meridian'));
  check('Meridian session rejects tower fixture', meridian.showEvidence(good).status === 'unmapped' && meridian.getSnapshot()?.evidence === null);
  check('Meridian session resolves its own fixture and overview lists 3 floors', meridian.showEvidence(DEMO_BUILDING_EVENTS[2]).status === 'shown' && meridian.getSnapshot()?.overview?.length === 3);

  // Dispose stops all state changes and clears view, selection, evidence and handlers.
  const disposeSession = createSchematicSession(schematicProfile('tower'));
  const freshDevicePick = disposeSession.pickDevice('demo-building-tower-dev-l9-core-router');
  check(
    'fresh device pick before dispose populates non-building view and selection',
    freshDevicePick?.deviceId === 'demo-building-tower-dev-l9-core-router' &&
      disposeSession.getSelected()?.deviceId === 'demo-building-tower-dev-l9-core-router' &&
      JSON.stringify(disposeSession.getView()) === JSON.stringify({ kind: 'room', floorId: 'demo-building-tower-floor-9', roomId: 'demo-building-tower-room-9-sw' }) &&
      disposeSession.getSnapshot()?.floor?.floorId === 'demo-building-tower-floor-9',
  );
  disposeSession.dispose();
  check(
    'dispose from a fresh room/device selection clears selection and resets view to whole building',
    JSON.stringify(disposeSession.getView()) === JSON.stringify({ kind: 'building' }) &&
      disposeSession.getSelected() === null &&
      disposeSession.getSnapshot() === null,
  );
  disposeSession.dispose();
  check('dispose is idempotent and reported', disposeSession.isDisposed() === true);
  check('disposed session rejects views, focus, picks and evidence', disposeSession.setView({ kind: 'room', floorId: 'demo-building-tower-floor-9', roomId: 'demo-building-tower-room-9-sw' }) === false && disposeSession.focusAsset('demo-building-tower-dev-l9-core-router') === false && disposeSession.pickFloor('demo-building-tower-floor-9') === null && disposeSession.pickRoom('demo-building-tower-floor-9', 'demo-building-tower-room-9-sw') === null && disposeSession.pickDevice('demo-building-tower-dev-l9-core-router') === null && disposeSession.showEvidence(good).status === 'unmapped' && disposeSession.getSelected() === null && disposeSession.getView().kind === 'building');
  session.dispose();
  check('overview session also disposes to building view with no selection', session.getSelected() === null && JSON.stringify(session.getView()) === JSON.stringify({ kind: 'building' }));
}

if (failures > 0) throw new Error(`${failures} schematic layout/session test(s) failed`);
console.log('all schematic layout and session checks passed');
