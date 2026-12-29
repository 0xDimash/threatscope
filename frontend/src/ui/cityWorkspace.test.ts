/**
 * Checks for the optional City simulation module: authored model consistency, exact Aster
 * Tower alignment with the 40-floor office fixture, bounded module-memory sanitising, filtering,
 * and offline/hash-only source guards. Run from frontend/: npm test -- city
 */
import {
  ASTER_FLOOR_GROUPS,
  CITY_ASTER_FLOOR_ROUTE_PREFIX,
  CITY_BUILDINGS,
  CITY_BUILDING_LINK,
  CITY_CATEGORIES,
  CITY_CATEGORIES_BY_ID,
  CITY_COMPACT_VIEWBOX,
  CITY_DEFAULT_MEMORY,
  CITY_EVENTS,
  CITY_START_OF_DAY,
  CITY_VIEWBOX,
  CITY_WINDOWS,
  CITY_WINDOW_MINUTES,
  asterFloorLevel,
  asterFloorRange,
  asterGroupEventCounts,
  buildingEventCount,
  buildingFloorCounts,
  cityAnchor,
  cityAsterFloorLink,
  cityClock,
  cityFloor,
  cityIso,
  countCityEvents,
  filterCityEvents,
  isDefaultCityMemory,
  sanitizeCityMemory,
  touchesBuilding,
} from './cityData';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `\n     ${detail}` : ''}`);
  }
}
function equal(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(name, a === e, `got ${a}\n     expected ${e}`);
}

// ---- authored dataset -------------------------------------------------------
equal('eight fictional buildings', CITY_BUILDINGS.length, 8);
equal('building indexes are 01..08 with Aster as 08', CITY_BUILDINGS.map((building) => [building.index, building.id]), [
  [1, 'archive'],
  [2, 'signal'],
  [3, 'relay'],
  [4, 'grid'],
  [5, 'clinic'],
  [6, 'transit'],
  [7, 'permit'],
  [8, 'aster'],
]);
check('building ids and names are unique', new Set(CITY_BUILDINGS.map((b) => b.id)).size === 8 && new Set(CITY_BUILDINGS.map((b) => b.name)).size === 8);
check('every building has a distinct silhouette', new Set(CITY_BUILDINGS.map((b) => b.style)).size === 8);
check('every building declares fictional floors and summary', CITY_BUILDINGS.every((b) => b.floors.length >= 2 && /fictional/i.test(b.summary) && b.floors.every((floor) => /^L\d+$/.test(floor.level))));
check('floor levels are unique inside every building', CITY_BUILDINGS.every((b) => new Set(b.floors.map((f) => f.level)).size === b.floors.length));
equal('ordinary building route stays unchanged', CITY_BUILDING_LINK, '#/building');
equal('narrow Aster floor route prefix', CITY_ASTER_FLOOR_ROUTE_PREFIX, '#/building/aster/');
equal('Aster floor link builds exact floor hashes', ['L0', 'L19', 'L39'].map((level) => cityAsterFloorLink(level)), [
  '#/building/aster/L0',
  '#/building/aster/L19',
  '#/building/aster/L39',
]);
equal('Aster floor link rejects non-model levels', ['L40', 'L01', 'l39', '../L39'].map((level) => cityAsterFloorLink(level)), [
  '#/building',
  '#/building',
  '#/building',
  '#/building',
]);

// ---- Aster Tower: exact 40-floor office-model alignment ---------------------
/**
 * Guard fixture copied from the current synthetic office model:
 * threatscope-midnight-tower40-20261229/frontend/src/scene/towerModel.ts
 * (`TOWER_FLOOR_COUNT = 40`, `makeFloors()` L0-L9 and L39, and the
 * `UPPER_FLOOR_PROGRAMS[(level - 10) % 8]` rotation for L10-L38).
 * City keeps its own static copy and does not import that module or Three.js.
 */
const CANONICAL_OFFICE_FLOOR_THEMES = [
  'Reception & Meeting',
  'Design & Project',
  'Operations & Support',
  'Engineering & Research',
  'Client Projects & Planning',
  'Research & Records',
  'Operations & Engineering',
  'Design & Finance',
  'Operations & Research',
  'Equipment & Common',
  'Design & Studio',
  'Engineering & Research',
  'Operations & Planning',
  'Finance & Records',
  'Client Projects',
  'People & Workplace',
  'Research & Data',
  'Product & Delivery',
  'Design & Studio',
  'Engineering & Research',
  'Operations & Planning',
  'Finance & Records',
  'Client Projects',
  'People & Workplace',
  'Research & Data',
  'Product & Delivery',
  'Design & Studio',
  'Engineering & Research',
  'Operations & Planning',
  'Finance & Records',
  'Client Projects',
  'People & Workplace',
  'Research & Data',
  'Product & Delivery',
  'Design & Studio',
  'Engineering & Research',
  'Operations & Planning',
  'Finance & Records',
  'Client Projects',
  'Sky Commons & Leadership',
];

const aster = CITY_BUILDINGS.find((building) => building.id === 'aster')!;
equal('Aster Tower identity', [aster.name, aster.kind, aster.style, aster.labelDetail], ['Aster Tower', 'Office tower', 'highrise', '40F']);
equal('Aster has the office model’s L0-L39 levels', aster.floors.map((floor) => floor.level), Array.from({ length: 40 }, (_, level) => `L${level}`));
equal('Aster floor labels match the canonical 40-floor office fixture', aster.floors.map((floor) => floor.name), CANONICAL_OFFICE_FLOOR_THEMES);
check('Aster floor labels are sequential relative model levels', aster.floors.every((floor, index) => floor.level === asterFloorLevel(index)));
check('Aster summary states labels follow the authored model and height is compressed', /labels follow the authored model, height compressed on the map\./.test(aster.summary));
equal('Aster representative authored floors', ['L0', 'L9', 'L10', 'L12', 'L28', 'L34', 'L38', 'L39'].map((level) => cityFloor('aster', level)?.name), [
  'Reception & Meeting',
  'Equipment & Common',
  'Design & Studio',
  'Operations & Planning',
  'Operations & Planning',
  'Design & Studio',
  'Client Projects',
  'Sky Commons & Leadership',
]);
equal('Aster floor-use bands cover all 40 floors top-down using exact model boundary names', [...ASTER_FLOOR_GROUPS].reverse().map((group) => [asterFloorRange(group), group.use, group.to - group.from + 1]), [
  ['L39', 'Sky Commons & Leadership', 1],
  ['L34–L38', 'Design & Studio → Client Projects', 5],
  ['L26–L33', 'Design & Studio → Product & Delivery', 8],
  ['L18–L25', 'Design & Studio → Product & Delivery', 8],
  ['L10–L17', 'Design & Studio → Product & Delivery', 8],
  ['L0–L9', 'Reception & Meeting → Equipment & Common', 10],
]);
check('every band summary is derived from the exact boundary floor names', ASTER_FLOOR_GROUPS.every((group) => {
  const first = CANONICAL_OFFICE_FLOOR_THEMES[group.from];
  const last = CANONICAL_OFFICE_FLOOR_THEMES[group.to];
  return group.use === (first === last ? first : `${first} → ${last}`);
}));
check('Aster bands tile L0..L39 with no gaps or overlaps', (() => {
  let next = 0;
  for (const group of ASTER_FLOOR_GROUPS) {
    if (group.from !== next || group.to < group.from || group.to > 39) return false;
    next = group.to + 1;
  }
  return next === 40;
})());
equal('Aster band ids are stable', ASTER_FLOOR_GROUPS.map((group) => group.id), ['ground', 'cycle-1', 'cycle-2', 'cycle-3', 'cycle-4', 'top']);
check('Aster has no legacy L01-L40 or invented use labels left', !aster.floors.some((floor) => floor.level === 'L40' || floor.level === 'L01') && !/Terrace & plant|Client suites|Design studio|Lobby & reception/.test(JSON.stringify(aster.floors)));

equal('five event categories', CITY_CATEGORIES.map((category) => category.id), ['probe', 'access', 'transfer', 'disruption', 'policy']);
check('each category has a unique shape and dash pattern', new Set(CITY_CATEGORIES.map((c) => c.shape)).size === 5 && new Set(CITY_CATEGORIES.map((c) => c.dash)).size === 5);
check('every category palette entry is a hex colour', CITY_CATEGORIES.every((c) => /^#[0-9a-f]{6}$/.test(c.color)));

equal('twenty-three authored synthetic events', CITY_EVENTS.length, 23);
check('event ids are sequential, unique and chronological', CITY_EVENTS.every((event, index) => event.id === `SIM-${String(index + 1).padStart(3, '0')}` && (index === 0 || event.minute > CITY_EVENTS[index - 1].minute)));
check('every event has exactly the authored fields', CITY_EVENTS.every((event) => JSON.stringify(Object.keys(event).sort()) === JSON.stringify(['category', 'id', 'minute', 'note', 'sourceFloor', 'sourceId', 'targetFloor', 'targetId'])));
check('events stay inside the 20:00-05:30 synthetic window', CITY_EVENTS.every((event) => event.minute >= 0 && event.minute < CITY_WINDOW_MINUTES));
check('every event is a single category and an inter-building logical link between declared fictional sites', CITY_EVENTS.every((event) => event.category in CITY_CATEGORIES_BY_ID && event.sourceId !== event.targetId));
check('every event references an authored floor on both ends', CITY_EVENTS.every((event) => cityFloor(event.sourceId, event.sourceFloor) !== undefined && cityFloor(event.targetId, event.targetFloor) !== undefined));
check('every event note names it as authored, synthetic or fictional', CITY_EVENTS.every((event) => /authored|synthetic|fictional/i.test(event.note)));
equal('Aster Tower links use exact L0-L39 floors and declared sites', CITY_EVENTS.filter((event) => touchesBuilding(event, 'aster')).map((event) => [event.id, event.category, event.sourceId, event.sourceFloor, event.targetId, event.targetFloor]), [
  ['SIM-021', 'transfer', 'aster', 'L28', 'archive', 'L04'],
  ['SIM-022', 'probe', 'signal', 'L02', 'aster', 'L39'],
  ['SIM-023', 'disruption', 'aster', 'L12', 'grid', 'L03'],
]);
const topIncident = CITY_EVENTS.find((event) => event.id === 'SIM-022')!;
check('SIM-022 is an authored incident whose destination is Aster top floor L39', topIncident.targetId === 'aster' && topIncident.targetFloor === 'L39' && cityFloor('aster', 'L39')?.name === 'Sky Commons & Leadership' && /sky-commons poll/i.test(topIncident.note));

const modelJson = JSON.stringify({ buildings: CITY_BUILDINGS, events: CITY_EVENTS, categories: CITY_CATEGORIES });
check('model contains no operational, network or real-world security fields', !/\b(?:ip|ip_address|severity|risk|score|mitre|tactic|technique|technique_id|cve|password|credential|token|ingress|malware|ransomware|phishing|exploit|payload|latitude|longitude|gps)\b/i.test(modelJson));
check('model contains no IP addresses, URLs or MITRE-style ids', !/\b\d{1,3}(?:\.\d{1,3}){3}\b|https?:\/\/|T\d{4}\b/.test(modelJson));

// ---- clock and time windows -------------------------------------------------
equal('window opens at 20:00', cityClock(0), '20:00');
equal('mid-evening clock', cityClock(12), '20:12');
equal('window wraps past midnight', cityClock(180), '23:00');
equal('after-midnight clock', cityClock(360), '02:00');
equal('window closes at 05:30', cityClock(CITY_WINDOW_MINUTES), '05:30');
equal('start-of-day constant is 20:00', CITY_START_OF_DAY, 1200);
equal('time filters', CITY_WINDOWS.map((window) => window.id), ['all', 'evening', 'late', 'dawn']);
equal('time window labels', CITY_WINDOWS.map((window) => window.label), ['Full night', '20:00–23:00', '23:00–02:00', '02:00–05:30']);

// ---- category and time filtering -------------------------------------------
equal('category totals', CITY_CATEGORIES.map((category) => [category.id, countCityEvents(CITY_EVENTS, category.id)]), [
  ['probe', 5],
  ['access', 4],
  ['transfer', 5],
  ['disruption', 5],
  ['policy', 4],
]);
equal('full-night window shows every event', filterCityEvents(CITY_EVENTS, 'all', 'all').map((event) => event.id), CITY_EVENTS.map((event) => event.id));
equal('window counts sum to the full ledger', CITY_WINDOWS.slice(1).map((window) => filterCityEvents(CITY_EVENTS, 'all', window.id).length).reduce((a, b) => a + b, 0), 23);
equal('window counts by part of night', CITY_WINDOWS.map((window) => [window.id, filterCityEvents(CITY_EVENTS, 'all', window.id).length]), [
  ['all', 23],
  ['evening', 9],
  ['late', 7],
  ['dawn', 7],
]);
equal('probe + late', filterCityEvents(CITY_EVENTS, 'probe', 'late').map((event) => event.id), ['SIM-010']);
equal('probe + dawn keeps the top-floor incident as a destination', filterCityEvents(CITY_EVENTS, 'probe', 'dawn').map((event) => [event.id, event.targetId, event.targetFloor]), [
  ['SIM-017', 'grid', 'L02'],
  ['SIM-022', 'aster', 'L39'],
]);
equal('transfer + dawn includes the tower batch', filterCityEvents(CITY_EVENTS, 'transfer', 'dawn').map((event) => event.id), ['SIM-019', 'SIM-021']);
equal('access + evening', filterCityEvents(CITY_EVENTS, 'access', 'evening').map((event) => event.id), ['SIM-002', 'SIM-006']);
equal('policy + dawn is an honest empty combination', filterCityEvents(CITY_EVENTS, 'policy', 'dawn'), []);
check('filtering never mutates or reorders the source', filterCityEvents(CITY_EVENTS, 'all', 'all').map((event) => event.id).join() === CITY_EVENTS.map((event) => event.id).join());

// ---- building and floor summaries ------------------------------------------
const archiveEvents = filterCityEvents(CITY_EVENTS, 'all', 'all').filter((event) => touchesBuilding(event, 'archive'));
equal('archive visible-event count', buildingEventCount('archive', CITY_EVENTS), 9);
equal('archive floor counts', buildingFloorCounts('archive', CITY_EVENTS), { L01: 0, L02: 2, L03: 2, L04: 4, L05: 1 });
equal('floor counts sum to touching events for archive', Object.values(buildingFloorCounts('archive', archiveEvents)).reduce((a, b) => a + b, 0), archiveEvents.length);
const policyVisible = filterCityEvents(CITY_EVENTS, 'policy', 'all');
equal('policy-only archive floor counts', buildingFloorCounts('archive', policyVisible), { L01: 0, L02: 0, L03: 1, L04: 1, L05: 0 });
equal('policy-only archive event count', buildingEventCount('archive', policyVisible), 2);
equal('empty filter produces zeroed floors, never missing keys', buildingFloorCounts('clinic', filterCityEvents(CITY_EVENTS, 'policy', 'dawn')), { L01: 0, L02: 0, L03: 0, L04: 0 });
check(
  'every building floor summary matches its touching-event count',
  CITY_BUILDINGS.every((building) => {
    const counted = Object.values(buildingFloorCounts(building.id, CITY_EVENTS)).reduce((a, b) => a + b, 0);
    return counted === buildingEventCount(building.id, CITY_EVENTS);
  }),
);
const allFloorCells = CITY_BUILDINGS.map((b) => Object.values(buildingFloorCounts(b.id, CITY_EVENTS)).reduce((a, c) => a + c, 0)).reduce((a, c) => a + c, 0);
equal('every event contributes exactly two floor counts', allFloorCells, CITY_EVENTS.length * 2);
equal('transit floor split is genuine', buildingFloorCounts('transit', CITY_EVENTS), { L01: 1, L02: 4 });

const asterCounts = buildingFloorCounts('aster', CITY_EVENTS);
equal('Aster has one authored count for each of its 40 real levels', [Object.keys(asterCounts).length, asterCounts.L0, asterCounts.L12, asterCounts.L28, asterCounts.L38, asterCounts.L39], [40, 0, 1, 1, 0, 1]);
equal('Aster touching-event count', buildingEventCount('aster', CITY_EVENTS), 3);
equal('Aster group counts over the full night', asterGroupEventCounts(CITY_EVENTS), { ground: 0, 'cycle-1': 1, 'cycle-2': 0, 'cycle-3': 1, 'cycle-4': 0, top: 1 });
const disruptionVisible = filterCityEvents(CITY_EVENTS, 'disruption', 'all');
equal('Aster group counts follow the active filter', [buildingEventCount('aster', disruptionVisible), asterGroupEventCounts(disruptionVisible)], [1, { ground: 0, 'cycle-1': 1, 'cycle-2': 0, 'cycle-3': 0, 'cycle-4': 0, top: 0 }]);
const probeDawnVisible = filterCityEvents(CITY_EVENTS, 'probe', 'dawn');
equal('Aster top-floor group follows the probe + dawn filter', [buildingEventCount('aster', probeDawnVisible), asterGroupEventCounts(probeDawnVisible)], [1, { ground: 0, 'cycle-1': 0, 'cycle-2': 0, 'cycle-3': 0, 'cycle-4': 0, top: 1 }]);
equal('Aster group counts are zero when no visible event touches it', asterGroupEventCounts(policyVisible), { ground: 0, 'cycle-1': 0, 'cycle-2': 0, 'cycle-3': 0, 'cycle-4': 0, top: 0 });

// ---- bounded module-memory state -------------------------------------------
const validCamera = { zoom: 2, centerX: 620, centerY: 220 } as const;
const validJourney = {
  category: 'probe' as const,
  windowId: 'dawn' as const,
  selectedBuildingId: 'aster' as const,
  activeEventId: 'SIM-022',
  asterFloor: 'L39',
  camera: validCamera,
};
equal('a valid selected-incident journey restores exactly', sanitizeCityMemory(validJourney), validJourney);
check('the journey is non-default and therefore rememberable', !isDefaultCityMemory(validJourney));
equal('building + floor state without an active event restores exactly', sanitizeCityMemory({ category: 'transfer', windowId: 'all', selectedBuildingId: 'aster', activeEventId: null, asterFloor: 'L28', camera: validCamera }), { category: 'transfer', windowId: 'all', selectedBuildingId: 'aster', activeEventId: null, asterFloor: 'L28', camera: validCamera });
equal('a valid non-Aster incident restores exactly', sanitizeCityMemory({ category: 'transfer', windowId: 'late', selectedBuildingId: 'transit', activeEventId: 'SIM-012', asterFloor: 'L12', camera: null }), { category: 'transfer', windowId: 'late', selectedBuildingId: 'transit', activeEventId: 'SIM-012', asterFloor: 'L12', camera: null });
equal('empty or wrong-shaped memory falls back to defaults', [sanitizeCityMemory(undefined), sanitizeCityMemory(null), sanitizeCityMemory('bad'), sanitizeCityMemory([])], [CITY_DEFAULT_MEMORY, CITY_DEFAULT_MEMORY, CITY_DEFAULT_MEMORY, CITY_DEFAULT_MEMORY]);
equal('invalid fields reset individually', sanitizeCityMemory({ category: 'bogus', windowId: 'noon', selectedBuildingId: 'mall', activeEventId: 'SIM-999', asterFloor: 'L99' }), CITY_DEFAULT_MEMORY);
equal('legacy L01-L40 floor values are rejected in favour of L0', [sanitizeCityMemory({ ...CITY_DEFAULT_MEMORY, asterFloor: 'L01' }).asterFloor, sanitizeCityMemory({ ...CITY_DEFAULT_MEMORY, asterFloor: 'L40' }).asterFloor, sanitizeCityMemory({ ...CITY_DEFAULT_MEMORY, asterFloor: 'L39' }).asterFloor], ['L0', 'L0', 'L39']);
equal('active event and selected building must agree on the authored destination', sanitizeCityMemory({ ...validJourney, selectedBuildingId: 'archive' }).activeEventId, null);
equal('an event hidden by the restored category filter is dropped', [sanitizeCityMemory({ ...validJourney, category: 'access' }).activeEventId, sanitizeCityMemory({ ...validJourney, category: 'access' }).selectedBuildingId], [null, 'aster']);
equal('an event hidden by the restored time window is dropped', [sanitizeCityMemory({ ...validJourney, windowId: 'evening' }).activeEventId, sanitizeCityMemory({ ...validJourney, windowId: 'evening' }).selectedBuildingId], [null, 'aster']);
equal('an active event without a selected destination is dropped', sanitizeCityMemory({ ...validJourney, selectedBuildingId: null }).activeEventId, null);
equal('unknown active event ids are dropped without losing valid filters or floor', sanitizeCityMemory({ ...validJourney, activeEventId: 'SIM-999' }), { ...validJourney, activeEventId: null });
equal('remembered camera survives alongside the journey and invalid cameras fall back to fit', [
  sanitizeCityMemory({ ...validJourney, camera: { zoom: 2.5, centerX: 700, centerY: 190 } }).camera,
  sanitizeCityMemory({ ...validJourney, camera: { zoom: 1, centerX: 500, centerY: 290 } }).camera,
  sanitizeCityMemory({ ...validJourney, camera: { zoom: 99, centerX: 9999, centerY: -50 } }).camera,
  sanitizeCityMemory({ ...validJourney, camera: { zoom: 'bad', centerX: 500, centerY: 290 } }).camera,
  sanitizeCityMemory({ category: 'all', windowId: 'all', selectedBuildingId: 'aster', activeEventId: null, asterFloor: 'L0' }).camera,
], [
  { zoom: 2.5, centerX: 700, centerY: 190 },
  null,
  { zoom: 2.5, centerX: 800, centerY: 116 },
  null,
  null,
]);
check('default memory is recognised and every meaningful field breaks default', isDefaultCityMemory(CITY_DEFAULT_MEMORY) && !isDefaultCityMemory({ ...CITY_DEFAULT_MEMORY, category: 'probe' }) && !isDefaultCityMemory({ ...CITY_DEFAULT_MEMORY, windowId: 'dawn' }) && !isDefaultCityMemory({ ...CITY_DEFAULT_MEMORY, selectedBuildingId: 'aster' }) && !isDefaultCityMemory({ ...CITY_DEFAULT_MEMORY, activeEventId: 'SIM-022' }) && !isDefaultCityMemory({ ...CITY_DEFAULT_MEMORY, asterFloor: 'L39' }) && !isDefaultCityMemory({ ...CITY_DEFAULT_MEMORY, camera: validCamera }) && isDefaultCityMemory({ ...CITY_DEFAULT_MEMORY, camera: null }));

// ---- scene geometry stays inside both authored viewBoxes --------------------
function inBox(point: { x: number; y: number }, box: { x: number; y: number; width: number; height: number }): boolean {
  return point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height;
}
check('every building anchor is inside the desktop and compact viewBoxes', CITY_BUILDINGS.every((b) => inBox(cityAnchor(b.id), CITY_VIEWBOX) && inBox(cityAnchor(b.id), CITY_COMPACT_VIEWBOX)));
check('every building label is inside the desktop and compact viewBoxes', CITY_BUILDINGS.every((b) => inBox(b.label, CITY_VIEWBOX) && inBox(b.label, CITY_COMPACT_VIEWBOX)));
check('compact viewBox is a real crop of the desktop scene', CITY_COMPACT_VIEWBOX.width < CITY_VIEWBOX.width && CITY_COMPACT_VIEWBOX.height < CITY_VIEWBOX.height && CITY_COMPACT_VIEWBOX.x > 0 && CITY_COMPACT_VIEWBOX.y > 0);
const isoOrigin = cityIso(0, 0, 0);
check('isometric projection keeps the origin in the scene', isoOrigin.x === 500 && isoOrigin.y === 320);
check('labels stay distinct at compact size', (() => {
  const spots = CITY_BUILDINGS.map((b) => ({
    x: ((b.label.x - CITY_COMPACT_VIEWBOX.x) / CITY_COMPACT_VIEWBOX.width) * 100,
    y: ((b.label.y - CITY_COMPACT_VIEWBOX.y) / CITY_COMPACT_VIEWBOX.height) * 100,
  }));
  return spots.every((a, i) => spots.every((b, j) => i === j || Math.abs(a.x - b.x) > 10 || Math.abs(a.y - b.y) > 6));
})());
check('Aster label has a compact safe margin on a 320px phone', (() => {
  const center = ((aster.label.x - CITY_COMPACT_VIEWBOX.x) / CITY_COMPACT_VIEWBOX.width) * 296;
  const top = ((aster.label.y - CITY_COMPACT_VIEWBOX.y) / CITY_COMPACT_VIEWBOX.height) * 218;
  return center - 48 >= 0 && center + 48 <= 296 && top - 16 >= 0;
})());

// ---- source-level offline, memory and accessibility guards ------------------
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (name: string): string => fs.readFileSync(`${cwd}/src/ui/${name}`, 'utf8');
const dataSource = read('cityData.ts');
const workspaceSource = read('cityWorkspace.ts');
const messagesSource = read('cityUiMessages.ts');
const cssSource = read('cityWorkspace.css');
const uiAll = `${dataSource}\n${workspaceSource}\n${messagesSource}`;
const tsAll = uiAll;

check('stable mount API is exported with the required signature', /export function mountCityWorkspace\(\s*host:\s*HTMLElement,?\s*\):\s*\(\)\s*=>\s*void/.test(workspaceSource));
check('module makes no fetch, socket or browser-storage calls', !/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|navigator\.sendBeacon/.test(tsAll));
check('bounded module memory is one WeakMap snapshot per host, not storage/network', /const rememberedCity = new WeakMap<HTMLElement, CityMemoryState>\(\)/.test(workspaceSource) && /sanitizeCityMemory\(rememberedCity\.get\(host\)\)/.test(workspaceSource) && /rememberedCity\.set\(host, snapshot\)/.test(workspaceSource) && /rememberedCity\.delete\(host\)/.test(workspaceSource) && /function persistMemory\(\): void/.test(workspaceSource) && !/new Map<.*CityMemoryState/.test(workspaceSource));
check('unmount persists the compact snapshot and reset explicitly clears it', /disposed = true;\s*persistMemory\(\);/.test(workspaceSource) && /function resetView\(\): void \{[\s\S]*?category = 'all';[\s\S]*?timeWindowId = 'all';[\s\S]*?selectedBuildingId = null;[\s\S]*?activeEventId = null;[\s\S]*?asterSelectedFloor = 'L0';[\s\S]*?rememberedCity\.delete\(host\);/.test(workspaceSource));
check('selecting a destination incident points the inspector at Aster and its target floor', /activeEventId = event\.id;[\s\S]*?selectedBuildingId = event\.targetId;[\s\S]*?if \(event\.targetId === 'aster'\) asterSelectedFloor = event\.targetFloor;/.test(workspaceSource));
check('module has no external URL except the SVG namespace', (() => {
  const withoutSvg = tsAll.replaceAll('http://www.w3.org/2000/svg', '');
  return !/https?:\/\//.test(withoutSvg) && !/https?:\/\//.test(cssSource);
})());
check('stylesheet has no imports, external assets, fonts or gradients', !/@import|url\(|@font-face|gradient\(/i.test(cssSource));
check('scene paint references are fragment-only internal ids', (() => {
  const refs = [...tsAll.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1]);
  return refs.length >= 2 && refs.every((ref) => ref.startsWith('#'));
})());
check('workspace uses no browser location, history or cookie APIs', !/location\.|history\.|document\.cookie/.test(workspaceSource));
check('only one assigned link exists and it uses the validated Aster floor helper', (workspaceSource.match(/\.href\s*=/g) ?? []).length === 1 && /link\.href\s*=\s*cityAsterFloorLink\(level\)/.test(workspaceSource) && /CITY_BUILDING_LINK\s*=\s*'#\/building'/.test(dataSource) && /CITY_ASTER_FLOOR_ROUTE_PREFIX\s*=\s*'#\/building\/aster\/'/.test(dataSource));
const tsWithoutComments = tsAll.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const hashRoutes = tsWithoutComments.match(/#\/[A-Za-z0-9/_-]*/g) ?? [];
check('only #/building and the narrow Aster floor route prefix appear in the module', hashRoutes.length > 0 && hashRoutes.every((hash) => hash === '#/building' || hash === '#/building/aster/'));
check('one amber synthetic badge lives in the persistent shell topbar; City repeats no provenance label', (uiAll.match(/Synthetic · not observed/g) ?? []).length === 0 && !/city-provenance|city\.provenance/.test(`${workspaceSource}\n${cssSource}`) && /provenance: 'synthetic'/.test(read('shellRoutes.ts')) && /paintSynthetic\(\)/.test(read('shellHeader.ts')) && !/No live feed/.test(uiAll) && !/No API, storage or live feed/.test(uiAll) && !/ThreatScope · City simulation/.test(uiAll));
check('legend is short and names logical vs physical limits', /Logical links only — not physical routes, live traffic or proof of cause\./.test(messagesSource) && /cityT\('city\.legendNote'\)/.test(workspaceSource));
check('one derived counts line replaces the facts strip and the ledger repeats neither counts nor disclaimer', /'city-counts'/.test(workspaceSource) && /CITY_WINDOWS\.filter\(\(window\) => window\.id !== 'all'\)/.test(workspaceSource) && /totalBuildings\} \$\{cityT\('city\.factBuildings'/.test(workspaceSource) && /totalEvents\} \$\{cityT\('city\.factEvents'/.test(workspaceSource) && /windowSpan/.test(workspaceSource) && !/city\.ledgerNote|city\.ledgerCount|city\.campusIndexSummary|city\.factWindow|city\.metaAria/.test(workspaceSource) && /cityT\('city\.legendNote'\)/.test(workspaceSource));
check('Aster floor link is truthful, floor-scoped and localized', /building\.id === 'aster'[\s\S]*?cityT\('city\.openFloor'[\s\S]*?cityT\('city\.openFloorAria'[\s\S]*?cityT\('city\.openFloorNote'/.test(workspaceSource) && /Opens only this fictional floor in the office model; no City event or telemetry is transferred\./.test(messagesSource) && /paintFloorLink\(\)/.test(workspaceSource) && /onFloorChange\(\)/.test(workspaceSource) && !/Open existing building workspace/.test(uiAll));
check('exact office model alignment is documented in the static City data', /threatscope-midnight-tower40-20261229\/frontend\/src\/scene\/towerModel\.ts/.test(dataSource) && /UPPER_FLOOR_PROGRAMS/.test(dataSource) && /ASTER_TOP_USE = 'Sky Commons & Leadership'/.test(dataSource));
check('40-floor summary uses exact floor options, grouped rows and Reset view', /ASTER_FLOOR_GROUPS/.test(workspaceSource) && /asterFloorStack/.test(workspaceSource) && /el\('select', 'city-floor-select'\)/.test(workspaceSource) && /cityT\('city\.jumpToFloor'\)/.test(workspaceSource) && /asterGroupEventCounts/.test(workspaceSource) && /asterFloorDetail/.test(workspaceSource) && /cityT\('city\.reset'\)/.test(workspaceSource) && /'Jump to floor'/.test(messagesSource) && /'Reset view'/.test(messagesSource) && !/Reset filters/.test(uiAll) && !/'L01'|'L40'/.test(workspaceSource));
check('floor jump select keeps a 40px desktop and 44px compact target', /el\('select', 'city-floor-select'\)/.test(workspaceSource) && /\.city-floor-select\s*\{[^}]*min-height:\s*40px/.test(cssSource) && /@media \(max-width: 640px\)[\s\S]*?\.city-floor-select\s*\{[^}]*min-height:\s*44px/.test(cssSource));
check('workspace reduces repeated UI text and drops the footer', !/city-foot/.test(workspaceSource) && !/city-stage-plate/.test(workspaceSource) && /ledgerTitle = el\('h2', 'city-ledger-title'/.test(workspaceSource));
check('SVG controls are keyboard reachable and labelled', /role: 'button'/.test(workspaceSource) && /tabindex: 0/.test(workspaceSource) && /aria-pressed/.test(workspaceSource) && /addEventListener\('keydown'/.test(workspaceSource) && /ArrowRight/.test(workspaceSource));
check('layout uses responsive compact breakpoint and aspect-matched viewBox', /@media \(max-width: 640px\)/.test(cssSource) && /COMPACT_QUERY = '\(max-width: 640px\)'/.test(workspaceSource) && /aspect-ratio: 1000 \/ 580/.test(cssSource) && /aspect-ratio: 680 \/ 500/.test(cssSource));
check('visible focus styles and inset row focus exist', /\.city-ws :focus-visible\s*\{[^}]*outline:\s*2px solid var\(--city-focus\)/.test(cssSource) && /\.city-bld:focus-visible \.city-bld-focus/.test(cssSource) && /\.city-bld:focus-visible \.city-bld-edge/.test(cssSource) && /\.city-event:focus-visible/.test(cssSource));
check('selected-link directional overlay exists only for the active relationship', /'city-link-flow'/.test(workspaceSource) && /arc\.classList\.toggle\('is-selected-link', activeEventId === id\)/.test(workspaceSource) && /\.city-link\.is-selected-link:not\(\.is-dim\) \.city-link-flow\s*\{[^}]*animation:\s*city-link-flow/.test(cssSource));
check('only one keyframe set exists and non-selected links stay static', (cssSource.match(/@keyframes /g) ?? []).length === 1 && /@keyframes city-link-flow\s*\{/.test(cssSource) && !/(?:^|\n)\.city-link-flow\s*\{[^}]*animation:/.test(cssSource) && !/(?:^|\n)\.city-link\.is-related[^{]*\{[^}]*animation:/.test(cssSource));
check('reduced motion disables and hides the selected flow overlay', /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.city-link\.is-selected-link \.city-link-flow\s*\{[^}]*animation:\s*none !important;[^}]*opacity:\s*0 !important;/.test(cssSource));
check('reduced-motion block zeroes transitions and animation durations', /@media \(prefers-reduced-motion: reduce\)/.test(cssSource) && /transition-duration:\s*0s !important/.test(cssSource) && /animation-duration:\s*0s !important/.test(cssSource));
check('compact media query keeps 44px targets', /@media \(max-width: 640px\)[\s\S]*?\.city-floor-select\.city-filter-select\s*\{[^}]*min-height:\s*44px/.test(cssSource) && /\.city-building-btn\s*\{[^}]*min-height:\s*50px/.test(cssSource) && /\.city-back\s*\{[^}]*min-height:\s*44px/.test(cssSource));
const landscapeCss = /@media \(max-width: 1080px\) and \(max-height: 500px\) and \(orientation: landscape\) \{([\s\S]*?)\n\}/.exec(cssSource)?.[1] ?? '';
check('short landscape keeps compact title, counts, native selects with 44px targets and hidden visually labels', /\.city-title\s*\{[^}]*font-size:\s*clamp\(20px, 3\.1vw, 24px\)/.test(landscapeCss) && /\.city-counts\s*\{[^}]*font-size:\s*9\.5px/.test(landscapeCss) && !/\.city-counts\s*\{[^}]*display:\s*none/.test(landscapeCss) && /\.city-chips\s*\{[^}]*display:\s*none/.test(landscapeCss) && /\.city-filter-field\s*\{[^}]*display:\s*block/.test(landscapeCss) && /\.city-floor-select\s*\{[^}]*min-height:\s*44px/.test(landscapeCss) && /\.city-back,\s*\.city-reset\s*\{[^}]*min-height:\s*44px/.test(landscapeCss) && /\.city-control-label\s*\{[^}]*position:\s*absolute/.test(landscapeCss) && /SHORT_LANDSCAPE_QUERY =\s*'\(max-width: 1080px\) and \(max-height: 500px\) and \(orientation: landscape\)'/.test(workspaceSource) && /window\.matchMedia\(SHORT_LANDSCAPE_QUERY\)\.matches/.test(workspaceSource));
check('short landscape fits the whole map beside stacked filters/legend with overlay pan tools', /display:\s*grid/.test(landscapeCss) && /grid-template-columns:\s*auto minmax\(0, 1fr\)/.test(landscapeCss) && /height:\s*clamp\(180px, calc\(100dvh - var\(--topbar-h, 52px\) - 100px\), 340px\)/.test(landscapeCss) && /\.city-main,\s*\.city-map-col\s*\{[^}]*display:\s*contents/.test(landscapeCss) && /\.city-pan-tools\s*\{[^}]*position:\s*absolute/.test(landscapeCss) && /\.city-legend-compact\s*\{[^}]*display:\s*none/.test(cssSource) && /\.city-map-col \.city-legend\s*\{[^}]*display:\s*none/.test(landscapeCss) && /city-legend-compact/.test(workspaceSource) && /const compactLegend = legend\.cloneNode\(true\)/.test(workspaceSource) && /stageMeta\.classList\.toggle\('has-reset', changed\)/.test(workspaceSource) && /\.city-stage-meta\.has-reset \.city-stage-status\s*\{[^}]*display:\s*none/.test(landscapeCss));
check('phone filters are native selects with exact category counts and localized window labels', /el\(\s*'select',\s*'city-floor-select city-filter-select city-category-select',?\s*\)/.test(workspaceSource) && /el\(\s*'select',\s*'city-floor-select city-filter-select city-window-select',?\s*\)/.test(workspaceSource) && /const option = el\('option', '', `\$\{labelText\} · \$\{pad2\(count\)\}`\)/.test(workspaceSource) && /labelText = filter === 'all' \? cityAllCategoriesLabel\(\) : cityCategoryLabel\(filter\)/.test(workspaceSource) && /const option = el\('option', '', cityWindowLabel\(window\.id\)\)/.test(workspaceSource) && /catLabel\.htmlFor = categorySelectId/.test(workspaceSource) && /winLabel\.htmlFor = windowSelectId/.test(workspaceSource));
check('selects and desktop chips stay synchronized and mutually hidden when inactive', /categorySelect\.value = category;[\s\S]*?windowSelect\.value = timeWindowId;/.test(workspaceSource) && /categorySelect\.addEventListener\([\s\S]*?categoryFilters\.includes\(next\)[\s\S]*?applyFilters\(true\)/.test(workspaceSource) && /windowSelect\.addEventListener\([\s\S]*?window\.id === next[\s\S]*?applyFilters\(true\)/.test(workspaceSource) && /window\.matchMedia\(COMPACT_QUERY\)\.matches[\s\S]*?\? categorySelect[\s\S]*?: categoryButtons\.get\('all'\)/.test(workspaceSource) && /\.city-filter-field\s*\{[^}]*display:\s*none/.test(cssSource) && /@media \(max-width: 640px\)[\s\S]*?\.city-chips\s*\{[^}]*display:\s*none/.test(cssSource) && /@media \(max-width: 640px\)[\s\S]*?\.city-filter-field\s*\{[^}]*display:\s*block/.test(cssSource) && !/\.city-filter-field\s*\{[^}]*(?:visibility:\s*hidden|opacity:\s*0)/.test(cssSource));
check('every stylesheet rule is scoped under the module prefix', (() => {
  const stripped = cssSource
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
    .replace(/@media[^{]*\{/g, '');
  const selectors = [...stripped.matchAll(/([^{}]+)\{/g)].map((match) => match[1].trim()).filter(Boolean);
  return selectors.length > 30 && selectors.every((selector) => selector.split(',').every((part) => part.trim().startsWith('.city-')));
})());
check('zoom controls, pan controls and map hint are wired from localized names', /cityT\('city\.zoomGroupAria'\)/.test(workspaceSource) && /cityT\('city\.zoomInAria'\)/.test(workspaceSource) && /cityT\('city\.zoomOutAria'\)/.test(workspaceSource) && /cityT\('city\.fitAria'\)/.test(workspaceSource) && /cityT\('city\.panGroupAria'\)/.test(workspaceSource) && /cityT\('city\.panUpAria'\)/.test(workspaceSource) && /cityT\('city\.panDownAria'\)/.test(workspaceSource) && /cityT\('city\.panLeftAria'\)/.test(workspaceSource) && /cityT\('city\.panRightAria'\)/.test(workspaceSource) && /cityT\('city\.mapHint'\)/.test(workspaceSource) && /'city\.fitShort'/.test(workspaceSource));
check('map controls meet the 44px touch target and pan stays hidden at fit', /\.city-map-btn\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px/.test(cssSource) && /\.city-pan-tools\[hidden\]\s*\{[^}]*display:\s*none/.test(cssSource) && /panTools\.hidden = fit/.test(workspaceSource));
check('camera drives the single viewBox used by both SVG geometry and HTML labels', /const vb = cityCameraViewBox\(baseViewBox\(\), camera\);/.test(workspaceSource) && /map\.setAttribute\('viewBox', `\$\{vb\.x\} \$\{vb\.y\} \$\{vb\.width\} \$\{vb\.height\}`\)/.test(workspaceSource) && /label\.style\.left = `\$\{\(\(building\.label\.x - vb\.x\) \/ vb\.width\) \* 100\}%`/.test(workspaceSource) && /label\.style\.top = `\$\{\(\(building\.label\.y - vb\.y\) \/ vb\.height\) \* 100\}%`/.test(workspaceSource));
check('fit keeps filters, selection and Aster floor; camera is part of the bounded memory snapshot', /function currentMemory\(\): CityMemoryState \{[\s\S]*?asterFloor: asterSelectedFloor,[\s\S]*?camera,/.test(workspaceSource) && /function fitMap\(\): void \{\s*if \(applyCamera\(null\)\)/.test(workspaceSource) && /asterSelectedFloor = 'L0';[\s\S]*?camera = null;[\s\S]*?rememberedCity\.delete\(host\);/.test(workspaceSource));
check('zoom does not hijack wheel, pinch or touch page scrolling', !/addEventListener\(\s*'wheel'|gesturestart|gesturechange|touchstart|touchmove|touch-action:\s*none|user-scalable/.test(workspaceSource) && !/touch-action:\s*none/.test(cssSource) && /event\.pointerType === 'touch'/.test(workspaceSource) && /event\.target\.closest\('\.city-bld'\)/.test(workspaceSource));
check('map is deliberately focusable and arrows pan only when the map itself is focused and zoomed', /role: 'group',\s*tabindex: 0/.test(workspaceSource) && /if \(event\.target !== map \|\| !camera\) return;/.test(workspaceSource) && /group\.addEventListener\(\s*'focus',\s*\(\) => \{\s*if \(!buildingPointerDown\) revealBuilding\(building\.id\);/.test(workspaceSource) && /if \(!camera\) return;\s*const box = buildingBoxes\.get\(id\);/.test(workspaceSource));

// ---- measured contrast for scene marks and labels ---------------------------
function luminance(hex: string): number {
  const raw = hex.replace('#', '');
  const channels = [0, 2, 4].map((index) => parseInt(raw.slice(index, index + 2), 16) / 255);
  const [r, g, b] = channels.map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const stageColor = '#0d0d0c';
for (const category of CITY_CATEGORIES) {
  const ratio = contrast(category.color, stageColor);
  check(`${category.id} scene mark contrast on stage >= 3:1 (${ratio.toFixed(2)}:1)`, ratio >= 3);
}
for (const [label, foreground, background, minimum] of [
  ['body ink on page', '#f3f1e9', '#151513', 7],
  ['secondary ink on page', '#c9c5ba', '#151513', 7],
  ['muted ink on page', '#a6a195', '#151513', 4.5],
  ['synthetic text on page', '#e9b45c', '#151513', 4.5],
  ['muted ink on hovered queue surface', '#a6a195', '#242320', 4.5],
] as const) {
  const ratio = contrast(foreground, background);
  check(`${label} contrast >= ${minimum}:1 (${ratio.toFixed(2)}:1)`, ratio >= minimum);
}

check('selected event is a compact inline context strip in the inspector', /function selectedEventStrip\(/.test(workspaceSource) && /activeEvent\.targetId === building\.id/.test(workspaceSource) && /el\('p', 'city-event-context'\)/.test(workspaceSource) && /\.city-event-context\s*\{/.test(cssSource) && !/\.city-selected-event\s*\{/.test(cssSource));
check('Aster floor link groups with the floor select before the group list', /function asterFloorStack\([\s\S]*?actions\?: HTMLElement[\s\S]*?wrap\.append\(jump, \.\.\.\(actions \? \[actions\] : \[\]\), detail, list\)/.test(workspaceSource) && /const floors = asterFloorStack\(building, visible, counts, paintFloorLink, actions\)/.test(workspaceSource));
check('stale stage hint hides while a building is selected', /stageHint\.classList\.toggle\('is-hidden', selectedBuildingId !== null\)/.test(workspaceSource) && /\.city-stage-hint\.is-hidden\s*\{[^}]*visibility:\s*hidden/.test(cssSource));
check('compact filter selects leave room for full window labels', /@media \(max-width: 640px\)[\s\S]*?\.city-floor-select\.city-filter-select\s*\{[^}]*padding:\s*0 18px 0 6px/.test(cssSource) && /@media \(max-width: 640px\)[\s\S]*?\.city-filter-field::after\s*\{[^}]*right:\s*4px/.test(cssSource) && /@media \(max-width: 350px\)[\s\S]*?\.city-controls\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1\.42fr\)\s*minmax\(0,\s*1fr\)/.test(cssSource));
check('one compact sans page title, tiny subtitle and counts line replace the old serif header', /\.city-title\s*\{[^}]*font-family:\s*var\(--city-ui\)[^}]*font-size:\s*clamp\(30px, 2\.6vw, 36px\)/.test(cssSource) && /cityT\('city\.subtitle'\)/.test(workspaceSource) && /'city\.subtitle'/.test(messagesSource) && !/--city-display|city-provenance|city-facts|city-lead/.test(cssSource) && !/cityT\('city\.(?:lead|provenance|factWindow|metaAria)'\)/.test(workspaceSource));

if (failures > 0) throw new Error(`${failures} city workspace check(s) failed`);
console.log('cityWorkspace: ok');
