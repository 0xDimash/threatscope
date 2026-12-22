/** Feature illustrations, drawn as SVG from the scenario and the platform's own rules. */
import { DURATION, EVENTS, assetName, clock, typeLabel, type Severity } from './data';

const color: Record<Severity, string> = {
  info: 'var(--low)', low: 'var(--low)', medium: 'var(--medium)', high: 'var(--high)', critical: 'var(--critical)',
};
const svg = (w: number, h: number, body: string, fit = 'xMidYMid'): string =>
  `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="${fit} meet">${body}</svg>`;

/** Isometric projection used by the room drawing. */
const iso = (x: number, y: number, z: number): [number, number] => [280 + (x - z) * 24, 178 + (x + z) * 12.4 - y * 27];
const poly = (points: Array<[number, number]>, attrs: string): string =>
  `<polygon points="${points.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}" ${attrs}/>`;

function box(x: number, z: number, w: number, d: number, h: number, y = 0, hot = false): string {
  const stroke = `stroke="${hot ? 'var(--high)' : 'var(--cyan)'}" stroke-width="1.1" stroke-linejoin="round"`;
  return (
    poly([iso(x, y, z + d), iso(x + w, y, z + d), iso(x + w, y + h, z + d), iso(x, y + h, z + d)], `fill="#0a1422" ${stroke}`) +
    poly([iso(x + w, y, z), iso(x + w, y, z + d), iso(x + w, y + h, z + d), iso(x + w, y + h, z)], `fill="#0d1b2d" ${stroke}`) +
    poly([iso(x, y + h, z), iso(x + w, y + h, z), iso(x + w, y + h, z + d), iso(x, y + h, z + d)], `fill="#14293f" ${stroke}`)
  );
}

function scene(): string {
  let floor = '';
  for (let i = -5; i <= 5; i++) {
    const [a, b] = [iso(i, 0, -5), iso(i, 0, 5)];
    const [c, d] = [iso(-5, 0, i), iso(5, 0, i)];
    floor += `<path class="a-line" d="M${a}L${b}M${c}L${d}" opacity=".7"/>`;
  }
  const from = iso(-3.2, 3.9, -3.2);
  const to = iso(3.8, 1.3, -0.9);
  const cam = iso(2.2, 3.6, -3.4);
  return svg(560, 316,
    floor +
    box(-4, -4, 1.6, 1.4, 3.3) + box(-4, -4, 1.6, 1.4, 0.4, 3.5) +
    `<path class="a-line" d="M${iso(2.4, 0, -3.2)}L${cam}" stroke-dasharray="2 4"/>` + box(2, -3.5, 0.6, 0.6, 0.6, 3.2) +
    box(-1.4, 0.4, 0.9, 0.9, 0.45) +
    box(3.2, -1.4, 1.2, 1, 0.6, 0, true) + box(3.2, -1.4, 1.2, 1, 0.6, 0.7) +
    box(0.3, 3, 1.3, 1.1, 0.8) +
    `<path d="M${from}Q${(from[0] + to[0]) / 2} ${from[1] - 72} ${to}" fill="none" stroke="var(--high)" stroke-width="2" class="a-flow"/>` +
    `<circle cx="${to[0]}" cy="${to[1]}" r="4" fill="var(--high)"/>`);
}

function stream(): string {
  const rows = EVENTS.map(
    (e) => `<li data-severity="${e.severity}"><time>${clock(e.t)}</time><span>${typeLabel(e.type)} <em>${assetName(e.dstAsset)}</em></span></li>`,
  ).join('');
  return `<ul class="log">${rows}${rows}</ul>`;
}

function path(): string {
  const nodes: Array<[number, number, string]> = [
    [34, 186, 'Akimat Portal'], [140, 116, 'Egov Gateway'], [246, 168, 'Municipal DC'], [352, 74, 'Registry DB'],
  ];
  let out = '';
  for (let i = 0; i < 3; i++) {
    const [x1, y1] = nodes[i];
    const [x2, y2] = nodes[i + 1];
    out += `<path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${Math.min(y1, y2) - 62} ${x2} ${y2}" fill="none" stroke="var(--high)" stroke-width="2" class="a-flow"/>`;
  }
  nodes.forEach(([x, y, name], i) => {
    out += `<rect x="${x - 9}" y="${y - 9}" width="18" height="18" rx="4" fill="#0a1422" stroke="${i === 3 ? 'var(--critical)' : 'var(--cyan)'}" stroke-width="1.5"/>` +
      `<text class="a-text" x="${x}" y="${y + 28}" text-anchor="${i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}" ${i === 0 ? 'dx="-9"' : i === 3 ? 'dx="16"' : ''}>${name}</text>`;
  });
  return svg(384, 230, out, 'xMinYMid');
}

