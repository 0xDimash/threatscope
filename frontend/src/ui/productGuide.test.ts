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
const menuSource = fs.readFileSync(`${cwd}/src/ui/menu.ts`, 'utf8');
const mainSource = fs.readFileSync(`${cwd}/src/main.ts`, 'utf8');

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
  'exports mountProductGuide(host, panelHost?): cleanup',
  /export function mountProductGuide\(host: HTMLElement, panelHost: HTMLElement = host\): \(\) => void/.test(source),
);
check('imports its stylesheet', source.includes("import '../styles/productGuide.css';"));
check('links to the synthetic office route', source.includes("href: '#/building'") && source.includes("snippet: '#/building'"));
check(
  'links to the recorded room replay route',
  source.includes("href: '?replay=demo#/space/room'") && source.includes("snippet: '?replay=demo#/space/room'"),
);
check(
  'links to the relative paused replay deep link',
  source.includes("href: '?replay=demo&at=32#/space/room'") &&
    source.includes("snippet: '?replay=demo&at=32#/space/room'"),
);
check('links to the local logs route', source.includes("href: '#/logs'"));
check('links to the AI workspace route', source.includes("href: '#/ai'"));
check(
  'every guide route matches the existing shell route parser',
  parseRoute('#/building').name === 'building' &&
    parseRoute('#/logs').name === 'logs' &&
    parseRoute('#/ai').name === 'ai' &&
    parseRoute('#/space/room').name === 'space' &&
    parseReplayLink('?replay=demo').demo &&
    parseReplayLink('?replay=demo&at=32').demo &&
    parseReplayLink('?replay=demo&at=32').at === 32,
);

