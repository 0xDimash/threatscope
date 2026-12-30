/**
 * Guards the workspace-home-only message table and locale-aware helpers: EN/RU/KK parity,
 * plural/number formatting via Intl, raw space data preservation, localized preview/status copy,
 * and that menu.ts consumes the localization helpers instead of English literals.
 */
import type { Locale } from '../i18n';
import type { RoomComponent } from '../scene/componentKinds';
import {
  WORKSPACE_MESSAGES,
  connectionChipText,
  deviceCountLabel,
  localizedRoomPreview,
  roomAriaLabel,
  spaceCountLabel,
  spaceStateLabel,
  workspaceKindLabel,
  workspaceProvenanceText,
  workspaceStatValue,
  workspaceSummaryLabel,
  workspaceTranslate,
  type WorkspaceMessage,
} from './workspaceI18n';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
function eq(actual: unknown, expected: unknown, name: string): void {
  if (actual === expected) {
    check(name, true);
    return;
  }
  check(name, false, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
const keys = (dict: Record<string, WorkspaceMessage>): string[] => Object.keys(dict).sort();
const placeholders = (text: string): string[] =>
  [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]))].sort();
function allStrings(message: WorkspaceMessage): string[] {
  return typeof message === 'string'
    ? [message]
    : Object.values(message).filter((value): value is string => typeof value === 'string');
}

// Exact EN/RU/KK parity
const enKeys = keys(WORKSPACE_MESSAGES.en);
check('EN workspace table is non-empty', enKeys.length > 0);
eq(JSON.stringify(keys(WORKSPACE_MESSAGES.ru)), JSON.stringify(enKeys), 'RU has exactly EN keys');
eq(JSON.stringify(keys(WORKSPACE_MESSAGES.kk)), JSON.stringify(enKeys), 'KK has exactly EN keys');

for (const locale of ['en', 'ru', 'kk'] as const) {
  const dict = WORKSPACE_MESSAGES[locale] as Record<string, WorkspaceMessage>;
  const enDict = WORKSPACE_MESSAGES.en as Record<string, WorkspaceMessage>;
  const problems: string[] = [];
  for (const key of enKeys) {
    const message = dict[key];
    const isPluralEn = typeof enDict[key] === 'object';
    if ((typeof message === 'object') !== isPluralEn) problems.push(`${key}: shape differs from EN`);
    if (typeof message === 'string') {
      if (!message.trim()) problems.push(`${key}: empty string`);
      if (/[<>]/.test(message)) problems.push(`${key}: contains HTML/angle bracket`);
    } else if (typeof message === 'object') {
      if (typeof message.other !== 'string' || !message.other.trim()) problems.push(`${key}: missing other`);
      for (const [form, text] of Object.entries(message)) {
        if (typeof text !== 'string' || !text.trim()) problems.push(`${key}.${form}: empty`);
        else if (/[<>]/.test(text)) problems.push(`${key}.${form}: contains HTML/angle bracket`);
        if (!text.includes('{count}')) problems.push(`${key}.${form}: missing {count}`);
      }
    }
  }
  check(`${locale} workspace messages are plain non-empty strings with matching shapes`, problems.length === 0, problems.join('; '));
}

for (const locale of ['ru', 'kk'] as const) {
  const problems: string[] = [];
  const enDict = WORKSPACE_MESSAGES.en as Record<string, WorkspaceMessage>;
  const dict = WORKSPACE_MESSAGES[locale] as Record<string, WorkspaceMessage>;
  for (const key of enKeys) {
    const enTexts = allStrings(enDict[key]);
    const actualTexts = allStrings(dict[key]);
    const expected = [...new Set(enTexts.flatMap(placeholders))].sort();
    const actual = [...new Set(actualTexts.flatMap(placeholders))].sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      problems.push(`${key}: [${actual.join(',')}] vs [${expected.join(',')}]`);
    }
  }
  check(`${locale} workspace placeholders match EN`, problems.length === 0, problems.join('; '));
}

