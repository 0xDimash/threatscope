import type { BuildingFloor, BuildingModel, BuildingView } from './buildingData';
import { deriveFloorState, floorActionTarget, sanitizeFloors } from './buildingFloorState';

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

function ok(condition: unknown, label: string): void {
  if (!condition) throw new Error(label);
}

function makeFloor(id: string, name: string, rooms: Array<{ id: string; name: string }> = []): BuildingFloor {
  return {
    id,
    name,
    rooms: rooms.map((room) => ({ ...room, devices: [] })),
    devices: [],
  };
}

function makeModel(count: number): BuildingModel {
  const floors: BuildingFloor[] = [];
  for (let i = 1; i <= count; i += 1) {
    floors.push(makeFloor(`floor-${i}`, `Level ${i}`, i === 1 ? [{ id: `room-${i}`, name: 'Reception' }] : [{ id: `room-${i}`, name: `Office ${i}` }]));
  }
  return { floors };
}

const three = makeModel(3);
const ten = makeModel(10);

// ---------- sanitizing model floors ----------
eq(sanitizeFloors(three).map((f) => [f.id, f.name, f.index]), [['floor-1', 'Level 1', 0], ['floor-2', 'Level 2', 1], ['floor-3', 'Level 3', 2]], '3-floor list keeps model order');
eq(sanitizeFloors(ten).length, 10, '10-floor list');
eq(sanitizeFloors(ten).map((f) => f.index), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '10-floor indices are contiguous');
eq(sanitizeFloors(null), [], 'null model rejected');
eq(sanitizeFloors(undefined), [], 'undefined model rejected');
eq(sanitizeFloors({ floors: 'nope' } as unknown as BuildingModel), [], 'non-array floors rejected');
eq(sanitizeFloors({} as BuildingModel), [], 'missing floors rejected');

const malformed = {
  floors: [
    null,
    { name: 'Missing id' },
    { id: '   ', name: 'Blank id' },
    { id: 42, name: 'Numeric id' },
    makeFloor('f1', 'Ground floor'),
    makeFloor('f1', 'Duplicate ground'),
    { id: 'f2', name: '   ', rooms: [], devices: [] },
    makeFloor('f2', 'Duplicate f2'),
    makeFloor(' f3 ', '  First floor  '),
  ],
} as unknown as BuildingModel;
eq(sanitizeFloors(malformed).map((f) => [f.id, f.name, f.index]), [['f1', 'Ground floor', 0], ['f2', 'f2', 1], ['f3', 'First floor', 2]], 'malformed and duplicate floor ids dropped');
eq(sanitizeFloors(malformed).length, 3, 'duplicate floor models rejected');

// ---------- floor view on 3 floors ----------
const f2 = deriveFloorState(three, { kind: 'floor', floorId: 'floor-2' });
eq([f2.mode, f2.overview, f2.floorId, f2.floorIndex, f2.floorLabel], ['floor', false, 'floor-2', 1, 'Level 2'], 'middle floor current');
eq(f2.contextLabel, 'Level 2', 'floor view context');
eq(f2.roomLabel, null, 'floor view has no room');
eq(f2.previous, { view: { kind: 'floor', floorId: 'floor-1' }, floorId: 'floor-1', label: 'Level 1', disabled: false }, 'middle previous');
eq(f2.next, { view: { kind: 'floor', floorId: 'floor-3' }, floorId: 'floor-3', label: 'Level 3', disabled: false }, 'middle next');

const first = deriveFloorState(three, { kind: 'floor', floorId: 'floor-1' });
eq([first.floorIndex, first.previous.disabled, first.previous.view, first.next.floorId], [0, true, null, 'floor-2'], 'first floor clamps previous');
const last = deriveFloorState(three, { kind: 'floor', floorId: 'floor-3' });
eq([last.floorIndex, last.previous.floorId, last.next.disabled, last.next.view], [2, 'floor-2', true, null], 'last floor clamps next');

