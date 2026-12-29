/**
 * Guards Building-local EN/RU/KK copy, key parity, raw model names and in-place locale updates.
 * Run from `frontend/`: npm test -- buildingUiLocalization
 */
import type { Message } from '../i18n/types';
import { translate } from '../i18n';
import { parseBuildingModel, type BuildingModel } from './buildingData';
import { TOWER_MODEL } from '../scene/towerModel';
import {
  BUILDING_MESSAGES,
  buildingCount,
  buildingEn,
  buildingEventDisplayLabel,
  buildingEventLabel,
  buildingFallback,
  buildingPickCopy,
  buildingSeverityLabel,
  buildingT,
  buildingViewCopy,
  type BuildingMessageKey,
} from './buildingUiMessages';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
function eq(actual: unknown, expected: unknown, name: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(name, a === e, `expected ${e}, got ${a}`);
}

const keys = (dict: Record<string, Message>): string[] => Object.keys(dict).sort();
const allStrings = (message: Message): string[] =>
  typeof message === 'string' ? [message] : Object.values(message).filter((v): v is string => typeof v === 'string');
const placeholders = (message: Message): string[] => {
  const text = allStrings(message).join(' ');
  return [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]))].sort();
};

const enKeys = keys(buildingEn);
for (const locale of ['ru', 'kk'] as const) {
  const dict = BUILDING_MESSAGES[locale] as Record<string, Message>;
  eq(keys(dict), enKeys, `${locale} has exactly the EN building keys`);
  const problems: string[] = [];
  for (const key of enKeys) {
    const message = dict[key];
    const enMessage = (buildingEn as Record<string, Message>)[key];
    if ((typeof message === 'object') !== (typeof enMessage === 'object')) problems.push(`${key}: shape`);
    for (const text of allStrings(message)) {
      if (!text.trim()) problems.push(`${key}: empty`);
      if (/[<>]/.test(text)) problems.push(`${key}: HTML`);
    }
    if (JSON.stringify(placeholders(message)) !== JSON.stringify(placeholders(enMessage))) {
      problems.push(`${key}: placeholders`);
    }
    if (typeof message === 'object' && typeof enMessage === 'object') {
      for (const text of allStrings(message)) {
        if (!text.includes('{count}')) problems.push(`${key}: missing {count}`);
      }
    }
  }
  check(`${locale} building messages are non-empty and keep EN shape/placeholders`, problems.length === 0, problems.join('; '));
}

// Shared accurate keys still come from the shared dictionary; stale 10-floor keys are not used.
eq(translate('ru', 'building.title'), 'Офисное здание', 'RU shared title');
eq(translate('kk', 'building.floorNav'), 'Қабаттар бойынша навигация', 'KK shared floor navigation');
check('stale 10-floor shared model note/options are not used', !Object.values(BUILDING_MESSAGES).some((dict) => JSON.stringify(dict).includes('10 floors') || JSON.stringify(dict).includes('10 этажей') || JSON.stringify(dict).includes('10 қабат')));

