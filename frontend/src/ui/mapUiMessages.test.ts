/**
 * Guards the scoped Network map / panel / CVE / API localization dictionary: exact EN/RU/KK key
 * and shape parity, placeholder parity, plural forms, Intl number formatting, raw-value
 * preservation, search-query compatibility and live getter behavior. Run from `frontend/`:
 *   npm test -- mapUiMessages
 */
import { setLocale, type Message } from '../i18n';
import type { Asset } from '../types/contract';
import { describeFailure, describeStatus } from './apiMessages';
import { STATUS_TEXT, eventBadge } from './exposure';
import {
  MAP_DICTIONARIES,
  mapEn,
  mapKk,
  mapRu,
  mapT,
  mapTranslate,
  networkKindLabelText,
  networkResultDetail,
} from './mapUiMessages';
import { searchNetworkDevices } from './networkSearch';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
function eq(actual: unknown, expected: unknown, name: string): void {
  if (JSON.stringify(actual) === JSON.stringify(expected)) {
    check(name, true);
    return;
  }
  check(name, false, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
const keys = (dict: Record<string, Message>): string[] => Object.keys(dict).sort();
const placeholders = (text: string): string[] =>
  [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]))].sort();
function allStrings(message: Message): string[] {
  return typeof message === 'string' ? [message] : Object.values(message).filter((v): v is string => typeof v === 'string');
}

// Exact key and shape parity
const enKeys = keys(mapEn as Record<string, Message>);
eq(JSON.stringify(keys(mapRu)), JSON.stringify(enKeys), 'RU has exactly the EN keys');
eq(JSON.stringify(keys(mapKk)), JSON.stringify(enKeys), 'KK has exactly the EN keys');
eq(JSON.stringify(Object.keys(MAP_DICTIONARIES).sort()), JSON.stringify(['en', 'kk', 'ru']), 'all locales ship');
for (const locale of ['ru', 'kk'] as const) {
  const dict = MAP_DICTIONARIES[locale] as Record<string, Message>;
  const problems: string[] = [];
  for (const key of enKeys) {
    const message = dict[key];
    const isPluralEn = typeof (mapEn as Record<string, Message>)[key] === 'object';
    if ((typeof message === 'object') !== isPluralEn) problems.push(`${key}: shape differs from EN`);
    for (const text of allStrings(message)) {
      if (!text.trim()) problems.push(`${key}: empty`);
      if (/[<>]/.test(text)) problems.push(`${key}: HTML angle bracket`);
    }
  }
  check(`${locale} messages are non-empty plain text with matching shapes`, problems.length === 0, problems.join('; '));
}

// Placeholder parity across every form
for (const locale of ['ru', 'kk'] as const) {
  const dict = MAP_DICTIONARIES[locale] as Record<string, Message>;
  const problems: string[] = [];
  for (const key of enKeys) {
    const expected = [...new Set(allStrings((mapEn as Record<string, Message>)[key]).flatMap(placeholders))].sort();
    const actual = [...new Set(allStrings(dict[key]).flatMap(placeholders))].sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      problems.push(`${key}: [${actual.join(',')}] vs [${expected.join(',')}]`);
    }
  }
  check(`${locale} placeholders match EN`, problems.length === 0, problems.join('; '));
}
{
  const problems: string[] = [];
  for (const key of enKeys) {
    if (typeof (mapEn as Record<string, Message>)[key] !== 'object') continue;
    for (const locale of ['en', 'ru', 'kk'] as const) {
      const message = (MAP_DICTIONARIES[locale] as Record<string, Message>)[key];
      if (typeof message === 'object') {
        for (const [form, text] of Object.entries(message)) {
          if (!text.includes('{count}')) problems.push(`${locale} ${key}.${form}`);
        }
      }
    }
  }
  check('every plural form keeps {count}', problems.length === 0, problems.join('; '));
}

