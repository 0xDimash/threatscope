/**
 * Contract checks for the optional first-run product guide. Plain script, same style as other
 * source/CSS guards. Run from frontend/: `npm test -- productGuide`.
 */
import { COMPACT_QUERY } from './compact';
import { parseReplayLink } from './replayLink';
import { parseRoute } from './shellRoutes';

type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
};
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const source = fs.readFileSync(`${cwd}/src/ui/productGuide.ts`, 'utf8');
const css = fs.readFileSync(`${cwd}/src/styles/productGuide.css`, 'utf8');

let failures = 0;
function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `\n     ${detail}` : ''}`);
  }
}

// ---- public API and real route integration
check(
  'exports mountProductGuide(host): cleanup',
  /export function mountProductGuide\(host: HTMLElement\): \(\) => void/.test(source),
);
check('imports its stylesheet', source.includes("import '../styles/productGuide.css';"));
check('links to the synthetic office route', source.includes("href: '#/building'") && source.includes("snippet: '#/building'"));
check(
  'links to the recorded room replay route',
  source.includes("href: '?replay=demo#/space/room'") && source.includes("snippet: '?replay=demo#/space/room'"),
);
check('links to the local logs route', source.includes("href: '#/logs'"));
check('links to the AI workspace route', source.includes("href: '#/ai'"));
check(
  'every guide route matches the existing shell route parser',
  parseRoute('#/building').name === 'building' &&
    parseRoute('#/logs').name === 'logs' &&
    parseRoute('#/ai').name === 'ai' &&
    parseRoute('#/space/room').name === 'space' &&
    parseReplayLink('?replay=demo').demo,
);

// ---- workflow copy: synthetic office, explicit demo event, replay, logs, AI/MCP, recovery
const requiredCopy: ReadonlyArray<readonly [string, RegExp]> = [
  ['synthetic office selection', /synthetic office/i],
  ['floor, room and device selection', /floors?[^.]*rooms?[^.]*devices?/i],
  ['selected target readout', /Selected target/],
  ['explicit synthetic event choice', /Synthetic events[\s\S]*select one explicit event/i],
  ['illustrative path, not evidence', /illustrative, not actual evidence/i],
  ['recorded room replay', /recorded Demo replay/i],
  ['time windows', /5m, 15m, 1h or 24h/],
  ['severity filters', /severity filters/i],
  ['synthetic log sample', /Load synthetic sample \(demo\)/],
  ['normalized JSON format', /Normalized contract JSON/],
  ['Suricata format', /Suricata eve\.json/],
  ['Zeek format', /Zeek notice\.log TSV/],
  ['Syslog RFC 5424 format', /Syslog RFC 5424/],
  ['log preview is not sent', /nothing is sent or uploaded/i],
  ['log preview is not live risk', /not live risk or confirmed detections/i],
  ['AI/MCP read-only guidance', /read-only setup guidance/i],
  ['external client', /external client/i],
  ['write tools disabled', /write tools disabled/i],
  ['read-only env snippet', /THREATSCOPE_ALLOW_CHANGES=false/],
  ['provenance explanation', /Provenance[\s\S]*synthetic fixtures/i],
  ['empty list recovery', /Empty lists[\s\S]*longer window or Demo/i],
  ['offline recovery', /Offline[\s\S]*plays offline[\s\S]*retry/i],
];
for (const [name, pattern] of requiredCopy) {
  check(`copy covers ${name}`, pattern.test(source));
}

// ---- optional, no auto-popup, no persistence, no network/AI, no fake progress
check('panel starts hidden', /panel\.hidden = true/.test(source));
check('trigger starts collapsed', /setAttribute\('aria-expanded', 'false'\)/.test(source));
const forbidden: ReadonlyArray<readonly [string, RegExp]> = [
  ['network fetch', /\bfetch\s*\(/],
  ['XHR', /XMLHttpRequest/],
  ['WebSocket', /WebSocket/],
  ['EventSource', /EventSource/],
  ['sendBeacon', /sendBeacon/],
  ['clipboard', /navigator\.clipboard/],
  ['permissions API', /navigator\.permissions|requestPermission/],
  ['localStorage', /localStorage/],
  ['sessionStorage', /sessionStorage/],
  ['indexedDB', /indexedDB/],
  ['cookies', /document\.cookie/],
  ['window.open', /window\.open/],
  ['timers', /\bset(?:Timeout|Interval)\s*\(/],
  ['telemetry APIs', /analytics|\bgtag\b|trackEvent|reportEvent/i],
  ['marketing copy', /upgrade|pricing|subscribe|newsletter|limited offer/i],
  ['fake progress UI', /progressbar|role="progress"|Step \d+ of/i],
];
for (const [name, pattern] of forbidden) {
  check(`source avoids ${name}`, !pattern.test(source));
}

// ---- keyboard, focus and accessible labels
const accessibility: ReadonlyArray<readonly [string, RegExp]> = [
  ['expanded state', /aria-expanded/],
  ['controlled panel id', /aria-controls/],
  ['dialog semantics', /role', 'dialog'|role="dialog"/],
  ['non-modal dialog', /aria-modal', 'false'|aria-modal="false"/],
  ['labelled dialog', /aria-labelledby/],
  ['described dialog', /aria-describedby/],
  ['trigger label', /aria-label', 'Open investigation guide'/],
  ['close button label', /Close investigation guide/],
  ['Escape closes', /event\.key !== 'Escape'/],
  ['focus moves into panel', /panel\.focus\(\)/],
  ['focus returns to trigger', /trigger\.focus\(\)/],
  ['cleanup aborts listeners', /controller\.abort\(\)/],
  ['cleanup removes root', /root\.remove\(\)/],
];
for (const [name, pattern] of accessibility) {
  check(`has ${name}`, pattern.test(source));
}

// ---- visual contract: shell tokens, system sans + mono snippets, 44px targets, mobile/desktop
check('uses system sans UI font token', css.includes('font-family: var(--font-ui)'));
check('uses mono token for evidence snippets', /\.pg-snippet\s*\{[\s\S]*?font-family: var\(--font-mono\)/.test(css));
check('uses restrained shell color tokens', /var\(--surface-1\)/.test(css) && /var\(--text-3\)/.test(css) && /var\(--accent\)/.test(css));
check('contains no hard-coded CSS colors', !/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(css));
check('trigger target is at least 44px', /\.pg-trigger\s*\{[\s\S]*?min-height: 44px;/.test(css));
check('close target is 44px square', /\.pg-close\s*\{[\s\S]*?width: 44px;[\s\S]*?height: 44px;/.test(css));
check('link targets are at least 44px', /\.pg-link\s*\{[\s\S]*?min-height: 44px;/.test(css));
check('section summaries are at least 44px', /\.pg-section > summary\s*\{[\s\S]*?min-height: 44px;/.test(css));
check('panel hidden state is explicit', /\.pg-panel\[hidden\]\s*\{\s*display: none;/.test(css));
check('desktop panel is clamped to the viewport', css.includes('width: min(392px, calc(100vw - 28px));'));
check('uses the shared compact query', css.includes(`@media ${COMPACT_QUERY}`));
const compactCss = css.slice(css.indexOf(`@media ${COMPACT_QUERY}`));
check(
  'compact layout anchors the guide safely',
  compactCss.includes('.pg-panel') &&
    compactCss.includes('left: 8px;') &&
    compactCss.includes('right: 8px;') &&
    compactCss.includes('width: auto;') &&
    compactCss.includes('safe-area-inset-bottom'),
);
check('respects reduced motion', css.includes('@media (prefers-reduced-motion: reduce)'));
check('hides in figure mode', css.includes('body.figure-mode .pg'));

if (failures > 0) throw new Error(`${failures} product guide check(s) failed`);
console.log('productGuide: ok');
