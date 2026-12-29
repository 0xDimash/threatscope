/**
 * Scoped EN/RU/KK messages for the event investigation panel in the Network map.
 * Kept separate from the shared Room/map dictionaries so this panel owns its fixed copy.
 * Raw event fields, names, IDs, CVE summaries and server analysis/error text stay values.
 */
import { formatNumber, getLocale, type Locale } from '../i18n';
import type { MessageParams } from '../i18n/types';
import type { AttackPath, CveStatus } from '../data/api';

export const investigationEn = {
  'investigation.fromTo': 'From {from} to {target}',
  'investigation.on': 'On {target}',
  'investigation.reportedBy': 'Reported by {sensor}',
  'investigation.likelyPath': 'Likely path',
  'investigation.internet': 'Internet',
  'investigation.internetWithIp': 'Internet ({ip})',
  'investigation.pathCalculated': 'Calculated from the recorded links as the shortest route. Sensors did not see every step.',
  'investigation.alternates': 'Traffic may have used the redundant partner instead: {alternates}.',
  'investigation.couldBeAffected': 'Could also be affected',
  'investigation.nextTo': 'next to {device}',
  'investigation.noOtherDevice': 'No other device is linked to the path.',
  'investigation.path.noRoute': 'No recorded link leads from the source to the target.',
  'investigation.path.sourceUnknown': 'The source is an internal address that belongs to no known device.',
  'investigation.path.targetUnknown': 'The event names no known device as its target.',
  'investigation.vulnerabilityUsed': 'Vulnerability used',
  'investigation.cveStatus.vulnerable': 'Still open on this device',
  'investigation.cveStatus.patched': 'Patched on this device',
  'investigation.cveStatus.possible': 'Possibly open: the version is not confirmed',
  'investigation.cveStatus.not_listed': 'This version is not listed as affected',
  'investigation.cveStatus.unknown': 'Not known: check this device for CVEs first',
  'investigation.markPatched': 'Mark as patched on this device',
  'investigation.notPatched': 'Not patched after all',
  'investigation.noCve': 'The event names no CVE.',
  'investigation.analyse': 'Analyse',
  'investigation.analysing': 'Analysing…',
  'investigation.howDangerous': 'How dangerous, and what to do',
  'investigation.downloadReport': 'Download report',
  'investigation.danger': 'Danger: {level}',
  'investigation.aiWritten': 'Written by AI ({model}). Check before acting.',
  'investigation.unknownModel': 'unknown model',
  'investigation.rulesWritten': 'From built-in rules, not AI.',
} as const;

export type InvestigationMessageKey = keyof typeof investigationEn;
export type InvestigationDictionary = Readonly<Record<InvestigationMessageKey, string>>;

export const investigationRu: InvestigationDictionary = {
  'investigation.fromTo': 'От {from} к {target}',
  'investigation.on': 'На {target}',
  'investigation.reportedBy': 'Получено от: {sensor}',
  'investigation.likelyPath': 'Вероятный путь',
  'investigation.internet': 'Интернет',
  'investigation.internetWithIp': 'Интернет ({ip})',
  'investigation.pathCalculated': 'Рассчитано по записанным связям как кратчайший маршрут. Сенсоры видели не каждый шаг.',
  'investigation.alternates': 'Трафик мог пойти через резервного партнёра: {alternates}.',
  'investigation.couldBeAffected': 'Также может быть затронуто',
  'investigation.nextTo': 'рядом с {device}',
  'investigation.noOtherDevice': 'С путём не связано других устройств.',
  'investigation.path.noRoute': 'Нет записанной связи от источника к цели.',
  'investigation.path.sourceUnknown': 'Источник — внутренний адрес, не принадлежащий ни одному известному устройству.',
  'investigation.path.targetUnknown': 'Событие не указывает в качестве цели ни одно известное устройство.',
  'investigation.vulnerabilityUsed': 'Использованная уязвимость',
  'investigation.cveStatus.vulnerable': 'Всё ещё открыта на этом устройстве',
  'investigation.cveStatus.patched': 'Исправлено на этом устройстве',
  'investigation.cveStatus.possible': 'Возможно, открыта: версия не подтверждена',
  'investigation.cveStatus.not_listed': 'Эта версия не указана как уязвимая',
  'investigation.cveStatus.unknown': 'Неизвестно: сначала проверьте это устройство на CVE',
  'investigation.markPatched': 'Отметить как исправленную на этом устройстве',
  'investigation.notPatched': 'Всё-таки не исправлено',
  'investigation.noCve': 'Событие не указывает ни одной CVE.',
  'investigation.analyse': 'Проанализировать',
  'investigation.analysing': 'Анализ…',
  'investigation.howDangerous': 'Насколько опасно и что делать',
  'investigation.downloadReport': 'Скачать отчёт',
  'investigation.danger': 'Опасность: {level}',
  'investigation.aiWritten': 'Написано ИИ ({model}). Проверьте перед действием.',
  'investigation.unknownModel': 'неизвестная модель',
  'investigation.rulesWritten': 'По встроенным правилам, без ИИ.',
};