// Locale lookup, plurals, formatting and fallback
eq(mapTranslate('en', 'map.title.network'), 'Network map', 'EN network map');
eq(mapTranslate('ru', 'map.title.network'), 'Карта сети', 'RU network map');
eq(mapTranslate('kk', 'map.title.network'), 'Желі картасы', 'KK network map');
eq(mapTranslate('en', 'map.search.deviceCount', { count: 1 }), '1 device', 'EN one device');
eq(mapTranslate('en', 'map.search.deviceCount', { count: 2 }), '2 devices', 'EN two devices');
eq(mapTranslate('ru', 'map.search.deviceCount', { count: 1 }), '1 устройство', 'RU one device');
eq(mapTranslate('ru', 'map.search.deviceCount', { count: 2 }), '2 устройства', 'RU two devices');
eq(mapTranslate('ru', 'map.search.deviceCount', { count: 5 }), '5 устройств', 'RU five devices');
eq(mapTranslate('ru', 'map.node.openCvesAria', { count: 2 }), '2 открытых CVE', 'RU plural open CVEs');
eq(mapTranslate('kk', 'map.search.deviceCount', { count: 3 }), '3 құрылғы', 'KK device count');
const ruNumber = new Intl.NumberFormat('ru');
eq(
  mapTranslate('ru', 'map.search.progress', { total: 1234, mapped: 5678 }),
  `${ruNumber.format(1234)} из ${ruNumber.format(5678)}`,
  'placeholders format counts with Intl',
);
eq(
  mapTranslate('en', 'map.node.cveBadge', { count: 1234 }),
  `${new Intl.NumberFormat('en').format(1234)} CVE`,
  'number placeholders use Intl formatting',
);
eq(
  mapTranslate('ru', 'map.search.noMatches', { query: 'Café <x>' }),
  'Нет устройств по запросу «Café <x>».',
  'raw query stays plain text inside a translated sentence',
);
eq(mapTranslate('en', 'map.search.progressTitle', {}), '{total} of {mapped} devices match', 'missing params keep placeholders');
const partial = mapTranslate('ru', 'map.title.network', undefined, {});
eq(partial, 'Network map', 'missing locale key falls back to EN');
eq(mapTranslate('ru', 'map.title.network', undefined, { 'map.title.network': 'x' }), 'x', 'injected dictionary overrides one key');
eq(mapTranslate('ru', 'map.search.deviceCount', { count: 2 }, { 'map.title.network': 'x' }), '2 devices', 'injected partial dictionary falls back to EN per key');

// Active-locale helper and live repaint consumers
setLocale('en');
eq(mapT('panels.hide'), 'Hide the events panel', 'mapT follows active EN locale');
setLocale('ru');
eq(mapT('panels.hide'), 'Скрыть панель событий', 'mapT follows active RU locale');
eq(STATUS_TEXT.vulnerable, 'Всё ещё открыта на этом устройстве', 'CVE status text follows locale at read time');
setLocale('kk');
eq(mapT('panels.showPanels'), 'Панельдерді көрсету · H', 'mapT follows active KK locale');
eq(STATUS_TEXT.patched, 'Бұл құрылғыда түзетілген', 'CVE status text updates to KK');
setLocale('en');

// Known type label localization never changes raw search matching
const kindAssets: Asset[] = [
  { id: 'fw', name: 'City Perimeter FW', kind: 'gateway', criticality: 3, district: null, position: { x: 0, y: 0, z: 0 }, tags: [], redundancy_group: 'perimeter' },
  { id: 'fw2', name: 'City Perimeter FW standby', kind: 'gateway', criticality: 3, district: null, position: { x: 0, y: 0, z: 0 }, tags: [], redundancy_group: 'perimeter' },
  { id: 'water', name: 'Water SCADA', kind: 'scada', criticality: 3, district: null, position: { x: 0, y: 0, z: 0 }, tags: [] },
  { id: 'odd', name: 'Odd Box', kind: 'access-controller' as Asset['kind'], criticality: 3, district: null, position: { x: 0, y: 0, z: 0 }, tags: [] },
];
setLocale('ru');
eq(searchNetworkDevices(kindAssets, 'gateway').results.map((r) => r.assetId), ['fw', 'fw2'], 'raw kind query still matches in RU');
eq(searchNetworkDevices(kindAssets, 'water').results.map((r) => r.assetId), ['water'], 'raw name query still matches in RU');
eq(searchNetworkDevices(kindAssets, 'шлюз').total, 0, 'translated display label is not substituted into the raw query');
setLocale('kk');
eq(searchNetworkDevices(kindAssets, 'scada').results.map((r) => r.assetId), ['water'], 'raw kind query still matches in KK');
setLocale('en');
eq(networkKindLabelText('gateway', 'Gateway'), 'Gateway', 'known kind EN');
setLocale('ru');
eq(networkKindLabelText('gateway', 'Gateway'), 'Шлюз', 'known kind RU display');
eq(networkKindLabelText('access-controller', 'Access Controller'), 'Access Controller', 'unknown raw type keeps its label');
eq(networkKindLabelText('', 'Device'), 'Устройство', 'empty kind uses localized generic label');
const pairResult = searchNetworkDevices(kindAssets, 'city').results[0];
eq(networkResultDetail(pairResult), 'Шлюз · резервная пара (2 устройства)', 'RU pair detail localized');
setLocale('kk');
eq(networkResultDetail(pairResult), 'Шлюз · резервтік жұп (2 құрылғы)', 'KK pair detail localized');
eq(networkResultDetail(pairResult).includes('City Perimeter'), false, 'detail never includes raw names or IDs');
setLocale('en');

