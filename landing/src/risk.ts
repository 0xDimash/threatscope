/**
 * The platform's own score, playable. Same constants as backend/app/services/risk.py and
 * backend/app/ingest/base.py: points x (0.5 + importance / 5), halved every 6 hours, 24 hour window.
 */
import type { Severity } from './data';
import { button, el, svgEl } from './dom';

const POINTS: Array<[Severity, number]> = [['low', 1], ['medium', 4], ['high', 10], ['critical', 25]];
const LEVELS: Array<[number, string]> = [[80, 'compromised'], [50, 'critical'], [20, 'elevated']];
const STATE_COLOR: Record<string, string> = {
  ok: 'var(--cyan)', elevated: 'var(--medium)', critical: 'var(--high)', compromised: 'var(--critical)',
};

export function initRisk(): void {
  const root = document.querySelector<HTMLElement>('[data-risk]')!;
  let events: Array<{ points: number; age: number }> = [{ points: 25, age: 0 }];
  let importance = 4;

  const score = (later = 0): number => {
    const total = events
      .filter((e) => e.age + later <= 24)
      .reduce((sum, e) => sum + e.points * (0.5 + importance / 5) * 0.5 ** ((e.age + later) / 6), 0);
    return Math.min(100, total);
  };
  const stateOf = (value: number): string => LEVELS.find(([bound]) => value >= bound)?.[1] ?? 'ok';

  const number = el('b');
  const state = el('span');
  const out = el('p', 'risk-out', number, state);
  out.setAttribute('aria-live', 'polite');

  const X = (h: number): number => h * 16;
  const Y = (v: number): number => 130 - v * 1.2;
  const chart = svgEl('svg', { viewBox: '0 0 384 152', 'aria-hidden': 'true' });
  for (const [bound, name] of LEVELS) {
    const text = svgEl('text', { class: 'a-text', x: 384, y: Y(bound) - 5, 'text-anchor': 'end' });
    text.textContent = name;
    chart.append(svgEl('path', { class: 'a-line', d: `M0 ${Y(bound)}H384`, 'stroke-dasharray': '3 5' }), text);
  }
  const area = svgEl('path', { opacity: 0.16 });
  const curve = svgEl('path', { fill: 'none', 'stroke-width': 2.4, 'stroke-linecap': 'round' });
  chart.append(svgEl('path', { class: 'a-line', d: 'M0 130H384' }), area, curve);
  for (const [h, name] of [[0, 'now'], [12, '+12 h'], [24, '+24 h']] as const) {
    const text = svgEl('text', { class: 'a-text', x: X(h), y: 148, 'text-anchor': h === 0 ? 'start' : h === 24 ? 'end' : 'middle' });
    text.textContent = name;
    chart.append(text);
  }

  const add = el('div', 'risk-add');
  add.setAttribute('role', 'group');
  add.setAttribute('aria-label', 'Add an event');
  for (const [severity, points] of POINTS) {
    const b = button(`+ ${severity}`, () => {
      events.push({ points, age: 0 });
      paint();
    });
    b.dataset.severity = severity;
    add.append(b);
  }

  const range = el('input');
  Object.assign(range, { type: 'range', min: '1', max: '5', step: '1', value: String(importance) });
  const value = el('output', '', String(importance));
  range.addEventListener('input', () => {
    importance = Number(range.value);
    value.textContent = range.value;
    paint();
  });
  const wait = button('Wait 6 hours', () => {
    events = events.map((e) => ({ ...e, age: e.age + 6 })).filter((e) => e.age <= 24);
    paint();
  }, 'chip');
  const reset = button('Clear', () => {
    events = [];
    paint();
  }, 'chip');

  function paint(): void {
    const now = score();
    const name = stateOf(now);
    const color = STATE_COLOR[name];
    number.textContent = now.toFixed(now > 0 && now < 10 ? 1 : 0);
    state.textContent = name;
    root.style.setProperty('--state', color);
    const line = Array.from({ length: 97 }, (_, i) => i / 4).map((h) => `${X(h)} ${Y(score(h)).toFixed(1)}`).join('L');
    curve.setAttribute('d', `M${line}`);
    area.setAttribute('d', `M0 130L${line}L384 130Z`);
    wait.disabled = reset.disabled = events.length === 0;
  }

  root.append(
    out, chart, add,
    el('label', 'risk-weight', 'Device importance', range, value),
    el('div', 'risk-time', wait, reset),
  );
  paint();
}
