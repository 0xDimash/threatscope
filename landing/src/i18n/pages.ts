/**
 * Makes the Russian and Kazakh pages from index.html, at build time and on the dev server, so there is
 * one page to edit. A sentence that was changed in index.html but not in the translations stops the build.
 */
import { kk } from './kk';
import { ru } from './ru';

export const PAGES = {
  ru: { text: ru, short: 'РУС', locale: 'ru_RU' },
  kk: { text: kk, short: 'ҚАЗ', locale: 'kk_KZ' },
} as const;
export type Translated = keyof typeof PAGES;

const SITE = 'https://threatscope.dpdns.org/';
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function translate(html: string, lang: Translated): string {
  const { text, short, locale } = PAGES[lang];
  const swap = (from: string | RegExp, to: string): void => {
    const next = html.replace(from, () => to);
    if (next === html) throw new Error(`index.html no longer contains ${from}, needed for the ${lang} page`);
    html = next;
  };
  for (const [en, own] of Object.entries(text)) {
    // A whole piece of text between tags, or a whole attribute.
    const found = new RegExp(`(>\\s*)${escape(en)}(?=\\s*<)|(")${escape(en)}(?=")`, 'g');
    let count = 0;
    html = html.replace(found, (_all, tag: string | undefined, quote: string | undefined) => { count++; return (tag ?? quote ?? '') + own; });
    if (!count) throw new Error(`index.html no longer contains "${en}" (${lang})`);
  }
  swap('<html lang="en">', `<html lang="${lang}">`);
  swap(`rel="canonical" href="${SITE}"`, `rel="canonical" href="${SITE}${lang}/"`);
  swap(`property="og:url" content="${SITE}"`, `property="og:url" content="${SITE}${lang}/"`);
  swap(`${SITE}og.jpg`, `${SITE}og-${lang}.jpg`);
  swap('content="en_GB"', `content="${locale}"`);
  swap('/src/fonts/archivo-latin-wdth-normal.woff2', '/src/fonts/inter-cyrillic-wght-normal.woff2');
  swap('>ENG</summary>', `>${short}</summary>`);
  swap(' aria-current="page"', '');
  swap(`hreflang="${lang}" lang="${lang}"`, `hreflang="${lang}" lang="${lang}" aria-current="page"`);
  return html;
}

/** English text in index.html that has no translation. Names of products are left as they are. */
export function untranslated(html: string, lang: Translated): string[] {
  const same = new Set(['ThreatScope', 'GitHub', 'English', 'Русский', 'Қазақша', 'ENG', '0:00']);
  const body = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const pieces = [
    ...[...body.matchAll(/>([^<]+)</g)].map((m) => m[1].trim()),
    ...[...body.matchAll(/(?:aria-label|alt|title)="([^"]+)"/g)].map((m) => m[1]),
    ...[...body.matchAll(/(?:description|og:title|og:image:alt)" content="([^"]+)"/g)].map((m) => m[1]),
  ];
  return [...new Set(pieces)].filter((p) => p && !same.has(p) && !(p in PAGES[lang].text));
}
