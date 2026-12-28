import { parseBuildingModel, type BuildingModel } from './buildingData';
import {
  DEFAULT_BUILDING_FILTERS,
  buildBuildingSearchIndex,
  humanizeKind,
  normalizeText,
  searchBuilding,
  stepResultIndex,
  suggestionsForView,
  type BuildingSearchOutcome,
  type BuildingSearchResult,
} from './buildingSearch';

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

function ok(condition: unknown, label: string): void {
  if (!condition) throw new Error(label);
}

function ids(outcome: BuildingSearchOutcome): string[] {
  return outcome.results.map((result) => result.id);
}

// ---------- normalization ----------

eq(normalizeText('  Demo-Building/Floor_0  '), 'demo building floor 0', 'case, punctuation and separators');
eq(normalizeText('Café – Noël'), 'cafe noel', 'diacritics stripped');
eq(normalizeText('Étage 2 · Réunion'), 'etage 2 reunion', 'diacritics and middle dot');
eq(normalizeText('Офис 3'), 'офис 3', 'non-Latin letters preserved');
eq(normalizeText('   ---  '), '', 'punctuation only becomes empty');
eq(humanizeKind('access-controller'), 'Access controller', 'humanized kind');
eq(humanizeKind('workstation'), 'Workstation', 'single word kind');
eq(humanizeKind('  '), 'Device', 'empty kind fallback');

// ---------- index: dedupe, floor-level devices, malformed input ----------

const dedupeModel = parseBuildingModel({
  floors: [
    {
      id: 'f1',
      name: 'Floor One',
      rooms: [
        {
          id: 'r1',
          name: 'Room One',
          devices: [
            { id: 'd1', name: 'Shared Device', kind: 'switch' },
            { id: 'd1', name: 'Duplicate In Same Room', kind: 'switch' },
            { id: 'd5', name: 'Recepção Printer', kind: 'printer' },
          ],
        },
        { id: 'r2', name: 'Room Two', devices: [{ id: 'd6', name: 'Printer', kind: 'printer' }] },
      ],
      devices: [
        { id: 'd1', name: 'Floor Duplicate', kind: 'switch', roomId: 'r1' },
        { id: 'd2', name: 'Moved Device', kind: 'ap', roomId: 'r1' },
        { id: 'd3', name: 'Unplaced Device', kind: 'ap' },
        { id: 'd4', name: 'Ghost Room Device', kind: 'ap', roomId: 'missing' },
      ],
    },
    {
      id: 'f2',
      name: 'Floor Two',
      rooms: [
        {
          id: 'r3',
          name: 'Room One',
          devices: [
            { id: 'd6', name: 'Printer', kind: 'printer' },
            { id: 'd7', name: 'Printer', kind: 'printer' },
          ],
        },
      ],
      devices: [{ id: 'd2', name: 'Moved Again', kind: 'ap', roomId: 'r3' }],
    },
    { name: 'Floor without id' },
    { id: 'f1', name: 'Duplicate floor id', rooms: [{ id: 'rx', name: 'Ghost Room', devices: [{ id: 'dx', name: 'Ghost Device' }] }] },
  ],
});
const dedupeIndex = buildBuildingSearchIndex(dedupeModel);

eq(dedupeIndex.floors, [{ id: 'f1', name: 'Floor One' }, { id: 'f2', name: 'Floor Two' }], 'valid floors only, duplicate floor dropped');
eq(dedupeIndex.counts, { floor: 2, room: 3, device: 5 }, 'counts deduplicate devices and drop unresolvable ones');
eq(dedupeIndex.entries.map((entry) => entry.result.id), ['f1', 'f2', 'r1', 'r2', 'r3', 'd1', 'd5', 'd2', 'd6', 'd7'], 'index order floors, rooms, devices with first occurrence winning');
eq(dedupeIndex.entries.map((entry) => entry.result.kind), [
  'floor', 'floor', 'room', 'room', 'room', 'device', 'device', 'device', 'device', 'device',
], 'entries are grouped by kind');

