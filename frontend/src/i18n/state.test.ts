/**
 * Guards explicit init, document.lang, guarded persistence and subscription cleanup.
 * Run from `frontend/`: npm test -- i18n/state
 */
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  getLocale,
  initI18n,
  readStoredLocale,
  setLocale,
  subscribeLocale,
  t,
  writeStoredLocale,
  type StorageLike,
} from './index';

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

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string>; writes: number } {
  const data = { ...initial };
  return {
    data,
    writes: 0,
    getItem(key: string): string | null {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key: string, value: string): void {
      data[key] = value;
      this.writes += 1;
    },
  };
}

// A saved Kazakh preference is applied on explicit init, and document.lang is set then.
const storage = memoryStorage({ [LOCALE_STORAGE_KEY]: 'kk' });
const doc = { documentElement: { lang: 'fr' } };
eq(initI18n({ document: doc, storage }), 'kk', 'init reads stored Kazakh preference');
eq(doc.documentElement.lang, 'kk', 'init sets documentElement.lang');
eq(storage.writes, 0, 'init does not rewrite the stored preference');
eq(getLocale(), 'kk', 'getLocale returns the active locale');
eq(t('button.close'), 'Жабу', 't() uses the active locale');

// Change subscription, persistence and document.lang on switch.
const seen: string[] = [];
const unsubscribe = subscribeLocale((locale) => seen.push(locale));
eq(setLocale('ru'), 'ru', 'setLocale returns the new locale');
eq(doc.documentElement.lang, 'ru', 'setLocale updates documentElement.lang');
eq(storage.data[LOCALE_STORAGE_KEY], 'ru', 'setLocale persists only the UI locale key');
eq(Object.keys(storage.data), [LOCALE_STORAGE_KEY], 'no other storage keys are written');
eq(t('button.close'), 'Закрыть', 't() follows the switched locale');
eq(seen, ['ru'], 'subscriber is notified on change');
setLocale('ru');
eq(seen, ['ru'], 'setting the same locale does not notify again');

// A throwing subscriber cannot block later subscribers; cleanup stops delivery.
const seenAfterThrow: string[] = [];
const unsubscribeThrow = subscribeLocale(() => {
  throw new Error('subscriber failed');
});
const unsubscribeSecond = subscribeLocale((locale) => seenAfterThrow.push(locale));
setLocale('en');
eq(seen, ['ru', 'en'], 'first subscriber still notified');
eq(seenAfterThrow, ['en'], 'second subscriber notified despite first throwing');
unsubscribe();
unsubscribeThrow();
unsubscribeSecond();
setLocale('ru');
eq(seen, ['ru', 'en'], 'unsubscribed listener receives no further events');
eq(seenAfterThrow, ['en'], 'unsubscribed second listener receives no further events');
// Re-subscribe to verify cleanup did not remove the listener set itself.
const afterResub: string[] = [];
const unsubscribeResub = subscribeLocale((locale) => afterResub.push(locale));
setLocale('kk');
eq(afterResub, ['kk'], 'subscription works after prior cleanups');
unsubscribeResub();

// Re-init keeps the in-memory locale (storage-disabled session) and updates a new document.
const doc2 = { documentElement: { lang: '' } };
const blocked: StorageLike = {
  getItem() {
    throw new Error('SecurityError');
  },
  setItem() {
    throw new Error('SecurityError');
  },
};
eq(initI18n({ document: doc2, storage: blocked }), 'kk', 're-init keeps in-memory locale when storage is blocked');
eq(doc2.documentElement.lang, 'kk', 're-init applies lang to the bound document');
// Explicit locale through init switches and notifies (used by tests/preview helpers).
const initSeen: string[] = [];
const stopInit = subscribeLocale((locale) => initSeen.push(locale));
eq(initI18n({ locale: 'en', document: doc2, storage: blocked }), 'en', 'explicit init locale applies');
eq(initSeen, ['en'], 'explicit init locale notifies listeners');
eq(doc2.documentElement.lang, 'en', 'explicit init locale updates document.lang');
stopInit();

// Pure storage guards.
eq(readStoredLocale(null), DEFAULT_LOCALE, 'no storage defaults to English');
eq(readStoredLocale(memoryStorage()), 'en', 'missing preference defaults to English');
eq(readStoredLocale(memoryStorage({ [LOCALE_STORAGE_KEY]: 'de' })), 'en', 'unsupported stored locale falls back to English');
eq(readStoredLocale(memoryStorage({ [LOCALE_STORAGE_KEY]: 'ru' })), 'ru', 'supported stored locale is kept');
eq(readStoredLocale(blocked), 'en', 'throwing getItem falls back to English');
let writeThrew = false;
try {
  writeStoredLocale('ru', blocked);
} catch {
  writeThrew = true;
}
check('writeStoredLocale ignores blocked storage', !writeThrew);
const target = memoryStorage();
writeStoredLocale('kk', target);
writeStoredLocale('xx' as never, target);
eq(target.data[LOCALE_STORAGE_KEY], 'kk', 'writeStoredLocale stores only valid locales');

if (failures > 0) throw new Error(`${failures} i18n state check(s) failed`);
console.log('i18n state: ok');
