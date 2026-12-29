/**
 * Guards Room-local EN/RU/KK copy and in-place repaint wiring for the HUD, replay, timeline,
 * device details, Room directory and dock. Run from `frontend/`: npm test -- roomUiLocalization
 */
import type { Message } from '../i18n/types';
import type { Locale } from '../i18n';
import { en } from '../i18n/en';
import { ru } from '../i18n/ru';
import { kk } from '../i18n/kk';
import {
  ROOM_MESSAGES,
  roomConnectionCopy,
  roomEmptyEventsText,
  roomEventTypeLabel,
  roomRiskStateLabel,
  roomSeverityLabel,
  roomStageLabel,
  roomT,
  roomTopTypesLabel,
  roomEn,
  type RoomMessageKey,
} from './roomUiMessages';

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

const keys = (dict: Record<string, Message>): string[] => Object.keys(dict).sort();
const placeholders = (message: Message): string[] => {
  const text = typeof message === 'string' ? message : Object.values(message).filter((v): v is string => typeof v === 'string').join(' ');
  return [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]))].sort();
};
const allStrings = (message: Message): string[] =>
  typeof message === 'string' ? [message] : Object.values(message).filter((v): v is string => typeof v === 'string');

const enKeys = keys(roomEn);
for (const locale of ['ru', 'kk'] as const) {
  const dict = ROOM_MESSAGES[locale] as Record<string, Message>;
  eq(keys(dict), enKeys, `${locale} has exactly the EN Room keys`);
  const problems: string[] = [];
  for (const key of enKeys) {
    const message = dict[key];
    const enMessage = (roomEn as Record<string, Message>)[key];
    if ((typeof message === 'object') !== (typeof enMessage === 'object')) problems.push(`${key}: shape`);
    if (typeof message === 'string') {
      if (!message.trim()) problems.push(`${key}: empty`);
      if (/[<>]/.test(message)) problems.push(`${key}: HTML`);
    } else {
      for (const text of allStrings(message)) {
        if (!text.trim()) problems.push(`${key}: empty form`);
        if (/[<>]/.test(text)) problems.push(`${key}: HTML form`);
        if (typeof enMessage === 'object' && !text.includes('{count}')) problems.push(`${key}: missing {count}`);
      }
    }
    if (JSON.stringify(placeholders(message)) !== JSON.stringify(placeholders(enMessage))) {
      problems.push(`${key}: placeholders`);
    }
  }
  check(`${locale} Room messages are non-empty and keep EN shape/placeholders`, problems.length === 0, problems.join('; '));
}

// Plural selection and Intl number formatting
eq(roomT('directory.count', { count: 1 }, 'en'), '1 device', 'EN one device');
eq(roomT('directory.count', { count: 2 }, 'en'), '2 devices', 'EN two devices');
eq(roomT('directory.count', { count: 2 }, 'ru'), '2 устройства', 'RU few devices');
eq(roomT('directory.count', { count: 5 }, 'ru'), '5 устройств', 'RU many devices');
eq(roomT('directory.count', { count: 1 }, 'kk'), '1 құрылғы', 'KK device');
eq(roomT('timeline.eventCount', { count: 21 }, 'ru'), '21 событие', 'RU 21 events');
eq(roomT('timeline.eventCount', { count: 1234 }, 'en'), `${new Intl.NumberFormat('en').format(1234)} events`, 'EN count uses Intl');
eq(roomT('hud.agoMinutes', { count: 5 }, 'ru'), '5 мин назад', 'RU relative minutes');
eq(roomT('replay.progress', { index: 2, total: 10 }, 'kk'), '2 / 10 оқиға', 'KK replay progress');

// Shared keys still feed severity, connection and empty-feed statuses
const sharedSeverity = (locale: Locale, key: keyof typeof en): string =>
  (locale === 'en' ? en : locale === 'ru' ? ru : kk)[key] as string;
