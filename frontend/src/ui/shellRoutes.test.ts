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
eq(parseRoute('#/building'), { name: 'building' }, 'building');
eq(parseRoute('#/building/'), { name: 'building' }, 'building trailing slash');
eq(parseRoute('#/logs'), { name: 'logs' }, 'logs');
eq(parseRoute('#/ai'), { name: 'ai' }, 'ai');

// Unknown route is explicit, never silently the menu
eq(parseRoute('#/nope'), { name: 'unknown', path: '/nope' }, 'unknown route');
eq(parseRoute('#/space'), { name: 'unknown', path: '/space' }, 'incomplete space route');

// Navigation state
eq(activeNav({ name: 'workspace' }), 'workspace', 'workspace active');
eq(activeNav({ name: 'space', id: 'room' }), 'workspace', 'room highlights workspace');
eq(activeNav({ name: 'building' }), 'building', 'building active');
eq(activeNav({ name: 'logs' }), 'logs', 'logs active');
eq(activeNav({ name: 'ai' }), 'ai', 'ai active');
eq(activeNav({ name: 'unknown', path: '/x' }), null, 'unknown has no active nav');

// Titles
eq(routeTitle({ name: 'workspace' }), 'Workspace · ThreatScope 3D', 'workspace title');
eq(routeTitle({ name: 'space', id: 'room' }, 'HQ Room'), 'HQ Room · ThreatScope 3D', 'room title');
eq(routeTitle({ name: 'space', id: 'room' }), 'room · ThreatScope 3D', 'room title fallback');
eq(routeTitle({ name: 'building' }), 'Office building (synthetic) · ThreatScope 3D', 'building title');
eq(routeTitle({ name: 'unknown', path: '/x' }), 'Page not found · ThreatScope 3D', 'unknown title');

// Page context provenance
eq(pageContext({ name: 'building' }).provenance, 'synthetic', 'building is synthetic');
if (!/not live/i.test(pageContext({ name: 'building' }).meta ?? '')) throw new Error('building meta must say it is not live');
// Local-only tool pages never advertise the backend feed status.
eq(pageContext({ name: 'logs' }).provenance, 'local', 'logs is local, not feed status');
eq(pageContext({ name: 'ai' }).provenance, 'local', 'ai is local, not feed status');
eq(pageContext({ name: 'workspace' }).provenance, 'connection', 'workspace keeps connection provenance');
eq(pageContext({ name: 'unknown', path: '/x' }).provenance, 'none', 'unknown has no provenance chip');

// Nav items are complete and unique
const keys = new Set(NAV_ITEMS.map((item) => item.key));
if (keys.size !== 4) throw new Error('expected four primary nav items');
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

console.log('shellRoutes: ok');
