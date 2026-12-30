/**
 * Tests for the timeline helpers. Plain script that exits non-zero on failure, same style as
 * replayMath.test.ts. Run from `frontend/`:
 *   node_modules/.bin/esbuild src/viz/timelineMath.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import type { SecurityEvent } from '../types/contract';
import demo from '../ui/demoScenario.json';
import { STAGES, rowOf } from './killChain';
import {
  MAX_TIMELINE_EVENTS, attackOf, attacksIn, buildItems, capItems, forAsset, forAttack, layoutMarks, offsetAt,
  pickMark, playedCount, severityOf, stepIndex, visibleRows, xOf, type MarkHit,
} from './timelineMath';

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

function ev(id: string, secs: number, type = 'recon', severity = 'low', dst: string | null = 'asset-a'): SecurityEvent {
  return {
    id, ts: new Date(Date.UTC(2026, 0, 1, 0, 0, secs)).toISOString(), type, severity: severity as SecurityEvent['severity'],
    src: { ip: null, host: null, asset_id: null }, dst: { ip: null, host: null, asset_id: dst },
    description: null, mitre: null, risk_delta: null, raw_source: 'test', meta: {},
  };
}
const ORIGIN = Date.UTC(2026, 0, 1, 0, 0, 0);

// rows
check('recon is reconnaissance', rowOf('recon'), 'reconnaissance');
check('ransomware is exploitation (backend mapping)', rowOf('ransomware'), 'exploitation');
check('c2_beacon is c2', rowOf('c2_beacon'), 'c2');
check('unknown type goes to other', rowOf('made_up'), 'other');
check('null type goes to other', rowOf(null), 'other');
check('prototype key goes to other', rowOf('constructor'), 'other');
check('type matching is case-insensitive like the backend', rowOf(' Port_Scan '), 'reconnaissance');
check('severity falls back to info', [severityOf('weird'), severityOf(undefined), severityOf('high')], ['info', 'info', 'high']);

// the recorded scenario walks the chain in order
const demoItems = buildItems(demo.events as SecurityEvent[], Date.parse(demo.events[0].ts));
const firstSeen = STAGES.map((stage) => demoItems.findIndex((item) => item.row === stage));
check('demo scenario has no unmapped events', demoItems.filter((item) => item.row === 'other').length, 0);
check('demo scenario touches every stage', firstSeen.every((i) => i >= 0), true);
// Not asserted: the recorded scenario currently shows `exploitation` (ransomware) after lateral
// movement and impact. The scenario is Threat intel's (sprint 4, task 4); once it walks the chain
// in order, add: check('first appearance follows kill-chain order', [...firstSeen].sort((a, b) => a - b), firstSeen);
console.log(`info first appearance per stage (event index): ${JSON.stringify(Object.fromEntries(STAGES.map((s, i) => [s, firstSeen[i]])))}`);

// items
const items = buildItems([ev('b', 20), ev('a', 5), ev('c', 5, 'phishing')], ORIGIN);
check('items sorted by offset then id', items.map((i) => i.event.id), ['a', 'c', 'b']);
check('offsets are ms from origin', items.map((i) => i.offset), [5000, 5000, 20000]);
check('events before the origin clamp to 0', buildItems([ev('x', -5)], ORIGIN)[0].offset, 0);
check('bad timestamp does not throw', buildItems([{ ...ev('x', 0), ts: 'nope' }], ORIGIN)[0].offset, 0);

// cap
const many = Array.from({ length: MAX_TIMELINE_EVENTS + 5 }, (_, i) => i);
const capped = capItems(many);
check('cap keeps the newest', [capped.items[0], capped.items.length, capped.dropped], [5, MAX_TIMELINE_EVENTS, 5]);
check('under the cap nothing is dropped', capItems([1, 2, 3]).dropped, 0);

// asset filter + rows
const mixed = buildItems([ev('1', 1, 'recon', 'low', 'asset-a'), ev('2', 2, 'made_up', 'low', 'asset-b'), ev('3', 3, 'ddos', 'high', 'asset-a')], ORIGIN);
check('asset filter matches the destination', forAsset(mixed, 'asset-a').map((i) => i.event.id), ['1', '3']);
check('no filter returns everything', forAsset(mixed, null).length, 3);
check('other row appears only when used', [visibleRows(mixed).includes('other'), visibleRows(forAsset(mixed, 'asset-a')).includes('other')], [true, false]);

// geometry
check('xOf maps the window to the plot', [xOf(0, 1000, 200), xOf(500, 1000, 200), xOf(1000, 1000, 200)], [0, 100, 200]);
check('xOf clamps and survives a zero window', [xOf(5000, 1000, 200), xOf(5, 0, 200), xOf(5, 1000, 0)], [200, 0, 0]);
check('offsetAt inverts xOf', offsetAt(100, 1000, 200), 500);
check('offsetAt clamps outside the plot', [offsetAt(-10, 1000, 200), offsetAt(999, 1000, 200)], [0, 1000]);

// played / playhead
const timed = buildItems([ev('1', 10), ev('2', 20), ev('3', 30)], ORIGIN);
check('nothing has played at position 0', playedCount(timed, 0), 0);
check('an event at the playhead has played', playedCount(timed, 20000), 2);
check('past the end all have played', playedCount(timed, 99999), 3);

// aggregation
const dense = buildItems(
  [ev('1', 1, 'recon', 'low'), ev('2', 1, 'recon', 'critical'), ev('3', 1, 'recon', 'info'), ev('4', 50, 'recon', 'low'), ev('5', 1, 'c2_beacon', 'low')],
  ORIGIN,
);
const marks = layoutMarks(dense, 60000, 600);
const reconMarks = marks.filter((m) => m.row === 'reconnaissance');
check('dense marks merge into one badge', reconMarks.length, 2);
check('badge carries the count', reconMarks[0].count, 3);
check('badge lead is the most severe', dense[reconMarks[0].lead].event.severity, 'critical');
check('a lone mark stays single', reconMarks[1].count, 1);
check('another row is never merged into the badge', marks.filter((m) => m.row === 'c2').length, 1);
check('every event is in exactly one mark', marks.reduce((n, m) => n + m.count, 0), dense.length);
check('a gap of 0 never merges', layoutMarks(dense, 60000, 600, 0).filter((m) => m.row === 'reconnaissance').length, 4);
check('events at the same instant always share a badge', layoutMarks(dense.slice(0, 3), 60000, 6000, 0.5).length, 1);

// overlapping hit halos
const overlappingHits: MarkHit[] = [
  { x: 100, y: 50, halfWidth: 15, halfHeight: 22 },
  { x: 122, y: 50, radius: 22 },
];
check('overlapping halo picks the mark whose visible centre is under the pointer', pickMark(overlappingHits, 100, 50), 0);
check('overlapping halo still picks the neighbour at its own centre', pickMark(overlappingHits, 122, 50), 1);
check('overlapping halo picks the smaller distance in the shared area', [pickMark(overlappingHits, 110, 50), pickMark(overlappingHits, 115, 50)], [0, 1]);
check('pickMark ignores points outside every hit shape', pickMark(overlappingHits, 50, 50), null);
check('pickMark ignores a circle corner outside its radius', pickMark([{ x: 0, y: 0, radius: 22 }], 20, 20), null);
check('pickMark breaks an exact distance tie by mark order', pickMark([{ x: 0, y: 0, radius: 5 }, { x: 10, y: 0, radius: 5 }], 5, 0), 0);

// stepping
check('step right with no selection starts after the playhead', stepIndex(timed, null, 10000, 1), 1);
check('step left with no selection goes to the last played', stepIndex(timed, null, 20000, -1), 1);
check('step from a selection', [stepIndex(timed, 1, 0, 1), stepIndex(timed, 1, 0, -1)], [2, 0]);
check('step stops at the ends', [stepIndex(timed, 2, 0, 1), stepIndex(timed, 0, 0, -1)], [null, null]);
check('step on an empty list', stepIndex([], null, 0, 1), null);

// attacks: one attack is one scenario, named in `meta.scenario`
function evScenario(id: string, secs: number, scenario: unknown, dst: string | null = 'asset-a'): SecurityEvent {
  return { ...ev(id, secs, 'recon', 'low', dst), meta: scenario === undefined ? {} : { scenario } };
}
check('attackOf reads meta.scenario', attackOf(evScenario('a', 0, 'ransomware-municipal')), 'ransomware-municipal');
check('attackOf trims the name', attackOf(evScenario('a', 0, '  phishing-wave ')), 'phishing-wave');
check('attackOf is null without a scenario', attackOf(evScenario('a', 0, undefined)), null);
check('attackOf is null for an empty or blank name', [attackOf(evScenario('a', 0, '')), attackOf(evScenario('a', 0, '  '))], [null, null]);
check('attackOf ignores a non-string scenario', [attackOf(evScenario('a', 0, 7)), attackOf(evScenario('a', 0, { x: 1 })), attackOf(evScenario('a', 0, null))], [null, null, null]);
check('attackOf survives meta that is null or not an object',
  [attackOf({ ...ev('a', 0), meta: null } as unknown as SecurityEvent), attackOf({ ...ev('a', 0), meta: 'x' } as unknown as SecurityEvent)], [null, null]);

const attackItems = buildItems([
  evScenario('1', 1, 'ransomware', 'asset-a'),
  evScenario('2', 2, 'ddos-demo', 'asset-b'),
  evScenario('3', 3, 'ransomware', 'asset-b'),
  evScenario('4', 4, undefined, 'asset-a'),
], Date.UTC(2026, 0, 1));
check('attacksIn lists each attack once, in first-seen order, with counts',
  attacksIn(attackItems), [{ name: 'ransomware', count: 2 }, { name: 'ddos-demo', count: 1 }]);
check('attacksIn is empty when no event names a scenario', attacksIn(buildItems([ev('x', 1)], Date.UTC(2026, 0, 1))), []);
check('forAttack keeps only that attack, in order', forAttack(attackItems, 'ransomware').map((i) => i.event.id), ['1', '3']);
check('forAttack with null keeps everything, even events with no attack', forAttack(attackItems, null).length, 4);
check('forAttack for an unknown attack is empty', forAttack(attackItems, 'nope'), []);
check('forAttack does not match events with no attack', forAttack(attackItems, '').length, 0);
check('attack and asset filters combine', forAsset(forAttack(attackItems, 'ransomware'), 'asset-b').map((i) => i.event.id), ['3']);
check('the order of the two filters does not matter',
  forAttack(forAsset(attackItems, 'asset-b'), 'ransomware').map((i) => i.event.id), ['3']);

if (failures > 0) {
  throw new Error(`${failures} timeline test(s) failed`);
}
console.log('all passed');
