/**
 * Frontend localization foundation: typed EN/RU/KK messages, Intl plurals and numbers,
 * guarded localStorage preference, explicit document.lang init, and change subscriptions.
 *
 * Plain text only: `t()` returns text, never HTML. Render it with `textContent`; if an existing
 * innerHTML template needs a translated string, pass it through `escapeHtml()`.
 * Imported user records and raw labels are data, not message keys: never pass them through `t()`.
 * No network, egress or translation service is used here.
 */
import { en, type MessageKey } from './en';
import { ru } from './ru';
import { kk } from './kk';
import type {
  DocumentLike,
  Locale,
  Message,
  MessageParams,
  Messages,
  PluralCategory,
  PluralMessage,
  StorageLike,
} from './types';

export type { MessageKey } from './en';
export type {
  DocumentLike,
  Locale,
  Message,
  MessageParams,
  Messages,
  PluralCategory,
  StorageLike,
} from './types';

export interface LocaleInfo {
  readonly code: Locale;
  /** The language's own name, shown in the switcher in every locale. */
  readonly autonym: string;
  readonly englishName: string;
}

export const LOCALES: readonly LocaleInfo[] = [
  { code: 'en', autonym: 'English', englishName: 'English' },
  { code: 'ru', autonym: 'Русский', englishName: 'Russian' },
  { code: 'kk', autonym: 'Қазақша', englishName: 'Kazakh' },
];

export const DEFAULT_LOCALE: Locale = 'en';
/** The only preference stored by the localization layer. */
export const LOCALE_STORAGE_KEY = 'ts.ui.locale';

export const DICTIONARIES: Readonly<Record<Locale, Partial<Record<MessageKey, Message>>>> = {
  en,
  ru,
  kk,
};

export type TranslateFn = (key: MessageKey, params?: MessageParams) => string;

export interface InitOptions {
  /** Test or bootstrap override; normal startup reads the stored UI preference, else English. */
  locale?: Locale;
  document?: DocumentLike | null;
  storage?: StorageLike | null;
}

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'ru' || value === 'kk';
}

function safeLocale(locale: Locale): Locale {
  return isLocale(locale) ? locale : DEFAULT_LOCALE;
}

// ----- Intl formatting -----

const pluralRulesCache = new Map<Locale, Intl.PluralRules>();
const numberFormatCache = new Map<Locale, Intl.NumberFormat>();

function pluralRules(locale: Locale): Intl.PluralRules {
  let rules = pluralRulesCache.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralRulesCache.set(locale, rules);
  }
  return rules;
}

function numberFormat(locale: Locale): Intl.NumberFormat {
  let format = numberFormatCache.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale);
    numberFormatCache.set(locale, format);
  }
  return format;
}

/** Locale-aware number formatting, used for counts and any numeric placeholder. */
export function formatNumber(value: number, locale: Locale = getLocale()): string {
  return numberFormat(safeLocale(locale)).format(value);
}

// ----- message lookup and interpolation -----

function isPluralMessage(message: Message): message is PluralMessage {
  return typeof message === 'object' && message !== null && typeof message.other === 'string';
}

function pluralForm(message: PluralMessage, locale: Locale, count: number): string {
  const category = pluralRules(locale).select(count) as PluralCategory;
  return message[category] ?? message.other;
}

function formatParam(value: string | number, locale: Locale): string {
  if (typeof value === 'number' && Number.isFinite(value)) return numberFormat(locale).format(value);
  return String(value);
}

function interpolate(template: string, params: MessageParams | undefined, locale: Locale): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match;
    return formatParam(params[name], locale);
  });
}

