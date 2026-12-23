/** Hero wiring: poster first, 3D later, one pause button, and a clickable event strip. */
import { DURATION, EVENTS, assetName, clock, typeLabel } from '../data';
import { isPlaying, onMotion, setPlaying } from '../motion';
import type { City } from './city';

const START_AT = 13;

export function initHero(): void {
  const hero = document.querySelector<HTMLElement>('.hero')!;
  const stage = hero.querySelector<HTMLElement>('.hero-stage')!;
  const canvas = hero.querySelector('canvas')!;
  const button = hero.querySelector<HTMLButtonElement>('.hud-toggle')!;
  const strip = hero.querySelector<HTMLInputElement>('.hud-range')!;
  const ticks = hero.querySelector<HTMLElement>('.hud-ticks')!;
  const time = hero.querySelector<HTMLElement>('.hud-time')!;
  const line = hero.querySelector<HTMLElement>('.hud-event')!;

  const log = hero.querySelector<HTMLElement>('.incident-log')!;
  let currentTag: HTMLElement | null = null;
  const toggle = hero.querySelector<HTMLButtonElement>('.log-toggle')!;
  function showLog(open: boolean): void {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Close log' : 'Event log';
    if (open) log.scrollTop = (rows[active]?.offsetTop ?? 0) - log.clientHeight / 3;
  }
  toggle.onclick = () => showLog(toggle.getAttribute('aria-expanded') !== 'true');
  hero.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      showLog(false);
      toggle.focus();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (toggle.getAttribute('aria-expanded') === 'true' && !(event.target as Element).closest('.incident')) showLog(false);
  });
  const rows = EVENTS.map((event) => {
    const row = document.createElement('button');
    row.disabled = true;
    row.dataset.severity = event.severity;
    const stamp = document.createElement('span');
    stamp.textContent = clock(event.t);
    const kind = document.createElement('strong');
    kind.textContent = typeLabel(event.type);
    const destination = document.createElement('small');
    destination.textContent = assetName(event.dstAsset);
    row.append(stamp, kind, destination);
    row.title = [event.severity, event.srcIp, event.technique].filter(Boolean).join(' · ');
    row.onclick = () => {
      setPlaying(false);
      city?.seek(event.t + 0.05);
      if (toggle.offsetWidth) {
        showLog(false);
        toggle.focus({ preventScroll: true });
      }
    };
    log.append(row);
    return row;
  });
  let active = -2;
  function highlight(index: number): void {
    if (index === active) return;
    rows[active]?.removeAttribute('aria-current');
    active = index;
    currentTag?.classList.remove('current');
    const id = EVENTS[index]?.dstAsset;
    currentTag = id ? hero.querySelector<HTMLElement>(`.tag[data-asset="${CSS.escape(id)}"]`) : null;
    currentTag?.classList.add('current');
    const row = rows[index];
    row?.setAttribute('aria-current', 'true');
    if (!log.matches(':hover, :focus-within')) {
      log.scrollTop = row ? row.offsetTop - (log.clientHeight - row.offsetHeight) / 2 : 0;
    }
  }

  for (const event of EVENTS) {
    const tick = document.createElement('i');
    tick.dataset.severity = event.severity;
    tick.dataset.asset = event.dstAsset;
    tick.style.left = `${(event.t / DURATION) * 100}%`;
    ticks.append(tick);
  }

  // ---- Picked building: its hits stay bright on the strip, and a button jumps between them ----
  const info = hero.querySelector<HTMLElement>('.hud-pick')!;
  let position = 0;
  const pick = (id: string): void => {
    const hits = EVENTS.filter((e) => e.dstAsset === id);
    hero.querySelectorAll('.tag').forEach((el) => el.classList.toggle('picked', (el as HTMLElement).dataset.asset === id));
    ticks.classList.toggle('some', hits.length > 0);
    ticks.querySelectorAll('i').forEach((el) => el.classList.toggle('mine', el.dataset.asset === id));
    const text = document.createElement('span');
    text.textContent = hits.length ? `${assetName(id)}: ${hits.length} ${hits.length === 1 ? 'hit' : 'hits'}` : `${assetName(id)}: never hit`;
    info.replaceChildren(text);
    if (!hits.length) return;
    const next = document.createElement('button');
    next.type = 'button';
    next.textContent = 'Next hit';
    next.addEventListener('click', () => {
      const to = (hits.find((e) => e.t > position + 0.3) ?? hits[0]).t;
      city?.seek(isPlaying() ? to : to + 1.3); // when paused, show the moment just after it lands
    });
    info.append(next);
  };

  const keepPoster = (reason: string): void => {
    hero.dataset.mode = 'poster';
    button.hidden = true;
    line.textContent = `Still image. ${reason}`;
  };
  let context: WebGL2RenderingContext | null = null;
  const getContext = (): WebGL2RenderingContext | null =>
    (context ??= canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }));

  if (!('WebGL2RenderingContext' in window)) {
    keepPoster('This browser has no WebGL.');
    return;
  }

  let city: City | null = null;
  let loading = false;
  let visible = true;
  const update = (): void => {
    button.setAttribute('aria-label', isPlaying() ? 'Pause animation' : 'Play animation');
    button.dataset.state = isPlaying() ? 'playing' : 'paused';
    if (isPlaying() && !city) void load();
    city?.setRunning(isPlaying() && visible && !document.hidden);
  };

  async function load(): Promise<void> {
    if (loading) return;
    loading = true;
    const gl = getContext();
    if (!gl) {
      keepPoster('WebGL is not available here.');
      return;
    }
    try {
      const { createCity } = await import('./city');
      city = await createCity({
        canvas,
        context: gl,
        stage,
        labels: hero.querySelector<HTMLElement>('.hero-tags')!,
        startAt: START_AT,
        onReady: () => {
          hero.dataset.mode = 'live';
          strip.disabled = false;
          toggle.hidden = false;
          rows.forEach(row => row.disabled = false);
          info.replaceChildren();
        },
        onPick: pick,
        onTick: (seconds, latest) => {
          position = seconds;
          highlight(latest ? EVENTS.indexOf(latest) : -1);
          const text = clock(seconds);
          if (time.textContent !== text) {
            time.textContent = text;
            strip.setAttribute('aria-valuetext', `${Math.floor(seconds)} seconds`);
          }
          if (document.activeElement !== strip || isPlaying()) strip.value = String(seconds);
          strip.style.setProperty('--at', `${(seconds / DURATION) * 100}%`);
          const label = latest ? `${typeLabel(latest.type)}, ${assetName(latest.dstAsset)}` : 'Waiting for the first event';
          if (line.textContent !== label) {
            line.textContent = label;
            line.dataset.severity = latest?.severity ?? '';
          }
        },
      });
      if (import.meta.env.DEV) Object.assign(window, { __city: city });
      update();
    } catch (error) {
      // Context creation can still fail on blocked GPUs: keep the poster.
      console.info('3D hero unavailable, showing the still image.', error);
      keepPoster('The 3D scene could not start.');
    }
  }

  strip.max = String(DURATION);
  strip.disabled = true;
  strip.addEventListener('input', () => city?.seek(Number(strip.value)));
  button.hidden = false;
  button.addEventListener('click', () => setPlaying(!isPlaying()));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(stage);
  document.addEventListener('visibilitychange', update);
  onMotion(update);
}