eq(roomSeverityLabel('critical', 'en'), sharedSeverity('en', 'severity.critical'), 'EN critical uses shared severity');
eq(roomSeverityLabel('critical', 'ru'), sharedSeverity('ru', 'severity.critical'), 'RU critical uses shared severity');
eq(roomSeverityLabel('critical', 'kk'), sharedSeverity('kk', 'severity.critical'), 'KK critical uses shared severity');
eq(roomSeverityLabel('weird_level', 'ru'), 'weird_level', 'unknown severity raw value stays unchanged');
eq(roomSeverityLabel('', 'ru'), 'неизвестно', 'missing severity uses localized fallback');
eq(roomEventTypeLabel('ransomware', 'ru'), 'Программа-вымогатель', 'known event type translated');
eq(roomEventTypeLabel('custom_type', 'kk'), 'custom_type', 'unknown event type stays raw');
eq(roomEventTypeLabel(null, 'en'), '—', 'missing event type keeps dash');
eq(roomStageLabel('lateral_movement', false, 'ru'), 'горизонтальное перемещение', 'full stage label');
eq(roomStageLabel('lateral_movement', true, 'kk'), 'бүйір', 'short stage label');
eq(roomRiskStateLabel('ok', 'ru'), 'в норме', 'known risk state ok localized');
eq(roomRiskStateLabel('compromised', 'ru'), 'скомпрометирован', 'known risk state compromised localized');
eq(roomRiskStateLabel('elevated', 'kk'), 'жоғарылатылған', 'known risk state elevated localized');
eq(roomRiskStateLabel('severe', 'en'), 'severe', 'risk state does not reuse threat-level enum');
eq(roomRiskStateLabel('custom_state', 'ru'), 'custom_state', 'unknown risk state stays raw');
eq(roomTopTypesLabel(['ransomware', 'custom_type'], 'ru'), 'Программа-вымогатель, custom_type', 'known top types localized, unknown raw');
eq(roomTopTypesLabel([], 'en'), '—', 'empty top types uses missing dash');
eq(roomT('hud.shownTitle', { visible: 1, total: 1 }, 'ru'), 'Показано событий: 1 из 1', 'RU shown title avoids count agreement edge');
eq(roomT('replay.progress', { index: 1, total: 21 }, 'ru'), 'Событие 1 из 21', 'RU replay progress grammar');
eq(roomT('timeline.emptyFiltered', { scope: 'Атака: фишинг' }, 'ru'), 'В этом окне нет событий (Атака: фишинг).', 'RU scoped timeline grammar');
eq(roomT('timeline.capped', { shown: 60, total: 100 }, 'ru'), 'Ограничение: показаны последние события (60 из 100).', 'RU timeline capped grammar');
eq(roomT('device.othersLessSevere', { count: 1 }, 'ru'), 'Ещё менее серьёзные: 1. Они всё равно учитываются, если событие использует одну из них.', 'RU other count grammar');
eq(roomConnectionCopy('live', true, 'ru'), {
  glyph: '●',
  label: sharedSeverity('ru', 'status.connected'),
  hint: sharedSeverity('ru', 'status.connectedHint'),
}, 'RU connection chip reuses shared status copy');
eq(roomEmptyEventsText('offline', 'kk'), sharedSeverity('kk', 'status.noEventsOffline'), 'KK offline empty text');
eq(
  roomT('device.dialogAria', { name: '<dev> & "x"' }, 'en'),
  'Device details: <dev> & "x"',
  'raw asset names stay plain text and unchanged',
);

// Source guards: wired modules subscribe for in-place repaint, clean up, and keep old English out
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

const hud = read('src/ui/hud.ts');
const replay = read('src/ui/replay.ts');
const timeline = read('src/ui/timeline.ts');
const directory = read('src/ui/roomDirectoryPanel.ts');
const details = read('src/ui/deviceDetails.ts');
const dock = read('src/ui/dock.ts');
const messages = read('src/ui/roomUiMessages.ts');

for (const [name, source] of [
  ['hud', hud], ['replay', replay], ['timeline', timeline], ['directory', directory], ['details', details], ['dock', dock],
] as const) {
  check(`${name} imports the Room message helper`, source.includes("from './roomUiMessages'"));
  check(`${name} subscribes to locale changes`, source.includes('subscribeLocale('));
}
check('hud unsubscribes on dispose', hud.includes('stopLocale();'));
check('replay unsubscribes on dispose', replay.includes('stopLocale();'));
check('timeline unsubscribes on dispose', timeline.includes('stopLocale();'));
check('directory unsubscribes on close', directory.includes('stopLocale();'));
check('device details unsubscribes on close', details.includes('() => stopLocale()'));
check('dock unsubscribes on unmount', dock.includes('stopLocale();'));

