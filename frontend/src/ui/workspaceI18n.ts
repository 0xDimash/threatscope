/**
 * Workspace-home-only UI copy and locale-aware helpers missing from the shared i18n foundation.
 * Raw space titles, metadata and unknown backend badge values are data and are never translated.
 */
import {
  escapeHtml,
  formatNumber,
  getLocale,
  translate,
  type Locale,
} from '../i18n';
import type { RoomComponent } from '../scene/componentKinds';
import type { Link } from './connectionState';
import { previewDeviceCount, previewPlacedCount, renderRoomPreview } from './workspacePreview';

type WorkspacePlural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type WorkspaceMessage = string | WorkspacePlural;

const en = {
  brandAria: 'ThreatScope 3D Security workbench, workspace home',
  sideAria: 'Workspace navigation',
  moreRoomsAria: 'More rooms',
  openRoomCue: 'Open room',
  overviewAria: 'Workspace overview',
  statRooms: 'Rooms',
  statDevices: 'Devices',
  statTypes: 'Device types',
  colRoom: 'Room',
  colDevices: 'Devices',
  colState: 'State',
  colActions: 'Actions',
  openAction: 'Open',
  guideDemoTitle: 'Guided demo',
  guideDemoBody: 'Walk through the room, city and log workflows in the interactive guide.',
  toolCityDesc: 'Fictional campus',
  toolBuildingDesc: '40-floor office',
  stateNew: 'New',
  stateBuiltIn: 'Built-in',
  stateCustom: 'Custom',
  stateShared: 'Shared',
  stateCached: 'Cached',
  provenanceLive: 'Rooms from backend. City and Building are synthetic demos.',
  provenanceOffline: 'Rooms from bundled demo (backend unavailable). City and Building are synthetic demos.',
  provenancePending: 'City and Building are synthetic demos.',
  provenanceSummary:
    'Rooms read backend state (offline: bundled mock). City and Building are synthetic; Logs stay local; AI is a setup guide.',
  previewEmptyAria: 'Room plan preview: an empty 12 by 10 metre room.',
  previewDevicesAria: {
    one: 'Room preview: {count} device placed in a 12 by 10 metre room.',
    other: 'Room preview: {count} devices placed in a 12 by 10 metre room.',
  },
  previewGenericAria: 'Generic room silhouette; layout coordinates are unavailable.',
} satisfies Record<string, WorkspaceMessage>;

export type WorkspaceKey = keyof typeof en;

const ru: Record<WorkspaceKey, WorkspaceMessage> = {
  brandAria: 'ThreatScope 3D — рабочая среда безопасности, главная страница рабочего пространства',
  sideAria: 'Навигация по рабочему пространству',
  moreRoomsAria: 'Другие комнаты',
  openRoomCue: 'Открыть комнату',
  overviewAria: 'Обзор рабочего пространства',
  statRooms: 'Комнаты',
  statDevices: 'Устройства',
  statTypes: 'Типы устройств',
  colRoom: 'Комната',
  colDevices: 'Устройства',
  colState: 'Статус',
  colActions: 'Действия',
  openAction: 'Открыть',
  guideDemoTitle: 'Пошаговое демо',
  guideDemoBody: 'Пройдите сценарии комнаты, города и журналов в интерактивном руководстве.',
  toolCityDesc: 'Вымышленный кампус',
  toolBuildingDesc: 'Офис на 40 этажей',
  stateNew: 'Новое',
  stateBuiltIn: 'Встроенное',
  stateCustom: 'Пользовательское',
  stateShared: 'Общее',
  stateCached: 'В кэше',
  provenanceLive: 'Комнаты — из бэкенда. Город и здание — синтетические демо.',
  provenanceOffline: 'Комнаты — из встроенного демо (бэкенд недоступен). Город и здание — синтетические демо.',
  provenancePending: 'Город и здание — синтетические демо.',
  provenanceSummary:
    'Комнаты читают состояние бэкенда (офлайн: встроенный макет). Город и здание синтетические; журналы остаются локальными; ИИ — руководство по настройке.',
  previewEmptyAria: 'Предпросмотр плана комнаты: пустая комната 12 на 10 метров.',
  previewDevicesAria: {
    one: 'Предпросмотр комнаты: {count} устройство размещено в комнате 12 на 10 метров.',
    few: 'Предпросмотр комнаты: {count} устройства размещено в комнате 12 на 10 метров.',
    many: 'Предпросмотр комнаты: {count} устройств размещено в комнате 12 на 10 метров.',
    other: 'Предпросмотр комнаты: {count} устройства размещено в комнате 12 на 10 метров.',
  },
  previewGenericAria: 'Общий силуэт комнаты; координаты компоновки недоступны.',
};