// ---- workflow copy: office models, explicit demo event, replay, logs, AI/MCP, figures, recovery
const requiredCopy: ReadonlyArray<readonly [string, RegExp]> = [
  ['synthetic office selection', /synthetic office/i],
  ['Aster Tower forty-floor default', /Aster Tower \(40 floors, default\)/],
  ['Meridian House three-floor choice', /Meridian House \(3 floors\)/],
  ['elevator-style floor bar', /elevator-style floor bar/i],
  ['floor, room and device selection', /floors?[^.]*rooms?[^.]*devices?/i],
  ['selected target readout', /Selected target/],
  ['3D / Floor plan switch', /3D \/ Floor plan switch/],
  ['floor plan no-WebGL fallback', /If WebGL is unavailable or 3D fails, the floor plan opens without WebGL/i],
  ['same fictional model, selection and fixture', /same fictional model, selection and synthetic event fixture/i],
  ['floor plan not a real facility layout', /not a real facility layout/i],
  ['text-only cross-floor continuation', /cross-floor continuation is text only/i],
  ['no causal route inference', /no causal route is inferred/i],
  ['Room network map search', /Room network map search/i],
  ['map search uses loaded names and types only', /already-loaded device names and types only/i],
  ['map search excludes raw IDs, IPs and tags', /not raw IDs, IP addresses or tags/i],
  ['map search reveals on active layer', /reveals it on the active Physical or Logical layer/i],
  ['map search clear keeps selection', /Clear removes the query without changing your selection/i],
  ['map search makes no additional requests', /Search makes no additional requests/i],
  ['explicit synthetic event choice', /Synthetic events[\s\S]*select one explicit event/i],
  ['illustrative path, not evidence', /illustrative, not actual evidence/i],
  ['recorded Demo replay', /recorded Demo replay/i],
  ['playback controls', /play\/pause, speed and scrub/i],
  ['History-only time windows', /Time windows \(5m, 15m, 1h or 24h\) belong to History[\s\S]*not Demo/i],
  ['relative paused deep link', /\?replay=demo&at=32#\/space\/room opens paused at 32 s/],
  ['severity filters', /severity filters/i],
  ['synthetic log sample', /Load synthetic sample \(demo\)/],
  ['normalized JSON format', /Normalized contract JSON/],
  ['Suricata format', /Suricata eve\.json/],
  ['Zeek format', /Zeek notice\.log TSV/],
  ['Syslog RFC 5424 format', /Syslog RFC 5424/],
  ['log preview is not sent', /nothing is sent or uploaded/i],
  ['log preview is not live risk', /not live risk or confirmed detections/i],
  ['logs use cached session inventory only', /inventory already loaded in this session/i],
  ['logs direct route makes no backend request', /opening Logs makes no backend request/i],
  [
    'redacted log summary caveat',
    /Download redacted summary \(JSON\)[\s\S]*counts-only[\s\S]*threatscope-log-summary\.json[\s\S]*counts may still be sensitive/i,
  ],
  ['AI/MCP read-only guidance', /read-only setup guidance/i],
  ['external client', /external client/i],
  ['write tools disabled', /write tools disabled/i],
  ['read-only env snippet', /THREATSCOPE_ALLOW_CHANGES=false/],
  [
    'external AI pricing and data policies are independent of backend analysis',
    /independent pricing and data policies regardless of optional backend analysis/i,
  ],
  ['safe synthetic timeline vector', /Settings → Figures → Synthetic timeline SVG/],
  ['fixed synthetic timeline filename', /threatscope-synthetic-timeline\.svg/],
  ['synthetic vector is Demo-only', /only while the exact bundled Demo is loaded/i],
  ['synthetic vector relative times only', /relative times only/i],
  ['synthetic vector ignores filters', /filters not applied/i],
  ['synthetic vector full fixture', /full 39-event fixture/i],
  ['current-room exports not redacted', /current-room exports[\s\S]*not redacted/i],
  ['State JSON confirmation and backend read', /State JSON asks for confirmation first[\s\S]*\/api\/state/i],
  ['State JSON cancel makes no request', /Cancel makes no request/i],
  ['only synthetic vector is standalone safe fixture', /Only Synthetic timeline SVG is standalone Demo fixture data/i],
  ['provenance explanation', /Provenance[\s\S]*synthetic fixtures/i],
  ['empty list recovery', /Empty lists[\s\S]*longer window or Demo/i],
  [
    'Room and Building 3D graphics recovery',
    /3D recovery[\s\S]*Room and Building pause and wait to restore[\s\S]*Room pauses any replay and resumes the same scene[\s\S]*Building preserves the same floor, camera and selected evidence[\s\S]*Open floor plan[\s\S]*floor plan \(no WebGL\)[\s\S]*Reload or Back to workspace/i,
  ],
  ['offline recovery', /Offline[\s\S]*still play offline[\s\S]*retry/i],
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
  ['marketing copy', /upgrade|subscribe|newsletter|limited offer/i],
  ['misleading cost caveat', /cost money only when optional backend analysis|only when optional backend analysis is enabled/i],
  ['fake progress UI', /progressbar|role="progress"|Step \d+ of/i],
  ['stale Demo time-window instruction', /Use Demo, a time window/i],
  ['future or unshipped claims', /under development|coming soon/i],
  ['real facility plan claim', /\b(?:is|are|uses|shows) (?:a |the )?real (?:facility|building) (?:plan|layout)/i],
  ['map search claims IP/tag matching', /search[^.]*(?:IP addresses?|tags?)[^.]*match(?:es|ing)|(?:match(?:es|ing))[^.]*(?:IP addresses?|tags?)/i],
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
  ['cleanup removes trigger root', /root\.remove\(\)/],
  ['cleanup removes panel', /panel\.remove\(\)/],
  ['Escape checks trigger and panel containment', /!root\.contains\(active\) && !panel\.contains\(active\)/],
];
for (const [name, pattern] of accessibility) {
  check(`has ${name}`, pattern.test(source));
}

// ---- visual contract: shell tokens, system sans + mono snippets, 44px targets, mobile/desktop
check('uses system sans UI font token', css.includes('font-family: var(--font-ui)'));
check('is inline, not a fixed floating overlay', !/position:\s*fixed/.test(css));
check('header actions wrap beside the existing New space control', /\.pg-head-actions\s*\{[\s\S]*?flex-wrap: wrap;/.test(css));
check('panel flows inline at full content width', /\.pg-panel\s*\{[\s\S]*?width: 100%;/.test(css));
check('uses mono token for evidence snippets', /\.pg-snippet\s*\{[\s\S]*?font-family: var\(--font-mono\)/.test(css));
check('uses restrained shell color tokens', /var\(--surface-1\)/.test(css) && /var\(--text-3\)/.test(css) && /var\(--accent\)/.test(css));
check('contains no hard-coded CSS colors', !/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(css));
check('trigger target is at least 44px', /\.pg-trigger\s*\{[\s\S]*?min-height: 44px;/.test(css));
check('close target is 44px square', /\.pg-close\s*\{[\s\S]*?width: 44px;[\s\S]*?height: 44px;/.test(css));
check('link targets are at least 44px', /\.pg-link\s*\{[\s\S]*?min-height: 44px;/.test(css));
check('section summaries are at least 44px', /\.pg-section > summary\s*\{[\s\S]*?min-height: 44px;/.test(css));
check('panel hidden state is explicit', /\.pg-panel\[hidden\]\s*\{\s*display: none;/.test(css));
check('uses the shared compact query', css.includes(`@media ${COMPACT_QUERY}`));
const compactCss = css.slice(css.indexOf(`@media ${COMPACT_QUERY}`));
check(
  'compact layout keeps the grid/header actions and panel in flow',
  compactCss.includes('.pg-head-actions') &&
    compactCss.includes('align-self: stretch;') &&
    compactCss.includes('.pg-panel') &&
    compactCss.includes('margin-bottom: 20px;'),
);
check('respects reduced motion', css.includes('@media (prefers-reduced-motion: reduce)'));
check('hides in figure mode', css.includes('body.figure-mode .pg') && css.includes('body.figure-mode .pg-panel'));

// ---- workspace mount and route lifecycle
check(
  'mounts trigger inside Workspace header actions beside New space',
  menuSource.includes("import { mountProductGuide } from './productGuide'") &&
    menuSource.includes("actions.className = 'pg-head-actions'") &&
    menuSource.includes('actions.append(triggerHost, newButton)') &&
    menuSource.includes('mountProductGuide(triggerHost, panelHost)'),
);
check(
  'panel is placed inline after the Workspace header in pending and final views',
  menuSource.includes('main.append(head, guidePanelHost, roomsSection, toolsPending)') &&
    menuSource.includes('main.append(head, guidePanelHost, roomsSection, toolsSection, provenanceSection)'),
);
check(
  're-render tears down the previous guide before clearing the root',
  /export function renderMenu\([\s\S]*?disposeMenuGuide\(\);\s*const previouslyFocused[\s\S]*?root\.innerHTML = ''/.test(menuSource),
);
check(
  'route lifecycle disposes the guide with the page',
  mainSource.includes('import { disposeMenuGuide, renderMenu }') &&
    /function disposePage\(\): void \{\s*disposeMenuGuide\(\);/.test(mainSource),
);

// ---- lazy guided micro-demo is the primary content; detailed disclosures stay closed
const guidedSource = fs.readFileSync(`${cwd}/src/ui/guidedDemo.ts`, 'utf8');
const guidedModel = fs.readFileSync(`${cwd}/src/ui/guidedDemoModel.ts`, 'utf8');
const guidedScenes = fs.readFileSync(`${cwd}/src/ui/guidedDemoScenes.ts`, 'utf8');

check(
  'guide statically imports only its own stylesheet, never the demo eagerly',
  (source.match(/^import [^;]+ from ['"][^'"]+['"];/gm) ?? []).length === 0 &&
    (source.match(/^import '([^']+)';$/m) ?? [])[1] === '../styles/productGuide.css' &&
    !/^\s*import\b[^\n]*guidedDemo/m.test(source),
);
check(
  'micro-demo is lazy-imported exactly once and mounted only on explicit open',
  (source.match(/import\('\.\/guidedDemo'\)/g) ?? []).length === 1 &&
    /demoLoading \?\?= import\('\.\/guidedDemo'\)/.test(source) &&
    /if \(open\) \{\s*if \(!wasOpen\) startDemo\(\);/.test(source) &&
    (source.match(/startDemo\(\);/g) ?? []).length === 1 &&
    !/mountGuidedDemo\(/.test(source.replace(/loaded\.mountGuidedDemo\(demoHost\)/g, '')),
);
check(
  'every detailed section is a native closed-by-default disclosure',
  !/section\([^)]*,\s*true\)/.test(source) &&
    !/details\.open\s*=/.test(source) &&
    (source.match(/= section\('/g) ?? []).length === 7,
);
check(
  'panel leads with the demo and keeps all seven detailed sections below it',
  /body\.append\(lead, demo, detailsTitle\);/.test(source) &&
    /body\.append\(office\.details, mapSearch\.details, replay\.details, logs\.details, ai\.details, figures\.details, recovery\.details\);/.test(source),
);
check(
  'closing disposes the mounted demo and its playback timer',
  /} else \{\s*demoToken \+= 1;\s*disposeDemo\(\);/.test(source) &&
    /function disposeDemo\(\): void \{[\s\S]*?stop\(\);[\s\S]*?demoHost\.replaceChildren\(\);\s*demoStatus\.hidden = true;/.test(source),
);
check(
  'a lazy import resolving after close/reopen is ignored unless it is the current open request',
  /if \(disposed \|\| !open \|\| token !== demoToken\) return;/.test(source) &&
    (source.match(/if \(disposed \|\| !open \|\| token !== demoToken\) return;/g) ?? []).length === 2,
);
check(
  'guide cleanup invalidates the pending lazy import, disposes the demo and removes both roots',
  /disposed = true;\s*open = false;\s*demoToken \+= 1;\s*disposeDemo\(\);\s*controller\.abort\(\);\s*root\.remove\(\);\s*panel\.remove\(\);/.test(
    source,
  ),
);
check(
  'a rejected demo chunk falls back to the detailed guide and can retry on a later open',
  /\.catch\(\(error: unknown\) => \{\s*demoLoading = null;\s*throw error;/.test(source) &&
    /Visual steps could not load — the full guide below still works\./.test(source) &&
    /Visual steps could not start — the full guide below still works\./.test(source),
);
check(
  'Loading status is plain text (no spinner, no auto-run, no storage or network calls)',
  /Loading visual steps…/.test(source) && !/spinner/i.test(source),
);
check(
  'city stays concept-only with no guide route link',
  (guidedModel.match(/href:\s*'([^']+)'/g) ?? []).length === 4 &&
    /city: \{[\s\S]*?link: null,/.test(guidedModel) &&
    !/#\/city/.test(source + guidedSource + guidedModel + guidedScenes),
);
check(
  'detailed guide keeps its real route links alongside the lazy demo',
  ['#/building', '?replay=demo#/space/room', '?replay=demo&at=32#/space/room', '#/logs', '#/ai'].every((href) => source.includes(href)),
);
check('demo host centers the visual steps and collapses while empty', /\.pg-demo-host\s*\{[^}]*justify-content:\s*center;/.test(css) && /\.pg-demo-host:empty\s*\{\s*display:\s*none;/.test(css));
check('demo block separates visual steps from the closed disclosures', /\.pg-demo\s*\{[^}]*border-bottom:\s*1px solid var\(--border\);/.test(css) && /\.pg-details-title\s*\{[^}]*text-transform:\s*uppercase;/.test(css));
check('hidden demo status is explicit', /\.pg-demo-status\[hidden\]\s*\{\s*display:\s*none;/.test(css));
check('narrow phones tighten guide padding around the demo', /@media \(max-width: 520px\)\s*\{[\s\S]*?\.pg-body\s*\{\s*padding:\s*8px 8px 10px;/.test(css));

if (failures > 0) throw new Error(`${failures} product guide check(s) failed`);
console.log('productGuide: ok');
