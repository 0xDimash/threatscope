/**
 * Guards the localization foundation: exact EN/RU/KK key parity, placeholder parity, valid
 * plural forms, Intl count formatting, missing-key fallback, plain-text/no-HTML output and
 * escaping. Run from `frontend/`: npm test -- i18n/messages
 */
import { en } from './en';
import { ru } from './ru';
import { kk } from './kk';
import {
  DICTIONARIES,
  LOCALE_STORAGE_KEY,
  LOCALES,
  createTranslator,
  escapeHtml,
  formatNumber,
  isLocale,
  translate,
  type Locale,
  type Message,
  type MessageKey,
} from './index';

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
const keys = (dict: Record<string, Message>): string[] => Object.keys(dict).sort();
const placeholders = (text: string): string[] =>
  [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]))].sort();
function allStrings(message: Message): string[] {
  return typeof message === 'string' ? [message] : Object.values(message).filter((v): v is string => typeof v === 'string');
}

// Exact key parity
const enKeys = keys(en);
const ruKeys = keys(ru);
const kkKeys = keys(kk);
check('EN dictionary is non-empty', enKeys.length > 0);
eq(JSON.stringify(ruKeys), JSON.stringify(enKeys), 'RU has exactly the EN keys');
eq(JSON.stringify(kkKeys), JSON.stringify(enKeys), 'KK has exactly the EN keys');
eq(
  JSON.stringify(Object.keys(DICTIONARIES).sort()),
  JSON.stringify(LOCALES.map((info) => info.code).sort()),
  'LOCALES matches shipped dictionaries',
);
eq(
  JSON.stringify(LOCALES.map((info) => info.autonym)),
  JSON.stringify(['English', 'Русский', 'Қазақша']),
  'locale autonyms are in their own language',
);
check('every shipped locale passes isLocale', LOCALES.every((info) => isLocale(info.code)));
check('unknown locale is rejected', !isLocale('de') && !isLocale(null) && !isLocale('EN'));

// Every value is a non-empty string or a valid plural group with parity
for (const locale of ['en', 'ru', 'kk'] as const) {
  const dict = DICTIONARIES[locale] as Record<string, Message>;
  const problems: string[] = [];
  for (const key of enKeys) {
    const message = dict[key];
    const isPluralEn = typeof en[key as MessageKey] === 'object';
    if ((typeof message === 'object') !== isPluralEn) problems.push(`${key}: shape differs from EN`);
    if (typeof message === 'string') {
      if (!message.trim()) problems.push(`${key}: empty string`);
      if (/[<>]/.test(message)) problems.push(`${key}: contains HTML/angle bracket`);
    } else if (typeof message === 'object') {
      if (typeof message.other !== 'string' || !message.other.trim()) problems.push(`${key}: missing other form`);
      for (const [form, text] of Object.entries(message)) {
        if (typeof text !== 'string' || !text.trim()) problems.push(`${key}.${form}: empty form`);
        else if (/[<>]/.test(text)) problems.push(`${key}.${form}: contains HTML/angle bracket`);
      }
    }
  }
  check(`${locale} messages are non-empty plain text with matching shapes`, problems.length === 0, problems.join('; '));
}