const dedupeDevices = searchBuilding(dedupeIndex, '', { kind: 'device' }).results;
const byId = new Map(dedupeDevices.map((result) => [result.id, result]));
eq([...byId.keys()], ['d1', 'd5', 'd2', 'd6', 'd7'], 'each device id appears once');
eq(byId.get('d1')!.title, 'Shared Device', 'first nested device name wins over later duplicate');
eq(byId.get('d1')!.context, 'Floor One · Room One', 'duplicate device keeps its room context');
eq(byId.get('d2')!.title, 'Moved Device', 'floor-level device with roomId is indexed once');
eq(byId.get('d2')!.view, { kind: 'room', floorId: 'f1', roomId: 'r1' }, 'moved device points at its explicit room');
eq(byId.get('d6')!.context, 'Floor One · Room Two', 'duplicate device id across floors keeps first location');
eq(byId.get('d7')!.context, 'Floor Two · Room One', 'later device keeps its own location');
eq(byId.has('d3'), false, 'unplaced floor device is not guessed into a room');
eq(byId.has('d4'), false, 'device naming an unknown room is skipped');
eq(byId.has('dx'), false, 'dropped duplicate floor does not leak entries');
eq(dedupeDevices.every((result) => result.kind === 'device' && result.deviceId === result.id), true, 'device results carry a matching deviceId');
eq(
  dedupeDevices.every((result) => result.view.kind === 'room' && result.view.floorId.length > 0 && result.view.roomId.length > 0),
  true,
  'device results require a concrete room view',
);

const dedupeRooms = searchBuilding(dedupeIndex, '', { kind: 'room' }).results;
eq(dedupeRooms.map((result) => result.context), [
  'Floor One · 3 devices', 'Floor One · 1 device', 'Floor Two · 1 device',
], 'room contexts name the floor and device count');
eq(dedupeRooms.every((result) => result.view.kind === 'room' && !('deviceId' in result)), true, 'room results have a room view without deviceId');
const dedupeFloors = searchBuilding(dedupeIndex, '', { kind: 'floor' }).results;
eq(dedupeFloors.map((result) => result.context), ['2 rooms · 4 devices', '1 room · 1 device'], 'floor contexts count only indexed rooms and devices');
eq(dedupeFloors.every((result) => result.view.kind === 'floor' && result.view.floorId === result.id), true, 'floor results have a floor view');
eq(dedupeFloors.some((result) => 'deviceId' in result), false, 'floor results have no deviceId');

// A nested device with a conflicting explicit roomId is invalid source: skipped without
// consuming its id, so a later valid occurrence can still be indexed where it belongs.
const conflictModel = parseBuildingModel({
  floors: [{
    id: 'f1',
    name: 'Floor One',
    rooms: [
      {
        id: 'r1',
        name: 'Room One',
        devices: [
          { id: 'd-conflict', name: 'Elsewhere Existing Room', kind: 'ap', roomId: 'r2' },
          { id: 'd-ghost', name: 'Elsewhere Unknown Room', kind: 'ap', roomId: 'missing' },
          { id: 'd-ok', name: 'Same Room Explicit', kind: 'ap', roomId: 'r1' },
          { id: 'd-later', name: 'Wrong First', kind: 'switch', roomId: 'r2' },
          { id: 'd-dup', name: 'First Valid', kind: 'switch' },
        ],
      },
      {
        id: 'r2',
        name: 'Room Two',
        devices: [
          { id: 'd-later', name: 'Right Later', kind: 'switch' },
          { id: 'd-dup', name: 'Second Duplicate', kind: 'switch' },
        ],
      },
    ],
    devices: [
      { id: 'd-floor', name: 'Floor Attached', kind: 'printer', roomId: 'r2' },
      { id: 'd-floor-ghost', name: 'Floor Ghost', kind: 'ups', roomId: 'missing' },
    ],
  }],
});
const conflictIndex = buildBuildingSearchIndex(conflictModel);
const conflictDevices = conflictIndex.entries.filter((entry) => entry.result.kind === 'device').map((entry) => entry.result);
eq(conflictIndex.counts, { floor: 1, room: 2, device: 4 }, 'conflicting or unresolvable nested devices are not counted');
eq(conflictDevices.map((result) => [result.id, result.title, result.context, result.view]), [
  ['d-ok', 'Same Room Explicit', 'Floor One · Room One', { kind: 'room', floorId: 'f1', roomId: 'r1' }],
  ['d-dup', 'First Valid', 'Floor One · Room One', { kind: 'room', floorId: 'f1', roomId: 'r1' }],
  ['d-later', 'Right Later', 'Floor One · Room Two', { kind: 'room', floorId: 'f1', roomId: 'r2' }],
  ['d-floor', 'Floor Attached', 'Floor One · Room Two', { kind: 'room', floorId: 'f1', roomId: 'r2' }],
], 'only verified same-floor placements are indexed, deterministically');
eq(conflictDevices.some((result) => result.id === 'd-conflict' || result.id === 'd-ghost' || result.id === 'd-floor-ghost'), false, 'invalid placements never produce results');
eq(conflictDevices.filter((result) => result.id === 'd-later').length, 1, 'skipped conflict does not consume the id');
eq(conflictDevices.filter((result) => result.id === 'd-dup').length, 1, 'first valid duplicate wins');
eq(ids(searchBuilding(conflictIndex, 'Wrong First')), [], 'skipped conflict title is not searchable');
eq(ids(searchBuilding(conflictIndex, 'Right Later')), ['d-later'], 'later valid occurrence is searchable in its own room');

