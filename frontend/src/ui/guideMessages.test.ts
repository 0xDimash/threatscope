/**
 * Contract checks for the isolated Guide EN/RU/KK dictionaries: key and placeholder parity,
 * plain-text safety, preserved snippets/provenance, model-independent copy, the real City route
 * and getLocale integration. Run from frontend/: `npm test -- guideMessages`.
 */
import { getLocale, setLocale, type Locale } from '../i18n';
import {
  GUIDE_MESSAGES,
  guideEn,
  guideKk,
  guideRu,
  guideText,
  type GuideMessageKey,
} from './guideMessages';
import { GUIDED_DEMO_TOPICS, topicDef } from './guidedDemoModel';
import { guidedDemoScene } from './guidedDemoScenes';

type Fs = { readFileSync(path: string, encoding: 'utf8'): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');
const sources = {
  messages: read('src/ui/guideMessages.ts'),
  guide: read('src/ui/productGuide.ts'),
  demo: read('src/ui/guidedDemo.ts'),
  model: read('src/ui/guidedDemoModel.ts'),
  scenes: read('src/ui/guidedDemoScenes.ts'),
};

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
function eq(actual: unknown, expected: unknown, name: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(name, a === e, `expected ${e}, got ${a}`);
}

const keys = (dict: Readonly<Record<string, string>>): string[] => Object.keys(dict).sort();
const placeholders = (text: string): string[] =>
  [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]))].sort();

const enKeys = keys(guideEn);
eq(JSON.stringify(keys(guideRu)), JSON.stringify(enKeys), 'RU has exactly the EN guide keys');
eq(JSON.stringify(keys(guideKk)), JSON.stringify(enKeys), 'KK has exactly the EN guide keys');
check('EN guide dictionary is non-empty', enKeys.length > 60, `${enKeys.length} keys`);

for (const locale of ['en', 'ru', 'kk'] as const) {
  const dict = GUIDE_MESSAGES[locale];
  const problems: string[] = [];
  for (const key of enKeys) {
    const value = dict[key as GuideMessageKey];
    if (typeof value !== 'string' || !value.trim()) problems.push(`${key}: empty`);
    else if (/[<>]/.test(value)) problems.push(`${key}: contains HTML/angle bracket`);
    if (value && /coming soon|under development|limited offer|newsletter|\bsubscribe\b|\bupgrade\b/i.test(value)) {
      problems.push(`${key}: marketing/future claim`);
    }
  }
  check(`${locale} guide messages are non-empty plain text without unshipped claims`, problems.length === 0, problems.join('; '));
  const phProblems: string[] = [];
  for (const key of enKeys) {
    const expected = placeholders(guideEn[key as GuideMessageKey]);
    const actual = placeholders(dict[key as GuideMessageKey]);
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      phProblems.push(`${key}: [${actual.join(',')}] vs [${expected.join(',')}]`);
    }
  }
  check(`${locale} guide placeholders match EN`, phProblems.length === 0, phProblems.join('; '));
}

// Translations are real translations, not English placeholders, for user-facing control and copy keys.
const translatedKeys: GuideMessageKey[] = [
  'pg.trigger',
  'pg.triggerOpenAria',
  'pg.title',
  'pg.lead',
  'pg.detailsTitle',
  'pg.office.title',
  'pg.map.title',
  'pg.replay.title',
  'pg.logs.title',
  'pg.ai.title',
  'pg.figures.title',
  'pg.recovery.title',
  'gd.eyebrow',
  'gd.tabsAria',
  'gd.play',
  'gd.pause',
  'gd.previous',
  'gd.next',
  'gd.restart',
  'gd.badge.illustrative',
  'gd.badge.concept',
  'gd.topic.workspace',
  'gd.topic.building',
  'gd.topic.city',
  'gd.topic.logs',
  'gd.topic.replay',
  'gd.topic.workspace.note',
  'gd.topic.building.note',
  'gd.topic.city.note',
  'gd.topic.logs.note',
  'gd.topic.replay.note',
];
for (const locale of ['ru', 'kk'] as const) {
  const same = translatedKeys.filter((key) => GUIDE_MESSAGES[locale][key] === guideEn[key]);
  check(`${locale} translates all core guide and demo copy`, same.length === 0, same.join(', '));
}
for (const topic of GUIDED_DEMO_TOPICS) {
  for (let step = 0; step < 3; step += 1) {
    for (const locale of ['ru', 'kk'] as const) {
      const english = topicDef(topic, 'en').steps[step].caption;
      const localized = topicDef(topic, locale).steps[step].caption;
      check(`${locale} ${topic} step ${step + 1} caption is localized`, localized !== english && localized.length > 0);
    }
  }
}

// Exact snippets, route tokens and filenames survive composition in every locale.
const params = {
  at: '&at=32',
  deepLink: '?replay=demo&at=32#/space/room',
  filename: 'threatscope-log-summary.json',
  api: '/api/state',
};
for (const locale of ['en', 'ru', 'kk'] as const) {
  const replay = guideText('pg.replay.body', locale, params);
  check(`${locale} replay paragraph keeps exact at/deep-link tokens`, replay.includes('&at=32') && replay.includes('?replay=demo&at=32#/space/room'));
  check(`${locale} logs export keeps exact filename`, guideText('pg.logs.export', locale, params).includes('threatscope-log-summary.json'));
  const timeline = guideText('pg.figures.timeline', locale, { filename: 'threatscope-synthetic-timeline.svg' });
  check(`${locale} timeline paragraph keeps exact filename`, timeline.includes('threatscope-synthetic-timeline.svg'));
  check(`${locale} figures note keeps exact API path`, guideText('pg.figures.note', locale, params).includes('/api/state'));
  check(`${locale} keeps 39-event fixture count`, guideText('pg.replay.note', locale).includes('39') && timeline.includes('39'));
  check(`${locale} keeps WebGL fallback caveat`, /WebGL/.test(guideText('pg.office.fallback', locale)) && /WebGL/.test(guideText('pg.recovery.graphics.def', locale)));
  check(`${locale} keeps AI/MCP and export tokens`, guideText('pg.ai.title', locale).includes('MCP') && /HUD/.test(guideText('pg.figures.note', locale)) && /PNG/.test(guideText('pg.figures.note', locale)));
  check(`${locale} keeps synthetic provenance warning`, /synthetic|синтет|синтетика/i.test(guideText('pg.office.fixture', locale)) && /39/.test(guideText('pg.replay.note', locale)));
}