// API sentences keep English copy and never translate raw detail / unknown action values
eq(describeStatus(404, 'x', 'save'), 'That space no longer exists on the server.', 'EN 404');
eq(describeStatus(409, 'x', 'save'), 'The server already has a space with that id.', 'EN 409');
eq(describeStatus(422, 'POST /a failed with HTTP 422: unknown asset_id: z', 'save'), 'The server rejected this layout: unknown asset_id: z', 'EN 422 detail');
eq(describeStatus(422, 'POST /a failed with HTTP 422', 'save'), 'The server rejected this layout.', 'EN 422');
eq(describeStatus(500, 'x', 'save the space'), 'The server had a problem (HTTP 500), so it could not save the space. Nothing was changed; try again in a moment.', 'EN 500');
eq(describeStatus(401, 'x', 'save the space'), 'The server refused to save the space (HTTP 401).', 'EN 401');
eq(describeStatus(418, 'x', 'save the space'), 'The server could not save the space (HTTP 418).', 'EN 418');
setLocale('ru');
const ruDetail = describeStatus(422, 'POST /a failed with HTTP 422: unknown asset_id: z', 'save the space');
eq(ruDetail, 'Сервер отклонил эту компоновку: unknown asset_id: z', 'RU 422 keeps server detail raw');
const ru500 = describeStatus(500, 'x', 'save the space');
eq(ru500.includes('сохранить пространство'), true, 'RU known action translated');
const ruUnknown = describeStatus(500, 'x', 'do something custom');
eq(ruUnknown.includes('do something custom'), true, 'RU unknown action stays raw');
const ruTransport = describeFailure(new TypeError('Failed to fetch'), 'load risk scores');
eq(ruTransport.includes('загрузить оценки риска'), true, 'RU transport message translates known action');
const ruDevice = describeFailure({ status: 404 }, 'save the device');
eq(ruDevice.includes('make seed'), true, 'RU device 404 keeps make seed literal');
const ruFail = describeFailure({ status: 502, message: 'x failed with HTTP 502: upstream said no' }, 'analyse the event');
eq(ruFail.includes('upstream said no') && ruFail.includes('проанализировать событие'), true, 'RU failure detail keeps raw server text');
setLocale('kk');
const kk500 = describeStatus(503, 'x', 'save the space');
eq(kk500.includes('кеңістікті сақтау') && kk500.includes('503'), true, 'KK 5xx translates action and status');
setLocale('en');

// CVE badge copy follows locale when rendered again
const exposure = new Map([['a', { asset_id: 'a', match: 'exact' as const, known: ['CVE-1'], patched: [] }]]);
const event = {
  id: 'e', ts: '2026-11-10T09:14:22.481Z', type: 'web_attack', severity: 'high' as const,
  src: { ip: '203.0.113.4', host: null, asset_id: null },
  dst: { ip: '10.0.0.1', host: null, asset_id: 'a' },
  description: 'x', mitre: null, risk_delta: 1, raw_source: 'test', meta: { cves: ['CVE-1'] },
};
setLocale('en');
eq(eventBadge(event, exposure)?.text, 'CVE open', 'EN CVE badge');
setLocale('ru');
eq(eventBadge(event, exposure)?.text, 'CVE открыта', 'RU CVE badge');
setLocale('kk');
eq(eventBadge(event, exposure)?.text, 'CVE ашық', 'KK CVE badge');
setLocale('en');

// Source guard: no HTML sinks or network egress in the scoped modules
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
for (const file of ['src/ui/mapUiMessages.ts', 'src/ui/networkMap.ts', 'src/ui/panels.ts', 'src/ui/exposure.ts', 'src/ui/apiMessages.ts']) {
  const source = fs.readFileSync(`${cwd}/${file}`, 'utf8');
  check(`${file}: no HTML sinks`, !/\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(/.test(source));
  check(`${file}: no fetch/websocket/translation service`, !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(source));
}
check('mapUiMessages has no DOM globals at import time', !/^document\./m.test(fs.readFileSync(`${cwd}/src/ui/mapUiMessages.ts`, 'utf8')));

if (failures > 0) throw new Error(`${failures} mapUiMessages check(s) failed`);
console.log('mapUiMessages: ok');
