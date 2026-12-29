/**
 * Guards the scoped event investigation EN/RU/KK dictionary, path-warning mapping and repaint
 * wiring. Run from `frontend/`: npm test -- investigationUiMessages
 */
import type { Investigation } from '../data/api';
import { setLocale } from '../i18n';
import type { SecurityEvent } from '../types/contract';
import { describeFailure } from './apiMessages';
import { indexAssets } from './assetInfo';
import { PATH_PROBLEM, investigationReport } from './eventExport';
import {
  INVESTIGATION_DICTIONARIES,
  investigationCveStatusLabel,
  investigationEn,
  investigationKk,
  investigationPathProblem,
  investigationRu,
  investigationT,
  translateInvestigation,
  type InvestigationMessageKey,
} from './investigationUiMessages';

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

const keys = (dict: object): string[] => Object.keys(dict).sort();
const placeholders = (text: string): string[] =>
  [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]))].sort();

const enKeys = keys(investigationEn);
eq(keys(investigationRu), enKeys, 'RU has exactly the EN investigation keys');
eq(keys(investigationKk), enKeys, 'KK has exactly the EN investigation keys');
eq(Object.keys(INVESTIGATION_DICTIONARIES).sort(), ['en', 'kk', 'ru'], 'all three locales ship');

for (const locale of ['ru', 'kk'] as const) {
  const dict = INVESTIGATION_DICTIONARIES[locale] as Record<string, string>;
  const problems: string[] = [];
  for (const key of enKeys) {
    const text = dict[key];
    if (typeof text !== 'string' || !text.trim()) problems.push(`${key}: empty`);
    if (/[<>]/.test(text)) problems.push(`${key}: HTML angle bracket`);
    if (JSON.stringify(placeholders(text)) !== JSON.stringify(placeholders(investigationEn[key as InvestigationMessageKey]))) {
      problems.push(`${key}: placeholder parity`);
    }
  }
  check(`${locale} investigation messages are non-empty plain text with matching placeholders`, problems.length === 0, problems.join('; '));
}

// Lookup, active locale, fallback and raw values
eq(investigationT('investigation.likelyPath', undefined, 'en'), 'Likely path', 'EN heading');
eq(investigationT('investigation.likelyPath', undefined, 'ru'), 'Вероятный путь', 'RU heading');
eq(investigationT('investigation.likelyPath', undefined, 'kk'), 'Ықтимал жол', 'KK heading');
eq(
  investigationT('investigation.fromTo', { from: '203.0.113.4', target: 'Портал' }, 'ru'),
  'От 203.0.113.4 к Портал',
  'RU template keeps raw source and target text',
);
eq(
  investigationT('investigation.reportedBy', { sensor: 'Windows Event Log' }, 'kk'),
  'Хабарлаған: Windows Event Log',
  'KK template keeps the raw sensor label',
);
eq(
  translateInvestigation('ru', 'investigation.alternates', { alternates: 'Café <x> & "fw"' }),
  'Трафик мог пойти через резервного партнёра: Café <x> & "fw".',
  'raw names stay plain text inside translated sentences',
);
eq(
  translateInvestigation('ru', 'investigation.likelyPath', undefined, {}),
  'Likely path',
  'missing locale key falls back to EN',
);
eq(
  translateInvestigation('kk', 'investigation.path.noRoute', undefined, { 'investigation.path.noRoute': 'x' }),
  'x',
  'injected dictionary overrides one key',
);
setLocale('en');
eq(investigationT('investigation.analyse'), 'Analyse', 'active EN locale');
setLocale('ru');
eq(investigationT('investigation.analyse'), 'Проанализировать', 'active RU locale');
setLocale('kk');
eq(investigationT('investigation.analyse'), 'Талдау', 'active KK locale');
setLocale('en');

