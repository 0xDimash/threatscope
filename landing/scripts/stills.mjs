// Takes the pictures that come from the 3D scene: src/stills/ (shown when WebGL is missing) and
// the share images in public/. Run it after changing the scene, with `npm run dev` already running:
//   node scripts/stills.mjs [http://localhost:5180/]
// Needs Node 22 and Chrome; set CHROME to its path if it is not the macOS default.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = process.argv[2] ?? 'http://localhost:5180/';
const root = fileURLToPath(new URL('..', import.meta.url));
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
/** Written together at the end: the dev server reloads the page when a file it serves changes. */
const files = new Map();
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function open(port) {
  const app = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'stills-'))}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    await sleep(200);
    page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((p) => p.type === 'page')).catch(() => null);
  }
  if (!page) throw new Error('Chrome did not start.');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => (socket.onopen = done));
  const waiting = new Map();
  let id = 0;
  socket.onmessage = (m) => {
    const answer = JSON.parse(m.data);
    waiting.get(answer.id)?.(answer.result);
  };
  const send = (method, params = {}) => new Promise((done) => { waiting.set(++id, done); socket.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  async function load(s, width, height, deviceScaleFactor, folder = '') {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Page.navigate', { url: `${site}${folder}?s=${s}` });
    for (let i = 0; i < 80; i++) {
      await sleep(150);
      if ((await run(`location.pathname === '/${folder}' && location.search === '?s=${s}' && document.querySelector('.story')?.dataset.mode`)) === 'live') break;
    }
    await sleep(700);
  }
  const shoot = async (file, format, quality) => {
    const { data } = await send('Page.captureScreenshot', { format, quality });
    files.set(file, Buffer.from(data, 'base64'));
  };
  return { load, run, shoot, close: () => { socket.close(); app.kill(); } };
}

const hide = (css) => `document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(css)} }))`;

/** The picture chapters. Chapter 8 has writing inside the scene, so it is taken in every language. */
async function stills(port, name, width, height, scale) {
  const page = await open(port);
  const shots = [];
  for (let chapter = 1; chapter <= 9; chapter++) {
    for (const lang of chapter === 8 ? ['', 'ru', 'kk'] : ['']) {
      await page.load(chapter + 0.6 - 0.001, width, height, scale, lang && `${lang}/`);
      await page.run(hide('.nav, .chapters, .strip, .scrim { visibility: hidden !important } .tags, .caption { display: none !important } .stage::before, .stage::after { display: none }'));
      await sleep(500);
      await page.shoot(`src/stills/${name}-${chapter}${lang && `.${lang}`}.webp`, 'webp', 62);
    }
    shots.push(await page.run(`(() => {
      const names = ${JSON.stringify(NAMES)}.map((id) => [id, window.__story.scene.locate(id)]);
      return {
        sky: document.querySelector('.story').style.getPropertyValue('--sky'),
        names: Object.fromEntries(names.map(([id, at]) => [id, [Math.round(at.x), Math.round(at.y)]])),
      };
    })()`));
  }
  page.close();
  return shots;
}

const NAMES = ['asset-akimat-portal', 'asset-egov-gateway', 'asset-municipal-dc', 'asset-citizen-registry-db'];
const TITLES = { '': 'See a cyberattack happen in 3D', ru: 'Увидеть кибератаку в\u00a03D', kk: 'Кибершабуылды 3D-де көріңіз' };

async function share(port) {
  const page = await open(port);
  for (const [lang, title] of Object.entries(TITLES)) {
    await page.load(5.5, 1200, 630, 1, lang && `${lang}/`);
    await page.run(hide('.nav nav, .nav .btn, .sound, .lang, .strip, .tags { display: none !important } .chapters * { visibility: hidden !important } .card .caption { gap: 0; padding-bottom: 40px } .card h2 { font-size: 66px; max-width: 520px } :root:is(:lang(ru), :lang(kk)) .card h2 { font-size: 56px }'));
    await page.run(`(() => {
      const h2 = document.createElement('h2');
      h2.textContent = ${JSON.stringify(title)};
      const caption = Object.assign(document.createElement('div'), { className: 'caption' });
      caption.style.height = '100%';
      caption.append(h2);
      const card = Object.assign(document.createElement('div'), { className: 'card', style: 'position:absolute;inset:0;z-index:3' });
      card.append(caption);
      document.querySelector('.stage').append(card);
    })()`);
    await sleep(500);
    await page.shoot(`public/og${lang && `-${lang}`}.jpg`, 'jpeg', 86);
  }
  page.close();
}

const [wide, phone] = await Promise.all([stills(9511, 'wide', 1440, 900, 1), stills(9512, 'phone', 390, 844, 2), share(9513)]);
files.set('src/stills/frames.json', `${JSON.stringify(wide.map((w, i) => ({ sky: w.sky, wide: w.names, phone: phone[i].names })), null, 1)}\n`);
for (const [file, data] of files) writeFileSync(join(root, file), data);
console.log('Wrote src/stills and the share images.');
process.exit(0);
