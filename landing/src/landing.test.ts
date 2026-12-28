// Node is only available for the test runner, not the browser bundle.
// @ts-expect-error no types for node:fs
import { readFileSync } from 'node:fs';
import { translate } from './i18n/pages';

const check = (ok: boolean, what: string): void => { if (!ok) throw new Error(what); };
const html: string = readFileSync('index.html', 'utf8');
const css: string = readFileSync('src/styles.css', 'utf8');

const APP = 'https://app.threatscope.dpdns.org';
const routes: Array<[string, number]> = [
  [`${APP}/#/building`, 2],
  [`${APP}/?replay=demo#/space/room`, 2],
  [`${APP}/#/logs`, 2],
  [`${APP}/#/ai`, 2],
  [`${APP}/?replay=demo&amp;at=40#/space/room`, 2],
  ['https://github.com/0xDimash/threatscope', 2],
  ['https://team.threatscope.dpdns.org', 1],
];

for (const lang of ['en', 'ru', 'kk'] as const) {
  const page = lang === 'en' ? html : translate(html, lang);
  for (const [url, minimum] of routes) {
    const count = page.split(`href="${url}"`).length - 1;
    check(count >= minimum, `${lang} keeps ${url} at least ${minimum} times, found ${count}`);
  }
  check(page.includes('id="overview"') && page.includes('href="#overview"'), `${lang} has a direct overview anchor`);
  for (const id of ['top', 'overview', 'who', 'how', 'explore']) {
    check(page.includes(`id="${id}"`), `${lang} keeps #${id}`);
  }
}

const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
check(new Set(ids).size === ids.length, `duplicate id in index.html: ${ids.filter((id, i) => ids.indexOf(id) !== i).join(', ')}`);

for (const statement of [
  'fictional office',
  'simulated 3D model',
  'modeled network links, not guaranteed physical cable routes',
  'browser-local preview, not a public upload or ingestion',
  'no connected cloud access',
  'Room view of the recorded demo incident, not the multi-floor office.',
]) {
  check(html.includes(statement), `index.html states: ${statement}`);
}

check(css.includes('#overview, #who { scroll-margin-top'), 'overview anchor clears the fixed nav');
check(css.includes('prefers-reduced-motion: reduce'), 'reduced-motion handling is still present');
