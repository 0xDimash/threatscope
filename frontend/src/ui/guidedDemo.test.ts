/**
 * Contract, logic, scene and guard checks for the optional guided micro-demo module.
 * Pure script in the repo's test style. Run from frontend/: `npm test -- guidedDemo`.
 * Browser behaviour (keyboard, touch, reduced motion, cleanup, screenshots) is verified against
 * the standalone local Chromium harness; this file covers everything testable in Node.
 */
import {
  GUIDED_DEMO_STEP_MS,
  GUIDED_DEMO_TOPICS,
  advance,
  canRestart,
  createState,
  isGuidedDemoTopic,
  isLastStep,
  nextStep,
  parseTopic,
  pause,
  prevStep,
  restart,
  selectTopic,
  setStep,
  stepAt,
  stepCount,
  togglePlay,
  topicDef,
  type GuidedDemoTopic,
} from './guidedDemoModel';
import { guidedDemoScene } from './guidedDemoScenes';
import { guideText } from './guideMessages';
import { parseReplayLink } from './replayLink';
import { parseRoute } from './shellRoutes';

const LOCALES = ['en', 'ru', 'kk'] as const;

type Fs = { readFileSync(path: string, encoding: 'utf8'): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');
const componentSource = read('src/ui/guidedDemo.ts');
const modelSource = read('src/ui/guidedDemoModel.ts');
const scenesSource = read('src/ui/guidedDemoScenes.ts');
const messagesSource = read('src/ui/guideMessages.ts');
const css = read('src/ui/guidedDemo.css');
const allSources = componentSource + modelSource + scenesSource + messagesSource;

let failures = 0;
function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `\n     ${detail}` : ''}`);
  }
}
function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(label, a === e, `expected ${e}, got ${a}`);
}

// ---------- public API and topics ----------
check(
  'exports mountGuidedDemo(host, options?): cleanup',
  /export function mountGuidedDemo\(\s*host: HTMLElement,\s*options: GuidedDemoOptions = \{\},?\s*\): \(\) => void/.test(
    componentSource,
  ),
);
check(
  'options type offers initialTopic for the five topics',
  /export interface GuidedDemoOptions\s*\{[^}]*initialTopic\?: GuidedDemoTopic;/.test(componentSource),
);
check(
  're-exports GuidedDemoTopic for the integrator',
  /export type \{ GuidedDemoTopic \} from '\.\/guidedDemoModel'/.test(componentSource),
);
check('imports its scoped stylesheet from ui/', componentSource.includes("import './guidedDemo.css';"));
eq(GUIDED_DEMO_TOPICS, ['workspace', 'building', 'city', 'logs', 'replay'], 'topic order and names');
check('step interval is positive and finite', GUIDED_DEMO_STEP_MS > 0 && Number.isFinite(GUIDED_DEMO_STEP_MS));

for (const locale of LOCALES) {
  const seenCaptions = new Set<string>();
  for (const topic of GUIDED_DEMO_TOPICS) {
    const def = topicDef(topic, locale);
    check(`${locale}/${topic}: 2–3 steps`, def.steps.length >= 2 && def.steps.length <= 3, `${def.steps.length} steps`);
    check(
      `${locale}/${topic}: label, badge and note present`,
      def.label.length > 0 && def.badge.length > 0 && def.note.length > 0,
    );
    check(`${locale}/${topic}: note is short`, def.note.length <= 135, `${def.note.length} chars`);
    for (const [index, step] of def.steps.entries()) {
      check(
        `${locale}/${topic} step ${index + 1}: concise caption`,
        step.caption.length > 0 && step.caption.length <= 95,
        `${step.caption.length} chars`,
      );
      check(`${locale}/${topic} step ${index + 1}: caption is unique`, !seenCaptions.has(step.caption));
      seenCaptions.add(step.caption);
      check(`${locale}/${topic} step ${index + 1}: visual description present`, step.visual.length > 0);
    }
  }
}

// ---------- route links: only existing routes, including the real City route ----------
eq(topicDef('workspace', 'en').link, { href: '#/', label: 'Open workspace' }, 'workspace link (EN)');
eq(topicDef('city', 'en').link, { href: '#/city', label: 'Open fictional city' }, 'city link (EN)');
eq(topicDef('building', 'en').link, { href: '#/building', label: 'Open synthetic office' }, 'building link (EN)');
eq(topicDef('logs', 'en').link, { href: '#/logs', label: 'Open local log preview' }, 'logs link (EN)');
eq(
  topicDef('replay', 'en').link,
  { href: '?replay=demo&at=32#/space/room', label: 'Open paused at 32 s' },
  'replay link (EN)',
);
for (const locale of LOCALES) {
  eq(topicDef('city', locale).link?.href, '#/city', `${locale}: city links to the real #/city route`);
  for (const [topic, href] of [
    ['workspace', '#/'],
    ['city', '#/city'],
    ['building', '#/building'],
    ['logs', '#/logs'],
    ['replay', '?replay=demo&at=32#/space/room'],
  ] as const) {
    const link = topicDef(topic, locale).link;
    check(`${locale}/${topic}: link href is exact and label is non-empty`, link?.href === href && !!link.label);
  }
}
check('workspace link parses', parseRoute('#/').name === 'workspace');
check('city link parses', parseRoute('#/city').name === 'city');
check('building link parses', parseRoute('#/building').name === 'building');
check('logs link parses', parseRoute('#/logs').name === 'logs');
check(
  'replay link is the paused 32 s demo deep link',
  parseReplayLink('?replay=demo&at=32').demo && parseReplayLink('?replay=demo&at=32').at === 32,
);
const hrefs = [...modelSource.matchAll(/href:\s*'([^']+)'/g)].map((m) => m[1]);
eq(hrefs, ['#/', '#/building', '#/city', '#/logs', '?replay=demo&at=32#/space/room'], 'module links are exactly the five existing routes');
for (const locale of LOCALES) {
  const city = topicDef('city', locale);
  check(
    `${locale}: city is an illustrative three-step tour of the fictional campus with a real link`,
    /illustrative|иллюстрац/i.test(city.badge) &&
      /fictional|вымышлен|ойдан шығарылған/i.test(city.note) &&
      /not live traffic|не живой трафик|тікелей трафик емес/i.test(city.note) &&
      city.steps.length === 3 &&
      /SIM-022/.test(city.steps[1].caption) &&
      /L39/.test(city.steps[2].caption) &&
      city.link?.href === '#/city',
  );
}

