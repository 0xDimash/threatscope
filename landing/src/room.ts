/** A small isometric room. Drag a device to move it; click it to send an attack its way. */
import type { Severity } from './data';
import { choice, el, svgEl } from './dom';
import { isPlaying } from './motion';

type Point = [number, number];
interface Device { name: string; x: number; z: number; w: number; d: number; boxes: Array<[number, number]>; }

/** Boxes are [bottom, height] in room units. */
const DEVICES: Device[] = [
  { name: 'Server rack', x: -4, z: -4, w: 1.6, d: 1.4, boxes: [[0, 3.3], [3.45, 0.4]] },
  { name: 'Camera', x: 1.6, z: -4, w: 0.8, d: 0.8, boxes: [[0, 0.15], [2.3, 0.7]] },
  { name: 'PC', x: 2.6, z: -0.8, w: 1.3, d: 1.1, boxes: [[0, 0.6], [0.7, 0.6]] },
  { name: 'IoT hub', x: -3.5, z: 1, w: 1, d: 1, boxes: [[0, 0.5]] },
  { name: 'Storage', x: 0.5, z: 3, w: 1.4, d: 1.2, boxes: [[0, 1]] },
];
/** Arc styles follow the app: weight and dashes carry severity, so color is not needed to read it. */
const ARC: Record<string, { width: number; dash: string }> = {
  low: { width: 1.6, dash: '4 7' }, medium: { width: 2.2, dash: '7 6' },
  high: { width: 3, dash: '' }, critical: { width: 4, dash: '' },
};
const iso = (x: number, y: number, z: number): Point => [280 + (x - z) * 24, 150 + (x + z) * 12.4 - y * 27];
const OUTSIDE = iso(5, 4.2, -5);

