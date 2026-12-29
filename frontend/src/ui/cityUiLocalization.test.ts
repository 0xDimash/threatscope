/**
 * Guards City-local EN/RU/KK copy, helper presentation rules and in-place locale repaint wiring.
 * Run from `frontend/`: npm test -- cityUiLocalization
 */
import type { Message } from '../i18n/types';
import { getLocale, initI18n, setLocale } from '../i18n';
import {
  CITY_MESSAGES,
  cityAllCategoriesLabel,
  cityBuildingKind,
  cityBuildingSummary,
  cityCategoryLabel,
  cityEn,
  cityEventNote,
  cityFloorPresentationName,
  cityKk,
  cityRu,
  cityT,
  cityWindowAriaLabel,
  cityWindowLabel,
} from './cityUiMessages';
import {
  ASTER_FLOOR_GROUPS,
  CITY_BUILDINGS,
  CITY_CATEGORIES,
  CITY_EVENTS,
  CITY_WINDOWS,
  type CityBuildingId,
} from './cityData';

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
  typeof message === 'string'
    ? [message]
    : Object.values(message).filter((value): value is string => typeof value === 'string');
const placeholders = (message: Message): string[] =>
  [...new Set(allStrings(message).flatMap((text) => [...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1])))].sort();

const enKeys = keys(cityEn);
eq(keys(cityRu), enKeys, 'RU has exactly the EN City keys');
eq(keys(cityKk), enKeys, 'KK has exactly the EN City keys');
eq(
  JSON.stringify(Object.keys(CITY_MESSAGES).sort()),
  JSON.stringify(['en', 'kk', 'ru']),
  'City dictionaries cover EN/RU/KK',
);

for (const locale of ['ru', 'kk'] as const) {
  const dict = CITY_MESSAGES[locale] as Record<string, Message>;
  const problems: string[] = [];
  for (const key of enKeys) {
    const message = dict[key];
    const enMessage = (cityEn as Record<string, Message>)[key];
    if ((typeof message === 'object') !== (typeof enMessage === 'object')) {
      problems.push(`${key}: shape differs`);
      continue;
    }
    for (const text of allStrings(message)) {
      if (!text.trim()) problems.push(`${key}: empty`);
      if (/[<>]/.test(text)) problems.push(`${key}: HTML/angle bracket`);
    }
    if (typeof enMessage === 'object' && typeof message === 'object' && !('other' in message)) {
      problems.push(`${key}: missing other plural form`);
    }
    if (JSON.stringify(placeholders(message)) !== JSON.stringify(placeholders(enMessage))) {
      problems.push(`${key}: placeholder parity`);
    }
  }
  check(`${locale} City messages are non-empty, plain and keep EN shape/placeholders`, problems.length === 0, problems.join('; '));
}

// Plural selection, Intl formatting and active-locale lookup
eq(cityT('city.factBuildings', { count: 1 }, 'en'), 'building', 'EN one building suffix');
eq(cityT('city.factBuildings', { count: 8 }, 'en'), 'buildings', 'EN many buildings suffix');
eq(cityT('city.factBuildings', { count: 2 }, 'ru'), 'здания', 'RU few buildings suffix');
eq(cityT('city.factBuildings', { count: 5 }, 'ru'), 'зданий', 'RU many buildings suffix');
eq(cityT('city.factBuildings', { count: 1 }, 'kk'), 'ғимарат', 'KK building suffix');
eq(cityT('city.eventCount', { count: 1, padded: '01' }, 'en'), '01 event', 'EN padded single event');
eq(cityT('city.eventCount', { count: 3, padded: '03' }, 'ru'), '03 события', 'RU few events');
eq(cityT('city.eventCount', { count: 5, padded: '05' }, 'ru'), '05 событий', 'RU many events');
eq(cityT('city.eventCount', { count: 2, padded: '02' }, 'kk'), '02 оқиға', 'KK events');
eq(cityT('city.floorCount', { count: 1234 }, 'en'), `${new Intl.NumberFormat('en').format(1234)} floors`, 'EN count uses Intl');
eq(cityT('city.floorCount', { count: 1234 }, 'ru'), `${new Intl.NumberFormat('ru').format(1234)} этажа`, 'RU count uses Intl');
eq(cityT('city.allCategoriesAria', { count: 23 }, 'ru'), 'Все категории, 23 синтетических события', 'RU all-categories ARIA');
eq(
  cityT('city.categoryAria', { category: 'Доступ', count: 4 }, 'ru'),
  'Категория «Доступ», 4 синтетических события',
  'RU category ARIA',
);