// ---------- topic parsing degrades gracefully ----------
for (const [label, value] of [
  ['undefined', undefined],
  ['null', null],
  ['empty', ''],
  ['unknown topic', 'ai'],
  ['wrong case', 'Workspace'],
  ['number', 7],
  ['object', { topic: 'logs' }],
] as const) {
  eq(parseTopic(value), 'workspace', `parseTopic(${label}) falls back to workspace`);
}
check('isGuidedDemoTopic accepts each valid topic', GUIDED_DEMO_TOPICS.every((t) => isGuidedDemoTopic(t)));
check('isGuidedDemoTopic rejects non-strings', !isGuidedDemoTopic(1) && !isGuidedDemoTopic(null) && !isGuidedDemoTopic('ai'));

// ---------- initial state and no autoplay ----------
eq(createState(), { topic: 'workspace', step: 0, playing: false }, 'default state starts paused at step 1');
eq(createState('logs'), { topic: 'logs', step: 0, playing: false }, 'initial topic honored');
eq(createState('nope' as GuidedDemoTopic), { topic: 'workspace', step: 0, playing: false }, 'unknown initial topic falls back');
eq(createState('city', 'yes' as unknown as boolean), { topic: 'city', step: 0, playing: false }, 'playing only true when explicitly true');
eq([stepCount('workspace'), stepCount('building'), stepCount('city'), stepCount('logs'), stepCount('replay')], [3, 3, 3, 3, 3], 'step counts');
eq(stepAt('workspace', -4).caption, topicDef('workspace').steps[0].caption, 'stepAt clamps low');
eq(stepAt('workspace', 99).caption, topicDef('workspace').steps[2].caption, 'stepAt clamps high');
eq(stepAt('workspace', Number.NaN).caption, topicDef('workspace').steps[0].caption, 'stepAt handles NaN');
eq(stepAt('workspace', 0, 'ru').caption, topicDef('workspace', 'ru').steps[0].caption, 'stepAt accepts locale');

