/**
 * Checks for the optional City simulation module: the authored model is internally consistent
 * (including Aster Tower's 40-floor stack), filtering and floor summaries are pure calculations,
 * and the workspace source stays local, offline, hash-only and free of real-world security or
 * location data. Run from frontend/: npm test -- city
 */
import {
  ASTER_FLOOR_GROUPS,
  CITY_BUILDINGS,
  CITY_BUILDING_LINK,
  CITY_CATEGORIES,
  CITY_CATEGORIES_BY_ID,
  CITY_COMPACT_VIEWBOX,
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
  cityClock,
  cityFloor,
  cityIso,
  countCityEvents,
  filterCityEvents,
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
check('every building declares fictional floors and summary', CITY_BUILDINGS.every((b) => b.floors.length >= 2 && /fictional/i.test(b.summary) && b.floors.every((floor) => /^L\d\d$/.test(floor.level))));
check('floor levels are unique inside every building', CITY_BUILDINGS.every((b) => new Set(b.floors.map((f) => f.level)).size === b.floors.length));
equal('linked route is the verified existing building hash only', CITY_BUILDING_LINK, '#/building');

// ---- Aster Tower: real 40-floor authored stack ------------------------------
const aster = CITY_BUILDINGS.find((building) => building.id === 'aster')!;
equal('Aster Tower identity', [aster.name, aster.kind, aster.style, aster.labelDetail], ['Aster Tower', 'Office tower', 'highrise', '40F']);
equal('Aster has real relative floors L01..L40', [aster.floors.length, aster.floors[0].level, aster.floors[39].level], [40, 'L01', 'L40']);
check('Aster floor labels are sequential', aster.floors.every((floor, index) => floor.level === asterFloorLevel(index + 1)));
equal('Aster floor-use groups cover 40 floors top-down', [...ASTER_FLOOR_GROUPS].reverse().map((group) => [asterFloorRange(group), group.use, group.to - group.from + 1]), [
  ['L39–L40', 'Terrace & plant', 2],
  ['L31–L38', 'Leadership', 8],
  ['L21–L30', 'Design studio', 10],
  ['L11–L20', 'Operations', 10],
  ['L02–L10', 'Client suites', 9],
  ['L01', 'Lobby & reception', 1],
]);
check('Aster groups tile 1..40 with no gaps or overlaps', (() => {
  let next = 1;
  for (const group of ASTER_FLOOR_GROUPS) {
    if (group.from !== next || group.to < group.from) return false;
    next = group.to + 1;
  }
  return next === 41;
})());
equal('Aster group ranges are concise strings', ASTER_FLOOR_GROUPS.map((group) => asterFloorRange(group)), ['L01', 'L02–L10', 'L11–L20', 'L21–L30', 'L31–L38', 'L39–L40']);
equal('Aster representative authored floors', ['L01', 'L12', 'L28', 'L38', 'L39', 'L40'].map((level) => cityFloor('aster', level)?.name), [
  'Lobby & reception',
  'Operations',
  'Design studio',
  'Leadership',
  'Terrace & plant',
  'Terrace & plant',
]);
check('Aster floor groups are static relative labels, not tenants', ASTER_FLOOR_GROUPS.every((group) => group.id.length > 0 && group.use.length > 0 && !/inc\.|corp|ltd|llc/i.test(group.use)));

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
equal('Aster Tower has three authored synthetic relationships to declared sites', CITY_EVENTS.filter((event) => touchesBuilding(event, 'aster')).map((event) => [event.id, event.category, event.sourceId, event.sourceFloor, event.targetId, event.targetFloor]), [
  ['SIM-021', 'transfer', 'aster', 'L28', 'archive', 'L04'],
  ['SIM-022', 'probe', 'aster', 'L40', 'signal', 'L02'],
  ['SIM-023', 'disruption', 'aster', 'L12', 'grid', 'L03'],
]);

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
equal('Aster has one authored floor count per real floor', [Object.keys(asterCounts).length, asterCounts.L01, asterCounts.L12, asterCounts.L28, asterCounts.L39, asterCounts.L40], [40, 0, 1, 1, 0, 1]);
equal('Aster touching-event count', buildingEventCount('aster', CITY_EVENTS), 3);
equal('Aster group counts over the full night', asterGroupEventCounts(CITY_EVENTS), { lobby: 0, client: 0, operations: 1, studio: 1, leadership: 0, terrace: 1 });
const disruptionVisible = filterCityEvents(CITY_EVENTS, 'disruption', 'all');
equal('Aster group counts follow the active filter', [buildingEventCount('aster', disruptionVisible), asterGroupEventCounts(disruptionVisible)], [1, { lobby: 0, client: 0, operations: 1, studio: 0, leadership: 0, terrace: 0 }]);
equal('Aster group counts are zero when no visible event touches it', asterGroupEventCounts(policyVisible), { lobby: 0, client: 0, operations: 0, studio: 0, leadership: 0, terrace: 0 });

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

// ---- source-level offline, provenance and accessibility guards -------------
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (name: string): string => fs.readFileSync(`${cwd}/src/ui/${name}`, 'utf8');
const dataSource = read('cityData.ts');
const workspaceSource = read('cityWorkspace.ts');
const cssSource = read('cityWorkspace.css');
const tsAll = `${dataSource}\n${workspaceSource}`;

check('stable mount API is exported with the required signature', /export function mountCityWorkspace\(\s*host:\s*HTMLElement,?\s*\):\s*\(\)\s*=>\s*void/.test(workspaceSource));
check('module makes no fetch, socket or browser-storage calls', !/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|navigator\.sendBeacon/.test(tsAll));
check('module has no external URL except the SVG namespace', (() => {
  const withoutSvg = tsAll.replaceAll('http://www.w3.org/2000/svg', '');
  return !/https?:\/\//.test(withoutSvg) && !/https?:\/\//.test(cssSource);
})());
check('stylesheet has no imports, external assets, fonts or gradients', !/@import|url\(|@font-face|gradient\(/i.test(cssSource));
check('stylesheet has no keyframe or autoplay animation', !/@keyframes|animation-name\s*:/i.test(cssSource));
check('scene paint references are fragment-only internal ids', (() => {
  const refs = [...tsAll.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1]);
  return refs.length >= 2 && refs.every((ref) => ref.startsWith('#'));
})());
check('workspace uses no browser location, history or cookie APIs', !/location\.|history\.|document\.cookie/.test(workspaceSource));
check('only one assigned link exists and it uses the verified hash constant', (workspaceSource.match(/\.href\s*=/g) ?? []).length === 1 && /link\.href\s*=\s*CITY_BUILDING_LINK/.test(workspaceSource) && /CITY_BUILDING_LINK\s*=\s*'#\/building'/.test(dataSource));
const tsWithoutComments = tsAll.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
check('no hash route other than #/building exists in the module', !/#\/(?!building\b)/.test(tsWithoutComments));
check('one canonical provenance label and shortened copy', (workspaceSource.match(/Synthetic · not observed/g) ?? []).length === 1 && !/No live feed/.test(workspaceSource) && !/No API, storage or live feed/.test(workspaceSource) && !/ThreatScope · City simulation/.test(workspaceSource));
check('legend is short and names logical vs physical limits', /Logical links only — not physical routes, live traffic or proof of cause\./.test(workspaceSource));
check('ledger explanation is shortened', /Authored fictional events; source → destination is logical\./.test(workspaceSource));
check('Aster office-model link is truthful and scoped to Aster', /building\.id === 'aster'[\s\S]*?Open office model [\s\S]*?Opens the whole tower at #\/building\. No floor is selected or transferred\./.test(workspaceSource) && !/Open existing building workspace/.test(workspaceSource));
check('40-floor summary uses group rows and a floor jump select', /ASTER_FLOOR_GROUPS/.test(workspaceSource) && /asterFloorStack/.test(workspaceSource) && /el\('select', 'city-floor-select'\)/.test(workspaceSource) && /Jump to floor/.test(workspaceSource) && /asterGroupEventCounts/.test(workspaceSource) && /asterFloorDetail/.test(workspaceSource));
check('floor jump select keeps a 40px desktop and 44px compact target', /el\('select', 'city-floor-select'\)/.test(workspaceSource) && /\.city-floor-select\s*\{[^}]*min-height:\s*40px/.test(cssSource) && /@media \(max-width: 640px\)[\s\S]*?\.city-floor-select\s*\{[^}]*min-height:\s*44px/.test(cssSource));
check('workspace reduces repeated UI text and drops the footer', !/city-foot/.test(workspaceSource) && !/city-stage-plate/.test(workspaceSource) && /ledgerTitle = el\('h2', 'city-ledger-title'/.test(workspaceSource));
check('SVG controls are keyboard reachable and labelled', /role: 'button'/.test(workspaceSource) && /tabindex: 0/.test(workspaceSource) && /aria-pressed/.test(workspaceSource) && /addEventListener\('keydown'/.test(workspaceSource) && /ArrowRight/.test(workspaceSource));
check('layout uses responsive compact breakpoint and aspect-matched viewBox', /@media \(max-width: 640px\)/.test(cssSource) && /COMPACT_QUERY = '\(max-width: 640px\)'/.test(workspaceSource) && /aspect-ratio: 1000 \/ 580/.test(cssSource) && /aspect-ratio: 680 \/ 500/.test(cssSource));
check('visible focus styles and inset row focus exist', /\.city-ws :focus-visible\s*\{[^}]*outline:\s*2px solid var\(--city-focus\)/.test(cssSource) && /\.city-bld:focus-visible \.city-bld-focus/.test(cssSource) && /\.city-bld:focus-visible \.city-bld-edge/.test(cssSource) && /\.city-event:focus-visible/.test(cssSource));
check('reduced-motion rule disables transitions and animations', /@media \(prefers-reduced-motion: reduce\)/.test(cssSource) && /transition-duration:\s*0s !important/.test(cssSource) && /animation-duration:\s*0s !important/.test(cssSource));
check('compact media query keeps 44px targets', /@media \(max-width: 640px\)[\s\S]*?\.city-chip\s*\{[^}]*min-height:\s*44px/.test(cssSource) && /\.city-building-btn\s*\{[^}]*min-height:\s*50px/.test(cssSource) && /\.city-back\s*\{[^}]*min-height:\s*44px/.test(cssSource));
check('every stylesheet rule is scoped under the module prefix', (() => {
  const stripped = cssSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '');
  const selectors = [...stripped.matchAll(/([^{}]+)\{/g)].map((match) => match[1].trim()).filter(Boolean);
  return selectors.length > 30 && selectors.every((selector) => selector.split(',').every((part) => part.trim().startsWith('.city-')));
})());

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

if (failures > 0) throw new Error(`${failures} city workspace check(s) failed`);
console.log('cityWorkspace: ok');
