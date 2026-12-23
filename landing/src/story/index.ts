/** Connects the page to the model: scroll to story position, captions, clock strip, explore controls. */
import { DURATION, EVENTS, assetName, clock as clockText } from '../data';
import { layoutLog, paintLog } from './log';
import type { StoryScene } from './scene';
import { BEFORE, clockAt, nightAt, openAt, poseAt, restAt, smooth, storyAt, type ChapterBox } from './track';

const EXPLORE = 9;
/** Buildings named in each chapter. The explore chapter names the rest while pointed at. */
const NAMED: Record<number, string[]> = {
  2: ['asset-akimat-portal'],
  3: ['asset-akimat-portal'],
  4: ['asset-akimat-portal', 'asset-egov-gateway', 'asset-municipal-dc', 'asset-citizen-registry-db'],
  5: ['asset-citizen-registry-db'],
  6: ['asset-municipal-dc'],
  7: ['asset-akimat-portal'],
  9: ['asset-akimat-portal', 'asset-egov-gateway', 'asset-municipal-dc', 'asset-citizen-registry-db'],
};

export function initStory(): void {
  const $ = <T extends Element = HTMLElement>(q: string): T => document.querySelector<T>(q)!;
  const story = $('.story');
  const stage = $('.stage');
  const flat = $<HTMLCanvasElement>('.flat');
  const model = $<HTMLCanvasElement>('.model');
  const nav = $('.nav');
  const strip = $('.strip');
  const time = $('.strip-time');
  const ticks = $('.strip-ticks');
  const range = $<HTMLInputElement>('.strip-range');
  const play = $<HTMLButtonElement>('.play');
  const picked = $('.picked');
  const steps = [...document.querySelectorAll<HTMLElement>('.steps li')];
  const chapters = [...document.querySelectorAll<HTMLElement>('[data-chapter]')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const portrait = matchMedia('(max-width: 820px) and (orientation: portrait)');
  const { tokens } = layoutLog();

  let scene: StoryScene | null = null;
  let boxes: ChapterBox[] = [];
  let width = 1;
  let height = 1;
  let ratio = Math.min(devicePixelRatio, portrait.matches ? 2 : 1.75);

  // ---- The flat page, painted before the 3D arrives and kept when it cannot -----------------------
  function paintFlat(): void {
    const pose = poseAt(0, portrait.matches);
    const aspect = width / height;
    const dist = pose.dist * (portrait.matches ? Math.max(1, 0.5 / aspect) : Math.max(1, 1.45 / aspect));
    const unit = height / (2 * dist * Math.tan((14 * Math.PI) / 180));
    const dpr = Math.min(devicePixelRatio, 2);
    flat.width = Math.round(width * dpr);
    flat.height = Math.round(height * dpr);
    const g = flat.getContext('2d')!;
    g.setTransform(unit * dpr, 0, 0, unit * dpr, flat.width / 2 - pose.x * unit * dpr, flat.height / 2 - pose.z * unit * dpr);
    paintLog(g, tokens, 'rgb(22 29 38 / .92)');
  }

  function measure(): void {
    const rect = stage.getBoundingClientRect();
    width = Math.round(rect.width);
    height = Math.round(rect.height);
    const top = scrollY + story.getBoundingClientRect().top;
    boxes = chapters.map((c) => ({ top: c.offsetTop + top, height: c.offsetHeight }));
    if (story.dataset.mode !== 'live') paintFlat();
    scene?.resize(width, height, ratio);
    dirty = true;
  }

  // ---- State --------------------------------------------------------------------------------------
  const wanted = (): number => {
    const s = storyAt(scrollY, innerHeight, boxes);
    return calm.matches ? restAt(s) : s;
  };
  let s = 0;
  let dirty = true;
  let chosen = 30; // the visitor's second in the last chapter
  let playing = false;
  let turn = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const now = (): number => {
    const own = smooth(8.72, 9, s);
    return own ? BEFORE + (chosen - BEFORE) * own : clockAt(s);
  };

  for (const e of EVENTS) {
    const tick = document.createElement('i');
    tick.dataset.severity = e.severity;
    tick.style.left = `${(e.t / DURATION) * 100}%`;
    ticks.append(tick);
  }
  const tickNodes = [...ticks.children] as HTMLElement[];

  // ---- Names on buildings ---------------------------------------------------------------------------
  const tags = new Map<string, HTMLButtonElement>();
  let hot: string | null = null;
  let chosenId: string | null = null;
  function buildTags(ids: string[]): void {
    for (const id of ids) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tag';
      b.textContent = assetName(id);
      b.addEventListener('click', () => pick(id));
      $('.tags').append(b);
      tags.set(id, b);
    }
  }
  function pick(id: string): void {
    chosenId = id;
    const hits = EVENTS.filter((e) => e.dstAsset === id);
    picked.hidden = false;
    picked.textContent = hits.length
      ? `${assetName(id)} is hit ${hits.length === 1 ? 'once' : `${hits.length} times`}, first at ${clockText(hits[0].t).slice(1)}.`
      : `${assetName(id)} is never hit.`;
    dirty = true;
  }

  // ---- One frame ------------------------------------------------------------------------------------
  let shownSky = '';
  function show(): void {
    const clock = now();
    const chapter = Math.min(EXPLORE, Math.floor(s + 0.12));
    const exploring = s > 8.95;
    scene?.draw({ s, clock, turn: (exploring ? turn : 0) + pointer.sx * 2.2, tilt: s > 0.9 ? -pointer.sy * 1.2 : 0 });

    if (scene && scene.sky !== shownSky) {
      shownSky = scene.sky;
      story.style.setProperty('--sky', shownSky);
    }
    document.documentElement.classList.toggle('night', !!scene && nightAt(clock) > 0.5 && inView);
    nav.classList.toggle('solid', s < 0.74);
    stage.style.setProperty('--scrim', String(poseAt(s, portrait.matches).shift));

    const timed = clock > 0 && (s < 8 || exploring);
    strip.hidden = !timed;
    if (timed) {
      const text = `0:${String(Math.floor(clock)).padStart(2, '0')}`;
      if (time.textContent !== text) time.textContent = text;
      strip.style.setProperty('--at', String(clock / DURATION));
      tickNodes.forEach((t, i) => t.classList.toggle('past', EVENTS[i].t <= clock));
    }
    if (range.disabled === exploring) range.disabled = !exploring;
    story.classList.toggle('exploring', exploring);
    if (exploring && Number(range.value) !== chosen) range.value = String(chosen);
    if (exploring) range.setAttribute('aria-valuetext', `${Math.floor(chosen)} seconds`);

    const open = openAt(s);
    steps.forEach((li, i) => li.classList.toggle('on', s > 7.9 && open >= [0, 0.06, 0.34, 0.66][i]));

    if (scene) {
      // Small screens name only what the visitor picked, so the city stays visible.
      const names = exploring && portrait.matches ? [] : NAMED[chapter] ?? [];
      for (const [id, tag] of tags) {
        const on = names.includes(id) || (exploring && (id === hot || id === chosenId));
        tag.classList.toggle('on', on);
        tag.classList.toggle('chosen', exploring && id === chosenId);
        tag.tabIndex = exploring && on ? 0 : -1;
        if (!on) continue;
        const at = scene.locate(id);
        const half = tag.offsetWidth / 2 + 8;
        tag.style.transform = `translate(${Math.min(width - half, Math.max(half, at.x)).toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    }
  }

  let frame = 0;
  let last = 0;
  let slow = 0;
  let inView = true;
  function loop(stamp: number): void {
    frame = requestAnimationFrame(loop);
    const delta = Math.min(0.1, (stamp - last) / 1000);
    last = stamp;
    const target = wanted();
    const ease = 1 - Math.exp(-delta * 8);
    const gap = target - s;
    if (calm.matches || Math.abs(gap) < 0.0004) {
      if (gap) dirty = true;
      s = target;
    } else {
      // A long jump (an anchor link) starts close to its goal instead of racing through every chapter.
      if (Math.abs(gap) > 2) s = target - Math.sign(gap) * 0.7;
      s += (target - s) * ease;
      dirty = true;
    }
    const [dx, dy] = calm.matches ? [0, 0] : [pointer.x - pointer.sx, pointer.y - pointer.sy];
    if (Math.abs(dx) + Math.abs(dy) > 0.002) {
      pointer.sx += dx * ease * 0.5;
      pointer.sy += dy * ease * 0.5;
      dirty = true;
    }
    if (playing) {
      chosen += delta * 2.4;
      if (chosen >= DURATION) { chosen = DURATION; setPlaying(false); }
      if (s < 8.95) setPlaying(false);
      dirty = true;
    }
    if (!dirty) return;
    // Lower the resolution on machines that cannot keep up.
    slow = delta > 0.03 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 30 && ratio > 0.9) {
      ratio = Math.max(0.9, ratio * 0.8);
      scene?.resize(width, height, ratio);
      slow = 0;
    }
    dirty = false;
    show();
  }
  function run(): void {
    cancelAnimationFrame(frame);
    if (!inView) document.documentElement.classList.remove('night');
    if (!inView || document.hidden) return;
    last = performance.now();
    dirty = true;
    frame = requestAnimationFrame(loop);
  }

  // ---- Explore ----------------------------------------------------------------------------------------
  function setPlaying(on: boolean): void {
    playing = on;
    play.textContent = on ? 'Pause' : 'Play the attack';
  }
  play.addEventListener('click', () => {
    if (!playing && chosen >= DURATION - 0.5) chosen = 0;
    if (!playing && chosen === 30) chosen = 0; // the first press starts from the beginning
    setPlaying(!playing);
  });
  range.addEventListener('input', () => {
    chosen = Number(range.value);
    setPlaying(false);
    dirty = true;
  });
  let grab: { x: number; turn: number; moved: boolean } | null = null;
  model.addEventListener('pointerdown', (e) => {
    if (e.button || !story.classList.contains('exploring')) return;
    grab = { x: e.clientX, turn, moved: false };
    model.setPointerCapture(e.pointerId);
  });
  model.addEventListener('pointermove', (e) => {
    if (!story.classList.contains('exploring')) return;
    if (grab) {
      const dx = e.clientX - grab.x;
      if (Math.abs(dx) > 5) grab.moved = true;
      if (grab.moved) { turn = grab.turn - dx * 0.35; dirty = true; }
      return;
    }
    const rect = model.getBoundingClientRect();
    const over = scene?.pick(e.clientX - rect.left, e.clientY - rect.top) ?? null;
    if (over !== hot) { hot = over; dirty = true; }
    model.style.cursor = over ? 'pointer' : 'grab';
  });
  model.addEventListener('pointerup', (e) => {
    const rect = model.getBoundingClientRect();
    if (grab && !grab.moved) {
      const id = scene?.pick(e.clientX - rect.left, e.clientY - rect.top);
      if (id) pick(id);
    }
    grab = null;
  });
  model.addEventListener('pointercancel', () => (grab = null));
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  // ---- Start ------------------------------------------------------------------------------------------
  measure();
  s = wanted();
  new ResizeObserver(measure).observe(document.body);
  addEventListener('resize', measure);
  const ground = $('.ground');
  const settle = (): void => void nav.classList.toggle('grounded', ground.getBoundingClientRect().top < nav.offsetHeight);
  addEventListener('scroll', settle, { passive: true });
  settle();
  portrait.addEventListener('change', measure);
  calm.addEventListener('change', () => (dirty = true));
  document.addEventListener('visibilitychange', run);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    run();
  }).observe(stage);

  const stayFlat = (reason: unknown): void => {
    console.info('Showing the story without 3D.', reason);
    scene = null;
    story.dataset.mode = 'flat';
    story.style.removeProperty('--sky');
    document.documentElement.classList.remove('night');
    paintFlat();
    dirty = true;
  };
  model.addEventListener('webglcontextlost', () => stayFlat('The graphics context was lost.'));

  if (import.meta.env.DEV) {
    // ?s=4.5 opens the page at that point of the story, for captures.
    const at = Number(new URLSearchParams(location.search).get('s'));
    if (at) {
      const { top, height: tall } = boxes[Math.floor(at)];
      const hold = tall - innerHeight;
      const u = at % 1;
      scrollTo(0, Math.ceil(top + (u <= 0.6 ? (u / 0.6) * hold : hold + ((u - 0.6) / 0.4) * innerHeight)));
      s = wanted();
    }
  }

  void (async () => {
    await Promise.all(['500 20px "Geist Mono"', '700 20px Archivo'].map((f) => document.fonts.load(f)));
    paintFlat();
    const context = model.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!context) return stayFlat('WebGL 2 is not available.');
    try {
      const [{ createStoryScene }, { LANDMARKS }] = await Promise.all([import('./scene'), import('./model')]);
      const made = await createStoryScene(model, context, tokens, () => portrait.matches);
      buildTags(LANDMARKS.map((a) => a.id));
      scene = made;
      made.resize(width, height, ratio);
      s = wanted();
      show();
      story.dataset.mode = 'live';
      if (import.meta.env.DEV) Object.assign(window, { __story: { go: (to: number) => { s = to; show(); }, scene: made } });
    } catch (error) {
      stayFlat(error);
    }
  })();
}