// Local plural/number formatting via Intl
eq(workspaceTranslate('en', 'previewDevicesAria', { count: 1 }), 'Room preview: 1 device placed in a 12 by 10 metre room.', 'EN one device preview');
eq(workspaceTranslate('en', 'previewDevicesAria', { count: 2 }), 'Room preview: 2 devices placed in a 12 by 10 metre room.', 'EN two devices preview');
eq(workspaceTranslate('ru', 'previewDevicesAria', { count: 1 }), 'Предпросмотр комнаты: 1 устройство размещено в комнате 12 на 10 метров.', 'RU one device preview');
eq(workspaceTranslate('ru', 'previewDevicesAria', { count: 2 }), 'Предпросмотр комнаты: 2 устройства размещено в комнате 12 на 10 метров.', 'RU few devices preview');
eq(workspaceTranslate('ru', 'previewDevicesAria', { count: 5 }), 'Предпросмотр комнаты: 5 устройств размещено в комнате 12 на 10 метров.', 'RU many devices preview');
eq(workspaceTranslate('ru', 'previewDevicesAria', { count: 21 }), 'Предпросмотр комнаты: 21 устройство размещено в комнате 12 на 10 метров.', 'RU 21 device preview');
eq(workspaceTranslate('kk', 'previewDevicesAria', { count: 1 }), 'Бөлме алдын ала қарауы: 12×10 метрлік бөлмеде 1 құрылғы орналастырылған.', 'KK one device preview');
eq(workspaceTranslate('kk', 'previewDevicesAria', { count: 7 }), 'Бөлме алдын ала қарауы: 12×10 метрлік бөлмеде 7 құрылғы орналастырылған.', 'KK seven devices preview');
const groupedRu = `${new Intl.NumberFormat('ru').format(1234)} устройства размещено в комнате 12 на 10 метров.`;
check(
  'local plural count uses Intl number formatting',
  workspaceTranslate('ru', 'previewDevicesAria', { count: 1234 }).endsWith(groupedRu),
  workspaceTranslate('ru', 'previewDevicesAria', { count: 1234 }),
);
check(
  'missing local count uses other form and keeps placeholder',
  workspaceTranslate('en', 'previewDevicesAria', {}).includes('{count} devices'),
);
check('non-finite local count does not throw', workspaceTranslate('en', 'previewDevicesAria', { count: Number.NaN }).includes('device'));
eq(workspaceTranslate('xx' as Locale, 'openRoomCue'), 'Open room', 'unknown locale falls back to English');
check(
  'unknown locale plural falls back to English without throwing',
  workspaceTranslate('xx' as Locale, 'previewDevicesAria', { count: 2 }).includes('2 devices'),
);

// City/Building tile copy is localized, short and does not repeat the synthetic badge.
eq(workspaceTranslate('en', 'toolCityDesc'), 'Fictional campus', 'EN city tool desc');
eq(workspaceTranslate('ru', 'toolCityDesc'), 'Вымышленный кампус', 'RU city tool desc');
eq(workspaceTranslate('kk', 'toolCityDesc'), 'Ойдан шығарылған кампус', 'KK city tool desc');
eq(workspaceTranslate('en', 'toolBuildingDesc'), '40-floor office', 'EN building tool desc');
check(
  'provenance copy distinguishes backend rooms from offline bundled demo in every locale',
  (['en', 'ru', 'kk'] as Locale[]).every((locale) => {
    const live = workspaceTranslate(locale, 'provenanceLive');
    const offline = workspaceTranslate(locale, 'provenanceOffline');
    const pending = workspaceTranslate(locale, 'provenancePending');
    return live !== offline && live.length > 0 && offline.length > 0 && pending.length > 0 && offline !== pending;
  }),
);
eq(workspaceProvenanceText('bundled', 'en'), workspaceTranslate('en', 'provenanceOffline'), 'bundled source uses demo provenance');
eq(workspaceProvenanceText('backend', 'en'), workspaceTranslate('en', 'provenanceLive'), 'backend source uses live provenance');
eq(workspaceProvenanceText('pending', 'en'), workspaceTranslate('en', 'provenancePending'), 'pending source omits room claim');

// Shared dictionary plural counts used by the workspace
eq(spaceCountLabel(1, 'en'), '1 space', 'EN space count one');
eq(spaceCountLabel(2, 'ru'), '2 пространства', 'RU space count few');
eq(spaceCountLabel(5, 'ru'), '5 пространств', 'RU space count many');
eq(spaceCountLabel(7, 'kk'), '7 кеңістік', 'KK space count');
eq(deviceCountLabel(1, 'ru'), '1 устройство', 'RU device count one');
eq(deviceCountLabel(2, 'ru'), '2 устройства', 'RU device count few');
eq(deviceCountLabel(5, 'ru'), '5 устройств', 'RU device count many');
eq(deviceCountLabel(7, 'kk'), '7 құрылғы', 'KK device count');