// RU building ARIA/announcement avoid plural agreement with singular event strings.
const ruBuilding = { name: 'Aster Tower', kind: 'Офисная башня', floors: '40 этажей' };
eq(
  cityT(
    'city.buildingAria',
    { ...ruBuilding, events: '3 синтетических события', action: 'Нажмите Enter или Пробел, чтобы осмотреть.' },
    'ru',
  ),
  'Aster Tower, вымышленное здание: Офисная башня, 40 этажей. События, затрагивающие здание: 3 синтетических события. Нажмите Enter или Пробел, чтобы осмотреть.',
  'RU building ARIA is grammar-safe and keeps context/placeholders',
);
eq(
  cityT('city.inspectBuildingAria', { ...ruBuilding, events: '1 синтетическое событие' }, 'ru'),
  'Осмотреть Aster Tower, вымышленное здание: Офисная башня, 40 этажей. События, затрагивающие здание: 1 синтетическое событие.',
  'RU inspect ARIA is grammar-safe with singular event text',
);
eq(
  cityT('city.announce.buildingSelected', { name: 'Aster Tower', events: '3 синтетических события', visible: 23 }, 'ru'),
  'Aster Tower выбрано. События, затрагивающие здание: 3 синтетических события из 23 показанных.',
  'RU building-selected announcement is grammar-safe',
);
eq(cityT('city.noMatches', undefined, 'ru'), 'Нет синтетических событий по этому фильтру', 'RU no-matches copy uses filter case');
eq(cityT('city.title', undefined, 'ru'), 'Кампус Northspar', 'RU title names Northspar campus');
eq(cityT('city.subtitle', undefined, 'ru'), 'Вымышленный кампус', 'RU subtitle keeps the fictional campus wording');
eq(cityT('city.factEvents', { count: 23 }, 'ru'), 'события', 'RU counts line uses plain events plural');
eq(cityT('city.factEvents', { count: 25 }, 'ru'), 'событий', 'RU counts line many-events plural');

// Category, window, building and event presentation helpers
for (const locale of ['en', 'ru', 'kk'] as const) {
  const categoryLabels = CITY_CATEGORIES.map((category) => cityCategoryLabel(category.id, locale));
  check(`${locale} categories all render non-empty localized labels`, categoryLabels.every((label) => label.trim().length > 0));
  const windowLabels = CITY_WINDOWS.map((window) => cityWindowLabel(window.id, locale));
  check(`${locale} time windows render labels and ARIA`, windowLabels.every(Boolean) && CITY_WINDOWS.every((window) => cityWindowAriaLabel(window.id, locale).length > 0));
  eq(windowLabels.slice(1), ['20:00–23:00', '23:00–02:00', '02:00–05:30'], `${locale} clock ranges stay canonical`);
}
check('RU and KK category labels differ from EN', CITY_CATEGORIES.every((category) => cityCategoryLabel(category.id, 'ru') !== category.label && cityCategoryLabel(category.id, 'kk') !== category.label));
check('RU and KK window labels localize the full-night chip', cityWindowLabel('all', 'ru') !== cityWindowLabel('all', 'en') && cityWindowLabel('all', 'kk') !== cityWindowLabel('all', 'en'));
eq(cityAllCategoriesLabel('ru'), 'Все', 'RU All chip');
eq(cityBuildingKind('aster', 'Office tower', 'ru'), 'Офисная башня', 'RU Aster kind');
eq(cityBuildingKind('clinic', 'Health services', 'kk'), 'Денсаулық сақтау', 'KK clinic kind');
eq(cityBuildingKind('unknown' as CityBuildingId, 'Raw kind', 'ru'), 'Raw kind', 'unknown building kind falls back to raw model kind');
eq(cityBuildingSummary('aster', 'raw', 'en').slice(0, 9), 'Fictional', 'EN summary helper');
check('RU/KK summaries are localized', cityBuildingSummary('aster', 'raw', 'ru').startsWith('Вымышленная') && cityBuildingSummary('aster', 'raw', 'kk').startsWith('Ойдан'));