/** The platform's own decay rule: a contribution halves every six hours inside a 24 hour window. */
function risk(): string {
  const X = (h: number): number => 8 + h * 13.6;
  const Y = (v: number): number => 190 - v * 1.6;
  const points = Array.from({ length: 49 }, (_, i) => i / 2).map((h) => `${X(h).toFixed(1)} ${Y(100 * 0.5 ** (h / 6)).toFixed(1)}`);
  const levels = [[80, 'compromised'], [50, 'critical'], [20, 'elevated']] as const;
  return svg(384, 230,
    `<defs><linearGradient id="rk" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff3347"/><stop offset=".45" stop-color="#ff7a2f"/><stop offset="1" stop-color="#00e5ff"/></linearGradient></defs>` +
    levels.map(([v, name]) => `<path class="a-line" d="M8 ${Y(v)}H334" stroke-dasharray="3 5"/><text class="a-text" x="336" y="${Y(v) - 7}" text-anchor="end">${name}</text>`).join('') +
    `<path class="a-line" d="M8 190H334"/><path d="M${points.join('L')}" fill="none" stroke="url(#rk)" stroke-width="2.4" stroke-linecap="round"/>` +
    [0, 6, 12, 18, 24].map((h) => `<circle cx="${X(h)}" cy="${Y(100 * 0.5 ** (h / 6))}" r="3.5" fill="#06080d" stroke="#e8eef7" stroke-width="1.5"/><text class="a-text" x="${X(h)}" y="212" text-anchor="${h ? 'middle' : 'start'}">${h} h</text>`).join(''), 'xMinYMid');
}

function mitre(): string {
  const ids = [...new Set(EVENTS.map((e) => e.technique))].filter((id): id is string => !!id);
  const count = (id: string): number => EVENTS.filter((e) => e.technique === id).length;
  const sev = (id: string): Severity => EVENTS.find((e) => e.technique === id)!.severity;
  return svg(384, 230,
    ids.map((id, i) => {
      const x = (i % 3) * 130;
      const y = 8 + Math.floor(i / 3) * 74;
      const n = count(id);
      return `<g transform="translate(${x} ${y})"><rect x=".5" y=".5" width="123" height="62" rx="5" fill="#0a0f19" stroke="#263850"/>` +
        `<text class="a-text bright" x="12" y="25" style="font-size:14px">${id}</text>` +
        Array.from({ length: n }, (_, k) => `<rect x="${12 + k * 9}" y="40" width="6" height="10" fill="${color[sev(id)]}"/>`).join('') + '</g>';
    }).join(''), 'xMinYMid');
}

function replay(): string {
  const height: Record<Severity, number> = { info: 14, low: 26, medium: 46, high: 74, critical: 108 };
  return svg(420, 230,
    `<path class="a-line" d="M10 176H410"/>` +
    EVENTS.map((e) => `<path d="M${(10 + (e.t / DURATION) * 400).toFixed(1)} 176v-${height[e.severity]}" stroke="${color[e.severity]}" stroke-width="3" opacity=".9"/>`).join('') +
    `<g class="a-run"><path d="M10 46V190" stroke="#e8eef7" stroke-width="1.5"/><path d="M4 38h12v8l-6 6-6-6z" fill="#e8eef7"/></g>` +
    ['0.5x', '1x', '2x', '4x'].map((s, i) => `<text class="a-text${i === 1 ? ' bright' : ''}" x="${10 + i * 52}" y="214">${s}</text>`).join(''), 'xMinYMid');
}

function spaces(): string {
  const cell = 46;
  let grid = '';
  for (let x = 0; x <= 11; x++) grid += `M${x * cell} 0V${4 * cell}`;
  for (let y = 0; y <= 4; y++) grid += `M0 ${y * cell}H${11 * cell}`;
  const kinds: Array<[number, number, string, string]> = [
    [1, 1, 'Server rack', '<path d="M13 9h20v28H13zM13 18h20M13 27h20"/>'],
    [3, 0, 'Switch', '<path d="M8 17h30v12H8zM14 23h2M20 23h2M26 23h2M32 23h1"/>'],
    [3, 2, 'Workstation', '<path d="M10 13h26v16H10zM18 35h10M23 29v6"/>'],
    [5, 1, 'Monitor', '<path d="M8 12h30v19H8zM17 36h12"/>'],
    [7, 0, 'Camera', '<path d="M9 17h18v12H9zM27 21l9-4v12l-9-4z"/>'],
    [7, 2, 'NAS', '<path d="M10 14h26v18H10zM10 23h26M31 18.500h1M31 27.500h1"/>'],
    [9, 1, 'IoT hub', '<circle cx="23" cy="24" r="5"/><path d="M12 17a14 14 0 0 1 22 0M12 31a14 14 0 0 0 22 0"/>'],
  ];
  return svg(508, 216,
    `<path class="a-line" d="${grid}" opacity=".8"/>` +
    kinds.map(([x, y, name, icon]) => `<g transform="translate(${x * cell} ${y * cell})"><rect x="1" y="1" width="44" height="44" fill="#0c1a2b" stroke="var(--cyan)" stroke-width="1.3"/><g fill="none" stroke="#c9f7ff" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${icon}</g><rect x="-14" y="49" width="74" height="16" fill="#06080d"/><text class="a-text" x="23" y="61" text-anchor="middle">${name}</text></g>`).join(''));
}

const ART: Record<string, () => string> = { scene, stream, path, risk, mitre, replay, spaces };

export function initArt(): void {
  // Static strings built above from bundled data; nothing here comes from the network or the URL.
  document.querySelectorAll<HTMLElement>('[data-art]').forEach((el) => (el.innerHTML = ART[el.dataset.art!]()));
}
