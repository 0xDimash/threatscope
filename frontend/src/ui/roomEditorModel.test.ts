/**
 * Pure checks for the room editor model: ordered record preservation, grid collisions and
 * bounds, explicit move safety, serialization, counts and immutability. Run from `frontend/`:
 *   npm test -- roomEditorModel
 */
import type { RoomComponent } from '../scene/componentKinds';
import {
  GRID_SIZE,
  MAX_COMPONENTS,
  addRecord,
  beginMove,
  cancelMove,
  clearRecords,
  createEditorState,
  editorCounts,
  moveSelectedTo,
  recordById,
  removeSelected,
  selectRecord,
  selectSlot,
  serializeComponents,
  setBinding,
  slotAddress,
  slotForPosition,
  slotOccupants,
  slotPosition,
} from './roomEditorModel';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
}
function eq(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(name, a === e, `got ${a}, expected ${e}`);
}
function frozen<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const entry of Object.values(value as Record<string, unknown>)) frozen(entry);
    Object.freeze(value);
  }
  return value;
}

const fixture: RoomComponent[] = [
  { id: 'rack-keep', kind: 'rack', x: -4, z: -3, asset_id: 'asset-rack' },
  { id: 'switch-stack', kind: 'switch', x: -4, z: -3, asset_id: 'asset-switch' },
  { id: 'edge-cam', kind: 'cam', x: 6, z: 5, asset_id: null },
  { id: 'off-center-nas', kind: 'nas', x: 1.234, z: -2.345, asset_id: 'asset-nas' },
];
const originalJson = JSON.stringify(fixture);
const state0 = createEditorState(frozen(fixture));

eq('ordered records and exact coordinates survive load', serializeComponents(state0), fixture);
eq('input array is not mutated', JSON.stringify(fixture), originalJson);
check('stacked records share one slot without dedup', slotOccupants(state0, slotForPosition(-4, -3)!).map((r) => r.id).join(',') === 'rack-keep,switch-stack');
eq('boundary +6/+5 maps to the last slot', slotForPosition(6, 5), GRID_SIZE - 1);
eq('outside-room point has no grid slot', slotForPosition(6.1, 0), null);
eq('slot address is 1-based row/column', slotAddress(GRID_SIZE - 1), { row: 6, col: 8 });
eq('boundary record keeps exact coordinates', recordById(state0, 'edge-cam')?.x, 6);
eq('non-centre coordinates are not snapped on load', recordById(state0, 'off-center-nas') && { x: recordById(state0, 'off-center-nas')!.x, z: recordById(state0, 'off-center-nas')!.z }, { x: 1.234, z: -2.345 });
eq('counts include every stored record', editorCounts(state0), { total: 4, bound: 3, usedSlots: 3, sharedSlots: 1, offGrid: 0 });

// Selecting co-located records: grid picks first, picker can choose the other.
const selectedRack = selectSlot(state0, slotForPosition(-4, -3)!);
eq('grid click selects first record in shared slot', selectedRack.selectedId, 'rack-keep');
const selectedSwitch = selectRecord(selectedRack, 'switch-stack');
eq('picker selects the co-located switch', selectedSwitch.selectedId, 'switch-stack');
eq('selecting keeps original records intact', serializeComponents(selectedSwitch), fixture);

// Binding edits preserve geometry, order and placements.
const rebound = setBinding(selectedSwitch, 'switch-stack', 'asset-nas');
eq('binding edit changes only asset_id', serializeComponents(rebound).map((r) => [r.id, r.kind, r.x, r.z, r.asset_id]), [
  ['rack-keep', 'rack', -4, -3, 'asset-rack'],
  ['switch-stack', 'switch', -4, -3, 'asset-nas'],
  ['edge-cam', 'cam', 6, 5, null],
  ['off-center-nas', 'nas', 1.234, -2.345, 'asset-nas'],
]);
check('binding edit keeps the same grid slot', rebound.placements.get('switch-stack') === selectedSwitch.placements.get('switch-stack'));
eq('moved and original state coexist immutably', recordById(selectedSwitch, 'switch-stack')?.asset_id, 'asset-switch');
eq('same binding is a no-op', setBinding(rebound, 'switch-stack', 'asset-nas'), rebound);
eq('empty binding becomes null', recordById(setBinding(rebound, 'switch-stack', ''), 'switch-stack')?.asset_id, null);

// Add only to empty slots, respecting the API's 64-component limit.
const firstFree = Array.from({ length: GRID_SIZE }, (_, i) => i).find((slot) => slotOccupants(state0, slot).length === 0)!;
const addOccupied = addRecord(state0, slotForPosition(-4, -3)!, 'pc', 'new-pc');
check('add into a shared slot is rejected without change', !addOccupied.ok && addOccupied.state === state0);
const added = addRecord(state0, firstFree, 'pc', 'new-pc');
check('add into an empty slot succeeds', added.ok);
eq('added device is appended and snapped to the centre', serializeComponents(added.state).at(-1), { id: 'new-pc', kind: 'pc', ...slotPosition(firstFree), asset_id: null });
eq('add keeps the originals in order', serializeComponents(added.state).slice(0, 4), fixture);
eq('add selects the new device', added.state.selectedId, 'new-pc');

const empty = createEditorState([]);
eq('zero components is a valid layout', serializeComponents(empty), []);
check('zero-component editor counts are honest', editorCounts(empty).total === 0);
const firstAdd = addRecord(empty, 0, 'iot', 'first');
check('adding to an empty space works', firstAdd.ok);