// Model-independent office copy: no hardcoded 10-floor/10-floor default claim.
const allValues = enKeys.flatMap((key) => [
  guideEn[key as GuideMessageKey],
  guideRu[key as GuideMessageKey],
  guideKk[key as GuideMessageKey],
]);
check(
  'guide copy uses model-independent office wording (no hardcoded 10-floor count)',
  allValues.every((value) => !/\b10[\s-]*(?:floors?|этаж\p{L}*|қабат\p{L}*)|ten[\s-]*floor/iu.test(value)) &&
    /Aster Tower or Meridian House/.test(guideText('pg.office.model', 'en')) &&
    /Aster Tower или Meridian House/.test(guideText('pg.office.model', 'ru')) &&
    /Aster Tower немесе Meridian House/.test(guideText('pg.office.model', 'kk')),
);

// City links to the real route, stays illustrative and makes no live/ready claim.
for (const locale of ['en', 'ru', 'kk'] as const) {
  const city = topicDef('city', locale);
  check(`${locale} city links to the real route`, city.link?.href === '#/city' && city.link.label.length > 0);
  check(`${locale} city is illustrative, not concept-only`, /illustrative|иллюстрац/i.test(city.badge) && /fictional|вымышлен|ойдан шығарылған/i.test(city.note));
  check(`${locale} city note names logical, non-live events`, /logical|логическ|логикалық/i.test(city.note) && /not live traffic|не живой трафик|тікелей трафик емес/i.test(city.note));
  check(`${locale} city keeps three concise truthful steps`, city.steps.length === 3 && city.steps.every((step) => step.caption.length > 0 && step.caption.length <= 95 && step.visual.length > 0));
  check(`${locale} city makes no ready or live claim`, !/\bready\b|готова|дайын/i.test(city.note + ' ' + city.badge));
}
check('City route link lives in the guide model and localized label, never in SVG scenes', /href:\s*'#\/city'/.test(sources.model) && /'gd\.topic\.city\.link'/.test(sources.messages) && !/#\/city/.test(sources.guide + sources.demo + sources.scenes));

// SVG scenes preserve raw record fields and times verbatim in every locale.
for (const locale of ['en', 'ru', 'kk'] as const) {
  const logs = guidedDemoScene('logs', 1, locale);
  check(`${locale} logs frame keeps raw record tokens`, logs.includes('port_scan') && logs.includes('phishing') && logs.includes('anomaly') && logs.includes('medium') && logs.includes('high') && logs.includes('low'));
  const replay = guidedDemoScene('replay', 2, locale);
  check(`${locale} replay frame keeps exact times and scrub value`, replay.includes('00:32 / 00:59') && replay.includes('00:59') && replay.includes('32'));
  check(`${locale} replay frame localizes simulated-demo provenance`, replay.includes(guideText('gd.svg.simulatedDemo', locale)));
  check(`${locale} city frame keeps the fictional campus label`, guidedDemoScene('city', 1, locale).includes(guideText('gd.svg.campus', locale)) && guidedDemoScene('city', 2, locale).includes('L39'));
}

// Runtime lookup: explicit locale, default getLocale(), missing placeholders and unknown locale fallback.
eq(guideText('pg.trigger', 'ru'), 'Руководство', 'explicit RU lookup');
eq(guideText('pg.trigger', 'kk'), 'Нұсқаулық', 'explicit KK lookup');
eq(guideText('pg.trigger', 'de' as Locale), 'Guide', 'unknown locale falls back to EN');
eq(
  guideText('pg.replay.body', 'en', { at: 'X' }),
  guideEn['pg.replay.body'].replace('{at}', 'X'),
  'present placeholder replaced, missing one kept',
);
const previous = getLocale();
setLocale('ru');
eq(getLocale(), 'ru', 'setLocale updates active locale');
eq(guideText('pg.trigger'), 'Руководство', 'default lookup follows getLocale (RU)');
eq(guideText('gd.play'), 'Воспроизвести', 'default demo lookup follows getLocale (RU)');
setLocale('kk');
eq(guideText('pg.trigger'), 'Нұсқаулық', 'default lookup follows getLocale (KK)');
setLocale(previous);

// Source guards: isolated dictionaries, no network/storage/HTML sinks.
check('guideMessages has no network, storage, timer or HTML sink', !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|\.innerHTML\s*=|insertAdjacentHTML|setTimeout|setInterval/.test(sources.messages));
check('guideMessages only imports i18n locale helpers', (sources.messages.match(/^import .+;$/gm) ?? []).length === 1 && sources.messages.includes("from '../i18n';"));
for (const [name, src] of Object.entries({ guide: sources.guide, demo: sources.demo, model: sources.model, scenes: sources.scenes })) {
  check(`${name} has no new network/storage/sink`, !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie/.test(src));
}
check('guide styles contain no external URLs or imports', !/@import|url\(/i.test(read('src/styles/productGuide.css') + read('src/ui/guidedDemo.css')));

if (failures > 0) throw new Error(`${failures} guide messages check(s) failed`);
console.log('guideMessages: ok');
