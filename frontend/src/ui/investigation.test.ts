/**
 * Tests for the network map layout, CVE status, and exports. Same plain-script style as
 * `assetInfo.test.ts`. Run from `frontend/`:
 *   node_modules/.bin/esbuild src/ui/investigation.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import inventory from '../../../data/assets.json';
import type { Investigation } from '../data/api';
import type { Asset, Link, SecurityEvent } from '../types/contract';
import { indexAssets } from './assetInfo';
import { csvCell, eventsToCsv, investigationReport } from './eventExport';
import { cveStatus, eventBadge, openCveCount } from './exposure';
import { INTERNET, NODE, edgePath, layoutNetwork } from './netLayout';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}\n     got      ${a}\n     expected ${e}`);
  }
}

const assets = inventory.assets as Asset[];
const links = inventory.links as Link[];
const FW = 'asset-city-perimeter-fw';

for (const layer of ['logical', 'physical'] as const) {
  const map = layoutNetwork(assets, links, layer);
  const ids = map.nodes.map((node) => node.id);
  check(`${layer}: ids are unique`, new Set(ids).size, ids.length);
  check(`${layer}: every edge has both ends`, map.edges.filter((e) => !ids.includes(e.source) || !ids.includes(e.target)), []);
  check(`${layer}: no districts`, map.nodes.filter((n) => n.members.some((m) => m.kind === 'district')), []);
  check(`${layer}: one internet node`, ids.filter((id) => id === INTERNET).length, 1);
  const overlaps = map.nodes.flatMap((a, i) =>
    map.nodes.slice(i + 1).filter((b) => Math.abs(a.x - b.x) < NODE.width && Math.abs(a.y - b.y) < NODE.height),
  );
  check(`${layer}: nothing overlaps`, overlaps, []);
  check(`${layer}: all inside the map`, map.nodes.filter((n) => n.x < 0 || n.y < 0 || n.x + NODE.width > map.width || n.y + NODE.height > map.height), []);
}
const logical = layoutNetwork(assets, links, 'logical');
const physical = layoutNetwork(assets, links, 'physical');
check('pair is one logical node', logical.nodes.find((n) => n.id === FW)?.members.length, 2);
check('pair is two physical nodes', physical.nodes.filter((n) => n.id.startsWith(FW)).length, 2);
check('ports only on cables', [logical.edges.some((e) => e.ports), physical.edges.some((e) => e.ports.includes(' to '))], [false, true]);
/** Devices, other than its own ends, that a drawn straight-line path runs through. */
function runsThrough(shape: string, ends: string[], nodes: typeof logical.nodes): string[] {
  if (shape.includes('Q')) return []; // bows below its own row
  const points = shape.slice(1).split('L').map((point) => point.split(' ').map(Number));
  const hit = new Set<string>();
  for (let i = 1; i < points.length; i += 1) {
    for (let t = 0; t <= 1; t += 0.005) {
      const x = points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t;
      const y = points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t;
      for (const node of nodes) {
        if (!ends.includes(node.id) && x > node.x && x < node.x + NODE.width && y > node.y && y < node.y + NODE.height) hit.add(node.id);
      }
    }
  }
  return [...hit];
}
for (const [name, map] of [['logical', logical], ['physical', physical]] as const) {
  const find = (id: string) => map.nodes.find((node) => node.id === id)!;
  const bad = map.edges.filter((e) => runsThrough(edgePath(find(e.source), find(e.target), map.nodes), [e.source, e.target], map.nodes).length);
  check(`${name}: no line runs through another device`, bad, []);
}
check('empty inventory', layoutNetwork([], [], 'logical').nodes, []);

const device = { asset_id: 'a', match: 'exact' as const, known: ['CVE-1', 'CVE-2'], patched: ['CVE-2'] };
check('open', cveStatus('CVE-1', device), 'vulnerable');
check('patched', cveStatus('CVE-2', device), 'patched');
check('not listed', cveStatus('CVE-3', device), 'not_listed');
check('name match is only possible', cveStatus('CVE-1', { ...device, match: 'name' }), 'possible');
check('name match cannot rule out', cveStatus('CVE-3', { ...device, match: 'name' }), 'unknown');
check('unchecked device', cveStatus('CVE-1', undefined), 'unknown');
check('open count', openCveCount(device), 1);
check('no count from a name search', openCveCount({ ...device, match: 'name' }), 0);

const event: SecurityEvent = {
  id: 'e1', ts: '2026-11-10T09:14:22.481Z', type: 'web_attack', severity: 'high',
  src: { ip: '203.0.113.4', host: null, asset_id: null }, dst: { ip: '10.0.0.1', host: null, asset_id: 'a' },
  description: '=HYPERLINK("http://x"), "hi"', mitre: null, risk_delta: 1, raw_source: 'test', meta: { cves: ['CVE-2', 'CVE-1'] },
};
const exposure = new Map([['a', device]]);
check('worst status wins', eventBadge(event, exposure)?.status, 'vulnerable');
check('no badge without a CVE', eventBadge({ ...event, meta: {} }, exposure), null);

check('formula is defused', csvCell('=1+1'), "'=1+1");
check('formula after a space', csvCell(' @x'), "' @x");
check('quotes and commas', csvCell('a,"b"'), '"a,""b"""');
check('null cell', csvCell(null), '');
const index = indexAssets([{ ...assets[0], id: 'a', name: 'Портал' }]);
const csv = eventsToCsv([event], index, exposure);
check('csv rows', csv.split('\r\n').length, 3);
check('csv has the device name and statuses', [csv.includes('Портал'), csv.includes('patched vulnerable')], [true, true]);

const path = { status: 'routed' as const, from_outside: true, hops: ['a'], alternates: [], exposed: [] };
const found: Investigation = {
  event_id: 'e1', logical: { ...path, layer: 'logical' }, physical: { ...path, layer: 'physical', status: 'no_route' },
  cves: [{ id: 'CVE-1', status: 'vulnerable', score: null, summary: null }],
};
const report = investigationReport({ ...event, description: '# x\n[a](http://x)' }, found, null, index);
check('report route', report.includes('- Logical: Internet (203.0.113.4) → Портал'), true);
check('report escapes outside text', report.includes('\\# x \\[a\\](http://x)'), true);
check('report names the sensor', report.includes('- Reported by: test'), true);

if (failures > 0) throw new Error(`${failures} check(s) failed`);
console.log('all checks passed');