const kk: Record<WorkspaceKey, WorkspaceMessage> = {
  brandAria: 'ThreatScope 3D — қауіпсіздік жұмыс ортасы, жұмыс кеңістігінің басты беті',
  sideAria: 'Жұмыс кеңістігі бойынша навигация',
  moreRoomsAria: 'Басқа бөлмелер',
  openRoomCue: 'Бөлмені ашу',
  overviewAria: 'Жұмыс кеңістігіне шолу',
  statRooms: 'Бөлмелер',
  statDevices: 'Құрылғылар',
  statTypes: 'Құрылғы түрлері',
  colRoom: 'Бөлме',
  colDevices: 'Құрылғылар',
  colState: 'Күйі',
  colActions: 'Әрекеттер',
  openAction: 'Ашу',
  guideDemoTitle: 'Қадамдық демо',
  guideDemoBody: 'Интерактивті нұсқаулықта бөлме, қала және журнал сценарийлерін өтіңіз.',
  toolCityDesc: 'Ойдан шығарылған кампус',
  toolBuildingDesc: '40 қабатты кеңсе',
  stateNew: 'Жаңа',
  stateBuiltIn: 'Кіріктірілген',
  stateCustom: 'Пайдаланушылық',
  stateShared: 'Ортақ',
  stateCached: 'Кэштегі',
  provenanceLive: 'Бөлмелер бэкендден. Қала мен ғимарат — синтетикалық демо.',
  provenanceOffline: 'Бөлмелер кіріктірілген демодан (бэкенд қолжетімсіз). Қала мен ғимарат — синтетикалық демо.',
  provenancePending: 'Қала мен ғимарат — синтетикалық демо.',
  provenanceSummary:
    'Бөлмелер бэкенд күйін оқиды (офлайн: кіріктірілген макет). Қала мен ғимарат синтетикалық; журналдар жергілікті болып қалады; AI — баптау нұсқаулығы.',
  previewEmptyAria: 'Бөлме жоспарының алдын ала қарауы: 12×10 метрлік бос бөлме.',
  previewDevicesAria: {
    one: 'Бөлме алдын ала қарауы: 12×10 метрлік бөлмеде {count} құрылғы орналастырылған.',
    other: 'Бөлме алдын ала қарауы: 12×10 метрлік бөлмеде {count} құрылғы орналастырылған.',
  },
  previewGenericAria: 'Жалпы бөлме сұлбасы; орналасу координаттары қолжетімсіз.',
};

export const WORKSPACE_MESSAGES: Record<Locale, Record<WorkspaceKey, WorkspaceMessage>> = {
  en,
  ru,
  kk,
};

function isPlural(message: WorkspaceMessage): message is WorkspacePlural {
  return typeof message === 'object' && message !== null && typeof message.other === 'string';
}

function renderMessage(
  message: WorkspaceMessage,
  locale: Locale,
  params: Record<string, string | number> | undefined,
): string {
  let template: string;
  if (!isPlural(message)) {
    template = message;
  } else {
    const raw = params?.count;
    const count =
      typeof raw === 'number' && Number.isFinite(raw)
        ? raw
        : typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw))
          ? Number(raw)
          : null;
    const form = count === null ? message.other : message[new Intl.PluralRules(locale).select(count)] ?? message.other;
    template = form;
  }
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match;
    const value = params[name];
    return typeof value === 'number' && Number.isFinite(value) ? formatNumber(value, locale) : String(value);
  });
}

function safeWorkspaceLocale(locale: Locale): Locale {
  return locale === 'en' || locale === 'ru' || locale === 'kk' ? locale : 'en';
}

/** Pure workspace-local message lookup for tests and callers with an explicit locale. */
export function workspaceTranslate(
  locale: Locale,
  key: WorkspaceKey,
  params?: Record<string, string | number>,
): string {
  const active = safeWorkspaceLocale(locale);
  const message = WORKSPACE_MESSAGES[active][key] ?? en[key];
  return renderMessage(message, active, params);
}

