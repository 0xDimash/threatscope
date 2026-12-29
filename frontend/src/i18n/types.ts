/** Supported interface locales. Keep in sync with LOCALES in index.ts. */
export type Locale = 'en' | 'ru' | 'kk';

export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

/** Plural forms selected with Intl.PluralRules. `other` is required as the fallback form. */
export type PluralMessage = Partial<Record<PluralCategory, string>> & { other: string };

/** Plain text with `{placeholder}` tokens, or an Intl plural group. No HTML. */
export type Message = string | PluralMessage;

export type Messages = Record<string, Message>;

export type MessageParams = Record<string, string | number>;

/** Minimal browser shapes keep the state helpers testable without DOM globals. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DocumentElementLike {
  lang: string;
}

export interface DocumentLike {
  documentElement?: DocumentElementLike | null;
}