// Same device name across rooms and floors stays distinguishable by context.
const printerResults = searchBuilding(dedupeIndex, 'printer').results;
eq(printerResults.map((result) => [result.id, result.title, result.context]), [
  ['d6', 'Printer', 'Floor One · Room Two'],
  ['d7', 'Printer', 'Floor Two · Room One'],
  ['d5', 'Recepção Printer', 'Floor One · Room One'],
], 'same device name keeps own room and floor context');
eq(printerResults.map((result) => result.view), [
  { kind: 'room', floorId: 'f1', roomId: 'r2' },
  { kind: 'room', floorId: 'f2', roomId: 'r3' },
  { kind: 'room', floorId: 'f1', roomId: 'r1' },
], 'same device name maps to its own room view');
const roomOneOutcome = searchBuilding(dedupeIndex, 'room one', { kind: 'room', limit: 2 });
eq(roomOneOutcome.results.map((result) => [result.id, result.context]), [
  ['r1', 'Floor One · 3 devices'],
  ['r3', 'Floor Two · 1 device'],
], 'same room name across floors keeps floor context and ranks before context-only matches');
eq(roomOneOutcome.total, 3, 'room on Floor One also matches through its floor context');

const emptyModel = parseBuildingModel(null);
const emptyIndex = buildBuildingSearchIndex(emptyModel);
eq(emptyIndex.entries.length, 0, 'null model has no entries');
eq(emptyIndex.floors, [], 'null model has no floor options');
eq(emptyIndex.counts, { floor: 0, room: 0, device: 0 }, 'null model counts are zero');
eq(searchBuilding(emptyIndex, 'reception'), { query: 'reception', results: [], total: 0, hasCriteria: true }, 'empty index searches to zero');

const broken = buildBuildingSearchIndex({
  floors: [null, 42, { id: '' }, { id: 'f1', name: 'Only Floor', rooms: null, devices: 'nope' }],
} as unknown as BuildingModel);
eq(broken.counts, { floor: 1, room: 0, device: 0 }, 'malformed model keeps only usable floor');
eq(broken.entries[0].result.context, '0 rooms · 0 devices', 'empty floor context is honest');
eq(ids(searchBuilding(broken, 'only')), ['f1'], 'usable floor is searchable');

const odd = buildBuildingSearchIndex({
  floors: [{
    id: 'f"q',
    name: 'Odd Floor',
    rooms: [{
      id: "r'1",
      name: '<Room>',
      devices: [{ id: 'd&1', name: 'A <B> & C', kind: '' }],
    }],
  }],
} as unknown as BuildingModel);
eq(searchBuilding(odd, 'a b c').results[0], {
  kind: 'device',
  id: 'd&1',
  title: 'A <B> & C',
  context: 'Odd Floor · <Room>',
  view: { kind: 'room', floorId: 'f"q', roomId: "r'1" },
  deviceId: 'd&1',
}, 'special characters in model text stay as plain data');
eq(ids(searchBuilding(odd, 'device')), ['d&1'], 'blank device kind falls back to device');
eq(ids(searchBuilding(odd, "r'1", { kind: 'room' })), ["r'1"], 'room id with punctuation is searchable');

