/**
 * Tests for the pure Room placed-device directory model/search. Plain script; run from `frontend/`:
 *   npm test -- roomDirectory
 */
import type { Asset } from '../types/contract';
import type { RoomComponent } from '../scene/componentKinds';
import {
  BINDING_UNAVAILABLE_LABEL,
  BOUND_LABEL,
  BOUND_NAME_UNAVAILABLE_LABEL,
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
  'Bound · name unavailable',
  'Camera · Bound',
  'Unbound',
  'Unbound',
], 'explicit bound, unbound and unavailable binding detail');
eq(rows.map((row) => row.binding), ['bound', 'bound', 'bound', 'unbound', 'unavailable', 'bound', 'bound', 'unbound', 'unbound'], 'binding states come from loaded layout and inventory only');
eq(rows.slice(1, 3).map((row) => [row.ordinal, row.duplicateCount]), [[1, 2], [2, 2]], 'same kind/name duplicate ordinals are stable');
eq(rows.slice(7, 9).map((row) => row.ordinal), [1, 2], 'unbound same-kind duplicates get ordinals');
eq(rows[3].name, null, 'unbound has no inventory name');
eq(rows[4].name, null, 'unknown binding does not fall back to an asset id');
eq(rows[5].name, null, 'blank asset name is not used');
eq([rows[4].bindingLabel, rows[5].bindingLabel], [BINDING_UNAVAILABLE_LABEL, BOUND_NAME_UNAVAILABLE_LABEL], 'missing target is unavailable; loaded blank-name target stays bound with name unavailable');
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

// ---------- legacy raw identifier / IP in the asset name field is not a human-readable name ----------

const rawNamedAssets: Asset[] = [
  asset('asset-same-id-sentinel', 'asset-same-id-sentinel'),
  asset('asset-same-component-sentinel', 'legacy-component-sentinel'),
  { ...asset('asset-same-ip-sentinel', '10.20.30.40'), ip: '10.20.30.40' },
  asset('asset-ipv4-sentinel', '192.0.2.7'),
  asset('asset-ipv6-sentinel', '2001:db8::1'),
  asset('asset-host-style', 'srv-01.corp.local'),
  asset('asset-human-name', 'Legacy Rack Host'),
];
const rawNamedRows = roomDirectoryEntries([
  component({ id: 'legacy-rack-sentinel', kind: 'rack', asset_id: 'asset-same-id-sentinel' }),
  component({ id: 'legacy-component-sentinel', kind: 'switch', asset_id: 'asset-same-component-sentinel' }),
  component({ id: 'rack-three', kind: 'pc', asset_id: 'asset-same-ip-sentinel' }),
  component({ id: 'rack-four', kind: 'monitor', asset_id: 'asset-ipv4-sentinel' }),
  component({ id: 'rack-five', kind: 'nas', asset_id: 'asset-ipv6-sentinel' }),
  component({ id: 'rack-six', kind: 'cam', asset_id: 'asset-host-style' }),
  component({ id: 'rack-seven', kind: 'iot', asset_id: 'asset-human-name' }),
], rawNamedAssets);
eq(rawNamedRows.slice(0, 5).map((row) => row.name), [null, null, null, null, null], 'raw identifier/IP name fields are treated as unavailable names');
eq(rawNamedRows.slice(0, 5).map((row) => row.binding), ['bound', 'bound', 'bound', 'bound', 'bound'], 'loaded assets with raw names still keep truthful bound binding state');
eq(rawNamedRows.slice(0, 5).map((row) => row.detail), Array(5).fill(BOUND_NAME_UNAVAILABLE_LABEL), 'raw-named rows show bound with name unavailable');
eq(rawNamedRows.slice(0, 5).map((row) => row.label), ['Server Rack', 'Switch', 'Workstation', 'Monitor', 'NAS'], 'raw-named rows fall back to generic kind labels');
eq([rawNamedRows[3].name, rawNamedRows[4].name], [null, null], 'IPv4 and IPv6 literal names are rejected even without a matching ip field');
const rawNamedText = rawNamedRows.slice(0, 5).flatMap((row) => [row.label, row.detail, row.kindLabel, row.name ?? '', row.searchText]).join(' | ');
const rawSentinels = ['asset-same-id-sentinel', 'asset-same-component-sentinel', 'legacy-component-sentinel', 'legacy-rack-sentinel', 'asset-same-ip-sentinel', '10.20.30.40', '192.0.2.7', '2001:db8::1'];
for (const sentinel of rawSentinels) {
  ok(!rawNamedText.includes(sentinel), `raw name sentinel is not visible/searchable (${sentinel})`);
  eq(queryRoomDirectory(rawNamedRows, sentinel).matches, 0, `raw name sentinel does not match search (${sentinel})`);
}
eq([rawNamedRows[5].name, rawNamedRows[5].binding, rawNamedRows[5].detail], ['srv-01.corp.local', 'bound', 'Camera · Bound'], 'host-style human names remain visible and bound');
eq([rawNamedRows[6].name, rawNamedRows[6].binding, rawNamedRows[6].detail], ['Legacy Rack Host', 'bound', 'IoT Hub · Bound'], 'legitimate human names remain visible and bound');
eq(queryRoomDirectory(rawNamedRows, 'srv-01').entries.map((row) => row.componentId), ['rack-six'], 'host-style name remains searchable');
eq(queryRoomDirectory(rawNamedRows, 'legacy rack').entries.map((row) => row.componentId), ['rack-seven'], 'legitimate human name remains searchable');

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