function numericCount(params: MessageParams | undefined): number | null {
  const raw = params?.count;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function renderMessage(message: Message, locale: Locale, params: MessageParams | undefined): string {
  if (!isPluralMessage(message)) return interpolate(message, params, locale);
  const count = numericCount(params);
  const form = count === null ? message.other : pluralForm(message, locale, count);
  return interpolate(form, params, locale);
}

function lookupMessage(
  dictionary: Partial<Record<MessageKey, Message>>,
  key: MessageKey,
): Message | undefined {
  const own = Object.prototype.hasOwnProperty.call(dictionary, key) ? dictionary[key] : undefined;
  return own ?? (en as Messages)[key];
}

/**
 * Build a translator for one locale. Missing keys fall back to English, then to the key itself.
 * An optional partial dictionary lets callers/tests exercise that fallback without editing EN.
 */
export function createTranslator(
  locale: Locale,
  dictionary: Partial<Record<MessageKey, Message>> = DICTIONARIES[safeLocale(locale)],
): TranslateFn {
  const active = safeLocale(locale);
  return (key, params) => {
    const message = lookupMessage(dictionary, key);
    if (message === undefined) return String(key);
    return renderMessage(message, active, params);
  };
}

/** Pure translation against the shipped dictionaries (or an injected partial dictionary). */
export function translate(
  locale: Locale,
  key: MessageKey,
  params?: MessageParams,
  dictionary?: Partial<Record<MessageKey, Message>>,
): string {
  const active = safeLocale(locale);
  const source = dictionary ?? DICTIONARIES[active];
  const message = lookupMessage(source, key);
  if (message === undefined) return String(key);
  return renderMessage(message, active, params);
}

/** Plain-text escape helper for legacy innerHTML call sites only. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

// ----- guarded UI preference store -----

function defaultStorage(): StorageLike | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

function defaultDocument(): DocumentLike | null {
  return (globalThis as { document?: DocumentLike | null }).document ?? null;
}

/** Read the stored UI language; corrupt, unavailable or blocked storage falls back to English. */
export function readStoredLocale(storage: StorageLike | null = defaultStorage()): Locale {
  if (!storage) return DEFAULT_LOCALE;
  try {
    const raw = storage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(raw) ? raw : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

/** Persist only the UI language; write failures are ignored so the in-memory locale still works. */
export function writeStoredLocale(
  locale: Locale,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage || !isLocale(locale)) return;
  try {
    storage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    /* localStorage may be disabled, private or full: keep the session locale only */
  }
}

// ----- active locale, init and subscription -----

let activeLocale: Locale = DEFAULT_LOCALE;
let initialized = false;
let boundDocument: DocumentLike | null = null;
let boundStorage: StorageLike | null = null;
const listeners = new Set<(locale: Locale) => void>();

function applyDocumentLang(): void {
  const root = boundDocument?.documentElement;
  if (root) root.lang = activeLocale;
}

function notifyLocale(): void {
  for (const listener of [...listeners]) {
    try {
      listener(activeLocale);
    } catch {
      /* a failing subscriber must not break the switch or other subscribers */
    }
  }
}

/**
 * Explicit startup init: reads the saved UI preference (default English) and writes
 * `document.documentElement.lang`. Calling it again updates the bound document/lang without
 * discarding an in-memory locale when storage is disabled.
 */
export function initI18n(options: InitOptions = {}): Locale {
  if (options.document !== undefined) {
    boundDocument = options.document;
  } else if (!initialized) {
    boundDocument = defaultDocument();
  }
  if (options.storage !== undefined) {
    boundStorage = options.storage;
  } else if (!initialized) {
    boundStorage = defaultStorage();
  }

  if (!initialized) {
    activeLocale = isLocale(options.locale) ? options.locale : readStoredLocale(boundStorage);
    initialized = true;
  } else if (isLocale(options.locale) && options.locale !== activeLocale) {
    activeLocale = options.locale;
    writeStoredLocale(activeLocale, boundStorage);
    notifyLocale();
  }
  applyDocumentLang();
  return activeLocale;
}

export function getLocale(): Locale {
  return activeLocale;
}

/** Switch language, persist the UI preference (guarded), update document.lang and notify. */
export function setLocale(next: Locale): Locale {
  if (!isLocale(next)) return activeLocale;
  const changed = next !== activeLocale;
  activeLocale = next;
  writeStoredLocale(activeLocale, initialized ? boundStorage : defaultStorage());
  if (boundDocument) applyDocumentLang();
  if (changed) notifyLocale();
  return activeLocale;
}

/** Subscribe to locale changes; returns an unsubscribe function for cleanup. */
export function subscribeLocale(listener: (locale: Locale) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Typed translation against the active locale. Returns plain text, never HTML. */
export function t(key: MessageKey, params?: MessageParams): string {
  return translate(activeLocale, key, params);
}