export const investigationKk: InvestigationDictionary = {
  'investigation.fromTo': '{from} бастауынан {target} мақсатына',
  'investigation.on': 'Мақсат: {target}',
  'investigation.reportedBy': 'Хабарлаған: {sensor}',
  'investigation.likelyPath': 'Ықтимал жол',
  'investigation.internet': 'Интернет',
  'investigation.internetWithIp': 'Интернет ({ip})',
  'investigation.pathCalculated': 'Жазылған байланыстар бойынша ең қысқа бағыт ретінде есептелді. Сенсорлар әр қадамды көрген жоқ.',
  'investigation.alternates': 'Трафик орнына резервтік серіктес арқылы өткен болуы мүмкін: {alternates}.',
  'investigation.couldBeAffected': 'Сондай-ақ әсер етуі мүмкін',
  'investigation.nextTo': '{device} жанында',
  'investigation.noOtherDevice': 'Жолмен басқа құрылғы байланыспаған.',
  'investigation.path.noRoute': 'Дереккөзден мақсатқа апаратын жазылған байланыс жоқ.',
  'investigation.path.sourceUnknown': 'Дереккөз — ешбір белгілі құрылғыға тиесілі емес ішкі мекенжай.',
  'investigation.path.targetUnknown': 'Оқиға мақсат ретінде ешбір белгілі құрылғыны көрсетпейді.',
  'investigation.vulnerabilityUsed': 'Пайдаланылған осалдық',
  'investigation.cveStatus.vulnerable': 'Бұл құрылғыда әлі ашық',
  'investigation.cveStatus.patched': 'Бұл құрылғыда түзетілген',
  'investigation.cveStatus.possible': 'Ашық болуы мүмкін: нұсқа расталмаған',
  'investigation.cveStatus.not_listed': 'Бұл нұсқа әсер ететіндер тізімінде жоқ',
  'investigation.cveStatus.unknown': 'Белгісіз: алдымен осы құрылғыны CVE бойынша тексеріңіз',
  'investigation.markPatched': 'Бұл құрылғыда түзетілген деп белгілеу',
  'investigation.notPatched': 'Түзетілген емес',
  'investigation.noCve': 'Оқиға ешбір CVE көрсетпейді.',
  'investigation.analyse': 'Талдау',
  'investigation.analysing': 'Талдалуда…',
  'investigation.howDangerous': 'Қаншалықты қауіпті және не істеу керек',
  'investigation.downloadReport': 'Есепті жүктеу',
  'investigation.danger': 'Қауіп: {level}',
  'investigation.aiWritten': 'AI жазды ({model}). Әрекет етпес бұрын тексеріңіз.',
  'investigation.unknownModel': 'белгісіз модель',
  'investigation.rulesWritten': 'Кіріктірілген ережелер бойынша, AI емес.',
};

export const INVESTIGATION_DICTIONARIES: Readonly<Record<Locale, InvestigationDictionary>> = {
  en: investigationEn,
  ru: investigationRu,
  kk: investigationKk,
};

function interpolate(template: string, locale: Locale, params: MessageParams | undefined): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match;
    const value = params[name];
    return typeof value === 'number' && Number.isFinite(value) ? formatNumber(value, locale) : String(value);
  });
}

/** Pure lookup with EN fallback; an injected partial dictionary lets tests exercise fallback. */
export function translateInvestigation(
  locale: Locale,
  key: InvestigationMessageKey,
  params?: MessageParams,
  dictionary: Partial<Record<InvestigationMessageKey, string>> = INVESTIGATION_DICTIONARIES[locale] ?? investigationEn,
): string {
  const active: Locale = locale === 'ru' || locale === 'kk' ? locale : 'en';
  const own = Object.prototype.hasOwnProperty.call(dictionary, key) ? dictionary[key] : undefined;
  return interpolate(own ?? investigationEn[key], active, params);
}

/** Active-locale translation for the investigation panel; plain text only, never HTML. */
export function investigationT(
  key: InvestigationMessageKey,
  params?: MessageParams,
  locale: Locale = getLocale(),
): string {
  return translateInvestigation(locale, key, params);
}

const PATH_PROBLEM_KEYS: Record<Exclude<AttackPath['status'], 'routed'>, InvestigationMessageKey> = {
  no_route: 'investigation.path.noRoute',
  source_unknown: 'investigation.path.sourceUnknown',
  target_unknown: 'investigation.path.targetUnknown',
};

export function investigationPathProblem(
  status: Exclude<AttackPath['status'], 'routed'>,
  locale: Locale = getLocale(),
): string {
  return translateInvestigation(locale, PATH_PROBLEM_KEYS[status]);
}

const CVE_STATUS_KEYS: Record<CveStatus, InvestigationMessageKey> = {
  vulnerable: 'investigation.cveStatus.vulnerable',
  patched: 'investigation.cveStatus.patched',
  possible: 'investigation.cveStatus.possible',
  not_listed: 'investigation.cveStatus.not_listed',
  unknown: 'investigation.cveStatus.unknown',
};

/** Known typed CVE statuses get a localized display label; unknown runtime values stay raw. */
export function investigationCveStatusLabel(status: unknown, locale: Locale = getLocale()): string {
  const raw = typeof status === 'string' ? status : status == null ? '' : String(status);
  const key = Object.prototype.hasOwnProperty.call(CVE_STATUS_KEYS, raw)
    ? CVE_STATUS_KEYS[raw as CveStatus]
    : undefined;
  return key ? translateInvestigation(locale, key) : raw;
}