// ---------- 10 floors: steps never leave 0..9 ----------
for (let i = 1; i <= 10; i += 1) {
  const state = deriveFloorState(ten, { kind: 'floor', floorId: `floor-${i}` });
  eq(state.floorIndex, i - 1, `10-floor index ${i}`);
  eq(state.previous.disabled, i === 1, `10-floor previous disabled at ${i}`);
  eq(state.next.disabled, i === 10, `10-floor next disabled at ${i}`);
  eq(state.previous.floorId, i === 1 ? null : `floor-${i - 1}`, `10-floor previous target at ${i}`);
  eq(state.next.floorId, i === 10 ? null : `floor-${i + 1}`, `10-floor next target at ${i}`);
  ok(state.previous.view === null || state.previous.view.floorId === `floor-${i - 1}`, `previous in range at ${i}`);
  ok(state.next.view === null || state.next.view.floorId === `floor-${i + 1}`, `next in range at ${i}`);
}
const top10 = deriveFloorState(ten, { kind: 'floor', floorId: 'floor-10' });
const ground10 = deriveFloorState(ten, { kind: 'floor', floorId: 'floor-1' });
eq(floorActionTarget(ten, { kind: 'floor', floorId: 'floor-10' }, null, { type: 'next' }), null, '10-floor top next action null');
eq(floorActionTarget(ten, { kind: 'floor', floorId: 'floor-1' }, null, { type: 'previous' }), null, '10-floor ground previous action null');
eq(floorActionTarget(ten, { kind: 'floor', floorId: 'floor-5' }, null, { type: 'next' }), { kind: 'floor', floorId: 'floor-6' }, '10-floor next action');
eq(floorActionTarget(ten, { kind: 'floor', floorId: 'floor-5' }, null, { type: 'previous' }), { kind: 'floor', floorId: 'floor-4' }, '10-floor previous action');
eq([top10.next.disabled, ground10.previous.disabled], [true, true], '10-floor bounds');

// ---------- 40 floors: direct jump and bounded steps stay efficient ----------
const forty = makeModel(40);
eq(sanitizeFloors(forty).length, 40, '40-floor list');
const jump40 = deriveFloorState(forty, { kind: 'floor', floorId: 'floor-40' });
eq([jump40.floorIndex, jump40.floorLabel, jump40.previous.floorId, jump40.next.disabled], [39, 'Level 40', 'floor-39', true], '40-floor top floor state');
eq(floorActionTarget(forty, { kind: 'floor', floorId: 'floor-1' }, null, { type: 'floor', floorId: 'floor-40' }), { kind: 'floor', floorId: 'floor-40' }, '40-floor direct jump');
eq(floorActionTarget(forty, { kind: 'floor', floorId: 'floor-20' }, null, { type: 'previous' }), { kind: 'floor', floorId: 'floor-19' }, '40-floor previous step');
eq(floorActionTarget(forty, { kind: 'floor', floorId: 'floor-20' }, null, { type: 'next' }), { kind: 'floor', floorId: 'floor-21' }, '40-floor next step');
eq(floorActionTarget(forty, { kind: 'floor', floorId: 'floor-1' }, null, { type: 'previous' }), null, '40-floor bottom clamp');
eq(floorActionTarget(forty, { kind: 'floor', floorId: 'floor-40' }, null, { type: 'next' }), null, '40-floor top clamp');

// ---------- room selected ----------
const roomView: BuildingView = { kind: 'room', floorId: 'floor-2', roomId: 'room-2' };
const roomState = deriveFloorState(three, roomView);
eq([roomState.mode, roomState.floorId, roomState.floorLabel, roomState.roomLabel], ['floor', 'floor-2', 'Level 2', 'Office 2'], 'room view keeps floor + room');
eq(roomState.contextLabel, 'Level 2 · Office 2', 'room context label');
eq(roomState.previous.view, { kind: 'floor', floorId: 'floor-1' }, 'room previous targets adjacent floor view');
eq(roomState.next.view, { kind: 'floor', floorId: 'floor-3' }, 'room next targets adjacent floor view');
eq(floorActionTarget(three, roomView, null, { type: 'next' }), { kind: 'floor', floorId: 'floor-3' }, 'room next action leaves room to floor view');
eq(floorActionTarget(three, roomView, null, { type: 'overview' }), { kind: 'building' }, 'room overview action');
const missingRoom = deriveFloorState(three, { kind: 'room', floorId: 'floor-2', roomId: 'ghost' });
eq([missingRoom.mode, missingRoom.floorId, missingRoom.roomLabel, missingRoom.contextLabel], ['floor', 'floor-2', null, 'Level 2'], 'unknown room id keeps valid floor, no invented room');

