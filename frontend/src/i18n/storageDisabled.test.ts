/**
 * Guards startup when localStorage is disabled/blocked: default English, no throw, in-memory
 * switching still works and document.lang still follows the active locale.
 * Run from `frontend/`: npm test -- i18n/storageDisabled
 */
import { getLocale, initI18n, setLocale, t, type StorageLike } from './index';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}

const blocked: StorageLike = {
  getItem() {
    throw new Error('localStorage is disabled');
  },
  setItem() {
    throw new Error('localStorage is disabled');
  },
};
const doc = { documentElement: { lang: 'de' } };

let result: string | null = null;
let threw = false;
try {
  result = initI18n({ document: doc, storage: blocked });
} catch {
  threw = true;
}
check('init with blocked storage does not throw', !threw);
check('init with blocked storage defaults to English', result === 'en' && getLocale() === 'en');
check('document.lang is set to English on init', doc.documentElement.lang === 'en');
check('English strings are active by default', t('button.close') === 'Close');

let switchThrew = false;
try {
  setLocale('ru');
} catch {
  switchThrew = true;
}
check('setLocale with blocked storage does not throw', !switchThrew);
check('in-memory locale still switches to Russian', getLocale() === 'ru');
check('document.lang follows the switch', doc.documentElement.lang === 'ru');
check('Russian strings are active after switch', t('button.close') === 'Закрыть');
setLocale('kk');
check('in-memory locale switches to Kazakh', getLocale() === 'kk' && doc.documentElement.lang === 'kk');
check('Kazakh strings are active after switch', t('button.close') === 'Жабу');

// No localStorage global at all in Node: helpers must also default safely.
let noStorageThrew = false;
try {
  setLocale('en');
} catch {
  noStorageThrew = true;
}
check('setLocale without a localStorage global does not throw', !noStorageThrew);

if (failures > 0) throw new Error(`${failures} disabled-storage check(s) failed`);
console.log('i18n storage disabled: ok');
