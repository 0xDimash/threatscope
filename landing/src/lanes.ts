/** The 39 recorded events, one row per phase, with a playhead in the scenario's own time. */
import { DURATION, EVENTS, assetName, clock, typeLabel } from './data';
import { isPlaying, onMotion } from './motion';

export function initLanes(): void {
  const root = document.querySelector<HTMLElement>('[data-lanes]')!;
  const readout = document.querySelector<HTMLElement>('.lane-readout')!;
  const marks: Array<{ el: HTMLElement; t: number; text: string }> = [];

  for (const track of root.querySelectorAll<HTMLElement>('[data-types]')) {
    const types = track.dataset.types!.split(' ');
    for (const event of EVENTS.filter((e) => types.includes(e.type))) {
      const el = document.createElement('span');
      el.className = 'mark';
      el.dataset.severity = event.severity;
      el.style.left = `${(event.t / DURATION) * 100}%`;
      const from = event.srcAsset ? assetName(event.srcAsset) : event.srcIp;
      const text = `${clock(event.t)}  ${typeLabel(event.type)}, ${event.severity}: ${from} to ${assetName(event.dstAsset)}, ${event.technique}`;
      track.append(el);
      marks.push({ el, t: event.t, text });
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
  // One slider over all rows: drag, tap and arrow keys all move the same playhead.
  const input = document.createElement('input');
  Object.assign(input, { type: 'range', className: 'lane-range', min: '0', max: String(DURATION), step: '0.5' });
  input.setAttribute('aria-label', 'Position in the recorded attack');
  root.append(head, input);
  marks.sort((a, b) => a.t - b.t);

  let t = 0;
  let last = 0;
  let frame = 0;
  let visible = false;
  let width = 0;
  let held = false;
  const paint = (): void => {
    line.style.transform = `translateX(${(Math.min(1, t / DURATION) * width).toFixed(1)}px)`;
    for (const m of marks) {
      m.el.classList.toggle('ahead', m.t > t);
      m.el.classList.toggle('hit', t - m.t >= 0 && t - m.t < 0.9);
    }
  };
  const read = (): void => {
    const passed = marks.filter((m) => m.t <= t + 0.25);
    const text = (passed[passed.length - 1] ?? marks[0]).text;
    if (readout.textContent !== text) readout.textContent = text;
    if (document.activeElement === input) input.setAttribute('aria-valuetext', text);
  };
  input.addEventListener('input', () => {
    t = Number(input.value);
    held = true;
    head.hidden = false;
    paint();
    read();
    update();
  });
  input.addEventListener('change', () => {
    if (input.matches(':focus-visible')) return; // arrow keys: stay where the reader put it
    held = false;
    last = performance.now();
    update();
  });
  input.addEventListener('blur', () => {
    held = false;
    update();
  });
  const loop = (now: number): void => {
    frame = requestAnimationFrame(loop);
    t += Math.min(0.1, (now - last) / 1000) * 3; // three times real speed
    last = now;
    if (t > DURATION + 5) t = 0;
    paint();
    read();
    input.value = String(Math.min(DURATION, t));
  };
  const update = (): void => {
    cancelAnimationFrame(frame);
    if (held) return;
    head.hidden = !isPlaying() && t > DURATION;
    if (isPlaying() && visible) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    } else if (!isPlaying() && t === 0) {
      t = DURATION + 1;
      head.hidden = true;
      paint();
      read();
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
