// The project has no Node types, and only this test needs Node.
// @ts-expect-error no types for node:fs
import { readFileSync } from 'node:fs';
import { LANDMARKS } from '../story/model';
import { PAGES, translate, untranslated, type Translated } from './pages';
import { UI } from './ui';

const check = (ok: boolean, what: string): void => { if (!ok) throw new Error(what); };
const html: string = readFileSync('index.html', 'utf8');

for (const lang of Object.keys(PAGES) as Translated[]) {
  const left = untranslated(html, lang);
  check(left.length === 0, `${lang} has no text for: ${left.join(' | ')}`);
  const page = translate(html, lang);
  check(page.includes(`<html lang="${lang}">`), `${lang} page says its language`);
  check(page.includes(`rel="canonical" href="https://threatscope.dpdns.org/${lang}/"`), `${lang} page has its own address`);
  check((page.match(/aria-current="page"/g) ?? []).length === 1, `${lang} menu marks one language`);
  check((page.match(/<(section|h2|p|a) /g) ?? []).length === (html.match(/<(section|h2|p|a) /g) ?? []).length, `${lang} page keeps the structure`);
  for (const a of LANDMARKS) check(!!UI[lang].names[a.id], `${lang} names ${a.name}`);
  check(UI[lang].picked('X', 7, '0:26').includes('7') && UI[lang].picked('X', 7, '0:26').includes('0:26'), `${lang} result has both numbers`);
}
check(UI.en.seconds(1) === '1 second' && UI.en.seconds(2) === '2 seconds', 'English slider readout plural');
let threw = false;
try { translate(html.replace('Your turn', 'Your go'), 'ru'); } catch { threw = true; }
check(threw, 'a changed English sentence stops the build');