// Known typed CVE statuses localize through the scoped dictionary; unknown runtime values stay raw
eq(investigationCveStatusLabel('vulnerable', 'en'), 'Still open on this device', 'EN vulnerable CVE status');
eq(investigationCveStatusLabel('patched', 'ru'), 'Исправлено на этом устройстве', 'RU patched CVE status');
eq(investigationCveStatusLabel('possible', 'ru'), 'Возможно, открыта: версия не подтверждена', 'RU possible CVE status');
eq(investigationCveStatusLabel('not_listed', 'kk'), 'Бұл нұсқа әсер ететіндер тізімінде жоқ', 'KK not_listed CVE status');
eq(investigationCveStatusLabel('unknown', 'kk'), 'Белгісіз: алдымен осы құрылғыны CVE бойынша тексеріңіз', 'KK unknown CVE status');
eq(investigationCveStatusLabel('custom_status', 'ru'), 'custom_status', 'unknown CVE status stays raw');
eq(investigationCveStatusLabel('__proto__', 'ru'), '__proto__', 'prototype CVE status key stays raw');

// describeFailure localizes the existing fixed action tokens and keeps raw server detail
setLocale('ru');
const ruPatchFailure = describeFailure(
  { status: 502, message: 'PUT /api/assets/a/cves/C failed with HTTP 502: upstream <said> no' },
  'save the patch mark',
);
check(
  'RU patch failure localizes action and keeps raw detail',
  ruPatchFailure === 'Не удалось сохранить отметку об исправлении: upstream <said> no.',
  ruPatchFailure,
);
const ruAnalyseFailure = describeFailure({ status: 503 }, 'analyse the event');
check(
  'RU analysis failure localizes action and status',
  ruAnalyseFailure.includes('проанализировать событие') && ruAnalyseFailure.includes('503'),
  ruAnalyseFailure,
);
setLocale('kk');
const kkPatchFailure = describeFailure(
  { status: 502, message: 'PUT /api/assets/a/cves/C failed with HTTP 502: raw detail' },
  'save the patch mark',
);
check(
  'KK patch failure localizes action and keeps raw detail',
  kkPatchFailure === 'түзету белгісін сақтау сұрауы орындалмады: raw detail.',
  kkPatchFailure,
);
const kkAnalyseFailure = describeFailure({ status: 503 }, 'analyse the event');
check(
  'KK analysis failure localizes action and status',
  kkAnalyseFailure.includes('оқиғаны талдау') && kkAnalyseFailure.includes('503'),
  kkAnalyseFailure,
);
setLocale('en');

// Path warnings stay faithful to the English report wording, but localize in the panel
for (const status of ['no_route', 'source_unknown', 'target_unknown'] as const) {
  eq(investigationPathProblem(status, 'en'), PATH_PROBLEM[status], `EN path warning matches report for ${status}`);
  check(`${status} RU warning is translated`, investigationPathProblem(status, 'ru') !== PATH_PROBLEM[status]);
  check(`${status} KK warning is translated`, investigationPathProblem(status, 'kk') !== PATH_PROBLEM[status]);
}

