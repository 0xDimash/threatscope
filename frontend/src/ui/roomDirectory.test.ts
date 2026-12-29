/**
 * Tests for the pure Room placed-device directory model/search. Plain script; run from `frontend/`:
 *   npm test -- roomDirectory
 */
import type { Asset } from '../types/contract';
import type { RoomComponent } from '../scene/componentKinds';
import {
  BINDING_UNAVAILABLE_LABEL,
  BOUND_LABEL,
  ROOM_DIRECTORY_LIMIT,
  UNBOUND_LABEL,
  normalizeRoomSearchText,
  queryRoomDirectory,
  roomDirectoryEntries,
} from './roomDirectory';

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

function ok(condition: unknown, label: string): void {
  if (!condition) throw new Error(label);
}

function asset(id: string, name: string | null): Asset {
  return {
    id,
    name: (name ?? '') as string,
    kind: 'server',
    criticality: 3,
    district: null,
    position: { x: 0, y: 0, z: 0 },
    tags: [],
  };
}

function component(partial: Partial<RoomComponent> & Pick<RoomComponent, 'id' | 'kind'>): RoomComponent {
  return { x: 0, z: 0, asset_id: null, ...partial };
}

const assets: Asset[] = [
  asset('asset-rack', 'Municipal DC'),
  asset('asset-shared', 'Shared Sensor Node'),
  asset('asset-blank', '   '),
  asset('asset-cafe', 'Café Sensor'),
];

const layout: RoomComponent[] = [
  component({ id: 'placed-rack', kind: 'rack', asset_id: 'asset-rack' }),
  component({ id: 'placed-pc-1', kind: 'pc', asset_id: 'asset-shared' }),
  component({ id: 'placed-pc-2', kind: 'pc', asset_id: 'asset-shared' }),
  component({ id: 'placed-pc-unbound', kind: 'pc' }),
  component({ id: 'placed-monitor-missing', kind: 'monitor', asset_id: 'asset-missing' }),
  component({ id: 'placed-nas-blank', kind: 'nas', asset_id: 'asset-blank' }),
  component({ id: 'placed-cam', kind: 'cam', asset_id: 'asset-cafe' }),
  component({ id: 'placed-iot-1', kind: 'iot' }),
  component({ id: 'placed-iot-2', kind: 'iot' }),
];

// ---------- empty and malformed input ----------

eq(roomDirectoryEntries([], assets), [], 'zero placed components is empty');
eq(roomDirectoryEntries(null, assets), [], 'null components is empty');
eq(roomDirectoryEntries(undefined, undefined), [], 'missing layout and inventory is empty');
eq(roomDirectoryEntries([null as unknown as RoomComponent, { id: '', kind: 'pc', x: 0, z: 0, asset_id: null }], assets), [], 'malformed rows are skipped');
eq(roomDirectoryEntries([component({ id: 'dup', kind: 'pc' }), component({ id: 'dup', kind: 'rack' })], assets).length, 1, 'duplicate component id keeps first occurrence');

// ---------- labels, bindings and stable duplicate ordinals ----------

const rows = roomDirectoryEntries(layout, assets);
eq(rows.length, 9, 'all placed components are listed');
eq(rows.map((row) => row.componentId), layout.map((item) => item.id), 'component ids stay in layout order internally');
eq(rows.map((row) => row.label), [
  'Municipal DC',
  'Shared Sensor Node',
  'Shared Sensor Node',
  'Workstation',
  'Monitor',
  'NAS',
  'Café Sensor',
  'IoT Hub 1 of 2',
  'IoT Hub 2 of 2',
], 'kind labels, loaded names and stable duplicate ordinals');
eq(rows.map((row) => row.detail), [
  'Server Rack · Bound',
  'Workstation 1 of 2 · Bound',
  'Workstation 2 of 2 · Bound',
  'Unbound',
  'Binding unavailable',
  'Binding unavailable',
  'Camera · Bound',
  'Unbound',
  'Unbound',
], 'explicit bound, unbound and unavailable binding detail');
eq(rows.map((row) => row.binding), ['bound', 'bound', 'bound', 'unbound', 'unavailable', 'unavailable', 'bound', 'unbound', 'unbound'], 'binding states come from loaded layout and inventory only');
eq(rows.slice(1, 3).map((row) => [row.ordinal, row.duplicateCount]), [[1, 2], [2, 2]], 'same kind/name duplicate ordinals are stable');
eq(rows.slice(7, 9).map((row) => row.ordinal), [1, 2], 'unbound same-kind duplicates get ordinals');
eq(rows[3].name, null, 'unbound has no inventory name');
eq(rows[4].name, null, 'unknown binding does not fall back to an asset id');
eq(rows[5].name, null, 'blank asset name is not used');
eq([rows[4].bindingLabel, rows[5].bindingLabel], [BINDING_UNAVAILABLE_LABEL, BINDING_UNAVAILABLE_LABEL], 'unavailable binding label');
eq([rows[0].bindingLabel, rows[3].bindingLabel], [BOUND_LABEL, UNBOUND_LABEL], 'bound/unbound labels');