// ---------- ranking ----------

const rankIndex = buildBuildingSearchIndex(parseBuildingModel({
  floors: [{
    id: 'f1',
    name: 'Ground Floor',
    rooms: [{
      id: 'r-main',
      name: 'Main Room',
      devices: [
        { id: 'd-exact-title', name: 'Delta', kind: 'workstation' },
        { id: 'delta', name: 'Storage Box', kind: 'nas' },
        { id: 'd-title-prefix', name: 'Delta Backup', kind: 'nas' },
        { id: 'd-title-token', name: 'Old Delta Unit', kind: 'nas' },
        { id: 'delta-02', name: 'Box Two', kind: 'nas' },
        { id: 'x-delta', name: 'Box Three', kind: 'nas' },
        { id: 'd-title-token-prefix', name: 'Old Deltamax', kind: 'nas' },
        { id: 'x-deltamax', name: 'Box Five', kind: 'nas' },
        { id: 'd-title-partial', name: 'Radelta', kind: 'ups' },
        { id: 'xxdeltax', name: 'Box Six', kind: 'ups' },
      ],
    }],
  }],
}));
const rankOutcome = searchBuilding(rankIndex, 'delta');
eq(ids(rankOutcome), [
  'd-exact-title',
  'delta',
  'd-title-prefix',
  'd-title-token',
  'delta-02',
  'x-delta',
  'd-title-token-prefix',
  'x-deltamax',
  'd-title-partial',
  'xxdeltax',
], 'exact name, exact id, title prefix, title token, id prefix, id token, token prefix, partial name, partial id');
eq(rankOutcome.total, 10, 'ranking total');
eq(rankOutcome.results[0].context, 'Ground Floor · Main Room', 'result keeps breadcrumb');

// Ranking order is stable for identical scores (model order: floors, rooms, devices).
const tieIndex = buildBuildingSearchIndex(parseBuildingModel({
  floors: [{
    id: 'f1',
    name: 'Tie Floor',
    rooms: [
      { id: 'r1', name: 'Lab', devices: [{ id: 'd1', name: 'Probe A', kind: 'ups' }] },
      { id: 'r2', name: 'Lab Annex', devices: [{ id: 'd2', name: 'Probe B', kind: 'ups' }] },
    ],
  }],
}));
eq(ids(searchBuilding(tieIndex, 'lab')), ['r1', 'r2', 'd1', 'd2'], 'equal scores keep model order; context matches follow');

// Context-only matches rank after name/id matches.
const mixed = buildBuildingSearchIndex(parseBuildingModel({
  floors: [{ id: 'f1', name: 'Ground Floor', rooms: [
    { id: 'r-quiet', name: 'Quiet Room', devices: [{ id: 'd-mixed', name: 'Delta', kind: 'workstation' }] },
  ] }],
}));
eq(ids(searchBuilding(mixed, 'delta quiet')), ['d-mixed'], 'multi-token query matches across title and room context');
eq(ids(searchBuilding(mixed, 'quiet')), ['r-quiet', 'd-mixed'], 'context match ranks after the named room');

// Combined-field and substring fallbacks still require every token to match.
const combined = buildBuildingSearchIndex(parseBuildingModel({
  floors: [{ id: 'f1', name: 'Floor One', rooms: [{ id: 'r-box', name: 'Box Room', devices: [
    { id: 'x1', name: 'Delta', kind: 'workstation' },
  ] }] }],
}));
eq(ids(searchBuilding(combined, 'delta box')), ['x1'], 'tokens spread across title and context match in the combined tier');
eq(searchBuilding(combined, 'delta missing').total, 0, 'unmatched token rejects the entry');

const substring = buildBuildingSearchIndex(parseBuildingModel({
  floors: [{ id: 'f1', name: 'Floor One', rooms: [{ id: 'r-quiet', name: 'Quiet Room', devices: [
    { id: 'x2', name: 'Radelta Box', kind: 'ups' },
  ] }] }],
}));
eq(ids(searchBuilding(substring, 'delt ox')), ['x2'], 'partial tokens match in the final substring tier');

