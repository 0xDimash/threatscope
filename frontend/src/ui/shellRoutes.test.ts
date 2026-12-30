import { initI18n, setLocale } from '../i18n';
import { activeNav, NAV_ITEMS, pageContext, parseRoute, routeTitle } from './shellRoutes';

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

// Workspace
eq(parseRoute(''), { name: 'workspace' }, 'empty hash');
eq(parseRoute('#'), { name: 'workspace' }, 'bare hash');
eq(parseRoute('#/'), { name: 'workspace' }, 'root hash');
eq(parseRoute('/'), { name: 'workspace' }, 'root without hash');

// Room routes keep their existing exact shape
eq(parseRoute('#/space/room'), { name: 'space', id: 'room' }, 'built-in room');
eq(parseRoute('#/space/space-hq-3-lx9'), { name: 'space', id: 'space-hq-3-lx9' }, 'custom room id');
eq(parseRoute('#/space/room/extra'), { name: 'unknown', path: '/space/room/extra' }, 'extra segment is unknown');
eq(parseRoute('#/space/'), { name: 'unknown', path: '/space/' }, 'missing room id is unknown');
eq(parseRoute('#/space/room?demo=1'), { name: 'unknown', path: '/space/room?demo=1' }, 'query is not a room id');

// New shell routes
eq(parseRoute('#/city'), { name: 'city' }, 'city');
eq(parseRoute('#/city/'), { name: 'city' }, 'city trailing slash');
eq(parseRoute('#/building'), { name: 'building' }, 'building');
eq(parseRoute('#/building/'), { name: 'building' }, 'building trailing slash');
eq(parseRoute('#/building/aster/L0'), { name: 'building', initialFloor: { variant: 'aster', level: 'L0' } }, 'Aster ground floor route');
eq(parseRoute('#/building/aster/L19'), { name: 'building', initialFloor: { variant: 'aster', level: 'L19' } }, 'Aster middle floor route');
eq(parseRoute('#/building/aster/L39'), { name: 'building', initialFloor: { variant: 'aster', level: 'L39' } }, 'Aster top floor route');
eq(parseRoute('/building/aster/L39'), { name: 'building', initialFloor: { variant: 'aster', level: 'L39' } }, 'Aster floor route without hash prefix');
eq(parseRoute('#/logs'), { name: 'logs' }, 'logs');
eq(parseRoute('#/ai'), { name: 'ai' }, 'ai');

// Unknown route is explicit, never silently the menu
eq(parseRoute('#/nope'), { name: 'unknown', path: '/nope' }, 'unknown route');
eq(parseRoute('#/space'), { name: 'unknown', path: '/space' }, 'incomplete space route');
for (const hash of [
  '#/building/aster/L40',
  '#/building/aster/L01',
  '#/building/aster/l39',
  '#/building/aster/L39/',
  '#/building/aster/L39/extra',
  '#/building/aster/L%3339',
  '#/building/aster/%2e%2e/L39',
  '#/building/meridian/L1',
  '#/building/aster/L-1',
  '#/building/aster/L39?x=1',
]) {
  eq(parseRoute(hash), { name: 'unknown', path: hash.slice(1) }, `invalid floor route is unknown: ${hash}`);
}

// Navigation state
eq(activeNav({ name: 'workspace' }), 'workspace', 'workspace active');
eq(activeNav({ name: 'space', id: 'room' }), 'workspace', 'room highlights workspace');
eq(activeNav({ name: 'city' }), 'city', 'city active');
eq(activeNav({ name: 'building' }), 'building', 'building active');
eq(activeNav({ name: 'building', initialFloor: { variant: 'aster', level: 'L39' } }), 'building', 'building floor route keeps building nav');
eq(activeNav({ name: 'logs' }), 'logs', 'logs active');
eq(activeNav({ name: 'ai' }), 'ai', 'ai active');
eq(activeNav({ name: 'unknown', path: '/x' }), null, 'unknown has no active nav');

// Titles
eq(routeTitle({ name: 'workspace' }), 'Workspace · ThreatScope 3D', 'workspace title');
eq(routeTitle({ name: 'space', id: 'room' }, 'HQ Room'), 'HQ Room · ThreatScope 3D', 'room title');
eq(routeTitle({ name: 'space', id: 'room' }), 'room · ThreatScope 3D', 'room title fallback');
eq(routeTitle({ name: 'city' }), 'City (synthetic) · ThreatScope 3D', 'city title');
eq(routeTitle({ name: 'building' }), 'Office building (synthetic) · ThreatScope 3D', 'building title');
eq(routeTitle({ name: 'building', initialFloor: { variant: 'aster', level: 'L39' } }), 'Office building (synthetic) · ThreatScope 3D', 'building floor title unchanged');
eq(routeTitle({ name: 'unknown', path: '/x' }), 'Page not found · ThreatScope 3D', 'unknown title');