// ---------- topic switching resets and pauses ----------
const state = { topic: 'workspace' as const, step: 2, playing: true };
eq(state, { topic: 'workspace', step: 2, playing: true }, 'state at last step playing');
const switched = selectTopic(state, 'building');
eq(switched, { topic: 'building', step: 0, playing: false }, 'selectTopic resets to step 1 paused');
const settled = createState('city');
check('selecting the current settled topic is a no-op object', selectTopic(settled, 'city') === settled);
check('selecting the current topic from another step resets', selectTopic(setStep(settled, 1), 'city').step === 0);
eq(selectTopic(settled, 'nope' as GuidedDemoTopic), { topic: 'workspace', step: 0, playing: false }, 'selectTopic rejects unknown topics');

// ---------- manual stepping clamps and pauses ----------
const atSecond = { topic: 'logs' as const, step: 1, playing: true };
eq(prevStep(atSecond), { topic: 'logs', step: 0, playing: false }, 'prevStep pauses and steps back');
eq(nextStep(atSecond), { topic: 'logs', step: 2, playing: false }, 'nextStep pauses and steps forward');
eq(nextStep(nextStep(createState('logs'))), { topic: 'logs', step: 2, playing: false }, 'nextStep stops at last');
eq(nextStep({ topic: 'logs', step: 2, playing: false }), { topic: 'logs', step: 2, playing: false }, 'nextStep at last is stable');
eq(prevStep(createState('logs')), { topic: 'logs', step: 0, playing: false }, 'prevStep stops at first');
eq(setStep(createState('logs'), -3).step, 0, 'setStep clamps low');
eq(setStep(createState('logs'), 50).step, 2, 'setStep clamps high');
eq(setStep(createState('logs'), 1.9).step, 1, 'setStep truncates fractions');
eq(setStep(createState('logs'), Number.NaN).step, 0, 'setStep handles NaN');
eq(setStep(createState('logs'), Number.POSITIVE_INFINITY).step, 2, 'setStep handles Infinity');
const atTwo = setStep(createState('workspace'), 2);
check('setStep on the current paused step is a no-op object', setStep(atTwo, 2) === atTwo);

// ---------- play / pause / restart / advance ----------
const started = togglePlay(createState('workspace'));
eq(started, { topic: 'workspace', step: 0, playing: true }, 'togglePlay starts from step 1');
check('togglePlay while playing pauses at the same step', JSON.stringify(togglePlay(started)) === JSON.stringify({ topic: 'workspace', step: 0, playing: false }));
const atLast = { topic: 'workspace' as const, step: 2, playing: false };
eq(togglePlay(atLast), { topic: 'workspace', step: 0, playing: true }, 'Play from the last step replays from step 1');
eq(togglePlay({ ...atLast, playing: true }), { topic: 'workspace', step: 2, playing: false }, 'Pause on the last step stays put');
eq(pause(started), { topic: 'workspace', step: 0, playing: false }, 'pause stops playback');
const alreadyPaused = createState('logs');
check('pause when already paused is a no-op object', pause(alreadyPaused) === alreadyPaused);
eq(restart({ topic: 'logs', step: 2, playing: true }), { topic: 'logs', step: 0, playing: false }, 'restart resets and pauses');
const initial = createState('logs');
check('restart at step 1 paused is a no-op object', restart(initial) === initial);
check('canRestart false only at step 1 paused', !canRestart(initial) && canRestart(setStep(initial, 1)) && canRestart(togglePlay(initial)));

check('advance ignores paused state', advance(initial) === initial);
const tick1 = advance(started);
eq(tick1, { topic: 'workspace', step: 1, playing: true }, 'first tick advances and keeps playing');
const tick2 = advance(tick1);
eq(tick2, { topic: 'workspace', step: 2, playing: false }, 'second tick reaches the last step and stops');
check('advance on a finished state is a no-op object', advance(tick2) === tick2);
eq(advance({ ...tick2, playing: true }), { topic: 'workspace', step: 2, playing: false }, 'inconsistent playing-at-last stops without looping');
check('isLastStep matches the last index only', !isLastStep(tick1) && isLastStep(tick2));