// ---------- building-shaped search: diacritics, multi-token, compact codes, kinds ----------

const buildingModel = parseBuildingModel({
  floors: [
    {
      id: 'f1',
      name: 'Ground Floor',
      rooms: [
        { id: 'r-reception', name: 'Reception', devices: [
          { id: 'd-terminal', name: 'Reception Terminal', kind: 'workstation' },
          { id: 'd-lobby', name: 'Lobby Access Controller', kind: 'access-controller' },
        ] },
        { id: 'r-archive', name: 'Archive', devices: [{ id: 'd-nas', name: 'Archive NAS', kind: 'nas' }] },
        { id: 'r-meeting', name: 'Meeting Room A', devices: [{ id: 'd-display', name: 'Meeting A Display', kind: 'display' }] },
        { id: 'r-empty', name: 'Lobby & Circulation', devices: [] },
      ],
    },
    {
      id: 'f2',
      name: 'First Floor',
      rooms: [
        { id: 'r-reception-2', name: 'Reception', devices: [{ id: 'd-printer', name: 'Shared Printer', kind: 'printer' }] },
        { id: 'r-studio', name: 'Design Studio', devices: [
          { id: 'd-ws', name: 'Workspace WS-01', kind: 'workstation' },
          { id: 'd-switch', name: 'Floor 1 IDF Switch', kind: 'switch' },
        ] },
        { id: 'r-dupe-dev', name: 'Copy Room', devices: [{ id: 'd-printer-2', name: 'Shared Printer', kind: 'printer' }] },
        { id: 'r-weird', name: 'Café & <Lounge>', devices: [{ id: 'd-accent', name: 'Café Terminal', kind: 'workstation' }] },
      ],
    },
  ],
});
const buildingIndex = buildBuildingSearchIndex(buildingModel);
eq(buildingIndex.counts, { floor: 2, room: 8, device: 9 }, 'building-shaped counts');
eq(buildingIndex.entries.length, 19, 'all entries indexed once');
eq(buildingIndex.floors, [{ id: 'f1', name: 'Ground Floor' }, { id: 'f2', name: 'First Floor' }], 'floor filter options');

const reception = searchBuilding(buildingIndex, 'Reception');
eq(ids(reception), ['r-reception', 'r-reception-2', 'd-terminal', 'd-lobby', 'd-printer'], 'exact room, prefix device, then context matches');
eq(reception.results[0].context, 'Ground Floor · 2 devices', 'room rollout context');
eq(reception.results[2].context, 'Ground Floor · Reception', 'device breadcrumb');
eq(reception.results[4].context, 'First Floor · Reception', 'device in matching room on another floor');
eq(reception.total, 5, 'reception total');

eq(ids(searchBuilding(buildingIndex, 'terminal reception')), ['d-terminal'], 'token order does not matter');
eq(ids(searchBuilding(buildingIndex, 'ws01')), ['d-ws'], 'compact code matches Workspace WS-01');
eq(ids(searchBuilding(buildingIndex, 'ws-01')), ['d-ws'], 'hyphenated code matches');
eq(ids(searchBuilding(buildingIndex, 'cafe')), ['r-weird', 'd-accent'], 'accent-insensitive room and device');
eq(ids(searchBuilding(buildingIndex, 'lounge')), ['r-weird', 'd-accent'], 'device found by its room context');
eq(ids(searchBuilding(buildingIndex, 'access controller')), ['d-lobby'], 'multi-token device name');
eq(ids(searchBuilding(buildingIndex, 'workstation')), ['d-terminal', 'd-ws', 'd-accent'], 'device kind alias');
eq(ids(searchBuilding(buildingIndex, 'switch')), ['d-switch'], 'device kind and name');
eq(searchBuilding(buildingIndex, 'device').total, 9, 'device alias matches every device');
eq(ids(searchBuilding(buildingIndex, 'device', { limit: 4 })), ['d-terminal', 'd-lobby', 'd-nas', 'd-display'], 'limited device browse keeps model order');

