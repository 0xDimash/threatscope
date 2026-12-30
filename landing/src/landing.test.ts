// Node is only available for the test runner, not for the browser bundle.
// @ts-expect-error no types for node:fs
import { existsSync, readFileSync } from 'node:fs';
import { translate } from './i18n/pages';

const check = (ok: boolean, what: string): void => { if (!ok) throw new Error(what); };
const html: string = readFileSync('index.html', 'utf8');
const css: string = readFileSync('src/styles.css', 'utf8');

const APP = 'https://app.threatscope.dpdns.org';
const routes: Array<[string, number]> = [
  [`${APP}`, 2],
  [`${APP}/#/city`, 2],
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
  check(!page.includes('story-kicker'), `${lang} omits the decorative hero eyebrow`);
  for (const id of ['top', 'story', 'overview', 'who', 'how', 'explore', 'app', 'why', 'limits']) {
    check(page.includes(`id="${id}"`), `${lang} keeps #${id}`);
  }
}

const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
check(new Set(ids).size === ids.length, `duplicate id in index.html: ${ids.filter((id, i) => ids.indexOf(id) !== i).join(', ')}`);

const text = (fragment: string): string => fragment.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
const words = (fragment: string): number => (text(fragment).match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) ?? []).length;
const between = (fragment: string, start: string, end: string): string => {
  const from = fragment.indexOf(start);
  const to = fragment.indexOf(end, from + start.length);
  check(from >= 0 && to > from, `found ${start} … ${end}`);
  return fragment.slice(from, to + end.length);
};

// Lean hero and story: the first screen carries one headline, one line, two actions and a disclaimer.
const hero = between(html, '<section class="chapter open"', '</section>');
check(words(hero) <= 32, `hero stays within 32 visible words, found ${words(hero)}: ${text(hero)}`);
check(!hero.includes('story-kicker'), 'hero has no decorative eyebrow');
for (const phrase of [
  'Trace a simulated incident through logs, devices and buildings.',
  'Open workspace',
  'Explore the story',
  'Synthetic scenarios · not live telemetry.',
]) check(hero.includes(phrase), `hero states: ${phrase}`);
check(!html.includes('>Fictional scenario<') && !html.includes('class="brief"') && !html.includes('class="entries"'), 'the decorative eyebrow, right-hand hero text and four-link box are gone');

const nav = between(html, '<header class="nav solid">', '</header>');
check(nav.includes('<a href="#story">Story</a>') && nav.includes('<a href="#overview">Overview</a>') && nav.includes('href="https://github.com/0xDimash/threatscope">GitHub</a>'), 'header navigation is Story / Overview / GitHub');
check(!nav.includes('href="#app"'), 'header nav targets the overview section, not the inner capture strip');
check(nav.includes('<details class="menu">') && nav.includes('<summary><span class="sr-only">Menu</span>'), 'small screens get a keyboard-accessible menu');
for (const anchor of ['#overview', '#how', '#explore']) check(nav.includes(`href="${anchor}"`), `mobile menu keeps ${anchor}`);
check((nav.match(/href="#overview"/g) ?? []).length === 2, 'desktop and mobile nav each link straight to #overview');