// Summary and counts keep raw layout counts honest and localize units
const twoDevices: RoomComponent[] = [
  { id: 'rack', kind: 'rack', x: 0, z: 0, asset_id: null },
  { id: 'pc', kind: 'pc', x: 2, z: 2, asset_id: null },
];
const oneDevice: RoomComponent[] = [twoDevices[0]];
eq(workspaceSummaryLabel([{ components: twoDevices }, { components: oneDevice }], 'en'), '2 rooms · 3 devices', 'EN summary');
eq(workspaceSummaryLabel([{ components: twoDevices }, { components: oneDevice }], 'ru'), '2 комнаты · 3 устройства', 'RU summary');
eq(workspaceSummaryLabel([{ components: twoDevices }, { components: oneDevice }], 'kk'), '2 бөлме · 3 құрылғы', 'KK summary');
eq(workspaceSummaryLabel([{ components: twoDevices }, { meta: 'no count' }], 'ru'), '2 комнаты', 'RU summary drops unknown device total');
eq(workspaceSummaryLabel([], 'kk'), '0 бөлме', 'KK zero-room summary');
eq(workspaceSummaryLabel([{ meta: '8 devices · shared' }], 'ru'), '1 комната · 8 устройств', 'RU summary meta fallback');

// Dashboard stat tiles: genuine counts only, unknown values stay an em dash
eq(workspaceStatValue(8, 'en'), '8', 'EN stat value');
eq(workspaceStatValue(1234, 'ru'), new Intl.NumberFormat('ru').format(1234), 'RU stat value uses Intl group separator');
eq(workspaceStatValue(null, 'en'), '—', 'unknown stat value is an em dash');
eq(workspaceStatValue(Number.NaN, 'kk'), '—', 'non-finite stat value is an em dash');
for (const key of ['overviewAria', 'statRooms', 'statDevices', 'statTypes', 'colRoom', 'colDevices', 'colState', 'colActions', 'openAction', 'guideDemoTitle', 'guideDemoBody', 'kindBreakdownCaption'] as const) {
  check(`dashboard copy key ${key} exists in EN/RU/KK`, ['en', 'ru', 'kk'].every((locale) => workspaceTranslate(locale as Locale, key).trim().length > 0));
}

// Localized component kind labels (used by the workspace kind breakdown)
eq(workspaceKindLabel('rack', 'en'), 'Server rack', 'EN rack kind label');
eq(workspaceKindLabel('switch', 'en'), 'Switch', 'EN switch kind label');
eq(workspaceKindLabel('pc', 'en'), 'Workstation', 'EN pc kind label');
eq(workspaceKindLabel('monitor', 'en'), 'Monitor', 'EN monitor kind label');
eq(workspaceKindLabel('nas', 'en'), 'NAS', 'EN NAS kind label');
eq(workspaceKindLabel('cam', 'en'), 'Camera', 'EN camera kind label');
eq(workspaceKindLabel('iot', 'en'), 'IoT hub', 'EN iot kind label');
eq(workspaceKindLabel('other', 'en'), 'Other', 'EN other kind label');
eq(workspaceKindLabel('pc', 'ru'), 'Рабочая станция', 'RU workstation kind label');
eq(workspaceKindLabel('switch', 'ru'), 'Коммутатор', 'RU switch kind label');
eq(workspaceKindLabel('other', 'ru'), 'Другое', 'RU other kind label');
eq(workspaceKindLabel('pc', 'kk'), 'Жұмыс станциясы', 'KK workstation kind label');
eq(workspaceKindLabel('other', 'kk'), 'Басқа', 'KK other kind label');
check(
  'every known kind has a localized label in EN/RU/KK',
  (['rack', 'switch', 'pc', 'monitor', 'nas', 'cam', 'iot', 'other'] as const).every((kind) =>
    (['en', 'ru', 'kk'] as const).every((locale) => workspaceKindLabel(kind, locale).trim().length > 0),
  ),
);

// Known UI statuses translate; unknown backend badge and raw records stay unchanged
const rawSpace = { title: 'HQ «Lab» <02> & Co', components: twoDevices, badge: 'Shared', custom: true };
const before = JSON.stringify(rawSpace);
eq(spaceStateLabel({ badge: 'Built-in', custom: false }, 'ru'), 'Встроенное', 'RU built-in state');
eq(spaceStateLabel({ badge: 'Shared', custom: true }, 'kk'), 'Ортақ', 'KK shared state');
eq(spaceStateLabel({ badge: 'Cached', custom: true }, 'ru'), 'В кэше', 'RU cached state');
eq(spaceStateLabel({ badge: 'New', custom: false }, 'kk'), 'Жаңа', 'KK new state');
eq(spaceStateLabel({ badge: 'Local', custom: true }, 'ru'), 'Локально', 'RU local state uses shared provenance key');
eq(spaceStateLabel({ badge: 'BackendCustom', custom: true }, 'ru'), 'BackendCustom', 'unknown badge stays raw');
eq(spaceStateLabel({ custom: false }, 'ru'), 'Встроенное', 'missing badge defaults to built-in');
eq(spaceStateLabel({ custom: true }, 'kk'), 'Пайдаланушылық', 'missing badge defaults to custom');
eq(roomAriaLabel(rawSpace, 'ru'), 'Открыть HQ «Lab» <02> & Co, 2 устройства, Общее', 'RU room aria keeps raw title and localized count/state');
eq(roomAriaLabel({ title: 'Plain', meta: '8 devices · shared' }, 'kk'), 'Plain ашу, 8 құрылғы, Кіріктірілген', 'KK meta fallback room aria');
eq(JSON.stringify(rawSpace), before, 'raw space object is not mutated');

