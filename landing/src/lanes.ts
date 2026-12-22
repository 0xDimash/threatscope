/** The 39 recorded events, one row per phase, with a playhead in the scenario's own time. */
import { DURATION, EVENTS, assetName, clock, typeLabel } from './data';
import { isPlaying, onMotion } from './motion';

export function initLanes(): void {
  const root = document.querySelector<HTMLElement>('[data-lanes]')!;
  const readout = document.querySelector<HTMLElement>('.lane-readout')!;
  const marks: Array<{ el: HTMLElement; t: number }> = [];

  for (const track of root.querySelectorAll<HTMLElement>('[data-types]')) {
    const types = track.dataset.types!.split(' ');
    for (const event of EVENTS.filter((e) => types.includes(e.type))) {
      const el = document.createElement('span');
      el.className = 'mark';
      el.dataset.severity = event.severity;
      el.style.left = `${(event.t / DURATION) * 100}%`;
      const from = event.srcAsset ? assetName(event.srcAsset) : event.srcIp;
      const text = `${clock(event.t)}  ${typeLabel(event.type)}, ${event.severity}: ${from} to ${assetName(event.dstAsset)}, ${event.technique}`;
      el.addEventListener('pointerenter', () => (readout.textContent = text));
      track.append(el);
      marks.push({ el, t: event.t });
    }
    const count = document.createElement('span');
    count.className = 'sr';
    count.textContent = `${track.childElementCount} events`;
    track.append(count);
  }

  const head = document.createElement('div');
  head.className = 'playhead';
  head.setAttribute('aria-hidden', 'true');
  const line = head.appendChild(document.createElement('i'));
  root.append(head);

  let t = 0;
  let last = 0;
  let frame = 0;
  let visible = false;
  let width = 0;
  const paint = (): void => {
    line.style.transform = `translateX(${(Math.min(1, t / DURATION) * width).toFixed(1)}px)`;
    for (const m of marks) {
      m.el.classList.toggle('ahead', m.t > t);
      m.el.classList.toggle('hit', t - m.t >= 0 && t - m.t < 0.9);
    }
  };
  const loop = (now: number): void => {
    frame = requestAnimationFrame(loop);
    t += Math.min(0.1, (now - last) / 1000) * 3; // three times real speed
    last = now;
    if (t > DURATION + 5) t = 0;
    paint();
  };
  const update = (): void => {
    cancelAnimationFrame(frame);
    head.hidden = !isPlaying();
    if (isPlaying() && visible) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    } else if (!isPlaying()) {
      t = DURATION + 1;
      paint();
    }
  };
  new ResizeObserver(() => (width = head.clientWidth)).observe(root);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    width = head.clientWidth;
    update();
  }).observe(root);
  onMotion(update);
  update();
}
