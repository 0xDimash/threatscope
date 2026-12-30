/**
 * Contract checks for the optional first-run product guide. Plain script, same style as other
 * source/CSS guards. Run from frontend/: `npm test -- productGuide`.
 */
import { COMPACT_QUERY } from './compact';
import { parseReplayLink } from './replayLink';
import { parseRoute } from './shellRoutes';
import { guideEn, guideKk, guideRu, guideText, type GuideMessageKey, type GuideParams } from './guideMessages';
import { GUIDE_CHROME, guideChromeText } from './guideChrome';
import { topicDef } from './guidedDemoModel';

type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
};
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');
const source = read('src/ui/productGuide.ts');
const triggerSource = read('src/ui/guideTrigger.ts');
const chromeSource = read('src/ui/guideChrome.ts');
const css = read('src/styles/productGuide.css');
const triggerCss = read('src/ui/guideTrigger.css');
const allCss = `${triggerCss}\n${css}`;
const allGuideSource = `${source}\n${triggerSource}\n${chromeSource}`;
const messagesSource = read('src/ui/guideMessages.ts');
const menuSource = read('src/ui/menu.ts');
const mainSource = read('src/main.ts');
const guidedSource = read('src/ui/guidedDemo.ts');
const guidedModel = read('src/ui/guidedDemoModel.ts');
const guidedScenes = read('src/ui/guidedDemoScenes.ts');