// Localized SVG preview labels while preserving the actual axonometric preview
const generic = localizedRoomPreview(undefined, 'ru');
check('generic preview keeps SVG and localizes aria-label', generic.startsWith('<svg ') && generic.includes('aria-label="Общий силуэт комнаты; координаты компоновки недоступны."') && generic.includes('wsh-pv--generic'));
const empty = localizedRoomPreview([], 'kk');
check('empty preview keeps room shell and localizes aria-label', empty.includes('Бөлме жоспарының алдын ала қарауы: 12×10 метрлік бос бөлме.') && !empty.includes('wsh-pv-device'));
const layoutRu = localizedRoomPreview(twoDevices, 'ru');
check(
  'device preview keeps device geometry and localizes count label',
  (layoutRu.match(/class="wsh-pv-device"/g) ?? []).length === 2 &&
    layoutRu.includes('aria-label="Предпросмотр комнаты: 2 устройства размещено в комнате 12 на 10 метров."') &&
    !layoutRu.includes('Room preview:'),
);

const malformedPreview = localizedRoomPreview(
  [null, 7, { id: 'only', kind: 'pc', x: 0, z: 0, asset_id: null }] as unknown as RoomComponent[],
  'ru',
);
check(
  'malformed preview label and SVG both count only the drawn device',
  malformedPreview.includes('aria-label="Предпросмотр комнаты: 1 устройство размещено в комнате 12 на 10 метров."') &&
    (malformedPreview.match(/class="wsh-pv-device"/g) ?? []).length === 1,
);

// Connection chip copy uses shared status keys in all locales
eq(connectionChipText('live', false, 'en').label, 'CONNECTED', 'EN connected label');
eq(connectionChipText('live', false, 'ru').hint, 'Подключено к живому потоку.', 'RU connected hint');
eq(connectionChipText('offline', true, 'kk').label, 'ОФЛАЙН · МАКЕТ', 'KK offline label');
eq(connectionChipText('reconnecting', false, 'ru').label, 'ПОДКЛЮЧЕНИЕ', 'RU connecting label');
eq(connectionChipText('reconnecting', true, 'kk').label, 'ҚАЙТА ҚОСЫЛУДА', 'KK reconnecting label');
check(
  'reconnecting hints are localized',
  connectionChipText('reconnecting', true, 'ru').hint === 'Живой поток недоступен. Показанные данные могут быть устаревшими.',
);

// Source guard: menu uses localization helpers and leaves raw titles as textContent/data
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const menu = fs.readFileSync(`${cwd}/src/ui/menu.ts`, 'utf8');
const i18n = fs.readFileSync(`${cwd}/src/ui/workspaceI18n.ts`, 'utf8');
check(
  'menu imports the workspace message helpers and shared t',
  menu.includes("from '../i18n'") && menu.includes("from './workspaceI18n'"),
);
const legacyLiterals = [
  'No saved spaces yet',
  'Loading saved rooms',
  'Data provenance',
  'Simulated office fixtures',
  'Local preview & redacted counts',
  'Skills & MCP setup guide',
  'Open room',
  'More rooms',
  'Workspace navigation',
  'Security workbench, workspace home',
  'Could not delete the space.',
  '>Settings<',
  '>Rooms<',
  '>Tools<',
  '>New space<',
];
check('menu removes old hardcoded English UI labels', legacyLiterals.every((literal) => !menu.includes(literal)));
check(
  'raw titles are rendered with textContent and never reassigned',
  menu.includes("querySelector<HTMLElement>('.wsh-room-name')!.textContent = space.title") &&
    !/\bspace\.(title|badge|meta)\s*=/.test(menu) &&
    !/\bspace\.(title|badge|meta)\s*=/.test(i18n),
);
check(
  'menu keeps keyboard focus and route hooks',
  menu.includes('restoreMenuFocus(root, previouslyFocused)') &&
    menu.includes('previouslyFocused') &&
    menu.includes('window.confirm(') &&
    menu.includes('mountGuideTrigger(triggerHost, panelHost, onClose)') &&
    menu.includes('startConnectionStatus(status)') &&
    menu.includes('disposeMenuGuide()'),
);
check('workspace helper never calls network/storage APIs', !/fetch\(|XMLHttpRequest|WebSocket|localStorage|navigator\.language/.test(i18n));

if (failures > 0) throw new Error(`${failures} workspace i18n check(s) failed`);
console.log('workspaceI18n: ok');