// ---------- overview + resume floor ----------
const overviewNoMemory = deriveFloorState(ten, { kind: 'building' }, null);
eq([overviewNoMemory.mode, overviewNoMemory.overview, overviewNoMemory.floorId, overviewNoMemory.floorIndex], ['overview', true, null, -1], 'overview state');
eq([overviewNoMemory.resumeFloorId, overviewNoMemory.resumeFloorLabel, overviewNoMemory.contextLabel], ['floor-1', 'Level 1', 'Whole building'], 'overview deterministic default is model first floor');
eq([overviewNoMemory.previous.disabled, overviewNoMemory.next.disabled, overviewNoMemory.previous.view, overviewNoMemory.next.view], [true, true, null, null], 'overview steps disabled');
eq(floorActionTarget(ten, { kind: 'building' }, null, { type: 'previous' }), null, 'overview previous action null');
eq(floorActionTarget(ten, { kind: 'building' }, null, { type: 'next' }), null, 'overview next action null');
eq(floorActionTarget(ten, { kind: 'building' }, null, { type: 'overview' }), { kind: 'floor', floorId: 'floor-1' }, 'overview toggle without memory returns first floor');
eq(floorActionTarget(ten, { kind: 'floor', floorId: 'floor-6' }, 'floor-6', { type: 'overview' }), { kind: 'building' }, 'floor to overview');

const overviewMemory = deriveFloorState(ten, { kind: 'building' }, 'floor-7');
eq([overviewMemory.resumeFloorId, overviewMemory.resumeFloorLabel], ['floor-7', 'Level 7'], 'overview returns remembered valid floor');
eq(floorActionTarget(ten, { kind: 'building' }, 'floor-7', { type: 'overview' }), { kind: 'floor', floorId: 'floor-7' }, 'overview toggle resumes remembered floor');
const overviewStale = deriveFloorState(ten, { kind: 'building' }, 'floor-99');
eq(overviewStale.resumeFloorId, 'floor-1', 'stale remembered floor falls back to deterministic default');
eq(floorActionTarget(ten, { kind: 'building' }, 'floor-99', { type: 'overview' }), { kind: 'floor', floorId: 'floor-1' }, 'stale memory overview action uses default');

// ---------- invalid / missing floor IDs degrade to overview ----------
for (const [label, view] of [
  ['unknown floor view', { kind: 'floor', floorId: 'floor-404' }],
  ['blank floor view', { kind: 'floor', floorId: '  ' }],
  ['missing floorId view', { kind: 'floor' }],
  ['unknown room floor', { kind: 'room', floorId: 'floor-404', roomId: 'room-1' }],
  ['missing room floorId', { kind: 'room', roomId: 'room-1' }],
] as Array<[string, unknown]>) {
  const state = deriveFloorState(three, view as BuildingView, 'floor-3');
  eq([state.mode, state.overview, state.floorId, state.floorIndex, state.resumeFloorId], ['overview', true, null, -1, 'floor-3'], `${label} degrades to overview`);
  eq([state.previous.disabled, state.next.disabled], [true, true], `${label} has no out-of-range steps`);
  eq(floorActionTarget(three, view as BuildingView, 'floor-3', { type: 'previous' }), null, `${label} previous action null`);
  eq(floorActionTarget(three, view as BuildingView, 'floor-3', { type: 'next' }), null, `${label} next action null`);
}
eq(deriveFloorState(three, null, 'floor-2').mode, 'overview', 'null view degrades to overview');
eq(deriveFloorState(three, { kind: 'floor', floorId: 'floor-404' }, 'floor-404').resumeFloorId, 'floor-1', 'invalid remembered floor never resumes');
eq(floorActionTarget(three, { kind: 'floor', floorId: 'floor-1' }, null, { type: 'floor', floorId: 'floor-404' }), null, 'unknown floor action rejected');
eq(floorActionTarget(three, { kind: 'floor', floorId: 'floor-1' }, null, { type: 'floor', floorId: 'floor-3' }), { kind: 'floor', floorId: 'floor-3' }, 'direct floor action');

