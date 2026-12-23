/** Severity comparison and the live/print slider on the case-study page. */
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, parent) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  parent?.append(node);
  return node;
};

// Width, opacity, dash, gap and packet size: STYLES in the app's frontend/src/viz/roomArcs.ts.
const SEVERITY = {
  critical: { width: 2.6, opacity: 0.95, packet: 0.22, hue: '#d9483b' },
  high: { width: 2.0, opacity: 0.82, packet: 0.18, hue: '#e08a3c' },
  medium: { width: 1.6, opacity: 0.68, dash: [0.4, 0.3], packet: 0.16, hue: '#e0c341' },
  low: { width: 1.2, opacity: 0.5, dash: [0.25, 0.45], packet: 0.14, hue: '#4caf72' },
  info: { width: 1.0, opacity: 0.32, dash: [0.15, 0.55], packet: 0.12, hue: '#6b8fb5' },
};
const ORDER = ['medium', 'critical', 'info', 'high', 'low']; // shuffled on purpose
const SCALE = 1.9;

function draw(host, coloured) {
  const root = svg('svg', { viewBox: '0 0 500 270', role: 'img', 'aria-label': coloured ? 'Five arcs that differ only in colour' : 'Five white arcs that differ in width, opacity, dash and packet size' }, host);
  const scene = svg('g', { class: 'lab-scene' }, root);
  ORDER.forEach((name, i) => {
    const s = SEVERITY[name];
    const y = 46 + i * 48;
    const line = coloured
      ? { stroke: s.hue, 'stroke-width': 3.4, opacity: 0.9 }
      : { stroke: '#fff', 'stroke-width': s.width * SCALE, opacity: s.opacity };
    if (!coloured && s.dash) line['stroke-dasharray'] = s.dash.map((d) => d * 34).join(' ');
    svg('path', { d: `M24 ${y} Q 200 ${y - 46} 376 ${y}`, fill: 'none', ...line }, scene);
    const side = coloured ? 12 : s.packet * 80;
    svg('rect', { x: 236 - side / 2, y: y - 21.5 - side / 2, width: side, height: side, fill: coloured ? s.hue : '#fff' }, scene);
    svg('text', { x: 396, y: y + 5, class: 'lab-name' }, root).textContent = name;
  });
}

const lab = document.querySelector('#lab');
const defs = svg('svg', { width: 0, height: 0, 'aria-hidden': 'true', class: 'defs' }, lab);
const deutan = svg('filter', { id: 'deutan', 'color-interpolation-filters': 'linearRGB' }, defs);
// Deuteranopia simulation matrix (Machado, Oliveira and Fernandes, 2009).
svg('feColorMatrix', { type: 'matrix', values: '0.367 0.861 -0.228 0 0 0.280 0.673 0.047 0 0 -0.012 0.043 0.969 0 0 0 0 0 1 0' }, deutan);
draw(document.querySelector('#lab-ramp'), true);
draw(document.querySelector('#lab-mono'), false);

const FILTERS = { none: 'none', gray: 'grayscale(1)', deutan: 'url(#deutan)', blur: 'blur(3px)' };
lab.addEventListener('change', (event) => {
  if (event.target.name === 'cond') {
    lab.querySelectorAll('.lab-scene').forEach((scene) => (scene.style.filter = FILTERS[event.target.value]));
  } else if (event.target.id === 'lab-names') {
    lab.classList.toggle('show-names', event.target.checked);
  }
});

const range = document.querySelector('#compare-range');
const stack = document.querySelector('.compare-stack');
const set = (value) => {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  range.value = v;
  range.setAttribute('aria-valuetext', `${v}% print look`);
  stack.style.setProperty('--cut', `${v}%`);
};
range.addEventListener('input', () => set(+range.value));
const drag = (event) => {
  const box = stack.getBoundingClientRect();
  set(((event.clientX - box.left) / box.width) * 100);
};
stack.addEventListener('pointerdown', (event) => {
  stack.setPointerCapture(event.pointerId);
  drag(event);
});
stack.addEventListener('pointermove', (event) => {
  if (stack.hasPointerCapture(event.pointerId)) drag(event);
});
stack.addEventListener('dragstart', (event) => event.preventDefault());
set(50);
