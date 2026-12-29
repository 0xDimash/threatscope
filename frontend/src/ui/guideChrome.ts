/**
 * Tiny eager Guide chrome copy: trigger, loading, failure and retry only.
 *
 * The full panel prose stays in the lazy `guideMessages` dictionaries. Keys shared with
 * `guideMessages` are kept identical across EN/RU/KK (`productGuide.test.ts` enforces parity).
 */
import { getLocale, type Locale } from '../i18n';

export type GuideChromeKey =
  | 'pg.trigger'
  | 'pg.triggerOpenAria'
  | 'pg.triggerCloseAria'
  | 'pg.title'
  | 'pg.guideLoading'
  | 'pg.guideLoadError'
  | 'pg.guideRetry';

export const GUIDE_CHROME: Readonly<Record<Locale, Readonly<Record<GuideChromeKey, string>>>> = {
  en: {
    'pg.trigger': 'Guide',
    'pg.triggerOpenAria': 'Open investigation guide',
    'pg.triggerCloseAria': 'Close investigation guide',
    'pg.title': 'Guided investigation',
    'pg.guideLoading': 'Loading guide…',
    'pg.guideLoadError': 'The guide could not load. Check your connection and try again.',
    'pg.guideRetry': 'Try again',
  },
  ru: {
    'pg.trigger': 'Руководство',
    'pg.triggerOpenAria': 'Открыть руководство по расследованию',
    'pg.triggerCloseAria': 'Закрыть руководство по расследованию',
    'pg.title': 'Пошаговое расследование',
    'pg.guideLoading': 'Загрузка руководства…',
    'pg.guideLoadError': 'Не удалось загрузить руководство. Проверьте подключение и попробуйте снова.',
    'pg.guideRetry': 'Повторить',
  },
  kk: {
    'pg.trigger': 'Нұсқаулық',
    'pg.triggerOpenAria': 'Тергеу нұсқаулығын ашу',
    'pg.triggerCloseAria': 'Тергеу нұсқаулығын жабу',
    'pg.title': 'Қадамдық тергеу',
    'pg.guideLoading': 'Нұсқаулық жүктелуде…',
    'pg.guideLoadError': 'Нұсқаулықты жүктеу мүмкін болмады. Байланысты тексеріп, қайталап көріңіз.',
    'pg.guideRetry': 'Қайталау',
  },
};

export function guideChromeText(key: GuideChromeKey, locale: Locale = getLocale()): string {
  const active: Locale = locale === 'ru' || locale === 'kk' ? locale : 'en';
  return GUIDE_CHROME[active][key] ?? GUIDE_CHROME.en[key] ?? key;
}