const many = Array.from({ length: MAX_COMPONENTS }, (_, i): RoomComponent => ({
  id: `c-${i}`,
  kind: 'pc',
  x: -6 + (i % 8) * 1.5,
  z: -5 + (Math.floor(i / 8) % 6) * (10 / 6),
  asset_id: null,
}));
const full = createEditorState(frozen(many));
const addAtMax = addRecord(full, 0, 'pc', 'c-over');
check('65th device is rejected at the API limit', !addAtMax.ok && addAtMax.state === full && /64/.test(addAtMax.error ?? ''));
eq('64 stored devices all remain in order', serializeComponents(full).map((r) => r.id), many.map((r) => r.id));

const overflow = createEditorState([
  ...many.slice(0, 48),
  ...Array.from({ length: 4 }, (_, i): RoomComponent => ({ id: `extra-${i}`, kind: 'iot', x: 0, z: 0, asset_id: null })),
]);
eq('more than 48 devices are all retained', editorCounts(overflow).total, 52);
eq('overflow records keep their order', serializeComponents(overflow).slice(48).map((r) => r.id), ['extra-0', 'extra-1', 'extra-2', 'extra-3']);
check('overflow warns about shared slots', editorCounts(overflow).sharedSlots >= 1);

// Explicit move: safe on occupied destinations, no artificial displacement, id/binding preserved.
const edgeSelected = selectRecord(state0, 'edge-cam');
const moving = beginMove(edgeSelected);
check('begin move enters move mode', moving.moving);
const destination = 30;
const refused = moveSelectedTo(moving, slotForPosition(-4, -3)!);
check('move onto an occupied slot is refused with a reason', !refused.ok && /occupied/i.test(refused.error ?? ''));
check('refused move leaves state untouched', refused.state === moving);
check('refused move keeps move mode active', refused.state.moving);
const sameSlot = moveSelectedTo(moving, GRID_SIZE - 1);
check('moving onto the current slot cancels without snapping', sameSlot.ok && recordById(sameSlot.state, 'edge-cam')?.x === 6 && recordById(sameSlot.state, 'edge-cam')?.z === 5 && !sameSlot.state.moving);
const moved = moveSelectedTo(moving, destination);
check('move to an empty slot succeeds', moved.ok && !moved.state.moving);
eq('moved record updates only its coordinates to the snapped slot', recordById(moved.state, 'edge-cam'), {
  id: 'edge-cam', kind: 'cam', ...slotPosition(destination), asset_id: null,
});
eq('moved record stays in its original list position', serializeComponents(moved.state).map((r) => r.id), fixture.map((r) => r.id));
eq('other co-located record stays put', recordById(moved.state, 'rack-keep'), fixture[0]);
eq('bindings and kinds of other records stay untouched', serializeComponents(moved.state).filter((r) => r.id !== 'edge-cam'), fixture.filter((r) => r.id !== 'edge-cam'));

const switchMoving = beginMove(selectRecord(state0, 'switch-stack'));
const unpack = moveSelectedTo(switchMoving, destination);
check('moving one co-located record leaves the other claimable', unpack.ok && recordById(unpack.state, 'switch-stack')?.x === slotPosition(destination).x);
check('remaining co-located rack keeps original coordinates', recordById(unpack.state, 'rack-keep')?.x === -4 && recordById(unpack.state, 'rack-keep')?.z === -3);
const cancelled = cancelMove(switchMoving);
check('cancel move preserves the original records exactly', JSON.stringify(serializeComponents(cancelled)) === JSON.stringify(fixture));
check('cancel move clears move mode but keeps selection', !cancelled.moving && cancelled.selectedId === 'switch-stack');
const notMovingState = selectRecord(state0, 'rack-keep');
const notMoving = moveSelectedTo(notMovingState, destination);
check('move without Move mode is rejected', !notMoving.ok && notMoving.state === notMovingState);

const offGrid = createEditorState([{ id: 'outside', kind: 'cam', x: 6.1, z: 0, asset_id: 'asset-cam' }]);
eq('outside record is kept with no grid slot', editorCounts(offGrid).offGrid, 1);
const offMoved = moveSelectedTo(beginMove(selectRecord(offGrid, 'outside')), 2);
check('outside record can be explicitly moved into the grid', offMoved.ok && recordById(offMoved.state, 'outside')?.x === slotPosition(2).x && recordById(offMoved.state, 'outside')?.asset_id === 'asset-cam');

// Remove, clear, and the snapshot an Undo restores.
const removed = removeSelected(selectedSwitch);
eq('remove deletes only the selected record and keeps order', serializeComponents(removed.state).map((r) => r.id), ['rack-keep', 'edge-cam', 'off-center-nas']);
check('remove reports the removed record for Undo', removed.removed?.id === 'switch-stack');
const cleared = clearRecords(selectedSwitch);
eq('clear leaves zero records', editorCounts(cleared).total, 0);
eq('clear clears selection and move mode', [cleared.selectedId, cleared.moving], [null, false]);
eq('undo snapshot still serializes exactly', serializeComponents(selectedSwitch), fixture);

// Serialization never aliases model records.
const serialized = serializeComponents(state0);
serialized[0].x = 99;
eq('mutating serialized output does not change state', recordById(state0, 'rack-keep')?.x, -4);

if (failures > 0) throw new Error(`${failures} room editor model check(s) failed`);
console.log('roomEditorModel: ok');