const shared = searchBuilding(buildingIndex, 'shared printer').results;
eq(shared.map((result) => [result.id, result.context]), [
  ['d-printer', 'First Floor · Reception'],
  ['d-printer-2', 'First Floor · Copy Room'],
], 'same device name in two rooms is distinguished by breadcrumb');
eq(shared.map((result) => result.view), [
  { kind: 'room', floorId: 'f2', roomId: 'r-reception-2' },
  { kind: 'room', floorId: 'f2', roomId: 'r-dupe-dev' },
], 'same device name focuses the matching room');
eq(ids(searchBuilding(buildingIndex, 'd-printer-2')), ['d-printer-2'], 'exact id lookup');
eq(ids(searchBuilding(buildingIndex, 'r-dupe-dev')), ['r-dupe-dev'], 'exact room id lookup');

const ground = searchBuilding(buildingIndex, 'ground');
eq(ground.total, 9, 'floor name also finds its rooms and devices through context');
eq([ground.results[0].kind, ground.results[0].id], ['floor', 'f1'], 'matching floor ranks first');
const firstFloor = searchBuilding(buildingIndex, 'first floor');
eq(firstFloor.total, 10, 'floor name finds its floor, rooms and devices');
eq(firstFloor.results[0].view, { kind: 'floor', floorId: 'f2' }, 'floor view for floor query');

eq(searchBuilding(buildingIndex, 'zzz'), { query: 'zzz', results: [], total: 0, hasCriteria: true }, 'no matches');
eq(searchBuilding(buildingIndex, '!!!'), { query: '!!!', results: [], total: 0, hasCriteria: true }, 'punctuation-only query reports no matches');
eq(searchBuilding(buildingIndex, '   '), { query: '', results: [], total: 0, hasCriteria: false }, 'blank query has no criteria');
eq(searchBuilding(buildingIndex, ''), { query: '', results: [], total: 0, hasCriteria: false }, 'empty query does not dump entries');

// ---------- filters + limits ----------

eq(DEFAULT_BUILDING_FILTERS, { kind: 'all', floorId: null }, 'default filters');
eq(searchBuilding(buildingIndex, '', { ...DEFAULT_BUILDING_FILTERS }), { query: '', results: [], total: 0, hasCriteria: false }, 'default filters alone do not dump entries');

const allRooms = searchBuilding(buildingIndex, '', { kind: 'room' });
eq(allRooms.total, 8, 'room filter total');
eq(allRooms.hasCriteria, true, 'filter alone counts as criteria');
eq(allRooms.results.every((result) => result.kind === 'room'), true, 'room filter only returns rooms');
const limitedRooms = searchBuilding(buildingIndex, '', { kind: 'room', limit: 3 });
eq(limitedRooms.results.length, 3, 'limit trims the rendered list');
eq(limitedRooms.total, 8, 'limit keeps the full total');
eq(ids(limitedRooms), ['r-reception', 'r-archive', 'r-meeting'], 'filter-only browse uses model order');

const groundDevices = searchBuilding(buildingIndex, '', { kind: 'device', floorId: 'f1' });
eq(ids(groundDevices), ['d-terminal', 'd-lobby', 'd-nas', 'd-display'], 'floor + kind filters combine');
eq(groundDevices.results.every((result) => result.view.kind === 'room' && result.view.floorId === 'f1'), true, 'floor filter keeps views on that floor');

const firstFloorOnly = searchBuilding(buildingIndex, '', { floorId: 'f2' });
eq(firstFloorOnly.total, 10, 'floor filter includes floor, rooms and devices');
eq([firstFloorOnly.results[0].kind, firstFloorOnly.results[0].id], ['floor', 'f2'], 'floor filter lists the floor first');
eq(firstFloorOnly.results.slice(1, 5).every((result) => result.kind === 'room'), true, 'then rooms');
eq(firstFloorOnly.results.slice(5).every((result) => result.kind === 'device'), true, 'then devices');

eq(searchBuilding(buildingIndex, '', { kind: 'floor', floorId: 'f2' }).total, 1, 'single floor filter');
eq(searchBuilding(buildingIndex, '', { kind: 'device', floorId: 'missing' }), { query: '', results: [], total: 0, hasCriteria: true }, 'unknown floor filter has no matches');