// Placeholder parity: same placeholder names appear in EN/RU/KK for each message.
for (const locale of ['ru', 'kk'] as const) {
  const dict = DICTIONARIES[locale] as Record<string, Message>;
  const problems: string[] = [];
  for (const key of enKeys) {
    const enTexts = allStrings(en[key as MessageKey]);
    const actualTexts = allStrings(dict[key]);
    const expected = [...new Set(enTexts.flatMap(placeholders))].sort();
    const actual = [...new Set(actualTexts.flatMap(placeholders))].sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      problems.push(`${key}: [${actual.join(',')}] vs [${expected.join(',')}]`);
    }
    for (const text of actualTexts) {
      for (const name of expected) {
        if (enTexts.some((enText) => enText.includes(`{${name}}`)) && typeof dict[key] === 'string' && !text.includes(`{${name}}`)) {
          problems.push(`${key}: missing {${name}}`);
        }
      }
    }
  }
  check(`${locale} placeholders match EN`, problems.length === 0, problems.join('; '));
}
{
  const problems: string[] = [];
  for (const key of enKeys) {
    if (typeof en[key as MessageKey] !== 'object') continue;
    for (const locale of ['en', 'ru', 'kk'] as const) {
      const message = (DICTIONARIES[locale] as Record<string, Message>)[key];
      if (typeof message === 'object') {
        for (const [form, text] of Object.entries(message)) {
          if (!text.includes('{count}')) problems.push(`${locale} ${key}.${form}`);
        }
      }
    }
  }
  check('every plural form keeps {count}', problems.length === 0, problems.join('; '));
}

// Plural selection via Intl.PluralRules
eq(translate('en', 'workspace.spaceCount', { count: 1 }), '1 space', 'EN one space');
eq(translate('en', 'workspace.spaceCount', { count: 2 }), '2 spaces', 'EN two spaces');
eq(translate('en', 'logs.recordsCount', { count: 0 }), '0 records', 'EN zero records');
eq(translate('ru', 'workspace.spaceCount', { count: 1 }), '1 пространство', 'RU one space');
eq(translate('ru', 'workspace.spaceCount', { count: 2 }), '2 пространства', 'RU few spaces');
eq(translate('ru', 'workspace.spaceCount', { count: 5 }), '5 пространств', 'RU many spaces');
eq(translate('ru', 'workspace.spaceCount', { count: 21 }), '21 пространство', 'RU 21 space');
eq(translate('ru', 'workspace.spaceCount', { count: 22 }), '22 пространства', 'RU 22 spaces');
eq(translate('ru', 'workspace.spaceCount', { count: 11 }), '11 пространств', 'RU 11 spaces');
eq(translate('kk', 'building.devicesCount', { count: 1 }), '1 құрылғы', 'KK one device');
eq(translate('kk', 'building.devicesCount', { count: 7 }), '7 құрылғы', 'KK seven devices');
eq(translate('ru', 'building.floorsCount', { count: 3 }), '3 этажа', 'RU three floors');
eq(translate('kk', 'building.floorsCount', { count: 10 }), '10 қабат', 'KK ten floors');
eq(translate('ru', 'logs.recordsCount', { count: 1 }), '1 запись', 'RU one record');
eq(translate('ru', 'logs.recordsCount', { count: 2 }), '2 записи', 'RU two records');
eq(translate('ru', 'logs.recordsCount', { count: 5 }), '5 записей', 'RU five records');

// Count formatting via Intl.NumberFormat (including locale grouping)
eq(formatNumber(1234, 'en'), new Intl.NumberFormat('en').format(1234), 'formatNumber EN matches Intl');
eq(formatNumber(1234, 'ru'), new Intl.NumberFormat('ru').format(1234), 'formatNumber RU matches Intl');
eq(formatNumber(1234, 'kk'), new Intl.NumberFormat('kk').format(1234), 'formatNumber KK matches Intl');
eq(
  translate('en', 'logs.recordsCount', { count: 1234 }),
  `${new Intl.NumberFormat('en').format(1234)} records`,
  'EN count formatted by Intl',
);
eq(
  translate('ru', 'logs.recordsCount', { count: 1234 }),
  `${new Intl.NumberFormat('ru').format(1234)} записи`,
  'RU count formatted by Intl and picks few/many form',
);
eq(
  translate('kk', 'logs.recordsCount', { count: 1234 }),
  `${new Intl.NumberFormat('kk').format(1234)} жазба`,
  'KK count formatted by Intl',
);
eq(translate('en', 'logs.recordsCount', {}), '{count} records', 'missing count uses other form and keeps placeholder');
check('non-finite count does not throw', translate('en', 'logs.recordsCount', { count: Number.NaN }).includes('record'));