// Seven narrative steps: 1–2 short sentences, 15–25 words, no wall of prose.
const chapters = [...html.matchAll(/<section class="chapter[^"]*"[^>]*>([\s\S]*?)<\/section>/g)].map((m) => m[1]);
check(chapters.length === 10, `story keeps 10 chapters, found ${chapters.length}`);
for (const chapter of chapters.slice(1, 8)) {
  const body = [...chapter.matchAll(/<p(?: class="term")?>([\s\S]*?)<\/p>/g)].map((m) => m[1]).join(' ');
  const count = words(body);
  check(count >= 15 && count <= 25, `story step has 15–25 words, found ${count}: ${text(body)}`);
}

// One screenshot-driven strip; captions stay at 5–12 words.
const inside = between(html, '<section class="inside"', '</section>');
check(words(inside) <= 100, `Inside ThreatScope stays within 100 words, found ${words(inside)}: ${text(inside)}`);
for (const label of ['City', 'Building', 'Replay', 'Logs / AI', 'AI workspace']) check(inside.includes(`>${label}<`), `strip labels ${label}`);
for (const caption of [...inside.matchAll(/<span class="tile-caption">([\s\S]*?)<\/span>/g)].map((m) => m[1])) {
  const count = words(caption);
  check(count >= 5 && count <= 12, `strip caption has 5–12 words, found ${count}: ${caption}`);
}

// Truthful capture provenance: static screenshots describe their captured release, not the current app.
for (const statement of [
  'Aster Tower: 40 floors, 240 rooms, one fictional office.',
  'Aster Tower is a 40-floor model',
  'Northspar fictional campus: 8 buildings, 23 authored events.',
  'A 39-event synthetic demo, replayed second by second.',
  'Screenshots: City and Logs v0.21.5 · Building v0.21.6 · Replay v0.21.2',
  'Synthetic app screenshots in English. UI: EN · RU · KK.',
  '0.21.2 · Calmer Room replay controls',
  '0.21.0 · Explore City with a bounded map camera',
  'Who it helps',
  'What it is made of',
  'Data &amp; limits',
  'About, stack &amp; release notes',
  'Modeled links are not observed cables, a real site or proof of causation.',
  'Preview normalized contract JSON, Suricata eve.json, Zeek notice.log TSV or Syslog RFC 5424 in browser memory — up to 2 MiB, 5,000 records, 16,384 characters per line.',
  'Raw input is never uploaded, stored or ingested; the optional export is a counts-only redacted summary.',
  'The browser does not connect to an AI or MCP service.',
  'an external client you configure may receive data you choose to share.',
  'printed floor and timeline SVGs are synthetic, with cross-floor routes as text only',
  'not live telemetry',
]) {
  check(html.includes(statement), `index.html states: ${statement}`);
}

for (const stale of [
  'prototype', 'candidate', '0.8.0', '0.7.0', '0.6.1', '0.6.0', 'v0.13.0', '0.13.0',
  'ten-floor', '10 floors', '10-floor', '60 rooms', '67 devices', '66 modeled links',
  'evidence navigator', 'live incident detection', 'real causal paths', 'loads without WebGL',
  'Product overview', 'Inside the app', 'Current release:', 'Interface in English.',
]) {
  check(!html.toLowerCase().includes(stale.toLowerCase()), `index.html omits stale or unverified wording: ${stale}`);
}

const images = [
  ['/src/product/city.webp', '1440', '900'],
  ['/src/product/building.webp', '1440', '900'],
  ['/src/product/replay.webp', '1440', '900'],
  ['/src/product/logs-sample.webp', '1440', '900'],
];
for (const [src, width, height] of images) {
  const tag = html.match(new RegExp(`<img[^>]+src="${src}"[^>]*>`))?.[0] ?? '';
  check(tag.includes(`width="${width}"`) && tag.includes(`height="${height}"`), `${src} sets its natural size`);
  check(tag.includes('loading="lazy"') && tag.includes('decoding="async"'), `${src} loads lazily`);
  check(/alt="[^"]{20,}"/.test(tag), `${src} has descriptive alt text`);
  check(existsSync(`.${src}`), `${src} exists`);
}
const productFiles = (css.match(/\/src\/product\//g) ?? []).length;
check(productFiles === 0, 'styles do not hardcode product captures');

check(!/(?:src|href)="https?:\/\/(?!app\.threatscope|team\.threatscope|threatscope\.dpdns\.org|github\.com\/0xDimash)/.test(html), 'no unexpected external resources');
check(css.includes('#who, #app { scroll-margin-top: calc(var(--nav) + 16px); }') && css.includes('#overview { scroll-margin-top: var(--nav); }'), 'anchors clear the fixed nav and #overview grounds it');
check(!css.includes('story-kicker'), 'decorative eyebrow styles are gone');
check(css.includes('.btn-small { min-height: 44px;') && !css.includes('min-height: 40px'), 'landing buttons keep 44px touch height');
check(css.includes('prefers-reduced-motion: reduce'), 'reduced-motion handling is still present');
check(css.includes('.open .disclaimer') && css.includes('.hero-actions') && css.includes('.inside-strip'), 'hero and strip styles are present');
check(!css.includes('.brief') && !css.includes('.entries'), 'removed hero box styles are gone');