// ---------- localized kind labels and localized kind search (EN/RU/KK) ----------
const ruRows = roomDirectoryEntries(layout, assets, 'ru');
eq(ruRows[0].kindLabel, 'Серверная стойка', 'RU kind label is localized');
eq(ruRows[3].kindLabel, 'Рабочая станция', 'RU workstation kind label is localized');
eq(ruRows[0].label, 'Municipal DC', 'human name is preserved over localized kind');
eq(ruRows[3].label, 'Рабочая станция', 'unbound localized kind label is used when no name');
eq(ruRows[1].detail, 'Рабочая станция 1 of 2 · Bound', 'localized kind appears in detail while name/binding stay intact');
eq(ruRows[7].label, 'IoT-концентратор 1 of 2', 'localized duplicate label uses kind name without ids');
eq(queryRoomDirectory(ruRows, 'рабочая').entries.map((row) => row.componentId), ['placed-pc-1', 'placed-pc-2', 'placed-pc-unbound'], 'localized RU kind search matches');
eq(queryRoomDirectory(ruRows, 'workstation').entries.map((row) => row.componentId), ['placed-pc-1', 'placed-pc-2', 'placed-pc-unbound'], 'English kind search is preserved in RU locale');
eq(queryRoomDirectory(ruRows, 'municipal').entries.map((row) => row.componentId), ['placed-rack'], 'human name search is preserved in RU locale');

const kkRows = roomDirectoryEntries(layout, assets, 'kk');
eq(kkRows[1].kindLabel, 'Жұмыс станциясы', 'KK kind label is localized');
eq(kkRows[5].kindLabel, 'NAS', 'KK kind label keeps known NAS label');
eq(kkRows[3].label, 'Жұмыс станциясы', 'KK unbound label uses localized kind');
eq(queryRoomDirectory(kkRows, 'жұмыс').entries.map((row) => row.componentId), ['placed-pc-1', 'placed-pc-2', 'placed-pc-unbound'], 'localized KK kind search matches');
eq(queryRoomDirectory(kkRows, 'workstation').entries.map((row) => row.componentId), ['placed-pc-1', 'placed-pc-2', 'placed-pc-unbound'], 'English kind search is preserved in KK locale');

const localizedVisible = ruRows.flatMap((row) => [row.label, row.detail, row.kindLabel, row.name ?? '', row.bindingLabel, row.searchText]).join(' | ');
for (const secret of ['placed-', 'asset-missing', 'asset-blank', 'asset-rack']) {
  ok(!localizedVisible.includes(secret), `localized visible/search text contains no raw id (${secret})`);
}
eq(queryRoomDirectory(ruRows, 'placed-pc').matches, 0, 'raw component id is not searchable in RU locale');
eq(queryRoomDirectory(ruRows, 'asset-shared').matches, 0, 'raw asset id is not searchable in RU locale');

const unknownKindRu = roomDirectoryEntries([component({ id: 'legacy-x', kind: 'unknown' as RoomComponent['kind'] })], assets, 'ru');
eq(unknownKindRu[0].label, 'Device', 'unknown kind fallback stays stable in non-EN locale');

console.log('roomDirectory: ok');
