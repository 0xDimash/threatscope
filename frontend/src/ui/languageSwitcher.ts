/**
 * Standalone accessible language selector. Not wired into any existing page yet.
 *
 * Uses a native <select> (keyboard, Home/End, typeahead and mobile picker for free) and shows
 * every language under its own autonym: English, Русский, Қазақша. Call `initI18n()` once at
 * startup before mounting; the switcher subscribes to locale changes and removes its listener
 * and DOM node on `dispose()`. Import `./languageSwitcher.css` from the host entry (kept out of
 * this module so the Node test runner can import it without a CSS bundler output path).
 */
import {
  LOCALES,
  getLocale,
  isLocale,
  setLocale,
  subscribeLocale,
  t,
  type Locale,
} from '../i18n';

export interface LanguageSwitcherOptions {
  /** Override the select id (useful for label/aria-controls integration). */
  id?: string;
  /** Keep the label programmatically associated but visually hidden (row already names it). */
  hideLabel?: boolean;
}

export interface LanguageSwitcherHandle {
  element: HTMLDivElement;
  select: HTMLSelectElement;
  dispose(): void;
}

let instanceCount = 0;

export function mountLanguageSwitcher(
  host: HTMLElement,
  options: LanguageSwitcherOptions = {},
): LanguageSwitcherHandle {
  instanceCount += 1;
  const id = options.id ?? `ts-language-${instanceCount}`;

  const root = document.createElement('div');
  root.className = 'ts-lang';

  const label = document.createElement('label');
  label.className = options.hideLabel ? 'ts-lang-label ts-lang-label-hidden' : 'ts-lang-label';
  label.htmlFor = id;
  label.textContent = t('locale.label');

  const select = document.createElement('select');
  select.id = id;
  select.className = 'ts-lang-select';
  select.name = 'language';
  select.setAttribute('aria-label', t('locale.switchAria'));

  for (const info of LOCALES) {
    const option = document.createElement('option');
    option.value = info.code;
    option.lang = info.code;
    option.textContent = info.autonym;
    select.append(option);
  }

  const sync = (locale: Locale): void => {
    select.value = locale;
    label.textContent = t('locale.label');
    select.setAttribute('aria-label', t('locale.switchAria'));
    select.title = t('locale.preferenceNote');
    root.dataset.locale = locale;
  };

  const onChange = (): void => {
    if (isLocale(select.value)) setLocale(select.value);
  };

  select.addEventListener('change', onChange);
  sync(getLocale());
  const unsubscribe = subscribeLocale(sync);

  root.append(label, select);
  host.append(root);

  let disposed = false;
  return {
    element: root,
    select,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      select.removeEventListener('change', onChange);
      root.remove();
    },
  };
}