// Placeholder rendering and Intl plurals
eq(buildingT('floor.prev', { label: 'L19 · Engineering & Research' }, 'en'), 'Previous floor: L19 · Engineering & Research', 'EN floor label keeps raw name');
eq(buildingT('floor.prev', { label: 'L19 · Engineering & Research' }, 'ru'), 'Предыдущий этаж: L19 · Engineering & Research', 'RU floor label keeps raw name');
eq(buildingCount('floor', 1, 'en'), '1 floor', 'EN one floor');
eq(buildingCount('floor', 40, 'ru'), '40 этажей', 'RU 40 floors');
eq(buildingCount('room', 2, 'ru'), '2 комнаты', 'RU few rooms');
eq(buildingCount('device', 5, 'ru'), '5 устройств', 'RU many devices');
eq(buildingCount('device', 2, 'kk'), '2 құрылғы', 'KK devices');
for (const locale of ['en', 'ru', 'kk'] as const) {
  const status = buildingT('page.evidenceShowingWithCounts', { label: 'L0 fixture', devices: buildingCount('device', 5, locale), cables: 4 }, locale);
  check(`${locale} evidence status keeps the selected label and actual path counts`, status.includes('L0 fixture') && status.includes('5') && status.includes('4'));
}
eq(buildingCount('event', 3, 'ru'), '3 события', 'RU few events');
eq(buildingCount('result', 1, 'kk'), '1 нәтиже', 'KK one result');
eq(buildingT('discovery.quickMore', { count: 1234 }, 'en'), '+1,234 more — search to narrow.', 'EN Intl number formatting');
eq(buildingT('discovery.unavailable', { kind: 'Комната', title: 'Переговорная' }, 'ru'), 'В этой сборке сцены недоступно: Комната Переговорная.', 'RU discovery unavailable keeps kind/title without gender mismatch');
eq(buildingT('discovery.unavailable', { kind: 'Room', title: 'Meeting' }, 'en'), 'Room Meeting is not available from this scene build.', 'EN discovery unavailable unchanged');
eq(buildingT('discovery.unavailable', { kind: 'Бөлме', title: 'Жиналыс' }, 'kk'), 'Бөлме Жиналыс бұл сахна жинағында қолжетімсіз.', 'KK discovery unavailable keeps raw kind/title');

// Localized 2D presentation keeps raw floor codes and unknown severity values.
eq(buildingT('schematics.continuationUp', { floor: 'L2' }, 'en'), 'Continues up to L2 via riser', 'EN continuation up keeps floor code');
eq(buildingT('schematics.continuationUp', { floor: 'L2' }, 'ru'), 'Продолжается вверх до L2 по стояку', 'RU continuation up keeps floor code');
eq(buildingT('schematics.continuationDown', { floor: 'L0' }, 'kk'), 'Тік баған арқылы төмен қарай L0 қабатына дейін жалғасады', 'KK continuation down keeps floor code');
eq(buildingT('schematics.continuationFromTo', { from: 'L9', to: 'L0' }, 'ru'), 'Продолжается с L9 до L0 по стояку', 'RU continuation from-to keeps floor codes');
eq(buildingT('schematics.continuationArrives', { floor: 'L9' }, 'kk'), 'Тік баған арқылы L9 қабатынан келеді', 'KK continuation arrives keeps floor code');
eq(buildingSeverityLabel('high', 'en'), 'High', 'EN known severity localized');
eq(buildingSeverityLabel('high', 'ru'), 'Высокая', 'RU known high severity localized');
eq(buildingSeverityLabel('critical', 'kk'), 'Сыни', 'KK known critical severity localized');
eq(buildingSeverityLabel('custom-level', 'ru'), 'custom-level', 'Unknown severity stays raw');
check('RU and KK differ from EN on page/schematic copy', buildingT('schematics.routeNote', undefined, 'ru') !== buildingT('schematics.routeNote', undefined, 'en') && buildingT('schematics.routeNote', undefined, 'kk') !== buildingT('schematics.routeNote', undefined, 'en'));