// Raw internal ids and private details must never appear in visible/searchable text.
const visibleText = rows.flatMap((row) => [row.label, row.detail, row.kindLabel, row.name ?? '', row.bindingLabel, row.searchText]).join(' | ');
for (const secret of ['placed-', 'asset-', '10.', 'http', 'Municipal DC']) {
  if (secret === 'Municipal DC') continue;
  ok(!visibleText.includes(secret), `visible/search text contains no raw id or network detail (${secret})`);
}
ok(rows.every((row) => !row.searchText.includes('placed-') && !row.searchText.includes('asset-')), 'search index has no raw ids');
ok(!visibleText.includes('asset-missing') && !visibleText.includes('asset-blank'), 'unavailable bindings never leak raw asset ids');

// Same inventory asset bound to different components stays distinct via componentId and ordinal.
eq(rows.slice(1, 3).map((row) => row.componentId), ['placed-pc-1', 'placed-pc-2'], 'shared inventory asset keeps distinct stable component ids');
eq(rows.slice(1, 3).map((row) => row.label), ['Shared Sensor Node', 'Shared Sensor Node'], 'same name rows stay distinguishable by detail ordinal');

// Unknown component kind degrades without leaking an id.
const unknownKind = roomDirectoryEntries([component({ id: 'legacy-x', kind: 'unknown' as RoomComponent['kind'] })], assets);
eq(unknownKind[0].label, 'Device', 'unknown kind falls back to Device');
eq(unknownKind[0].detail, 'Unbound', 'unknown kind still shows binding state');

// ---------- normalization and filtering ----------

eq(normalizeRoomSearchText('  Café – Workstation  '), 'cafe workstation', 'diacritics, case and punctuation normalized');
eq(normalizeRoomSearchText(null), '', 'non-string query is empty');

const all = queryRoomDirectory(rows, '');
eq(all, { entries: rows, total: 9, matches: 9, shown: 9, truncated: false, query: '', hasQuery: false }, 'blank query shows all rows');

const byKind = queryRoomDirectory(rows, 'workstation');
eq(byKind.matches, 3, 'kind label matches named and unbound workstations');
eq(byKind.entries.map((row) => row.componentId), ['placed-pc-1', 'placed-pc-2', 'placed-pc-unbound'], 'kind search keeps layout order');

const byName = queryRoomDirectory(rows, 'municipal');
eq(byName.entries.map((row) => row.label), ['Municipal DC'], 'human inventory name is searchable');

const accent = queryRoomDirectory(rows, 'cafe');
eq(accent.entries.map((row) => row.componentId), ['placed-cam'], 'accent-insensitive search');

const multi = queryRoomDirectory(rows, 'workstation shared');
eq(multi.entries.map((row) => row.componentId), ['placed-pc-1', 'placed-pc-2'], 'multi-token kind + name search');

const unboundWord = queryRoomDirectory(rows, 'unbound');
eq(unboundWord.matches, 0, 'binding status word is not in the kind/name search index');

for (const privateQuery of ['placed-rack', 'asset-shared', 'asset-missing', '10.', 'Municipal DC'.toLowerCase()]) {
  if (privateQuery === 'municipal dc') {
    eq(queryRoomDirectory(rows, privateQuery).matches, 1, 'human asset name remains searchable');
    continue;
  }
  eq(queryRoomDirectory(rows, privateQuery).matches, 0, `raw/private field is not searchable (${privateQuery})`);
}

const none = queryRoomDirectory(rows, 'zebra');
eq(none, { entries: [], total: 9, matches: 0, shown: 0, truncated: false, query: 'zebra', hasQuery: true }, 'no-match outcome');
const punctuation = queryRoomDirectory(rows, '---');
eq([punctuation.matches, punctuation.hasQuery], [0, true], 'punctuation-only query matches nothing');
const noRows = queryRoomDirectory([], 'x');
eq([noRows.total, noRows.matches, noRows.shown], [0, 0, 0], 'empty directory filter is empty');

// ---------- bounded rendering up to 64 rows ----------

const many: RoomComponent[] = Array.from({ length: 70 }, (_, index) => component({
  id: `many-${index + 1}`,
  kind: 'pc',
  asset_id: null,
}));
const manyRows = roomDirectoryEntries(many, assets);
eq(manyRows.length, 70, 'all placed rows are modelled');
eq([manyRows[0].label, manyRows[0].ordinal, manyRows[0].duplicateCount], ['Workstation 1 of 70', 1, 70], 'duplicate ordinal among 70');
const bounded = queryRoomDirectory(manyRows, '', ROOM_DIRECTORY_LIMIT);
eq([bounded.total, bounded.matches, bounded.shown, bounded.entries.length, bounded.truncated], [70, 70, 64, 64, true], 'rendering is capped at 64 rows with a truthful truncation flag');
eq(ROOM_DIRECTORY_LIMIT, 64, 'render cap is 64');
const exact64 = queryRoomDirectory(manyRows.slice(0, 64), '', ROOM_DIRECTORY_LIMIT);
eq([exact64.shown, exact64.truncated], [64, false], 'exactly 64 rows are not truncated');
const narrowed = queryRoomDirectory(manyRows, 'workstation');
eq(narrowed.entries.length, 64, 'search still matches rows past the render cap while capping output');
const fewer = queryRoomDirectory(manyRows.slice(0, 10), 'workstation');
eq(fewer.shown, 10, 'small result sets are not truncated');

console.log('roomDirectory: ok');