// Page context provenance: shell eyebrows stay empty; synthetic wording lives in the status chip.
const cityContext = pageContext({ name: 'city' });
eq(cityContext.provenance, 'synthetic', 'city is synthetic');
eq(cityContext.kind, '', 'city header kind is removed');
eq(cityContext.meta, undefined, 'city meta is removed from the header');
const buildingContext = pageContext({ name: 'building' });
eq(buildingContext.provenance, 'synthetic', 'building is synthetic');
eq(buildingContext.kind, '', 'building header kind is removed');
eq(buildingContext.meta, undefined, 'building meta is removed from the header');
eq(buildingContext.title, 'Building', 'building header title uses the nav label');
eq(pageContext({ name: 'building', initialFloor: { variant: 'aster', level: 'L39' } }).provenance, 'synthetic', 'building floor stays synthetic');
// Local-only tool pages never advertise the backend feed status.
eq(pageContext({ name: 'logs' }).provenance, 'local', 'logs is local, not feed status');
eq(pageContext({ name: 'logs' }).kind, '', 'logs header kind is removed');
eq(pageContext({ name: 'ai' }).provenance, 'local', 'ai is local, not feed status');
eq(pageContext({ name: 'ai' }).kind, '', 'ai header kind is removed');
eq(pageContext({ name: 'workspace' }).provenance, 'connection', 'workspace keeps connection provenance');
eq(pageContext({ name: 'workspace' }).kind, '', 'workspace header kind is removed');
eq(pageContext({ name: 'unknown', path: '/x' }).provenance, 'none', 'unknown has no provenance chip');
eq(pageContext({ name: 'unknown', path: '/x' }).kind, '', 'unknown header kind is removed');

// Nav items are complete and unique
const keys = new Set(NAV_ITEMS.map((item) => item.key));
if (keys.size !== 5) throw new Error('expected five primary nav items');
for (const item of NAV_ITEMS) {
  const parsed = parseRoute(item.href);
  eq(activeNav(parsed), item.key, `nav item ${item.key} href resolves to itself`);
}

// Tool descriptions and headers describe actual local scope, not browser AI/analysis.
const aiNav = NAV_ITEMS.find((item) => item.key === 'ai');
const logsNav = NAV_ITEMS.find((item) => item.key === 'logs');
if (!aiNav || !/guide/i.test(aiNav.description) || !/external|MCP/i.test(aiNav.description)) {
  throw new Error('AI description must describe the external setup guide');
}
if (/analysis/i.test(aiNav.description)) throw new Error('AI description must not claim analysis');
if (!logsNav || !/local/i.test(logsNav.description) || !/preview|redacted/i.test(logsNav.description)) {
  throw new Error('Logs description must describe local preview/redacted counts');
}
if (/analysis/i.test(pageContext({ name: 'ai' }).meta ?? '')) {
  throw new Error('AI header meta must not claim browser analysis');
}