// Interpolation + fallback
eq(translate('en', 'workspace.editSpaceAria', { name: 'HQ' }), 'Edit HQ', 'placeholder interpolation');
eq(translate('en', 'workspace.deleteConfirm', { name: 'HQ' }), 'Delete “HQ”? This cannot be undone.', 'curly quotes preserved');
eq(translate('en', 'workspace.editSpaceAria', {}), 'Edit {name}', 'missing placeholder stays visible');
eq(translate('en', 'workspace.editSpaceAria', { name: 'HQ', extra: 'x' }), 'Edit HQ', 'extra params ignored');

const partialRu: Partial<Record<MessageKey, Message>> = { 'nav.workspace': 'Тестовое пространство' };
const partial = createTranslator('ru', partialRu);
eq(partial('nav.workspace'), 'Тестовое пространство', 'partial dictionary uses its own message');
eq(partial('nav.logs'), en['nav.logs'], 'missing locale key falls back to English');
eq(translate('ru', 'nav.workspace', undefined, {}), en['nav.workspace'], 'empty dictionary falls back to English');
const loose = createTranslator('en') as (key: string, params?: Record<string, string | number>) => string;
eq(loose('no.such.key'), 'no.such.key', 'unknown key returns the key instead of throwing');
eq(translate('xx' as Locale, 'button.close'), 'Close', 'unknown locale falls back to English');
eq(translate('en', 'nav.workspaceShort'), 'Workspace', 'EN compact workspace label');
eq(translate('ru', 'nav.workspaceShort'), 'Обзор', 'RU compact workspace label');
eq(translate('kk', 'nav.workspaceShort'), 'Шолу', 'KK compact workspace label');
eq(translate('ru', 'settings.footer', { version: 'v0.13.0' }), 'ThreatScope 3D v0.13.0 · дипломный прототип', 'placeholder with dots/numbers');
eq(
  translate('kk', 'building.ready', { model: 'Aster Tower', floors: '10 қабат' }),
  'Синтетикалық демо дайын: Aster Tower · 10 қабат.',
  'multiple placeholders',
);

// No HTML output; plain text and explicit escaping helper for legacy innerHTML sites
const injected = translate('en', 'workspace.editSpaceAria', { name: '<img src=x onerror=alert(1)>' });
eq(injected, 'Edit <img src=x onerror=alert(1)>', 't() keeps placeholder values as plain text');
eq(escapeHtml(injected), 'Edit &lt;img src=x onerror=alert(1)&gt;', 'escapeHtml escapes angle brackets');
eq(escapeHtml(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;', 'escapeHtml escapes all five HTML characters');
eq(LOCALE_STORAGE_KEY, 'ts.ui.locale', 'only the UI locale key is defined');

// Source guard: no HTML sinks and no network egress in the i18n/switcher foundation
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const i18nSources: Array<[string, string]> = [
  ['src/i18n/index.ts', fs.readFileSync(`${cwd}/src/i18n/index.ts`, 'utf8')],
  ['src/i18n/en.ts', fs.readFileSync(`${cwd}/src/i18n/en.ts`, 'utf8')],
  ['src/i18n/ru.ts', fs.readFileSync(`${cwd}/src/i18n/ru.ts`, 'utf8')],
  ['src/i18n/kk.ts', fs.readFileSync(`${cwd}/src/i18n/kk.ts`, 'utf8')],
  ['src/ui/languageSwitcher.ts', fs.readFileSync(`${cwd}/src/ui/languageSwitcher.ts`, 'utf8')],
];
for (const [name, source] of i18nSources) {
  check(`${name}: no innerHTML/outerHTML/insertAdjacentHTML sink`, !/\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(/.test(source));
  check(`${name}: no network or translation service`, !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|https?:\/\//.test(source));
}
check('i18n core does not touch DOM at import time', !/^document\./m.test(i18nSources[0][1]));

if (failures > 0) throw new Error(`${failures} i18n message check(s) failed`);
console.log('i18n messages: ok');
