// Node is only available for the test runner, not for the browser bundle.
// @ts-expect-error no types for node:fs
import { existsSync, readFileSync } from 'node:fs';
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
  [`${APP}/?replay=demo&amp;at=40#/space/room`, 1],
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
  for (const id of ['top', 'overview', 'who', 'how', 'explore', 'app']) {
    check(page.includes(`id="${id}"`), `${lang} keeps #${id}`);
  }
  check(page.includes('class="skip-story" href="#overview"'), `${lang} has a visible story skip link`);
}

const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
check(new Set(ids).size === ids.length, `duplicate id in index.html: ${ids.filter((id, i) => ids.indexOf(id) !== i).join(', ')}`);

for (const statement of [
  'fictional office',
  'simulated 3D model',
  'modeled network links, not guaranteed physical cable routes',
  'browser-local preview, not a public upload or ingestion',
  'Aster Tower',
  'Meridian House',
  '60 rooms, 67 devices and 66 modeled links',
  'counts-only redacted aggregate',
  'browser does not connect to an AI or MCP service',
  'external AI client may receive data if you choose',
  'recorded synthetic demo',
  'not live telemetry',
  'not observed physical cables',
  'synthetic timeline SVG',
  'English UI',
]) {
  check(html.includes(statement), `index.html states: ${statement}`);
}

const images = [
  ['/src/product/tower-desktop.webp', '1024', '768'],
  ['/src/product/tower-mobile.webp', '390', '844'],
  ['/src/product/logs-sample.webp', '1440', '900'],
  ['/src/product/synthetic-figure.webp', '1200', '740'],
];
for (const [src, width, height] of images) {
  const tag = html.match(new RegExp(`<img[^>]+src="${src}"[^>]*>`))?.[0] ?? '';
  check(tag.includes(`width="${width}"`) && tag.includes(`height="${height}"`), `${src} sets its natural size`);
  check(tag.includes('loading="lazy"') && tag.includes('decoding="async"'), `${src} loads lazily`);
  check(/alt="[^"]{20,}"/.test(tag), `${src} has descriptive alt text`);
  check(existsSync(`.${src}`), `${src} exists`);
}

check(!/(?:src|href)="https?:\/\/(?!app\.threatscope|team\.threatscope|threatscope\.dpdns\.org|github\.com\/0xDimash)/.test(html), 'no unexpected external resources');
check(css.includes('#overview, #who, #app { scroll-margin-top'), 'overview anchor clears the fixed nav');
check(css.includes('prefers-reduced-motion: reduce'), 'reduced-motion handling is still present');