let failures = 0;
function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `\n     ${detail}` : ''}`);
  }
}

const contractParams: GuideParams = {
  at: '&at=32',
  deepLink: '?replay=demo&at=32#/space/room',
  filename: 'threatscope-log-summary.json',
  api: '/api/state',
};
const compose = (locale: 'en' | 'ru' | 'kk', key: GuideMessageKey): string => {
  const params: GuideParams = { ...contractParams };
  if (key === 'pg.figures.timeline') params.filename = 'threatscope-synthetic-timeline.svg';
  return guideText(key, locale, params);
};
const allText = (locale: 'en' | 'ru' | 'kk'): string =>
  Object.keys(guideEn)
    .map((key) => compose(locale, key as GuideMessageKey))
    .join('\n');
const enText = allText('en');

// ---- public API and real route integration
check(
  'exports lazy mountProductGuide(panelHost, options): panel handle',
  /export function mountProductGuide\(panelHost: HTMLElement, options: ProductGuideOptions\): ProductGuideHandle/.test(source) &&
    /return \{\s*open: openPanel,\s*close: closePanel,\s*dispose,/.test(source),
);
check('exports eager mountGuideTrigger(triggerHost, panelHost, onClose?): cleanup', /export function mountGuideTrigger\(triggerHost: HTMLElement, panelHost: HTMLElement, onClose\?: \(\) => void\): \(\) => void/.test(triggerSource));
check('lazy panel imports its stylesheet', source.includes("import '../styles/productGuide.css';"));
check('eager trigger imports its tiny stylesheet', triggerSource.includes("import './guideTrigger.css';"));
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
check('guided City topic links to the real City route', guidedModel.includes("href: '#/city'"));
check(
  'every guide route matches the existing shell route parser',
  parseRoute('#/city').name === 'city' &&
    parseRoute('#/building').name === 'building' &&
    parseRoute('#/logs').name === 'logs' &&
    parseRoute('#/ai').name === 'ai' &&
    parseRoute('#/space/room').name === 'space' &&
    parseReplayLink('?replay=demo').demo &&
    parseReplayLink('?replay=demo&at=32').demo &&
    parseReplayLink('?replay=demo&at=32').at === 32,
);

// ---- exact code/route snippets stay literal and unmodified in every locale
const exactSnippets: ReadonlyArray<readonly [string, string]> = [
  ['route #/building', '#/building'],
  ['route ?replay=demo#/space/room', '?replay=demo#/space/room'],
  ['route ?replay=demo&at=32#/space/room', '?replay=demo&at=32#/space/room'],
  ['route #/logs', '#/logs'],
  ['route #/ai', '#/ai'],
  ['relative at param', '&at=32'],
  ['log formats snippet', 'normalized JSON · suricata eve.json · zeek notice.log · syslog RFC 5424'],
  ['read-only env snippet', 'THREATSCOPE_ALLOW_CHANGES=false'],
  ['redacted summary filename', 'threatscope-log-summary.json'],
  ['synthetic timeline filename', 'threatscope-synthetic-timeline.svg'],
  ['read-only state endpoint', '/api/state'],
];
for (const [name, snippet] of exactSnippets) {
  check(`source keeps exact snippet: ${name}`, source.includes(snippet));
}
for (const locale of ['en', 'ru', 'kk'] as const) {
  const text = allText(locale);
  check(
    `${locale}: composed guide copy keeps route/env/file tokens exact`,
    ['&at=32', '?replay=demo&at=32#/space/room', 'threatscope-log-summary.json', 'threatscope-synthetic-timeline.svg', '/api/state', '39', 'WebGL', 'MCP', 'HUD', 'PNG', 'Aster Tower', 'Meridian House'].every(
      (token) => text.includes(token),
    ),
  );
}

// ---- workflow copy: office models, explicit demo event, replay, logs, AI/MCP, figures, recovery
const requiredCopy: ReadonlyArray<readonly [string, RegExp]> = [
  ['synthetic office selection', /Synthetic office/],
  ['model-independent office model choice', /Open the office and choose a model: Aster Tower or Meridian House/],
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
  ['recorded Demo replay', /Recorded Demo replay/],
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
  check(`copy covers ${name}`, pattern.test(enText));
}
check(
  'no hardcoded 10-floor guide count in any locale or guide source',
  [allText('en'), allText('ru'), allText('kk'), source, messagesSource].every(
    (text) => !/\b10[\s-]*(?:floors?|этаж\p{L}*|қабат\p{L}*)|ten[\s-]*floor/iu.test(text),
  ),
);

// ---- optional, no auto-popup, no persistence, no network/AI, no fake progress
check('panel starts hidden', /panel\.hidden = true/.test(source));
check('trigger starts collapsed', /setAttribute\('aria-expanded', 'false'\)/.test(triggerSource));
check(
  'eager trigger never loads the panel module on mount',
  (() => {
    const tail = triggerSource.slice(triggerSource.indexOf('const stopLocale = subscribeLocale'));
    const mount = tail.slice(0, tail.indexOf('return () =>'));
    return !/beginLoad\(|requestOpen\(|loadPanelModule\(/.test(mount) && (triggerSource.match(/loadPanelModule\(\)\./g) ?? []).length === 1;
  })(),
);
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
  ['marketing copy', /\bupgrade\b|\bsubscribe\b|newsletter|limited offer/i],
  ['misleading cost caveat', /cost money only when optional backend analysis|only when optional backend analysis is enabled/i],
  ['fake progress UI', /progressbar|role="progress"|Step \d+ of/i],
  ['stale Demo time-window instruction', /Use Demo, a time window/i],
  ['future or unshipped claims', /under development|coming soon/i],
  ['real facility plan claim', /\b(?:is|are|uses|shows) (?:a |the )?real (?:facility|building) (?:plan|layout)/i],
  ['map search claims IP/tag matching', /search[^.]*(?:IP addresses?|tags?)[^.]*match(?:es|ing)|(?:match(?:es|ing))[^.]*(?:IP addresses?|tags?)/i],
];
for (const [name, pattern] of forbidden) {
  check(`source avoids ${name}`, !pattern.test(allGuideSource));
}
check('English copy avoids the misleading cost caveat', !/cost money only when optional backend analysis|only when optional backend analysis is enabled/i.test(enText));
check('City route link lives only in the guide model and its localized label, parsed by the shell', guidedModel.includes("href: '#/city'") && /#\/city/.test(messagesSource) === false && !/#\/city/.test(source + guidedSource + guidedScenes) && parseRoute('#/city').name === 'city');

// ---- keyboard, focus and accessible labels
const accessibility: ReadonlyArray<readonly [string, RegExp, string]> = [
  ['expanded state', /aria-expanded/, triggerSource],
  ['controlled panel id', /aria-controls/, triggerSource],
  ['dialog semantics', /role', 'dialog'|role="dialog"/, source],
  ['non-modal dialog', /aria-modal', 'false'|aria-modal="false"/, source],
  ['labelled dialog', /aria-labelledby/, source],
  ['described dialog', /aria-describedby/, source],
  ['close button label key', /pg\.closeAria/, source],
  ['Escape closes panel', /event\.key !== 'Escape'/, source],
  ['Escape closes loading/error placeholder', /event\.key !== 'Escape'/, triggerSource],
  ['focus moves into panel', /panel\.focus\(\)/, source],
  ['focus returns to trigger without scrolling', /trigger\.focus\(\{ preventScroll: true \}\)/, triggerSource],
  ['cleanup aborts panel listeners', /controller\.abort\(\)/, source],
  ['cleanup aborts trigger listeners', /controller\.abort\(\)/, triggerSource],
  ['cleanup removes trigger root', /root\.remove\(\)/, triggerSource],
  ['cleanup removes panel', /panel\.remove\(\)/, source],
  ['Escape checks trigger and panel containment', /active !== options\.trigger && !panel\.contains\(active\)/, source],
  ['Escape checks trigger and placeholder containment', /active !== trigger && !\(statusEl && statusEl\.contains\(active\)\)/, triggerSource],
];
for (const [name, pattern, text] of accessibility) {
  check(`has ${name}`, pattern.test(text));
}
check(
  'trigger and close localized labels exist in EN/RU/KK, match guide dictionaries and drive live attributes',
  guideText('pg.triggerOpenAria', 'en') === 'Open investigation guide' &&
    guideText('pg.triggerCloseAria', 'en') === 'Close investigation guide' &&
    guideText('pg.closeAria', 'en') === 'Close investigation guide' &&
    guideText('pg.trigger', 'ru') === 'Руководство' &&
    guideText('pg.trigger', 'kk') === 'Нұсқаулық' &&
    (['en', 'ru', 'kk'] as const).every((locale) =>
      (['pg.trigger', 'pg.triggerOpenAria', 'pg.triggerCloseAria', 'pg.title'] as const).every(
        (key) => guideChromeText(key, locale) === guideText(key, locale),
      ),
    ) &&
    triggerSource.includes("guideChromeText(open ? 'pg.triggerCloseAria' : 'pg.triggerOpenAria', locale)") &&
    source.includes("tr('pg.closeAria')"),
);
check(
  'loading/error/retry chrome is localized in all three locales',
  (['en', 'ru', 'kk'] as const).every((locale) =>
    (['pg.guideLoading', 'pg.guideLoadError', 'pg.guideRetry'] as const).every(
      (key) => GUIDE_CHROME[locale][key].length > 0 && GUIDE_CHROME[locale][key] !== GUIDE_CHROME.en[key] || locale === 'en',
    ),
  ) &&
    guideChromeText('pg.guideLoading', 'ru') !== guideChromeText('pg.guideLoading', 'en') &&
    guideChromeText('pg.guideLoadError', 'kk') !== guideChromeText('pg.guideLoadError', 'en') &&
    guideChromeText('pg.guideRetry', 'ru') !== guideChromeText('pg.guideRetry', 'en'),
);

// ---- visual contract: shell tokens, system sans + mono snippets, 44px targets, mobile/desktop
check('uses system sans UI font token', triggerCss.includes('font-family: var(--font-ui)'));
check('is inline, not a fixed floating overlay', !/position:\s*fixed/.test(allCss));
check('header actions wrap beside the existing New space control', /\.pg-head-actions\s*\{[\s\S]*?flex-wrap: wrap;/.test(triggerCss));
check('panel flows inline at full content width', /\.pg-panel\s*\{[\s\S]*?width: 100%;/.test(css));
check('uses mono token for evidence snippets', /\.pg-snippet\s*\{[\s\S]*?font-family: var\(--font-mono\)/.test(css));
check('uses restrained shell color tokens', /var\(--surface-1\)/.test(allCss) && /var\(--text-3\)/.test(allCss) && /var\(--accent\)/.test(allCss));
check('contains no hard-coded CSS colors', !/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(allCss));
check('trigger target is at least 44px', /\.pg-trigger\s*\{[\s\S]*?min-height: 44px;/.test(triggerCss));
check('retry target is at least 44px', /\.pg-retry\s*\{[\s\S]*?min-height: 44px;/.test(triggerCss));
check('close target is 44px square', /\.pg-close\s*\{[\s\S]*?width: 44px;[\s\S]*?height: 44px;/.test(css));
check('link targets are at least 44px', /\.pg-link\s*\{[\s\S]*?min-height: 44px;/.test(css));
check('section summaries are at least 44px', /\.pg-section > summary\s*\{[\s\S]*?min-height: 44px;/.test(css));
check('panel hidden state is explicit', /\.pg-panel\[hidden\]\s*\{\s*display: none;/.test(css));
check('localized prose and links can wrap without overflow', allCss.includes('overflow-wrap: anywhere'));
check('uses the shared compact query', triggerCss.includes(`@media ${COMPACT_QUERY}`) && css.includes(`@media ${COMPACT_QUERY}`));
const compactTriggerCss = triggerCss.slice(triggerCss.indexOf(`@media ${COMPACT_QUERY}`));
const compactPanelCss = css.slice(css.indexOf(`@media ${COMPACT_QUERY}`));
check(
  'compact layout keeps the grid/header actions and panel in flow',
  compactTriggerCss.includes('.pg-head-actions') &&
    compactTriggerCss.includes('align-self: stretch;') &&
    compactPanelCss.includes('.pg-panel') &&
    compactPanelCss.includes('margin-bottom: 20px;'),
);
check('respects reduced motion', allCss.includes('@media (prefers-reduced-motion: reduce)'));
check('hides in figure mode', triggerCss.includes('body.figure-mode .pg') && css.includes('body.figure-mode .pg-panel'));

// ---- workspace mount and route lifecycle
check(
  'mounts eager trigger in the Workspace callout while keeping New space in the header',
  menuSource.includes("import { mountGuideTrigger } from './guideTrigger'") &&
    !menuSource.includes("from './productGuide'") &&
    menuSource.includes("triggerHost.className = 'pg-slot wsh-callout-action'") &&
    menuSource.includes('mountGuide(triggerHost, guidePanelHost, callbacks.onGuideClose)') &&
    menuSource.includes('mountGuideTrigger(triggerHost, panelHost, onClose)'),
);
check(
  'panel is placed inline after the Workspace header in pending and final views',
  menuSource.includes('main.append(head, guidePanelHost, loadingSection, roomsSection, bottomRow, provenanceSection)') &&
    menuSource.includes('main.append(head, guidePanelHost, overview, roomsSection, bottomRow, provenanceSection)'),
);
check(
  're-render tears down the previous guide before clearing the root',
  /export function renderMenu\([\s\S]*?disposeMenuGuide\(\);\s*const previouslyFocused[\s\S]*?root\.innerHTML = ''/.test(menuSource),
);
check(
  'route lifecycle disposes the guide with the page',
  mainSource.includes('import { disposeMenuGuide, renderMenu }') &&
    /function disposePage\(\): void \{[\s\S]*?disposeMenuGuide\(\);/.test(mainSource),
);

// ---- lazy panel + full messages load only on explicit Guide activation; demo stays lazy
check(
  'guide panel statically imports only its stylesheet, locale helpers and isolated messages, never the demo eagerly',
  JSON.stringify([...source.matchAll(/^import [^;]+ from ['"]([^'"]+)['"];/gm)].map((m) => m[1])) ===
    JSON.stringify(['../i18n', './guideMessages']) &&
    (source.match(/^import '([^']+)';$/m) ?? [])[1] === '../styles/productGuide.css' &&
    !/^\s*import\b[^\n]*guidedDemo/m.test(source),
);
check(
  'eager trigger statically imports only its tiny stylesheet, locale helpers and chrome copy',
  JSON.stringify([...triggerSource.matchAll(/^import [^;]+ from ['"]([^'"]+)['"];/gm)].map((m) => m[1])) ===
    JSON.stringify(['../i18n', './guideChrome']) &&
    (triggerSource.match(/^import '([^']+)';$/m) ?? [])[1] === './guideTrigger.css' &&
    !/^\s*import\s+[^('"]*from\s+['"]\.\/(?:productGuide|guideMessages)/m.test(triggerSource) &&
    !/^\s*import\s+(?:\{|'|")[^\n]*/m.test(chromeSource.slice(chromeSource.indexOf("import { getLocale") + 1)) &&
    chromeSource.includes("from '../i18n'") &&
    !/import\s*\(/.test(chromeSource),
);
check(
  'full panel module and messages are lazy-imported exactly once on explicit activation and retryable after failure',
  (triggerSource.match(/import\('\.\/productGuide'\)/g) ?? []).length === 1 &&
    /panelPromise \?\?= import\('\.\/productGuide'\)/.test(triggerSource) &&
    /\.catch\(\(error: unknown\) => \{\s*panelPromise = null;\s*throw error;/.test(triggerSource) &&
    /trigger\.addEventListener\(\s*'click',\s*\(\) => \{\s*if \(open\) requestClose\(true\);\s*else requestOpen\(\);/.test(triggerSource) &&
    /function requestOpen\(\): void \{[\s\S]*?if \(panel\) \{[\s\S]*?beginLoad\(\);/.test(triggerSource) &&
    (triggerSource.match(/if \(disposed \|\| !open \|\| token !== requestToken/g) ?? []).length >= 2,
);
check(
  'slow or failed panel chunk shows localized loading/error/retry and cancels on close/reopen',
  /function beginLoad\(\): void \{[\s\S]*?showStatus\('loading', true\);/.test(triggerSource) &&
    /statusRetry\.addEventListener\('click', \(\) => \{[\s\S]*?beginLoad\(\);/.test(triggerSource) &&
    /showStatus\('error', true\)/.test(triggerSource) &&
    /statusText\.textContent = guideChromeText\(statusMode === 'loading' \? 'pg\.guideLoading' : 'pg\.guideLoadError', locale\)/.test(triggerSource) &&
    /statusRetry\.textContent = guideChromeText\('pg\.guideRetry', locale\)/.test(triggerSource) &&
    /function requestClose\(focusTrigger: boolean\): void \{[\s\S]*?open = false;\s*requestToken \+= 1;/.test(triggerSource) &&
    /disposed \|\| !open \|\| token !== requestToken/.test(triggerSource) &&
    guideChromeText('pg.guideLoading', 'en') === 'Loading guide…' &&
    guideChromeText('pg.guideLoadError', 'en').length > 0 &&
    guideChromeText('pg.guideRetry', 'en') === 'Try again' &&
    !/spinner/i.test(triggerSource),
);
check(
  'trigger cleanup cancels stale late mounts, disposes the panel, unsubscribes locale and removes its root',
  /return \(\) => \{\s*if \(disposed\) return;\s*disposed = true;\s*open = false;\s*requestToken \+= 1;\s*stopLocale\(\);\s*controller\.abort\(\);\s*panel\?\.dispose\(\);\s*panel = null;\s*removeStatus\(\);\s*root\.remove\(\);/.test(triggerSource),
);
check(
  'micro-demo is lazy-imported exactly once and mounted only on explicit open',
  (source.match(/import\('\.\/guidedDemo'\)/g) ?? []).length === 1 &&
    /demoLoading \?\?= import\('\.\/guidedDemo'\)/.test(source) &&
    /function openPanel\(focusPanel = true\): void \{[\s\S]*?if \(!wasOpen\) \{\s*applyLocale\(getLocale\(\)\);\s*startDemo\(\);/.test(source) &&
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
  /function closePanel\(\): void \{[\s\S]*?open = false;\s*panel\.hidden = true;\s*demoToken \+= 1;\s*disposeDemo\(\);/.test(source) &&
    /function disposeDemo\(\): void \{[\s\S]*?stop\(\);[\s\S]*?demoHost\.replaceChildren\(\);\s*setDemoStatus\(null\);/.test(source),
);
check(
  'a lazy import resolving after close/reopen is ignored unless it is the current open request',
  /if \(disposed \|\| !open \|\| token !== demoToken\) return;/.test(source) &&
    (source.match(/if \(disposed \|\| !open \|\| token !== demoToken\) return;/g) ?? []).length === 2,
);
check(
  'guide cleanup invalidates the pending lazy import, disposes the demo, unsubscribes locale and removes the panel',
  /function dispose\(\): void \{[\s\S]*?disposed = true;\s*open = false;\s*demoToken \+= 1;\s*disposeDemo\(\);\s*stopLocale\(\);\s*controller\.abort\(\);\s*panel\.remove\(\);/.test(
    source,
  ),
);
check(
  'a rejected demo chunk falls back to the detailed guide and can retry on a later open',
  /\.catch\(\(error: unknown\) => \{\s*demoLoading = null;\s*throw error;/.test(source) &&
    source.includes("setDemoStatus('pg.demoLoadError')") &&
    source.includes("setDemoStatus('pg.demoStartError')") &&
    guideText('pg.demoLoadError', 'en') === 'Visual steps could not load — the full guide below still works.' &&
    guideText('pg.demoStartError', 'en') === 'Visual steps could not start — the full guide below still works.',
);
check(
  'Loading status is localized plain text (no spinner, no auto-run, no storage or network calls)',
  source.includes("setDemoStatus('pg.demoLoading')") &&
    guideText('pg.demoLoading', 'en') === 'Loading visual steps…' &&
    !/spinner/i.test(source),
);
check(
  'a locale change updates panel text in place without disposing or restarting the active demo',
  /function applyLocale\(next: Locale\): void \{[\s\S]*?node\.textContent = guideText\(binding\.key, locale, binding\.params\)[\s\S]*?syncControlLabels\(\);[\s\S]*?demoStatusKey/.test(source) &&
    /const stopLocale = subscribeLocale\(\(next\) => \{[\s\S]*?if \(disposed\) return;\s*applyLocale\(next\);/.test(source),
);
const localeHandler = source.match(/const stopLocale = subscribeLocale\(\(next\) => \{([\s\S]*?)\n  \}\);/)?.[1] ?? '';
const applyLocaleBody = source.match(/function applyLocale\(next: Locale\): void \{([\s\S]*?)\n  \}/)?.[1] ?? '';
check(
  'locale subscription only calls applyLocale; applyLocale never remounts/disposes the demo',
  localeHandler.includes('applyLocale(next);') &&
    !/startDemo|disposeDemo|openPanel|closePanel|demoToken/.test(localeHandler) &&
    applyLocaleBody.includes('syncControlLabels();') &&
    !/replaceChildren|replaceWith|innerHTML|startDemo|disposeDemo|openPanel|closePanel/.test(applyLocaleBody),
);
check(
  'opening the guide re-reads getLocale so shell locale/persist applies before mount',
  /if \(!wasOpen\) \{\s*applyLocale\(getLocale\(\)\);\s*startDemo\(\);/.test(source) &&
    /let locale: Locale = getLocale\(\);/.test(source),
);
check(
  'eager trigger repaints labels and status in place on locale changes without loading the panel',
  /const stopLocale = subscribeLocale\(\(next\) => \{[\s\S]*?locale = next;\s*syncTrigger\(\);\s*syncStatus\(\);/.test(triggerSource) &&
    !/loadPanelModule|beginLoad|requestOpen/.test(triggerSource.match(/const stopLocale = subscribeLocale\(\(next\) => \{[\s\S]*?\n  \}\);/)?.[0] ?? ''),
);
check(
  'city is an illustrative three-step tour linked to the real #/city route',
  (guidedModel.match(/href:\s*'([^']+)'/g) ?? []).length === 5 &&
    /city: \{[\s\S]*?badgeKey: 'gd\.badge\.illustrative'/.test(guidedModel) &&
    /city: \{[\s\S]*?href: '#\/city'/.test(guidedModel) &&
    /not live traffic/.test(guideEn['gd.topic.city.note']) &&
    topicDef('city', 'en').steps.length === 3 &&
    !/#\/city/.test(guidedScenes),
);
check(
  'detailed guide keeps its real route links alongside the lazy demo',
  ['#/building', '?replay=demo#/space/room', '?replay=demo&at=32#/space/room', '#/logs', '#/ai'].every((href) => source.includes(href)),
);
check('demo host centers the visual steps and collapses while empty', /\.pg-demo-host\s*\{[^}]*justify-content:\s*center;/.test(css) && /\.pg-demo-host:empty\s*\{\s*display:\s*none;/.test(css));
check('demo block separates visual steps from the closed disclosures', /\.pg-demo\s*\{[^}]*border-bottom:\s*1px solid var\(--border\);/.test(css) && /\.pg-details-title\s*\{[^}]*text-transform:\s*uppercase;/.test(css));
check('hidden demo status is explicit', /\.pg-demo-status\[hidden\]\s*\{\s*display:\s*none;/.test(css));
check('narrow phones tighten guide padding around the demo', /@media \(max-width: 520px\)\s*\{[\s\S]*?\.pg-body\s*\{\s*padding:\s*8px 8px 10px;/.test(css));

// Guard dictionaries are present in all three locales for the audit above.
check('all three guide dictionaries and eager chrome are exported for parity review', !!guideEn && !!guideRu && !!guideKk && !!GUIDE_CHROME && !!guidedScenes && !!guidedSource);

if (failures > 0) throw new Error(`${failures} product guide check(s) failed`);
console.log('productGuide: ok');
