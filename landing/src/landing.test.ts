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
  'works without WebGL',
  'explicit synthetic geometry',
  'same model, selection and explicit synthetic event fixture',
  'Cross-floor continuation is text only',
  'browser-local preview, not a public upload or ingestion',
  'Aster Tower',
  'Meridian House',
  '60 rooms, 67 devices and 66 modeled links',
  'search already-loaded device names and types',
  'no extra API request and saves nothing',
  'counts-only redacted aggregate',
  'browser does not connect to an AI or MCP service',
  'external AI client may receive data if you choose',
  'recorded synthetic demo',
  'not live telemetry',
  'not observed physical cables',
  'Download floor SVG',
  'validated modeled segments',
  'no raw IDs, logs, real facility plan, telemetry or external references',
  'synthetic timeline SVG',
  'never in Live or History',
  'Current release: v0.13.0',
  'Product overview · v0.13.0',
  'Inside the app · selected captures from v0.13.0 or earlier',
  '0.13.0 · Room device directory and compact Escape fix',
  'Open the separate Room view for a bundled synthetic incident of 39 events.',
  'Devices lists the placed components in the current room, separate from the network-wide Network Map.',
  'Search a kind or name and focus the exact component and its existing asset card using keyboard or touch.',
  'Duplicate and unbound devices are labeled explicitly; the directory uses loaded data and does not make extra requests or save anything.',
  'lists only the components already placed in the current in-memory layout',
  'separate from the network-wide Network Map',
  'focus that exact component and open its ordinary asset card',
  'duplicate labels get stable layout ordinals',
  'raw identifiers or IP literals are not substituted as directory labels or search fields',
  'no new API, WebSocket, storage or topology query',
  'appears only while the Room 3D scene is usable',
  'Escape now closes its dialog without closing the underlying compact dock',
  '0.12.1 · Route integrity and keyboard reliability',
  'Leaving a Room closes its route-scoped dialogs',
  'focused network nodes pan into view without changing zoom or selection',
  '0.12.0 · Compact map details and bounded log review',
  'fixed 200-row Previous/Next pager',
  'existing normalized visible event types',
  'regardless of filter or page',
  '0.11.0 · Print-ready synthetic floor SVG',
  'wholly fictional local Custom Synthetic Room fixture',
  'English UI',
]) {
  check(html.includes(statement), `index.html states: ${statement}`);
}

for (const stale of ['prototype', 'candidate', '0.8.0', '0.7.0', '0.6.1', '0.6.0', 'Current release: v0.12.0', 'Current release: v0.11.0', 'Inside the app · captures from v0.11.0 or earlier', 'Product overview · v0.12.0', 'Product overview · v0.11.0', '0.12.0 · Adaptive map details and bounded log review', '0.11.0 · Print-ready synthetic floor figures', 'evidence navigator', 'live incident detection', 'real causal paths']) {
  check(!html.toLowerCase().includes(stale.toLowerCase()), `index.html omits stale or unverified wording: ${stale}`);
}

const images = [
  ['/src/product/tower-desktop.webp', '1024', '768'],
  ['/src/product/floor-plan-mobile.webp', '600', '1298'],
  ['/src/product/logs-sample.webp', '1440', '900'],
  ['/src/product/room-device-directory-mobile.webp', '780', '1688'],
  ['/src/product/synthetic-floor.webp', '720', '996'],
  ['/src/product/synthetic-figure.webp', '1200', '740'],
];
for (const [src, width, height] of images) {
  const tag = html.match(new RegExp(`<img[^>]+src="${src}"[^>]*>`))?.[0] ?? '';
  check(tag.includes(`width="${width}"`) && tag.includes(`height="${height}"`), `${src} sets its natural size`);
  check(tag.includes('loading="lazy"') && tag.includes('decoding="async"'), `${src} loads lazily`);
  check(/alt="[^"]{20,}"/.test(tag), `${src} has descriptive alt text`);
  check(existsSync(`.${src}`), `${src} exists`);
}

check(!html.includes('network-search-mobile') && existsSync('./src/product/network-search-mobile.webp'), 'old map-search capture is retained but no longer referenced');
check(!/(?:src|href)="https?:\/\/(?!app\.threatscope|team\.threatscope|threatscope\.dpdns\.org|github\.com\/0xDimash)/.test(html), 'no unexpected external resources');
check(css.includes('#overview, #who, #app { scroll-margin-top'), 'overview anchor clears the fixed nav');
check(css.includes('prefers-reduced-motion: reduce'), 'reduced-motion handling is still present');
