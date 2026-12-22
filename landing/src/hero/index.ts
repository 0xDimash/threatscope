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

  for (const event of EVENTS) {
    const tick = document.createElement('i');
    tick.dataset.severity = event.severity;
    tick.style.left = `${(event.t / DURATION) * 100}%`;
    ticks.append(tick);
  }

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
        },
        onTick: (seconds, latest) => {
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