export function initRoom(): void {
  const root = document.querySelector<HTMLElement>('[data-room]')!;
  let severity: Severity = 'high';
  const svg = svgEl('svg', { viewBox: '16 -62 548 362', role: 'group', 'aria-label': 'Room with five devices' });
  let grid = '';
  for (let i = -5; i <= 5; i++) grid += `M${iso(i, 0, -5)}L${iso(i, 0, 5)}M${iso(-5, 0, i)}L${iso(5, 0, i)}`;
  svg.append(svgEl('path', { class: 'a-line', d: grid, opacity: 0.7 }));

  const outside = svgEl('g');
  const [ox, oy] = OUTSIDE;
  const label = svgEl('text', { class: 'a-text', x: ox, y: oy - 14, 'text-anchor': 'middle' });
  label.textContent = 'Outside';
  outside.append(svgEl('path', { d: `M${ox} ${oy - 8}l8 8-8 8-8-8z`, fill: 'none', stroke: 'var(--critical)', 'stroke-width': 1.5 }), label);
  const arcs = svgEl('g', { 'pointer-events': 'none' });
  svg.append(outside, arcs);

  const status = el('p', 'room-out');
  status.setAttribute('aria-live', 'polite');
  status.textContent = 'Pick a severity, then a device.';

  const nodes = DEVICES.map((device) => {
    const g = svgEl('g', { class: 'device', tabindex: 0, role: 'button' });
    g.setAttribute('aria-label', `Attack ${device.name}. Arrow keys move it.`);
    svg.insertBefore(g, outside);
    return { device, g, hits: 0 };
  });
  type Node = (typeof nodes)[number];

  function draw({ device, g }: Node): void {
    const { x, z, w, d } = device;
    const shapes = device.boxes.flatMap(([y, h]) => [
      [[iso(x, y, z + d), iso(x + w, y, z + d), iso(x + w, y + h, z + d), iso(x, y + h, z + d)], 'side'],
      [[iso(x + w, y, z), iso(x + w, y, z + d), iso(x + w, y + h, z + d), iso(x + w, y + h, z)], 'side two'],
      [[iso(x, y + h, z), iso(x + w, y + h, z), iso(x + w, y + h, z + d), iso(x, y + h, z + d)], 'top'],
    ] as Array<[Point[], string]>);
    const parts: SVGElement[] = shapes.map(([points, name]) => svgEl('polygon', { class: name, points: points.map((p) => p.join(',')).join(' ') }));
    if (device.name === 'Camera') {
      const a = iso(x + w / 2, 0.15, z + d / 2);
      const b = iso(x + w / 2, 2.3, z + d / 2);
      parts.splice(3, 0, svgEl('path', { class: 'pole', d: `M${a}L${b}` }));
    }
    const [tx, ty] = iso(x + w / 2, 0, z + d / 2);
    const text = svgEl('text', { class: 'a-text', x: tx, y: ty + (w + d) * 6.2 + 15, 'text-anchor': 'middle' });
    text.textContent = device.name;
    g.replaceChildren(...parts, text);
  }

  /** Nearer devices paint last. The active node stays in place, since moving it would drop focus. */
  function restack(active: Node): void {
    const order = [...nodes].sort((a, b) => a.device.x + a.device.z - b.device.x - b.device.z);
    const at = order.indexOf(active);
    order.forEach((n, i) => {
      if (i < at) svg.insertBefore(n.g, active.g);
      else if (i > at) svg.insertBefore(n.g, outside);
    });
  }

  function move(node: Node, x: number, z: number): void {
    const { device } = node;
    const nx = Math.max(-5, Math.min(5 - device.w, Math.round(x * 2) / 2));
    const nz = Math.max(-5, Math.min(5 - device.d, Math.round(z * 2) / 2));
    const free = DEVICES.every((o) => o === device
      || nx >= o.x + o.w || nx + device.w <= o.x || nz >= o.z + o.d || nz + device.d <= o.z);
    if (!free || (nx === device.x && nz === device.z)) return;
    device.x = nx;
    device.z = nz;
    draw(node);
    restack(node);
  }

  function attack(node: Node): void {
    const { device, g } = node;
    const [, top] = device.boxes[device.boxes.length - 1];
    const to = iso(device.x + device.w / 2, device.boxes[device.boxes.length - 1][0] + top, device.z + device.d / 2);
    const level = severity;
    const { width, dash } = ARC[level];
    const color = `var(--${level})`;
    const d = `M${OUTSIDE}Q${(ox + to[0]) / 2} ${Math.min(oy, to[1]) - 46} ${to}`;
    const line = svgEl('path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-dasharray': dash, 'stroke-linecap': 'round', opacity: 0.25 });
    const dot = svgEl('circle', { r: 5, fill: color });
    const arc = svgEl('g', { class: 'room-arc' });
    arc.append(line, dot);
    arcs.append(arc);
    const length = line.getTotalLength();
    const start = performance.now();
    const time = isPlaying() ? 650 : 0;

    const land = (): void => {
      line.setAttribute('opacity', '1');
      node.hits++;
      g.style.setProperty('--hit', color);
      g.classList.add('hit');
      status.textContent = `${device.name}: ${level} attack. ${node.hits} ${node.hits === 1 ? 'hit' : 'hits'} so far.`;
      setTimeout(() => arc.classList.add('gone'), 1500);
      setTimeout(() => arc.remove(), 2200);
    };
    const fly = (now: number): void => {
      const p = time ? Math.min(1, Math.max(0, (now - start) / time)) : 1;
      const at = line.getPointAtLength(length * p * p);
      dot.setAttribute('cx', String(at.x));
      dot.setAttribute('cy', String(at.y));
      if (p < 1) requestAnimationFrame(fly);
      else land();
    };
    requestAnimationFrame(fly);
  }

  const toRoom = (e: PointerEvent): Point => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    const across = (p.x - 280) / 24;
    const down = (p.y - 150) / 12.4;
    return [(across + down) / 2, (down - across) / 2];
  };

  for (const node of nodes) {
    const { g, device } = node;
    let from: { x: number; y: number; dx: number; dz: number; moved: boolean } | null = null;
    g.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const [x, z] = toRoom(e);
      from = { x: e.clientX, y: e.clientY, dx: device.x - x, dz: device.z - z, moved: false };
      g.setPointerCapture(e.pointerId);
    });
    g.addEventListener('pointermove', (e) => {
      if (!from) return;
      if (!from.moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 7) return;
      from.moved = true;
      g.classList.add('drag');
      const [x, z] = toRoom(e);
      move(node, x + from.dx, z + from.dz);
    });
    const end = (fire: boolean): void => {
      if (from && !from.moved && fire) attack(node);
      from = null;
      g.classList.remove('drag');
    };
    g.addEventListener('pointerup', () => end(true));
    g.addEventListener('pointercancel', () => end(false));
    g.addEventListener('keydown', (e) => {
      const step = { ArrowRight: [0.5, 0], ArrowLeft: [-0.5, 0], ArrowDown: [0, 0.5], ArrowUp: [0, -0.5] }[e.key];
      if (step) move(node, device.x + step[0], device.z + step[1]);
      else if (e.key === 'Enter' || e.key === ' ') attack(node);
      else return;
      e.preventDefault();
    });
    draw(node);
  }
  restack(nodes[0]);

  const levels = choice<Severity>('Attack severity', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['critical', 'Critical']], severity, (v) => (severity = v));
  levels.querySelectorAll<HTMLElement>('button').forEach((b) => (b.dataset.severity = b.dataset.value));
  root.append(svg, levels, status);
}