// Localized shell metadata is read at access time; route titles use templates and raw space names.
initI18n({ document: null, storage: null });
const nav = (key: string) => NAV_ITEMS.find((item) => item.key === key)!;
function expect(condition: boolean, label: string): void {
  if (!condition) throw new Error(label);
}
setLocale('ru');
eq(nav('workspace').label, 'Рабочее пространство', 'RU nav workspace label');
eq(nav('city').label, 'Город', 'RU nav city label');
eq(nav('city').tag, 'Синтетика', 'RU nav city synthetic tag');
eq(nav('city').description, 'Вымышленный кампус с синтетическими событиями', 'RU nav city description');
eq(nav('building').tag, 'Синтетика', 'RU nav synthetic tag');
eq(nav('building').description, 'Демонстрация синтетического офиса', 'RU nav building description');
eq(routeTitle({ name: 'workspace' }), 'Рабочее пространство · ThreatScope 3D', 'RU workspace title');
eq(routeTitle({ name: 'space', id: 'room' }, 'HQ Room'), 'HQ Room · ThreatScope 3D', 'RU room title keeps raw space name');
eq(routeTitle({ name: 'city' }), 'Город (синтетика) · ThreatScope 3D', 'RU city title');
eq(routeTitle({ name: 'building' }), 'Офисное здание (синтетика) · ThreatScope 3D', 'RU building title');
eq(routeTitle({ name: 'logs' }), 'Журналы · ThreatScope 3D', 'RU logs title');
eq(routeTitle({ name: 'ai' }), 'ИИ-пространство · ThreatScope 3D', 'RU AI title');
eq(routeTitle({ name: 'unknown', path: '/x' }), 'Страница не найдена · ThreatScope 3D', 'RU not-found title');
const ruCity = pageContext({ name: 'city' });
eq(ruCity.kind, '', 'RU city kind removed');
expect(ruCity.provenance === 'synthetic', 'RU city provenance stays synthetic');
expect(ruCity.meta === undefined, 'RU city meta removed; not-live wording stays in the amber provenance chip');
const ruBuilding = pageContext({ name: 'building' });
eq(ruBuilding.kind, '', 'RU building kind removed');
eq(ruBuilding.title, 'Здание', 'RU building title uses nav label');
eq(ruBuilding.meta, undefined, 'RU building meta removed; not-live wording stays in the amber provenance chip');
expect(ruBuilding.provenance === 'synthetic', 'RU building provenance stays synthetic');
const ruLogs = pageContext({ name: 'logs' });
eq(ruLogs.kind, '', 'RU logs kind removed');
eq(ruLogs.provenance, 'local', 'RU logs provenance stays local');
expect(/локальный просмотр/i.test(ruLogs.meta ?? '') && /ничего не отправляется/i.test(ruLogs.meta ?? ''), 'RU logs meta stays local-only');
const ruAi = pageContext({ name: 'ai' });
expect(/внешних skills/i.test(ruAi.meta ?? '') && /MCP/i.test(ruAi.meta ?? ''), 'RU AI meta describes external guide');

setLocale('kk');
eq(nav('workspace').label, 'Жұмыс кеңістігі', 'KK nav workspace label');
eq(nav('city').label, 'Қала', 'KK nav city label');
eq(nav('city').description, 'Синтетикалық оқиғалары бар ойдан шығарылған кампус', 'KK nav city description');
eq(nav('building').tag, 'Синтетика', 'KK nav synthetic tag');
eq(nav('logs').description, 'Жергілікті журнал алдын ала қарау және артық деректерсіз санақтар', 'KK nav logs description');
eq(routeTitle({ name: 'workspace' }), 'Жұмыс кеңістігі · ThreatScope 3D', 'KK workspace title');
eq(routeTitle({ name: 'space', id: 'room' }, 'HQ Room'), 'HQ Room · ThreatScope 3D', 'KK room title keeps raw space name');
eq(routeTitle({ name: 'city' }), 'Қала (синтетика) · ThreatScope 3D', 'KK city title');
eq(routeTitle({ name: 'building' }), 'Кеңсе ғимараты (синтетика) · ThreatScope 3D', 'KK building title');
eq(routeTitle({ name: 'logs' }), 'Журналдар · ThreatScope 3D', 'KK logs title');
eq(routeTitle({ name: 'ai' }), 'AI кеңістігі · ThreatScope 3D', 'KK AI title');
eq(routeTitle({ name: 'unknown', path: '/x' }), 'Бет табылмады · ThreatScope 3D', 'KK not-found title');
const kkCity = pageContext({ name: 'city' });
eq(kkCity.kind, '', 'KK city kind removed');
expect(kkCity.provenance === 'synthetic', 'KK city provenance stays synthetic');
expect(kkCity.meta === undefined, 'KK city meta removed; not-live wording stays in the amber provenance chip');
const kkBuilding = pageContext({ name: 'building' });
eq(kkBuilding.kind, '', 'KK building kind removed');
eq(kkBuilding.title, 'Ғимарат', 'KK building title uses nav label');
eq(kkBuilding.meta, undefined, 'KK building meta removed; not-live wording stays in the amber provenance chip');
const kkLogs = pageContext({ name: 'logs' });
eq(kkLogs.kind, '', 'KK logs kind removed');
expect(/жергілікті алдын ала қарау/i.test(kkLogs.meta ?? '') && /ештеңе жіберілмейді/i.test(kkLogs.meta ?? ''), 'KK logs meta stays local-only');
const kkAi = pageContext({ name: 'ai' });
expect(/сыртқы skills/i.test(kkAi.meta ?? '') && /MCP/i.test(kkAi.meta ?? ''), 'KK AI meta describes external guide');

setLocale('en');
eq(nav('workspace').label, 'Workspace', 'EN nav label returns after switching back');
eq(routeTitle({ name: 'workspace' }), 'Workspace · ThreatScope 3D', 'EN workspace title returns');

console.log('shellRoutes: ok');