// Downloaded Markdown report remains the existing English format in every locale
const event: SecurityEvent = {
  id: 'evt-1',
  ts: '2026-11-10T09:14:22.481Z',
  type: 'web_attack',
  severity: 'high',
  src: { ip: '203.0.113.4', host: null, asset_id: null },
  dst: { ip: '10.0.0.1', host: null, asset_id: 'a' },
  description: 'Synthetic fixture description',
  mitre: null,
  risk_delta: 1,
  raw_source: 'zeek',
  meta: { cves: ['CVE-2021-41773'] },
};
const found: Investigation = {
  event_id: 'evt-1',
  logical: { layer: 'logical', status: 'no_route', from_outside: true, hops: [], alternates: [], exposed: [] },
  physical: { layer: 'physical', status: 'routed', from_outside: true, hops: ['a'], alternates: [], exposed: [] },
  cves: [],
};
const assets = indexAssets([{ id: 'a', name: 'Portal', kind: 'service', criticality: 3, district: null, position: { x: 0, y: 0, z: 0 }, tags: [] }]);
const now = new Date('2026-12-29T00:00:00.000Z');
const reportEn = investigationReport(event, found, null, assets, now);
setLocale('ru');
const reportRu = investigationReport(event, found, null, assets, now);
setLocale('kk');
const reportKk = investigationReport(event, found, null, assets, now);
setLocale('en');
eq(reportRu, reportEn, 'RU locale leaves downloaded report content unchanged');
eq(reportKk, reportEn, 'KK locale leaves downloaded report content unchanged');
check('downloaded report keeps existing English warnings and raw values', reportEn.includes(PATH_PROBLEM.no_route) && reportEn.includes('Portal') && reportEn.includes('203.0.113.4'), 'report warning/raw text');
const reportWithCve = investigationReport(
  { ...event, meta: { cves: ['CVE-2021-41773'] } },
  { ...found, cves: [{ id: 'CVE-2021-41773', status: 'vulnerable', score: 7.5, summary: 'Raw summary' }] },
  null,
  assets,
  now,
);
setLocale('ru');
const reportWithCveRu = investigationReport(
  { ...event, meta: { cves: ['CVE-2021-41773'] } },
  { ...found, cves: [{ id: 'CVE-2021-41773', status: 'vulnerable', score: 7.5, summary: 'Raw summary' }] },
  null,
  assets,
  now,
);
setLocale('en');
check('downloaded report keeps raw CVE id and investigation copy untouched', reportWithCveRu.includes('CVE-2021-41773') && reportWithCveRu.includes('## Vulnerabilities used') && reportWithCve.includes('## Likely path'), 'report raw CVE/heading');

// Source guards: local dictionary only, in-place focus preservation, no old English or network writes
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const investigation = fs.readFileSync(`${cwd}/src/ui/investigation.ts`, 'utf8');
const messages = fs.readFileSync(`${cwd}/src/ui/investigationUiMessages.ts`, 'utf8');
const networkMap = fs.readFileSync(`${cwd}/src/ui/networkMap.ts`, 'utf8');

check('investigation imports the scoped helper', investigation.includes("from './investigationUiMessages'"));
check('investigation does not import shared Room/map dictionaries', !investigation.includes("from './roomUiMessages'") && !investigation.includes("from './mapUiMessages'"));
check('investigation uses scoped CVE status labels instead of exposure STATUS_TEXT', !investigation.includes("from './exposure'") && investigation.includes('investigationCveStatusLabel(cve.status)'));
check('investigation keeps the existing API failure action tokens', investigation.includes("describeFailure(error, 'save the patch mark')") && investigation.includes("describeFailure(error, 'analyse the event')"));
check('investigation has no hardcoded old English headings/buttons', !/'Likely path'|'Could also be affected'|'Vulnerability used'|'How dangerous, and what to do'|'Download report'|'Analyse'|'Mark as patched on this device'|'Not patched after all'|'The event names no CVE\.'/.test(investigation));
check('investigation preserves control focus across repaint with escaped selector', investigation.includes('data-investigation-control') && investigation.includes('CSS.escape(focusedControl)') && investigation.includes("?.focus({ preventScroll: true })") && networkMap.includes('CSS.escape(activeInvestigation)'));
check('investigation has no HTML sinks or network calls', !/\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(/.test(investigation) && !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/.test(investigation));
check('dictionary has no HTML sinks or network/storage calls', !/\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(/.test(messages) && !/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|sendBeacon/.test(messages));
check('dictionary does not edit shared dictionaries', !messages.includes("from '../i18n/en'") && !messages.includes("from '../i18n/ru'") && !messages.includes("from '../i18n/kk'") && !messages.includes('setLocale('));
check('network map localizes only the unnamed search fallback display', networkMap.includes("mapT('map.unnamedDevice')") && networkMap.includes('displayName'));

if (failures > 0) throw new Error(`${failures} investigationUiMessages check(s) failed`);
console.log('investigationUiMessages: ok');