// 40-floor tower: L0/L19/L39 raw IDs/names survive localized pick/view copy.
eq(TOWER_MODEL.floors.length, 40, 'tower has 40 floors');
const towerModel: BuildingModel = parseBuildingModel(TOWER_MODEL);
for (const level of [0, 19, 39]) {
  const floor = TOWER_MODEL.floors[level];
  check(`L${level} keeps raw ID and canonical name`, floor.id.endsWith(`floor-${level}`) && floor.shortName === `L${level}` && floor.name.startsWith(`L${level} · `));
  for (const locale of ['en', 'ru', 'kk'] as const) {
    const pick = buildingPickCopy({ kind: 'floor', floorId: floor.id, roomId: null, deviceId: null }, towerModel, locale);
    check(`L${level} ${locale} pick keeps raw title and view`, pick.title === floor.name && pick.view?.kind === 'floor' && pick.view.floorId === floor.id);
    check(`L${level} ${locale} translates generic kind label`, pick.kindLabel === translate(locale, 'building.kindFloor'));
  }
}
const l0Room = towerModel.floors[0].rooms[0];
const roomPick = buildingPickCopy(
  { kind: 'room', floorId: towerModel.floors[0].id, roomId: l0Room.id, deviceId: null },
  towerModel,
  'ru',
);
check('RU room pick keeps raw room/floor names', roomPick.title === l0Room.name && roomPick.context === towerModel.floors[0].name && roomPick.kindLabel === 'Комната');
const missingDevice = buildingPickCopy(
  { kind: 'device', floorId: null, roomId: null, deviceId: 'missing-device-id' },
  towerModel,
  'kk',
);
check('KK missing device keeps raw ID and localizes generic labels', missingDevice.title === 'missing-device-id' && missingDevice.context === buildingT('page.pickNotListed', undefined, 'kk') && missingDevice.kindLabel === translate('kk', 'building.kindDevice'));
eq(buildingViewCopy({ kind: 'building' }, towerModel, 'ru'), 'Всё здание', 'RU whole building view');
eq(buildingViewCopy({ kind: 'floor', floorId: towerModel.floors[19].id }, towerModel, 'kk'), towerModel.floors[19].name, 'KK floor view keeps raw canonical floor name');

// Fallback/error copy is localized and preserves the honest failure distinctions.
for (const locale of ['en', 'ru', 'kk'] as const) {
  const render = buildingFallback('render-error', locale);
  const schematic = buildingFallback('schematic-error', locale);
  check(`${locale} fallback distinguishes WebGL from 2D schematic`, /WebGL/.test(render.body) && !/WebGL/.test(schematic.body));
  check(`${locale} fallback copy is non-empty`, [render.eyebrow, render.title, render.body, render.note, render.source, schematic.title].every((text) => text.trim().length > 0));
}
check('RU fallback differs from EN', buildingFallback('load-error', 'ru').title !== buildingFallback('load-error', 'en').title);

// Raw fixture labels stay raw; only generated fallback labels are localized.
eq(buildingEventLabel({ label: 'Badge swipe' }, 'Badge swipe', 0, 'ru'), 'Badge swipe', 'raw fixture label preserved');
eq(buildingEventLabel('raw fixture string', 'raw fixture string', 0, 'kk'), 'raw fixture string', 'raw string fixture preserved');
eq(buildingEventLabel({}, 'Synthetic event 2', 1, 'ru'), 'Синтетическое событие 2', 'generated fallback label localized');
eq(
  buildingEventDisplayLabel('Synthetic demo · L0 reception terminal to riser switch'),
  'L0 reception terminal to riser switch',
  'display drops repeated synthetic fixture prefix',
);
eq(buildingEventDisplayLabel('Badge swipe'), 'Badge swipe', 'display keeps labels without prefix');
eq(buildingEventDisplayLabel('Synthetic demo'), 'Synthetic demo', 'display keeps prefix-only label intact');
for (const locale of ['en', 'ru', 'kk'] as const) {
  const showing = buildingT('page.evidenceShowing', { label: 'L0 reception terminal to riser switch' }, locale);
  check(`${locale} evidence status is concise and keeps the event label`, showing.includes('L0 reception terminal to riser switch') && !/not observed telemetry/i.test(showing) && !/Simulated demo/i.test(showing));
  const aria = buildingT('page.eventAria', { label: 'L0 reception terminal to riser switch', target: '', summary: '' }, locale);
  check(`${locale} event aria names the illustrative route without demo prefix`, /illustrat|иллюстр/i.test(aria) && !/Synthetic demo ·/i.test(aria));
}

// Source wiring guards
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');
const page = read('src/ui/buildingPage.ts');
const picker = read('src/ui/buildingFloorPicker.ts');
const discovery = read('src/ui/buildingDiscovery.ts');
const schematic = read('src/ui/buildingSchematic.ts');
const messages = read('src/ui/buildingUiMessages.ts');