check('hud has no old English static captions', !hud.includes("'Selected asset'") && !hud.includes("'Export events'") && !hud.includes('Show all severities'));
check(
  'hud repaints existing event rows on locale switch',
  hud.includes('paintRowLocale(row, ev)') && /function paintLocale\(\)[\s\S]*?paintRowLocale\(row, ev\)/.test(hud),
);
check('replay has no old English static captions', !replay.includes("'Replay controls'") && !replay.includes("'SIMULATED · DEMO'") && !replay.includes("'Showing the live feed'"));
check('timeline has no old English static captions', !timeline.includes("'Attack timeline'") && !timeline.includes("toLocaleString('en-US')") && !timeline.includes("'All assets'"));
check('directory has no old English static captions', !directory.includes("'Search by kind or name'") && !directory.includes("'Room devices'") && !directory.includes("'No devices'"));
check('device details has no old English static captions', !details.includes("'Known vulnerabilities'") && !details.includes("'Add interface'") && !details.includes("'Saving…'"));
check('dock no longer hardcodes Panels label', !dock.includes("'Panels'"));
check('Room dictionaries never use innerHTML or network calls', !/\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(/.test(messages) && !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/.test(messages));
check('Room helper does not translate raw severity/type values through a dynamic key', !messages.includes('t(raw') && !messages.includes('roomT(raw'));
check('Room helper does not edit shared dictionaries', !messages.includes("from '../i18n/en'") && !messages.includes("from '../i18n/ru'") && !messages.includes("from '../i18n/kk'"));

// Every local key is actually used somewhere in the owned UI modules (except test fixtures)
const uiSource = [hud, replay, timeline, directory, details, dock].join('\n');
const unused = (Object.keys(roomEn) as RoomMessageKey[]).filter((key) => !uiSource.includes(`'${key}'`));
// Dynamic keys are built through helpers/tables in roomUiMessages; keep this list explicit.
const dynamicKeys = new Set<RoomMessageKey>([
  'hud.field.name', 'hud.field.kind', 'hud.field.criticality', 'hud.field.district', 'hud.field.ip',
  'hud.field.model', 'hud.field.version', 'hud.field.tags',
  'hud.level.low', 'hud.level.guarded', 'hud.level.elevated', 'hud.level.high', 'hud.level.severe',
  'hud.riskState.ok', 'hud.riskState.elevated', 'hud.riskState.critical', 'hud.riskState.compromised',
  'stage.reconnaissance', 'stage.initial_access', 'stage.c2', 'stage.exploitation', 'stage.lateral_movement', 'stage.impact',
  'stage.other',
  'stageShort.reconnaissance', 'stageShort.initial_access', 'stageShort.c2', 'stageShort.exploitation',
  'stageShort.lateral_movement', 'stageShort.impact', 'stageShort.other',
  'eventType.recon', 'eventType.port_scan', 'eventType.phishing', 'eventType.credential_attack',
  'eventType.c2_beacon', 'eventType.malware', 'eventType.lateral_movement', 'eventType.ddos',
  'eventType.web_attack', 'eventType.defacement', 'eventType.data_exfiltration', 'eventType.ransomware',
  'eventType.scada_intrusion', 'eventType.cctv_breach', 'eventType.policy_violation', 'eventType.anomaly', 'eventType.other',
  'replay.window5m', 'replay.window15m', 'replay.window1h', 'replay.window24h',
  'hud.unknownSeverity',
  'device.vendor', 'device.model', 'device.firmware', 'device.cpe', 'device.cpeHint',
  'device.redundancy', 'device.redundancyHint',
  'device.portName', 'device.ipAddress', 'device.subnet', 'device.vlan',
]);
const trulyUnused = unused.filter((key) => !dynamicKeys.has(key));
check('Room local dictionary has no unused keys', trulyUnused.length === 0, trulyUnused.join(', '));

if (failures > 0) throw new Error(`${failures} Room localization check(s) failed`);
console.log('roomUiLocalization: ok');