for (const topic of GUIDED_DEMO_TOPICS) {
  let run = togglePlay(createState(topic));
  let ticks = 0;
  while (run.playing && ticks < 10) {
    run = advance(run);
    ticks += 1;
  }
  check(
    `${topic}: Play runs to the last step and stops without looping`,
    run.step === stepCount(topic) - 1 && !run.playing && ticks === stepCount(topic) - 1,
    `${ticks} ticks, step ${run.step}, playing ${run.playing}`,
  );
}

// ---------- scenes: self-contained original SVG per topic/step in EN/RU/KK ----------
for (const locale of LOCALES) {
  for (const topic of GUIDED_DEMO_TOPICS) {
    const frames = [0, 1, 2].map((step) => guidedDemoScene(topic, step, locale));
    check(`${locale}/${topic}: each step has a distinct frame`, new Set(frames).size === 3);
    for (const [step, svg] of frames.entries()) {
      const label = `${locale}/${topic} step ${step + 1}`;
      check(`${label}: is an inline SVG with a viewBox`, svg.startsWith('<svg ') && svg.includes('viewBox="0 0 320 184"') && svg.endsWith('</svg>'));
      check(`${label}: hidden from AT (frame carries the label)`, svg.includes('aria-hidden="true"') && svg.includes('focusable="false"'));
      check(
        `${label}: no links, media, scripts or external references`,
        !/<a[\s>]/i.test(svg) &&
          !/<image|<script|<foreignObject|<iframe|<audio|<video|<use/i.test(svg) &&
          !/(?:href|src)\s*=/i.test(svg) &&
          !/url\(|@import/i.test(svg) &&
          !/\son[a-z]+\s*=/i.test(svg),
      );
      check(`${label}: no user-like data (IPs, emails, tokens)`, !/\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(svg) && !/@/.test(svg) && !/password|secret|token/i.test(svg));
    }
    check(`${locale}/${topic}: out-of-range steps clamp`, guidedDemoScene(topic, -1, locale) === frames[0] && guidedDemoScene(topic, 99, locale) === frames[2]);
  }
}
check('unknown topic clamps to workspace scene', guidedDemoScene('nope' as GuidedDemoTopic, 0) === guidedDemoScene('workspace', 0));

for (const locale of LOCALES) {
  check(
    `${locale}: replay frames show locale fixture badge and exact scrubbed 32 s state`,
    [0, 1, 2].every((s) => guidedDemoScene('replay', s, locale).includes(guideText('gd.svg.simulatedDemo', locale))) &&
      guidedDemoScene('replay', 0, locale).includes('00:00 / 00:59') &&
      guidedDemoScene('replay', 1, locale).includes('00:12 / 00:59') &&
      guidedDemoScene('replay', 2, locale).includes('00:32 / 00:59') &&
      guidedDemoScene('replay', 2, locale).includes(guideText('gd.svg.seconds32', locale)),
  );
  check(
    `${locale}: city frames show the fictional campus, eight buildings and no route URL`,
    [0, 1, 2].every((s) => guidedDemoScene('city', s, locale).includes(guideText('gd.svg.campus', locale))) &&
      [0, 1, 2].every((s) => (guidedDemoScene('city', s, locale).match(/y="\d+" width="\d+" height="\d+" rx="3"/g) ?? []).length >= 8) &&
      guidedDemoScene('city', 2, locale).includes(`${guideText('gd.svg.siteA', locale)} → ${guideText('gd.svg.siteB', locale)}`) &&
      guidedDemoScene('city', 2, locale).includes('L39') &&
      !/#\/city/.test(guidedDemoScene('city', 2, locale)) &&
      !/CONCEPT|NOT IN THIS BUILD/i.test(guidedDemoScene('city', 2, locale)),
  );
  check(
    `${locale}: building frame names the tower fictional`,
    [0, 1, 2].every((s) => guidedDemoScene('building', s, locale).includes(guideText('gd.svg.fictionalTower', locale))),
  );
  check(
    `${locale}: workspace frames cover open a room and add a room`,
    guidedDemoScene('workspace', 1, locale).includes(guideText('gd.svg.roomOpen', locale)) &&
      guidedDemoScene('workspace', 2, locale).includes(guideText('gd.svg.newRoom', locale)) &&
      guidedDemoScene('workspace', 0, locale).includes(guideText('gd.svg.selectRoom', locale)),
  );
  const logsFrames = [0, 1, 2].map((s) => guidedDemoScene('logs', s, locale));
  check(
    `${locale}: logs frames keep raw record fields and local-only boundary`,
    logsFrames[0].includes(guideText('gd.svg.loadSample', locale)) &&
      ['port_scan', 'phishing', 'anomaly', 'medium', 'high', 'low'].every((token) => logsFrames[1].includes(token) && logsFrames[2].includes(token)) &&
      logsFrames[2].includes(guideText('gd.svg.nothingUploaded', locale)),
  );
}

// ---------- source guards: local only, no persistence, opt-in playback ----------
const forbiddenSource: ReadonlyArray<readonly [string, RegExp]> = [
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
  ['setTimeout', /\bsetTimeout\s*\(/],
  ['audio or video', /new\s+Audio|\.play\s*\(|<audio|<video/i],
  ['telemetry APIs', /analytics|\bgtag\b|trackEvent|reportEvent/i],
  ['marketing copy', /\bupgrade\b|\bsubscribe\b|newsletter|limited offer/i],
  ['unshipped promises', /under development|coming soon/i],
];
for (const [name, pattern] of forbiddenSource) {
  check(`source avoids ${name}`, !pattern.test(allSources));
}
const enReplayNote = guideText('gd.topic.replay.note', 'en');
const liveMentions = [...allSources.matchAll(/.{0,12}live traffic/gi)].map((m) => m[0]);
check('replay note keeps the honest "not live traffic" caveat', /not live traffic/.test(enReplayNote));
check('live traffic is only mentioned as a negation', liveMentions.length > 0 && liveMentions.every((m) => /not live traffic/i.test(m)));
check('playback uses one interval constant and clears it', /GUIDED_DEMO_STEP_MS/.test(componentSource) && /clearInterval\(timer\)/.test(componentSource));
check(
  'playback is only started by an explicit Play click',
  componentSource.match(/togglePlay\(/g)?.length === 1 &&
    componentSource.includes("playBtn.addEventListener('click', () => update(togglePlay(state))") &&
    !/setInterval/.test(modelSource) &&
    !/setInterval/.test(scenesSource),
);
check('timers and renders stop when disposed', /let disposed = false;/.test(componentSource) && /if \(disposed\) return;/.test(componentSource));
check(
  'cleanup clears timer, unsubscribes locale, aborts listeners and removes its own root',
  /clearTimer\(\);\s*stopLocale\(\);\s*controller\.abort\(\);\s*root\.remove\(\);/.test(componentSource),
);
check(
  'module imports only its stylesheet, i18n helpers, guide messages, model and scenes',
  JSON.stringify([...componentSource.matchAll(/^import [^;]+ from '(\.[^']+)';/gm)].map((m) => m[1])) ===
    JSON.stringify(['../i18n', './guideMessages', './guidedDemoModel', './guidedDemoScenes']) &&
    (componentSource.match(/^import '\.\/[^']+';$/m) ?? [])[0] === "import './guidedDemo.css';" &&
    !/^\s*import .*['"](?:\.\/productGuide|\.\/shellRoutes|\.\.\/main|\.\/menu|\.\/buildingPage)/m.test(componentSource),
);
check('only the SVG stage uses innerHTML, with generated constant markup', componentSource.match(/\.innerHTML\s*=/g)?.length === 1 && componentSource.includes('stage.innerHTML = guidedDemoScene('));
check('captions use text nodes, not HTML', componentSource.includes('document.createTextNode(step.caption)') && /node\('a', 'gd-link', def\.link\.label\)/.test(componentSource));

// ---------- localized update while open: no state/timer reset on locale change ----------
check(
  'component initializes locale from getLocale and subscribes to changes',
  /let locale: Locale = getLocale\(\);/.test(componentSource) &&
    /const stopLocale = subscribeLocale\(\(next\) => \{[\s\S]*?locale = next;\s*render\(\);/.test(componentSource),
);
const localeHandler = componentSource.match(/const stopLocale = subscribeLocale\(\(next\) => \{([\s\S]*?)\n  \}\);/)?.[1] ?? '';
check(
  'locale change only re-renders in place (never clears timer, disposes or resets state)',
  localeHandler.includes('locale = next;') &&
    localeHandler.includes('render();') &&
    !/\bclearTimer\b|\bdisposeDemo\b|\bstate\s*=|\broot\.remove\b|\bstop\(/.test(localeHandler),
);
check(
  'render resolves localized topic/step/scene and keys caches by locale',
  componentSource.includes('const def = topicDef(state.topic, locale);') &&
    componentSource.includes('const step = stepAt(state.topic, safeStep, locale);') &&
    componentSource.includes('const nextSceneKey = `${locale}:${state.topic}:${safeStep}`;') &&
    componentSource.includes('guidedDemoScene(state.topic, safeStep, locale)') &&
    /if \(timer !== null\) return;/.test(componentSource),
);

// ---------- accessibility + keyboard wiring ----------
const accessibility: ReadonlyArray<readonly [string, RegExp]> = [
  ['tablist', /role', 'tablist'/],
  ['tabs', /role', 'tab'/],
  ['tabpanel', /role', 'tabpanel'/],
  ['selected tab state', /aria-selected/],
  ['tab controls panel', /aria-controls/],
  ['panel labelled by active tab', /aria-labelledby/],
  ['roving tabindex', /tab\.tabIndex = selected \? 0 : -1/],
  ['illustrative frame labelled as image', /role', 'img'/],
  ['live caption', /aria-live', 'polite'/],
  ['atomic live caption', /aria-atomic', 'true'/],
  ['localized screen-reader step prefix', /gd\.stepPrefix/],
  ['aria-disabled bounds instead of dropping focus', /setAttribute\('aria-disabled', 'true'\)/],
  ['ArrowRight tab navigation', /case 'ArrowRight':/],
  ['ArrowLeft tab navigation', /case 'ArrowLeft':/],
  ['Home tab navigation', /case 'Home':/],
  ['End tab navigation', /case 'End':/],
  ['tab focus follows selection', /focusTab\(nextTopic\)/],
  ['pause when tab hidden', /document\.hidden/],
  ['localized root and tablist labels', /tr\('gd\.rootAria'\)/],
  ['localized tablist label key', /tr\('gd\.tabsAria'\)/],
  ['localized step count', /tr\('gd\.stepCount'/],
  ['localized control labels and aria', /tr\('gd\.previousAria'\)/],
  ['localized play/pause aria', /tr\('gd\.pauseAria'\)/],
];
for (const [name, pattern] of accessibility) {
  check(`component has ${name}`, pattern.test(componentSource));
}
check('visual alt text is updated per step', /stage\.setAttribute\(\s*'aria-label',\s*tr\('gd\.stageAria'/.test(componentSource));
check('link element is omitted entirely when a topic has no link', /linkRow\.replaceChildren\(\);\s*if \(!def\.link\) return;/.test(componentSource));

// ---------- scoped CSS: every rule under .gd, tokens with fallbacks, static reduced motion ----------
function selectorsOf(source: string): string[] {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: string[] = [];
  const stack: Array<'keyframes' | 'rule' | 'at'> = [];
  let prelude = '';
  for (const ch of clean) {
    if (ch === '{') {
      const head = prelude.trim();
      prelude = '';
      if (head.startsWith('@keyframes')) stack.push('keyframes');
      else if (head.startsWith('@')) stack.push('at');
      else if (stack[stack.length - 1] === 'keyframes') stack.push('rule');
      else {
        out.push(...head.split(',').map((s) => s.trim()).filter(Boolean));
        stack.push('rule');
      }
    } else if (ch === '}') {
      stack.pop();
      prelude = '';
    } else if (ch === ';' && stack.length === 0) {
      prelude = '';
    } else {
      prelude += ch;
    }
  }
  return out;
}
const selectors = selectorsOf(css);
check('CSS has rules to check', selectors.length > 20, `${selectors.length} selectors`);
const unscoped = selectors.filter((selector) => !/^\.gd(?:$|[\s,.:[>+~*-])/.test(selector));
check('every CSS selector is scoped under .gd', unscoped.length === 0, unscoped.slice(0, 8).join(' | '));
check('every keyframe name is gd- prefixed', [...css.matchAll(/@keyframes\s+([\w-]+)/g)].every((m) => m[1].startsWith('gd-')));
check('no @import or external url() in CSS', !/@import|url\(/i.test(css));
check('no fixed positioning', !/position:\s*fixed/i.test(css));
check('no infinite or looping animations', !/\binfinite\b/i.test(css));
check('animations only run when reduced motion is not requested', /@media \(prefers-reduced-motion: no-preference\)\s*\{[\s\S]*?\.gd-anim-pointer\s*\{[\s\S]*?animation: gd-pointer-in/.test(css));
check(
  'reduced motion removes animations and transitions (static final frames)',
  /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\.gd \*,[\s\S]*?animation: none !important;[\s\S]*?transition: none !important;/.test(css),
);
check('colour literals appear only as var() fallbacks on --gd-* tokens', css.split('\n').every((line) => !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(line) || /--gd-[a-z0-9-]+:/.test(line)));
check('uses shell tokens with standalone fallbacks', ['--bg-deep,', '--surface-1,', '--border-strong,', '--text,', '--text-3,', '--action,', '--focus,', '--accent,', '--accent-wash,', '--font-ui,', '--font-mono,'].every((token) => css.includes(`var(${token}`)));
check('module caps its width so the preview stays compact in wide panels', /\.gd\s*\{[^}]*max-width:\s*640px;/.test(css));
check('focus ring uses the focus token', /\.gd :focus-visible\s*\{[^}]*outline:\s*2px solid var\(--gd-focus\)/.test(css));
check('active tab is a flat underline like the shell nav', /\.gd-tab\[aria-selected='true'\]\s*\{[^}]*box-shadow:\s*inset 0 -2px 0 var\(--gd-accent\)/.test(css));
check('play state uses the neutral action tokens', /\.gd-play\[data-playing='true'\]\s*\{[^}]*background:\s*var\(--gd-action\);[^}]*color:\s*var\(--gd-action-ink\)/.test(css));
check('tabs, buttons and links meet the 44px target', /\.gd-tab\s*\{[^}]*min-height:\s*44px/.test(css) && /\.gd-btn\s*\{[^}]*min-height:\s*44px/.test(css) && /\.gd-link\s*\{[^}]*min-height:\s*44px/.test(css));
check('narrow-phone layout has its own breakpoint', /@media \(max-width: 520px\)/.test(css) && /\.gd-tab\s*\{[^}]*flex: 1 1 auto/.test(css.slice(css.indexOf('@media (max-width: 520px)'))));
check('city badge uses the synthetic provenance token and dashed outline', /\.gd\[data-topic='city'\] \.gd-badge\s*\{[^}]*border-style:\s*dashed;[^}]*border-color:\s*var\(--gd-synthetic\)/.test(css));
check('empty link row collapses', /\.gd-link-row:empty\s*\{\s*display:\s*none;/.test(css));
check('reduced-motion block comes after animations so it wins', css.lastIndexOf('@media (prefers-reduced-motion: reduce)') > css.lastIndexOf('@keyframes'));
check('caption reserves space to avoid control jumps', /\.gd-caption\s*\{[^}]*min-height:\s*2\.9em/.test(css));
check('visually hidden helper for screen-reader prefix', /\.gd-sr\s*\{[^}]*clip-path:\s*inset\(50%\)/.test(css));
check('lock bar text has a compact size for translated warnings', /\.gd-s-lock\s*\{\s*font-size:\s*8\.5px;/.test(css));

if (failures > 0) throw new Error(`${failures} guided demo check(s) failed`);
console.log('guidedDemo: ok');
