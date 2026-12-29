/**
 * Tests for the phone layout of the network map and pan clamping. Plain script; run from `frontend/`:
 *   node_modules/.bin/esbuild src/ui/netLayout.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import inventory from '../../../data/assets.json';
import type { Asset, Link, LinkLayer } from '../types/contract';
import { NODE, clampView, compactMapLayout, layoutNetwork, type MapLayout } from './netLayout';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

const assets = inventory.assets as Asset[];
const links = inventory.links as Link[];
const COMPACT = { columns: 2, maxRow: 366 };

for (const layer of ['logical', 'physical'] as const) {
  const wide: MapLayout = layoutNetwork(assets, links, layer as LinkLayer);
  const phone: MapLayout = layoutNetwork(assets, links, layer as LinkLayer, COMPACT);
  check(`${layer}: phone layout fits a 390px screen at 1:1 (${phone.width} ≤ 366)`, phone.width <= 366);
  check(`${layer}: phone layout has the same nodes as desktop`, phone.nodes.length === wide.nodes.length);
  const outside = phone.nodes.filter((n) => n.x < 0 || n.y < 0 || n.x + NODE.width > phone.width || n.y + NODE.height > phone.height);
  check(`${layer}: every phone node stays inside the map`, outside.length === 0);
  const groupOutside = phone.groups.filter((g) => g.x < 0 || g.y < 0 || g.x + g.width > phone.width + 0.01);
  check(`${layer}: every phone group fits the width`, groupOutside.length === 0);
  const overlaps = phone.nodes.flatMap((a, i) =>
    phone.nodes.slice(i + 1).filter((b) => Math.abs(a.x - b.x) < NODE.width && Math.abs(a.y - b.y) < NODE.height));
  check(`${layer}: nothing overlaps on the phone layout`, overlaps.length === 0);
  check(`${layer}: phone layout is taller than desktop (pans vertically)`, phone.height > wide.height);
}

// Narrow compact stages must not inherit the 2-column 390px layout: 320 gets one readable column
// with its whole 366→188-unit width plus 12px fit padding inside the viewport.
check('390px stage gets two compact columns', compactMapLayout(390).columns === 2);
check('375px stage gets one compact column', compactMapLayout(375).columns === 1);
check('320px stage gets one compact column', compactMapLayout(320).columns === 1);
for (const layer of ['logical', 'physical'] as const) {
  const wide = layoutNetwork(assets, links, layer as LinkLayer);
  const narrow = layoutNetwork(assets, links, layer as LinkLayer, compactMapLayout(320));
  check(`${layer}: 320px layout width + fit margins fit 320 (${narrow.width} + 24 ≤ 320)`, narrow.width + 24 <= 320);
  check(`${layer}: 320px layout keeps every node and group inside the map`, narrow.nodes.length === wide.nodes.length && narrow.nodes.every((n) => n.x >= 0 && n.x + NODE.width <= narrow.width + 0.01) && narrow.groups.every((g) => g.x >= 0 && g.x + g.width <= narrow.width + 0.01));
  const narrowOverlaps = narrow.nodes.flatMap((a, i) => narrow.nodes.slice(i + 1).filter((b) => Math.abs(a.x - b.x) < NODE.width && Math.abs(a.y - b.y) < NODE.height));
  check(`${layer}: 320px one-column layout has no overlaps`, narrowOverlaps.length === 0);
}

const bounds = { width: 400, height: 300 };
const inside = { x: 10, y: 10, width: 300, height: 200 };
check('a view inside the map is unchanged', JSON.stringify(clampView(inside, bounds, 12)) === JSON.stringify(inside));
const farRight = clampView({ ...inside, x: 5000 }, bounds, 12);
check('dragging far right leaves content visible', farRight.x <= bounds.width + 12 - farRight.width * 0.35 + 1e-9);
const farLeft = clampView({ ...inside, x: -5000 }, bounds, 12);
check('dragging far left leaves content visible', farLeft.x + farLeft.width >= -12 + farLeft.width * 0.35 - 1e-9);
const farDown = clampView({ ...inside, y: 5000 }, bounds, 12);
check('dragging far down leaves content visible', farDown.y <= bounds.height + 12 - farDown.height * 0.35 + 1e-9);
const farUp = clampView({ ...inside, y: -5000 }, bounds, 12);
check('dragging far up leaves content visible', farUp.y + farUp.height >= -12 + farUp.height * 0.35 - 1e-9);

if (failures > 0) throw new Error(`${failures} netLayout check(s) failed`);
console.log('all netLayout checks passed');
