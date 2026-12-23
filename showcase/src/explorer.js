/** Step through the recorded scenario. The data is a trimmed copy of the app's demo scenario. */
import events from './scenario.json';

const STAGES = ['Reconnaissance', 'Initial access', 'C2', 'Exploitation', 'Lateral movement', 'Impact'];
const END = events[events.length - 1].t;
const clock = (t) => `0:${String(Math.floor(t)).padStart(2, '0')}`;
const words = (s) => (s === 'c2_beacon' ? 'C2 beacon' : s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()));
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

const root = document.querySelector('#explorer');
const plot = el('div', 'ex-plot');
plot.setAttribute('aria-hidden', 'true'); // the slider and detail below say the same thing
const marks = [];
STAGES.forEach((name, stage) => {
  const track = el('div', 'ex-track');
  events.forEach((event, index) => {
    if (event.stage !== stage) return;
    const mark = el('i', `ex-mark sev-${event.sev}`);
    mark.style.left = `${(event.t / END) * 100}%`;
    mark.dataset.index = index;
    marks[index] = mark;
    track.append(mark);
  });
  plot.append(el('span', 'ex-stage', name), track);
});
const rail = el('div', 'ex-rail');
const head = el('i', 'ex-head');
rail.append(head);
plot.append(rail);

const controls = el('div', 'ex-controls');
const prev = el('button', 'quiet', 'Previous');
const next = el('button', 'quiet', 'Next');
prev.type = next.type = 'button';
const slider = el('input');
Object.assign(slider, { type: 'range', min: 0, max: events.length - 1, value: 22 });
slider.setAttribute('aria-label', 'Event');
controls.append(prev, slider, next);

const detail = el('dl', 'ex-detail');
const fields = {};
for (const [key, label] of [['when', 'Time'], ['what', 'Event'], ['sev', 'Severity'], ['path', 'From and to'], ['tech', 'ATT&CK technique']]) {
  const box = el('div', `ex-${key}`);
  fields[key] = el('dd');
  box.append(el('dt', '', label), fields[key]);
  detail.append(box);
}
root.replaceChildren(plot, controls, detail);

function select(index) {
  const i = Math.max(0, Math.min(events.length - 1, index));
  const event = events[i];
  slider.value = i;
  slider.setAttribute('aria-valuetext', `${i + 1} of ${events.length}: ${words(event.type)} on ${event.dst}, ${event.sev}, at ${clock(event.t)}`);
  prev.disabled = i === 0;
  next.disabled = i === events.length - 1;
  marks.forEach((mark, n) => {
    mark.classList.toggle('is-later', n > i);
    mark.classList.toggle('is-on', n === i);
  });
  head.style.left = `${(event.t / END) * 100}%`;
  fields.when.textContent = `${clock(event.t)} (${i + 1} of ${events.length})`;
  fields.what.textContent = words(event.type);
  fields.sev.textContent = words(event.sev);
  fields.path.textContent = `${event.src} to ${event.dst} (${event.dev} in the room)`;
  fields.tech.textContent = `${event.id} ${event.tech}`;
}

prev.addEventListener('click', () => select(+slider.value - 1));
next.addEventListener('click', () => select(+slider.value + 1));
slider.addEventListener('input', () => select(+slider.value));
// Click anywhere on the plot: the nearest mark wins, so small marks still work for fingers.
plot.addEventListener('click', ({ clientX, clientY }) => {
  let best = 0;
  let bestDistance = Infinity;
  marks.forEach((mark, n) => {
    const box = mark.getBoundingClientRect();
    const distance = Math.hypot(box.x + box.width / 2 - clientX, (box.y + box.height / 2 - clientY) * 1.5);
    if (distance < bestDistance) [best, bestDistance] = [n, distance];
  });
  select(best);
});
select(22);
