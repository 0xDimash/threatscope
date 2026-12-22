/** A working severity filter over the recorded events, grouped by type. */
import { EVENTS, typeLabel, type Severity } from './data';

const LEVELS: Severity[] = ['critical', 'high', 'medium', 'low'];

export function initAnalysis(): void {
  const root = document.querySelector<HTMLElement>('[data-analysis]')!;
  const groups = new Map<string, { severity: Severity; count: number }>();
  for (const e of EVENTS) {
    const g = groups.get(e.type) ?? { severity: e.severity, count: 0 };
    g.count++;
    groups.set(e.type, g);
  }
  const rows = [...groups].sort(
    (a, b) => LEVELS.indexOf(a[1].severity) - LEVELS.indexOf(b[1].severity) || b[1].count - a[1].count,
  );
  const max = Math.max(...rows.map(([, g]) => g.count));
  const active = new Set<Severity>(LEVELS);

  const filters = document.createElement('div');
  filters.className = 'filters';
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', 'Filter by severity');
  const list = document.createElement('ul');
  list.className = 'bars';
  const sum = document.createElement('p');
  sum.className = 'analysis-sum';
  sum.setAttribute('aria-live', 'polite');

  const items = rows.map(([type, g]) => {
    const li = document.createElement('li');
    li.dataset.severity = g.severity;
    const bar = document.createElement('i');
    const value = document.createElement('b');
    li.append(typeLabel(type), bar, value);
    list.append(li);
    return { li, bar, value, g };
  });

  function paint(): void {
    let shown = 0;
    for (const { li, bar, value, g } of items) {
      const on = active.has(g.severity);
      if (on) shown += g.count;
      li.classList.toggle('off', !on);
      bar.style.transform = `scaleX(${on ? g.count / max : 0})`;
      value.textContent = String(on ? g.count : 0);
    }
    sum.textContent = `${shown} of ${EVENTS.length} recorded events`;
  }

  for (const level of LEVELS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.severity = level;
    b.textContent = level[0].toUpperCase() + level.slice(1);
    b.setAttribute('aria-pressed', 'true');
    b.addEventListener('click', () => {
      if (active.has(level)) active.delete(level);
      else active.add(level);
      b.setAttribute('aria-pressed', String(active.has(level)));
      paint();
    });
    filters.append(b);
  }
  root.append(filters, list, sum);
  paint();
}
