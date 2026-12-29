/**
 * Pure checks for the standalone synthetic demo timeline SVG. Run from `frontend/`: npm test
 * (the runner bundles every src/**\/*.test.ts with esbuild and runs it in Node).
 */
import type { SecurityEvent } from '../types/contract';
import demo from './demoScenario.json';
import { STAGE_LABEL, STAGES } from '../viz/killChain';
import {
  SYNTHETIC_DEMO_DURATION_MS, SYNTHETIC_DEMO_EVENT_COUNT, SYNTHETIC_TIMELINE_FILE_NAME,
  SYNTHETIC_TIMELINE_LABEL, SYNTHETIC_TIMELINE_SUBNOTE, buildSyntheticTimelineSvg,
  isBundledDemoEvents, syntheticReplayMetadata, type SyntheticTimelineSnapshot,
} from './syntheticTimelineFigure';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) console.log(`ok   ${name}`);
  else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `\n     ${detail}` : ''}`);
  }
}

const events = demo.events as SecurityEvent[];
const snapshot = (positionMs: number, playing = false): SyntheticTimelineSnapshot => ({
  source: 'demo', positionMs, durationMs: SYNTHETIC_DEMO_DURATION_MS, playing,
});

// fixture maths
check('fixture has 39 bundled events', SYNTHETIC_DEMO_EVENT_COUNT === 39);
check('fixture relative duration is 59000 ms', SYNTHETIC_DEMO_DURATION_MS === 59_000, String(SYNTHETIC_DEMO_DURATION_MS));
check('fixed filename', SYNTHETIC_TIMELINE_FILE_NAME === 'threatscope-synthetic-timeline.svg');
check('exact disclaimer', SYNTHETIC_TIMELINE_LABEL === 'Fictional recorded demo · not observed telemetry');
check('exact subnote', SYNTHETIC_TIMELINE_SUBNOTE === 'Full bundled demo scenario · timeline filters not applied');

// genuine-demo verification
check('exact bundled array is accepted', isBundledDemoEvents(events));
check('cloned fixture is rejected', !isBundledDemoEvents(events.map((event) => ({ ...event }))));
check('empty/history-ish array is rejected', !isBundledDemoEvents([]));
check('null/undefined are rejected', !isBundledDemoEvents(null) && !isBundledDemoEvents(undefined));
check('one altered event object is rejected', !isBundledDemoEvents(events.map((event, i) => (i === 0 ? { ...event } : event))));

// build valid SVG
const svg = buildSyntheticTimelineSvg(snapshot(32_500, true));
check('starts with XML declaration', svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<svg '));
check('only SVG namespace on root', svg.includes('xmlns="http://www.w3.org/2000/svg"'));
check('contains exact disclaimer', svg.includes(SYNTHETIC_TIMELINE_LABEL));
check('states full bundled demo, filters not applied', svg.includes(SYNTHETIC_TIMELINE_SUBNOTE) && svg.includes('timeline filters not applied'));
check('states event count and relative-only rule', svg.includes('39-event scenario') && svg.includes('relative offsets only'));
check('white background rectangle', svg.includes('<rect x="0" y="0" width="1200" height="740" fill="#ffffff"/>'));
check('generic embedded font stack only', svg.includes('font-family="Helvetica, Arial, sans-serif"'));
check('ends with closing svg', svg.trimEnd().endsWith('</svg>'));

// schema: allowlisted tags only, no unsafe markup or references
const tags = [...svg.matchAll(/<\/?([A-Za-z][\w:-]*)/g)].map((match) => match[1]);
const ALLOWED = new Set(['svg', 'title', 'desc', 'rect', 'text', 'g', 'line', 'polygon', 'circle']);
const disallowed = [...new Set(tags.filter((tag) => !ALLOWED.has(tag)))];
check('only allowlisted SVG tags', disallowed.length === 0, disallowed.join(', '));
const lower = svg.toLowerCase();
for (const forbidden of [
  '<script', '<foreignobject', '<image', '<iframe', '<use', '<style', '<a ', '<a>', 'href', 'xlink', 'url(',
  'data:', 'javascript:', '<!doctype', '<!entity', 'onload=', 'onclick=', 'onerror=', '@font-face', '<!--',
]) {
  check(`no forbidden markup ${forbidden}`, !lower.includes(forbidden));
}
const withoutNamespace = svg.replace('http://www.w3.org/2000/svg', '');
check('no URLs beyond the SVG namespace', !/https?:\/\//i.test(withoutNamespace) && !withoutNamespace.includes('www.'));
check('no absolute fixture timestamps', !svg.includes('2026-03-12') && !svg.includes('09:00:01') && !svg.includes('09:01:00') && !/\d{4}-\d{2}-\d{2}T/.test(svg));

// allowlisted categories and colours
for (const stage of STAGES) {
  check(`stage label shown: ${stage}`, svg.includes(`>${STAGE_LABEL[stage]}</text>`));
}
for (const severity of ['critical', 'high', 'medium', 'low', 'info']) {
  check(`severity legend shown: ${severity}`, svg.includes(`>${severity}</text>`));
}
check('all 39 marks plus 5 legend shapes drawn', (svg.match(/<circle /g) ?? []).length === SYNTHETIC_DEMO_EVENT_COUNT + 5);
const paintValues = [...svg.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((match) => match[1]);
const ALLOWED_COLOURS = new Set(['none', '#ffffff', '#111111', '#444444', '#cfcfcf']);
const badColours = [...new Set(paintValues.filter((value) => !ALLOWED_COLOURS.has(value)))];
check('only monochrome print-safe palette colours', badColours.length === 0, badColours.join(', '));
check('no CSS colour functions', !/rgba?\(|hsla?\(|#[0-9a-f]{8}\b/i.test(svg));

// relative position and accuracy
check('relative duration shown', svg.includes('Replay position 32.5 s of 59.0 s · playing'));
const expectedX = (180 + (32_500 / 59_000) * (1136 - 180)).toFixed(1);
check('playhead x matches relative position', svg.includes(`x1="${expectedX}" y1="176" x2="${expectedX}" y2="540" stroke="#111111" stroke-width="1.75"`));
check('playhead label relative only', svg.includes(`>+32.5 s</text>`));
check('axis labels are relative clocks', ['00:00', '00:14', '00:29', '00:44', '00:59'].every((label) => svg.includes(`>${label}</text>`)));

const atStart = buildSyntheticTimelineSvg(snapshot(0, false));
check('paused state shown', atStart.includes('Replay position 0.0 s of 59.0 s · paused'));
const allFuture = (atStart.match(/ opacity="0.32"/g) ?? []).length;
check('position 0 leaves every mark quiet', allFuture === SYNTHETIC_DEMO_EVENT_COUNT, String(allFuture));
const playedBy32 = events.filter((event) => Date.parse(event.ts) - Date.parse(events[0].ts) <= 32_500).length;
const futureAt32 = (svg.match(/ opacity="0.32"/g) ?? []).length;
check('playhead dims exactly the events after it', futureAt32 === SYNTHETIC_DEMO_EVENT_COUNT - playedBy32, `${futureAt32} vs ${SYNTHETIC_DEMO_EVENT_COUNT - playedBy32}`);
const atEnd = buildSyntheticTimelineSvg(snapshot(59_000, false));
check('end has no future marks', !atEnd.includes('opacity="0.32"'));
const over = buildSyntheticTimelineSvg(snapshot(999_999, false));
check('position clamps to the end', over.includes('Replay position 59.0 s of 59.0 s') && over.includes(`x1="${(180 + 956).toFixed(1)}"`));
const negative = buildSyntheticTimelineSvg(snapshot(-50, false));
check('negative position clamps to start', negative.includes('Replay position 0.0 s of 59.0 s'));
const nan = buildSyntheticTimelineSvg(snapshot(Number.NaN, false));
check('non-finite position falls back to start', nan.includes('Replay position 0.0 s of 59.0 s'));
check('deterministic for the same snapshot', buildSyntheticTimelineSvg(snapshot(32_500, true)) === svg);
check('source must be demo', (() => {
  try {
    buildSyntheticTimelineSvg({ ...snapshot(0), source: 'history' } as unknown as SyntheticTimelineSnapshot);
    return false;
  } catch {
    return true;
  }
})());

// fixture identifiers, hosts, messages, raw rows and sentinel injection never reach the SVG
const sentinels = new Set<string>();
for (const event of events) {
  sentinels.add(event.id);
  sentinels.add(event.ts);
  sentinels.add(event.description ?? '');
  sentinels.add(event.raw_source);
  sentinels.add(event.src.ip ?? '');
  sentinels.add(event.src.host ?? '');
  sentinels.add(event.src.asset_id ?? '');
  sentinels.add(event.dst.ip ?? '');
  sentinels.add(event.dst.host ?? '');
  sentinels.add(event.dst.asset_id ?? '');
  sentinels.add(event.mitre?.technique_id ?? '');
  sentinels.add(event.mitre?.technique ?? '');
}
sentinels.add(demo.name);
sentinels.add(demo.description);
sentinels.add('CVE-2021-41773');
sentinels.add('ransomware-municipal');
const leaked = [...sentinels].filter((value) => value.length >= 3 && svg.includes(value));
check('no fixture identifiers, hosts, IPs, messages or techniques in SVG', leaked.length === 0, leaked.slice(0, 5).join(', '));
check('no fixture ids or IPs even as substrings', !/[a-z]+-\d{4}\b/.test(svg) && !svg.includes('203.0.113') && !svg.includes('10.10.'));

const poisoned = {
  ...snapshot(12_000, false),
  id: 'demo-0001',
  ts: '2026-03-12T09:00:01.000Z',
  host: 'egov-portal',
  description: '<script>alert("sentinel")</script>',
  href: 'https://evil.example/sentinel',
  nested: { token: 'SENTINEL_SECRET_VALUE' },
} as unknown as SyntheticTimelineSnapshot;
const poisonedSvg = buildSyntheticTimelineSvg(poisoned);
check('adversarial extra snapshot fields are ignored', poisonedSvg === buildSyntheticTimelineSvg(snapshot(12_000, false)));
check('adversarial sentinel text absent', !poisonedSvg.includes('SENTINEL') && !poisonedSvg.includes('evil.example') && !poisonedSvg.includes('<script'));

// state replay metadata: only relative Demo fields, only for genuine Demo
const meta = syntheticReplayMetadata(snapshot(32_500.4, true));
check('metadata shape and keys', JSON.stringify(meta) === JSON.stringify({ source: 'demo', position_ms: 32500, duration_ms: 59000, playing: true }));
check('metadata clamps position', JSON.stringify(syntheticReplayMetadata(snapshot(999_999, false))) === JSON.stringify({ source: 'demo', position_ms: 59000, duration_ms: 59000, playing: false }));
check('metadata rejects non-demo sources', syntheticReplayMetadata({ ...snapshot(0), source: 'history' } as unknown as SyntheticTimelineSnapshot) === null);
check('metadata null for absent snapshot', syntheticReplayMetadata(null) === null && syntheticReplayMetadata(undefined) === null);
check('metadata leaks no extra keys', Object.keys(meta ?? {}).sort().join(',') === 'duration_ms,playing,position_ms,source');

if (failures > 0) throw new Error(`${failures} synthetic timeline figure check(s) failed`);
console.log('all synthetic timeline figure checks passed');