eq(ids(searchBuilding(buildingIndex, 'Reception', { kind: 'room' })), ['r-reception', 'r-reception-2'], 'query + kind filter');
eq(ids(searchBuilding(buildingIndex, 'Reception', { floorId: 'f2' })), ['r-reception-2', 'd-printer'], 'query + floor filter keeps matching room context');
eq(searchBuilding(buildingIndex, 'Reception', { limit: 2 }), {
  query: 'Reception',
  results: [reception.results[0], reception.results[1]],
  total: 5,
  hasCriteria: true,
}, 'limited search outcome');
eq(searchBuilding(buildingIndex, 'Reception', { limit: 0 }), { query: 'Reception', results: [], total: 5, hasCriteria: true }, 'zero limit still reports total');
eq(searchBuilding(buildingIndex, '  Reception  ').query, 'Reception', 'query is trimmed for display');

// ---------- view-scoped suggestions ----------

eq(suggestionsForView(buildingIndex, { kind: 'building' }), null, 'whole building has no scoped suggestions');
eq(suggestionsForView(buildingIndex, null), null, 'missing view has no suggestions');
eq(suggestionsForView(buildingIndex, { kind: 'floor', floorId: 'missing' }), null, 'unknown floor has no suggestions');
eq(suggestionsForView(buildingIndex, { kind: 'room', floorId: 'f1', roomId: 'r-empty' }), null, 'empty room has no suggestions');

const groundRooms = suggestionsForView(buildingIndex, { kind: 'floor', floorId: 'f1' }, 2);
eq(groundRooms?.label, 'Rooms on this floor', 'floor suggestion label');
eq(groundRooms?.results.map((result) => result.id), ['r-reception', 'r-archive'], 'floor suggestions are rooms on that floor only');
eq(groundRooms?.remaining, 2, 'remaining room count');
eq(suggestionsForView(buildingIndex, { kind: 'floor', floorId: 'f1' })?.results.length, 4, 'default suggestion limit fits the four ground rooms');

const receptionDevices = suggestionsForView(buildingIndex, { kind: 'room', floorId: 'f1', roomId: 'r-reception' }, 1);
eq(receptionDevices?.label, 'Devices in this room', 'room suggestion label');
eq(receptionDevices?.results.map((result) => result.id), ['d-terminal'], 'room suggestions are devices in that room');
eq(receptionDevices?.remaining, 1, 'remaining device count');
eq(
  suggestionsForView(buildingIndex, { kind: 'room', floorId: 'f2', roomId: 'r-reception-2' })?.results.map((result) => result.id),
  ['d-printer'],
  'room suggestions do not leak into the same-named room on another floor',
);
eq(suggestionsForView(buildingIndex, { kind: 'room', floorId: 'f1', roomId: 'r-reception' }, 0), null, 'zero suggestion limit hides suggestions');

// ---------- selection stepping ----------

eq(stepResultIndex(0, 1, 4), 1, 'step down');
eq(stepResultIndex(0, -1, 4), 0, 'step up clamps at first');
eq(stepResultIndex(3, 1, 4), 3, 'step down clamps at last');
eq(stepResultIndex(-1, 1, 4), 0, 'first arrow down selects first');
eq(stepResultIndex(-1, -1, 4), 3, 'first arrow up selects last');
eq(stepResultIndex(-1, 1, 0), -1, 'empty list has no selection');
eq(stepResultIndex(2, 0, 4), 2, 'zero delta keeps selection');
eq(stepResultIndex(Number.NaN, 1, 3), 0, 'NaN current goes to first');
eq(stepResultIndex(1, 1, -3), -1, 'negative count has no selection');

const everyResult: BuildingSearchResult[] = buildingIndex.entries.map((entry) => entry.result);
ok(everyResult.every((result) => result.title.trim().length > 0 && result.context.trim().length > 0), 'every result has a title and context');
ok(everyResult.every((result) => result.view.kind !== 'building'), 'no result uses the whole-building view');

console.log('buildingSearch: ok');
