/** Scrubber over real captures of the app. The clock under each stop is the one in the capture. */
import { DURATION, clock } from './data';
import { isPlaying } from './motion';

const files = import.meta.glob<string>('./captures/*.webp', { eager: true, query: '?url', import: 'default' });
const file = (name: string): string => files[`./captures/${name}.webp`];

const STOPS = [
  { t: 3, seen: 3, title: 'Someone is looking around.', text: 'Low-severity scans reach the public portals. Thin dashed arcs mean low severity.' },
  { t: 11, seen: 8, title: 'Phishing begins.', text: 'Messages target the Akimat and Egov portals, shown as the two PCs. The threat level rises to elevated.' },
  { t: 16, seen: 11, title: 'Passwords under attack.', text: 'Three credential attacks hit the Akimat Portal. The arcs turn solid because severity is now high.' },
  { t: 21, seen: 14, title: 'A foothold calls home.', text: 'Command-and-control traffic links the Akimat Portal to outside addresses.' },
  { t: 35, seen: 22, title: 'The attacker moves inside.', text: 'From the server rack, new arcs reach the camera and an outside address.' },
  { t: 40, seen: 26, title: 'Data leaves the network.', text: 'Four exfiltration events hit the Citizen Registry DB and the Municipal DC.' },
  { t: 48, seen: 33, title: 'Ransomware spreads.', text: 'The Municipal DC becomes the source. Both portals, the gateway and the registry are hit.' },
  { t: 51, seen: 35, title: 'The last devices fall.', text: 'Ransomware reaches the camera network and the transit system, shown as the IoT hub.' },
];

export function initPreview(): void {
  const root = document.querySelector<HTMLElement>('[data-preview]')!;
  const screen = root.querySelector<HTMLElement>('.preview-screen')!;
  const stops = root.querySelector<HTMLElement>('.stops')!;
  const caption = root.querySelector<HTMLElement>('.preview-caption')!;
  const button = root.querySelector<HTMLButtonElement>('.round')!;
  const first = screen.querySelector('picture')!;
  let current = 5;
  let timer = 0;

  const input = document.createElement('input');
  Object.assign(input, { type: 'range', min: '0', max: String(DURATION), step: '1', value: String(STOPS[current].t) });
  input.setAttribute('aria-label', 'Moment in the recording');
  const fill = document.createElement('div');
  fill.className = 'fill';
  stops.append(input, fill);
  const marks = STOPS.map((stop) => {
    const el = document.createElement('span');
    el.className = 'stop';
    el.textContent = clock(stop.t).slice(1);
    el.style.left = `${(stop.t / DURATION) * 100}%`;
    el.setAttribute('aria-hidden', 'true');
    stops.append(el);
    return el;
  });

  let frames: HTMLPictureElement[] | null = null;
  /** Build the remaining frames only when the section is close. */
  function build(): HTMLPictureElement[] {
    if (frames) return frames;
    frames = STOPS.map((stop, i) => {
      if (i === 5) return first;
      const id = String(stop.t).padStart(2, '0');
      const picture = document.createElement('picture');
      const source = document.createElement('source');
      source.media = '(max-width: 700px)';
      source.srcset = file(`room-${id}-crop`);
      const img = new Image(1600, 1000);
      img.decoding = 'async';
      img.src = file(`room-${id}`);
      picture.append(source, img);
      img.alt = `ThreatScope room view at ${stop.t} seconds, ${stop.seen} of 39 events. ${stop.title}`;
      return picture;
    });
    screen.replaceChildren(...frames);
    show(current);
    return frames;
  }

  function show(index: number): void {
    current = index;
    const stop = STOPS[index];
    frames?.forEach((f, i) => {
      f.classList.toggle('on', i === index);
      f.setAttribute('aria-hidden', String(i !== index));
    });
    marks.forEach((el, i) => {
      el.classList.toggle('on', i === index);
      el.classList.toggle('past', i < index);
    });
    fill.style.width = `${(stop.t / DURATION) * 100}%`;
    input.value = String(stop.t);
    input.setAttribute('aria-valuetext', `${stop.t} seconds. ${stop.title}`);
    const strong = document.createElement('strong');
    strong.textContent = stop.title;
    caption.replaceChildren(strong, ` ${stop.text}`);
  }

  const nearest = (t: number): number =>
    STOPS.reduce((best, s, i) => (Math.abs(s.t - t) < Math.abs(STOPS[best].t - t) ? i : best), 0);

  function play(on: boolean): void {
    clearInterval(timer);
    timer = 0;
    button.dataset.state = on ? 'playing' : 'paused';
    button.setAttribute('aria-label', on ? 'Pause the captures' : 'Play the captures');
    // The live region would interrupt a screen reader on every automatic step.
    caption.setAttribute('aria-live', on ? 'off' : 'polite');
    if (on) timer = window.setInterval(() => show((current + 1) % STOPS.length), 2600);
  }

  input.addEventListener('input', () => {
    play(false);
    build();
    show(nearest(Number(input.value)));
  });
  input.addEventListener('keydown', (e) => {
    const move = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    play(false);
    build();
    show(Math.max(0, Math.min(STOPS.length - 1, current + move)));
  });
  button.hidden = false;
  button.addEventListener('click', () => {
    build();
    play(!timer);
  });
  show(current);

  new IntersectionObserver((entries, o) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    build();
    o.disconnect();
  }, { rootMargin: '300px' }).observe(root);
  let started = false;
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) play(false);
    else if (!started && isPlaying()) {
      started = true;
      build();
      show(0);
      play(true);
    }
  }, { threshold: 0.6 }).observe(screen);
}