/** Workspace-local message lookup for the active UI locale. */
export function workspaceT(
  key: WorkspaceKey,
  params?: Record<string, string | number>,
  locale: Locale = getLocale(),
): string {
  return workspaceTranslate(locale, key, params);
}

export type RoomsSourceKind = 'pending' | 'backend' | 'bundled';

/** Concise visible provenance, conditional on where the room list actually came from. */
export function workspaceProvenanceText(source: RoomsSourceKind, locale: Locale = getLocale()): string {
  const key = source === 'bundled' ? 'provenanceOffline' : source === 'backend' ? 'provenanceLive' : 'provenancePending';
  return workspaceTranslate(locale, key);
}

export function spaceCountLabel(count: number, locale: Locale = getLocale()): string {
  return translate(locale, 'workspace.spaceCount', { count });
}

export function deviceCountLabel(count: number, locale: Locale = getLocale()): string {
  return translate(locale, 'building.devicesCount', { count });
}

/** Compact dashboard figure: locale-formatted number, or an em dash when the value is unknown. */
export function workspaceStatValue(value: number | null, locale: Locale = getLocale()): string {
  return value === null || !Number.isFinite(value) ? '—' : formatNumber(value, locale);
}

const BADGE_KEYS: Record<string, WorkspaceKey> = {
  New: 'stateNew',
  'Built-in': 'stateBuiltIn',
  Custom: 'stateCustom',
  Shared: 'stateShared',
  Cached: 'stateCached',
};

/** Translate known UI status badges; preserve an unknown backend badge verbatim. */
export function spaceStateLabel(
  space: { badge?: string; custom?: boolean },
  locale: Locale = getLocale(),
): string {
  const badge = space.badge?.trim();
  if (badge === 'Local') return translate(locale, 'provenance.localTag');
  if (badge && Object.prototype.hasOwnProperty.call(BADGE_KEYS, badge)) {
    return workspaceTranslate(locale, BADGE_KEYS[badge]);
  }
  if (badge) return badge;
  return workspaceTranslate(locale, space.custom ? 'stateCustom' : 'stateBuiltIn');
}

export function roomAriaLabel(
  space: {
    title: string;
    components?: readonly RoomComponent[];
    meta?: string;
    badge?: string;
    custom?: boolean;
  },
  locale: Locale = getLocale(),
): string {
  const count = previewDeviceCount(space.components, space.meta);
  const countLabel = count === null ? null : deviceCountLabel(count, locale);
  const state = spaceStateLabel(space, locale);
  const meta = countLabel ? `${countLabel}, ${state}` : state;
  return translate(locale, 'workspace.openSpaceAria', { name: space.title, meta });
}

export function workspaceSummaryLabel(
  spaces: ReadonlyArray<{ components?: readonly RoomComponent[]; meta?: string }>,
  locale: Locale = getLocale(),
): string {
  const rooms = translate(locale, 'building.roomsCount', { count: spaces.length });
  if (spaces.length === 0) return rooms;
  const counts = spaces.map((space) => previewDeviceCount(space.components, space.meta));
  if (counts.some((count) => count === null)) return rooms;
  const total = counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  return `${rooms} · ${deviceCountLabel(total, locale)}`;
}

/** Keep the real SVG preview from workspacePreview.ts, but localize its accessible label. */
export function localizedRoomPreview(
  components: readonly RoomComponent[] | undefined,
  locale: Locale = getLocale(),
): string {
  const svg = renderRoomPreview(components);
  const placed = previewPlacedCount(components);
  const label = Array.isArray(components)
    ? placed === 0
      ? workspaceTranslate(locale, 'previewEmptyAria')
      : workspaceTranslate(locale, 'previewDevicesAria', { count: placed })
    : workspaceTranslate(locale, 'previewGenericAria');
  return svg.replace(/aria-label="[^"]*"/, `aria-label="${escapeHtml(label)}"`);
}

export function connectionChipText(
  link: Link,
  connectedBefore: boolean,
  locale: Locale = getLocale(),
): { label: string; hint: string } {
  if (link === 'live') {
    return {
      label: translate(locale, 'status.connected'),
      hint: translate(locale, 'status.connectedHint'),
    };
  }
  if (link === 'offline') {
    return {
      label: translate(locale, 'status.offlineMock'),
      hint: translate(locale, 'status.offlineHint'),
    };
  }
  return {
    label: translate(locale, connectedBefore ? 'status.reconnecting' : 'status.connecting'),
    hint: translate(locale, 'status.reconnectingHint'),
  };
}