// Proper names, floor levels and Aster canonical model labels stay raw identifiers
for (const locale of ['en', 'ru', 'kk'] as const) {
  const aster = CITY_BUILDINGS.find((building) => building.id === 'aster')!;
  check(
    `${locale} keeps all Aster canonical floor names and L0-L39 levels raw`,
    aster.floors.every((floor) => cityFloorPresentationName('aster', floor.level, floor.name, locale) === floor.name) &&
      aster.floors.every((floor, index) => floor.level === `L${index}`),
  );
  eq(cityFloorPresentationName('archive', 'L01', 'Intake desk', locale) === 'Intake desk', locale === 'en', `${locale} archive floor presentation ${locale === 'en' ? 'is raw EN' : 'is localized'}`);
}
check('Aster band use strings remain canonical model identifiers', ASTER_FLOOR_GROUPS.every((group) => group.use.length > 0 && !group.use.includes('этаж') && !group.use.includes('қабат')));
eq(cityFloorPresentationName('archive', 'L01', 'Intake desk', 'ru'), 'Приёмка', 'RU non-Aster floor name');
eq(cityFloorPresentationName('permit', 'L03', 'Hearing room', 'kk'), 'Тыңдау залы', 'KK non-Aster floor name');
eq(cityFloorPresentationName('clinic', 'L99', 'Unknown room', 'ru'), 'Unknown room', 'unknown floor falls back raw');

check(
  'every authored event id has a localized note in all locales',
  CITY_EVENTS.every((event) =>
    (['en', 'ru', 'kk'] as const).every((locale) => cityEventNote(event.id, event.note, locale).trim().length > 0),
  ),
);
check('RU/KK event notes differ from raw EN while preserving ids', CITY_EVENTS.every((event) => {
  const ru = cityEventNote(event.id, event.note, 'ru');
  const kk = cityEventNote(event.id, event.note, 'kk');
  return ru !== event.note && kk !== event.note && ru !== kk;
}));
eq(cityEventNote('SIM-999', 'Raw note stays.', 'ru'), 'Raw note stays.', 'unknown event note falls back raw');

// Default locale lookup follows getLocale/setLocale
initI18n({ locale: 'en', document: null, storage: null });
eq(cityT('city.reset'), 'Reset view', 'default EN lookup');
setLocale('ru');
eq(cityT('city.reset'), 'Сбросить вид', 'RU lookup follows getLocale');
setLocale('kk');
eq(cityT('city.reset'), 'Көріністі қалпына келтіру', 'KK lookup follows getLocale');
setLocale('en');
eq(getLocale(), 'en', 'restore EN test locale');

// Source guards: in-place repaint, unsubscribe, no raw identifiers through t(), no old English
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');
const workspace = read('src/ui/cityWorkspace.ts');
const messages = read('src/ui/cityUiMessages.ts');

check('City workspace imports the scoped City message helper', workspace.includes("from './cityUiMessages'"));
check('City workspace subscribes to locale changes and unsubscribes on unmount', workspace.includes('subscribeLocale(') && /stopLocale\(\);\s*viewController\?\.abort\(\);/.test(workspace));
check('City workspace rebuilds localized view without touching remembered route memory', /subscribeLocale\([\s\S]*?hotEventId = null;[\s\S]*?buildView\(\);/.test(workspace) && !/subscribeLocale\([\s\S]*?rememberedCity\.(?:set|delete)/.test(workspace));
check('City workspace repaint sets root lang from getLocale', /root\.lang = getLocale\(\)/.test(workspace));
check('phone filter selects use localized category and window labels', /labelText = filter === 'all' \? cityAllCategoriesLabel\(\) : cityCategoryLabel\(filter\)/.test(workspace) && /el\('option', '', cityWindowLabel\(window\.id\)\)/.test(workspace));
check('City workspace has no old English static captions', !/'Northspar after hours'|'Reset view'|'Jump to floor'|'Synthetic event ledger'|'Campus index'|'Select a building\.'/.test(workspace));
check('City messages avoid HTML sinks and network/storage calls', !/\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(/.test(messages) && !/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|sendBeacon/.test(messages));
check('City helper does not edit shared dictionaries', !messages.includes("from '../i18n/en'") && !messages.includes("from '../i18n/ru'") && !messages.includes("from '../i18n/kk'") && !messages.includes('setLocale('));
check('City helper falls back for unknown ids instead of building dynamic raw keys', messages.includes('key in cityEn ? cityT(key, undefined, locale) : fallback') && messages.includes('key in cityEn ? cityT(key, undefined, locale) : fallback'));

const dynamicPrefixes = [
  'city.category.',
  'city.window.',
  'city.window.all',
  'city.window.evening',
  'city.window.late',
  'city.window.dawn',
  'city.kind.',
  'city.summary.',
  'city.floor.',
  'city.note.',
];
const helperKeys = new Set(['city.all']);
const unused = enKeys.filter(
  (key) =>
    !helperKeys.has(key) &&
    !dynamicPrefixes.some((prefix) => key.startsWith(prefix)) &&
    !workspace.includes(`'${key}'`),
);
check('City local dictionary has no unused explicit keys', unused.length === 0, unused.join(', '));

if (failures > 0) throw new Error(`${failures} City localization check(s) failed`);
console.log('cityUiLocalization: ok');