// ---------- single floor ----------
const single = { floors: [makeFloor('only', 'Ground floor', [{ id: 'lobby', name: 'Lobby' }])] };
const singleFloor = deriveFloorState(single, { kind: 'floor', floorId: 'only' });
eq([singleFloor.floorIndex, singleFloor.previous.disabled, singleFloor.next.disabled, singleFloor.previous.view, singleFloor.next.view], [0, true, true, null, null], 'single floor has no adjacent steps');
eq(floorActionTarget(single, { kind: 'floor', floorId: 'only' }, 'only', { type: 'overview' }), { kind: 'building' }, 'single floor to overview');
eq(floorActionTarget(single, { kind: 'building' }, 'only', { type: 'overview' }), { kind: 'floor', floorId: 'only' }, 'single floor overview toggle returns floor');
const singleRoom = deriveFloorState(single, { kind: 'room', floorId: 'only', roomId: 'lobby' });
eq([singleRoom.floorId, singleRoom.roomLabel, singleRoom.contextLabel, singleRoom.next.disabled], ['only', 'Lobby', 'Ground floor · Lobby', true], 'single floor room context');

// ---------- empty / malformed model ----------
for (const [label, model] of [
  ['null model', null],
  ['empty floors', { floors: [] }],
  ['non-array floors', { floors: 'nope' }],
  ['all invalid floors', { floors: [{ name: 'No id' }, { id: '' }] }],
] as Array<[string, unknown]>) {
  const state = deriveFloorState(model as BuildingModel, { kind: 'building' }, null);
  eq([state.mode, state.overview, state.floors.length, state.floorIndex, state.floorLabel, state.resumeFloorId, state.resumeFloorLabel, state.contextLabel], ['empty', true, 0, -1, null, null, null, 'Whole building'], `${label} state`);
  eq([state.previous.disabled, state.next.disabled, state.previous.view, state.next.view], [true, true, null, null], `${label} steps disabled`);
  eq(floorActionTarget(model as BuildingModel, { kind: 'building' }, null, { type: 'overview' }), null, `${label} overview action null`);
  eq(floorActionTarget(model as BuildingModel, { kind: 'floor', floorId: 'x' }, null, { type: 'next' }), null, `${label} next action null`);
  eq(floorActionTarget(model as BuildingModel, { kind: 'building' }, null, { type: 'floor', floorId: 'x' }), null, `${label} floor action null`);
}

// ---------- duplicate / malformed model never yields out-of-range navigation ----------
const dup = deriveFloorState(malformed, { kind: 'floor', floorId: 'f2' });
eq([dup.floors.map((f) => f.id), dup.floorIndex, dup.floorLabel, dup.previous.floorId, dup.next.floorId], [['f1', 'f2', 'f3'], 1, 'f2', 'f1', 'f3'], 'malformed model navigation');
eq(floorActionTarget(malformed, { kind: 'floor', floorId: 'f3' }, null, { type: 'next' }), null, 'malformed model top clamps');
eq(floorActionTarget(malformed, { kind: 'floor', floorId: 'f1' }, null, { type: 'previous' }), null, 'malformed model bottom clamps');
eq(deriveFloorState(malformed, { kind: 'floor', floorId: 'f1' }).next.view, { kind: 'floor', floorId: 'f2' }, 'duplicate id f2 is reached once');

console.log('buildingFloorPicker pure state tests passed');