for (const [name, source] of [
  ['page', page],
  ['picker', picker],
  ['discovery', discovery],
  ['schematic', schematic],
] as const) {
  check(`${name} uses getLocale-backed building/i18n helpers`, source.includes('buildingT') || source.includes("from '../i18n'"));
  check(`${name} subscribes to locale changes`, source.includes('subscribeLocale('));
  check(`${name} unsubscribes on cleanup/dispose`, source.includes('stopLocale'));
}
check('picker subscribes with local helper and keeps native floor options raw', picker.includes("from './buildingUiMessages'") && picker.includes('option.value = floor.id') && !picker.includes("'Whole building'") && !picker.includes('Could not switch the view.'));
check('discovery localizes controls/empty/live copy and keeps raw model options', discovery.includes("from './buildingUiMessages'") && discovery.includes('option.value = floor.id') && !discovery.includes("'Find in building'") && !discovery.includes('Search floors, rooms and devices'));
check('schematic localizes 2D/export/evidence UI and keeps raw names', schematic.includes("from './buildingUiMessages'") && !schematic.includes('Download floor SVG') && !schematic.includes('not observed telemetry and not a causal path') && schematic.includes('esc(room.name)') && schematic.includes('esc(device.name)'));
check('schematic localizes continuation wording and known severity, keeping raw fallbacks', schematic.includes('continuationDescriptor(model, evidence.hopIds, floor)') && schematic.includes("'schematics.continuationUp'") && schematic.includes('buildingSeverityLabel(evidence.severity)') && !schematic.includes('${esc(evidence.severity)}'));
check('page has no old English static building captions and strips the fixture prefix only at display time', !page.includes("'Synthetic office controls'") && !page.includes('Loading synthetic office') && !page.includes("'Whole building'") && !page.includes('Selected device:') && page.includes('buildingEventDisplayLabel(') && !page.includes("'Synthetic demo'") && page.includes("t('building.fixtureCallout')") && !page.includes('bld-stage-tag'));
check('2D overview/plan headings avoid repeated synthetic labels while keeping the contextual caveat', !schematic.includes('synthetic schematic') && !schematic.includes('hopsSub') && buildingT('schematics.planLead', undefined, 'en').includes('not a real facility plan') && buildingT('schematics.routeNote', undefined, 'en').includes('not observed telemetry'));
check('page locale repaint updates copy without resetting view/pick/evidence', (() => {
  const start = page.indexOf('function applyLocale');
  const end = page.indexOf('applyStaticCopy();', start);
  const body = start >= 0 && end > start ? page.slice(start, end) : '';
  return body.length > 0 && !/resetPageState|disposeActiveRenderer|applyRestore|setView\(|showEvidence\(/.test(body);
})());
check('schematic locale subscription only re-renders in place', /subscribeLocale\(\(\) => \{\s*if \(!disposed\) render\(\);\s*\}\);/.test(schematic));
check('messages module never injects HTML or makes network calls', !/\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(/.test(messages) && !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/.test(messages));
check('messages module does not edit/import shared dictionaries', !messages.includes("from '../i18n/en'") && !messages.includes("from '../i18n/ru'") && !messages.includes("from '../i18n/kk'"));
check('building modules introduce no storage writes or backend calls', !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage\.setItem|sessionStorage\.setItem/.test([page, picker, discovery, schematic, messages].join('\n')));

const unused = (Object.keys(buildingEn) as BuildingMessageKey[]).filter((key) => {
  const all = [page, picker, discovery, schematic, messages].join('\n');
  return !all.includes(`'${key}'`) && !all.includes(`"${key}"`);
});
check('building local dictionary has no unused keys', unused.length === 0, unused.join(', '));

if (failures > 0) throw new Error(`${failures} Building localization check(s) failed`);
console.log('buildingUiLocalization: ok');
