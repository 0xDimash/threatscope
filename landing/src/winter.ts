/** Decorative landing-page winter layer, automatically restricted to the new-year season. */
export function isWinterCelebration(date: Date): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 11 && day >= 20) || (month === 0 && day <= 7);
}

const NS = 'http://www.w3.org/2000/svg';
// A small, symmetric six-armed crystal, independent of installed emoji fonts.
const crystal = 'M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M8.8 4.8 12 8l3.2-3.2M8.8 19.2 12 16l3.2 3.2M4.2 11.1l4.4-.9-.9-4.4M19.8 12.9l-4.4.9.9 4.4M4.2 12.9l4.4.9-.9 4.4M19.8 11.1l-4.4-.9.9-4.4';
// Sparse pine bough in a 72 x 32 box, with a few frosted needle tips.
const sprigNeedles = 'M12 14l-3-8M20 12l-1-9M29 11l1-9M38 11l2-8M47 12l3-7M56 14l3-6M15 16l-2 8M24 14v9M33 13l1 9M42 14l2 8M51 15l3 7M60 16l3 6';
const sprigStem = 'M2 16Q30 10 68 18';
const sprigFrost: Array<[number, number]> = [[9, 6], [37, 3], [59, 20]];

const SWAGS = [
  { x0: 0, y0: 8, x1: 1000 / 3, y1: 15, sag: 39 },
  { x0: 1000 / 3, y0: 15, x1: 2000 / 3, y1: 15, sag: 43 },
  { x0: 2000 / 3, y0: 15, x1: 1000, y1: 8, sag: 39 },
];
const LIGHT_AT = [0.12, 0.38, 0.62, 0.88];

/** Wire path and bulb positions for the upper garland (1000 x 100 coordinate space). */
export function buildGarland(): { wire: string; lights: Array<{ x: number; y: number }> } {
  const wire: string[] = [];
  const lights: Array<{ x: number; y: number }> = [];
  for (const swag of SWAGS) {
    const mid = (swag.y0 + swag.y1) / 2;
    wire.push(`M${swag.x0.toFixed(1)} ${swag.y0}Q${((swag.x0 + swag.x1) / 2).toFixed(1)} ${mid + 2 * swag.sag} ${swag.x1.toFixed(1)} ${swag.y1}`);
    for (const t of LIGHT_AT) {
      lights.push({
        x: swag.x0 + (swag.x1 - swag.x0) * t,
        y: swag.y0 + (swag.y1 - swag.y0) * t + 4 * swag.sag * t * (1 - t),
      });
    }
  }
  return { wire: wire.join(''), lights };
}

const SPRIGS = [
  { x: 2.8, y: 13, rotate: -5, flip: 1, scale: 1 },
  { x: 34.5, y: 27, rotate: 9, flip: -1, scale: 0.82 },
  { x: 65.5, y: 27, rotate: -9, flip: 1, scale: 0.82 },
  { x: 97.2, y: 13, rotate: 5, flip: -1, scale: 1 },
];
const FROST = [
  { x: 7.5, y: 29, rotate: 8, scale: 1, delay: -1.2 },
  { x: 92.5, y: 31, rotate: -12, scale: 0.86, delay: -3.4 },
  { x: 50, y: 68, rotate: 14, scale: 0.72, delay: -5.1 },
];

function svgNode(tag: string, attrs: Record<string, string>): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  return node;
}

function createGarland(): HTMLElement {
  const decor = document.createElement('div');
  decor.className = 'winter-decor';
  decor.setAttribute('aria-hidden', 'true');

  const garland = document.createElement('div');
  garland.className = 'winter-garland';

  const { wire, lights } = buildGarland();
  const wireSvg = svgNode('svg', { class: 'winter-wire', viewBox: '0 0 1000 100', preserveAspectRatio: 'none', focusable: 'false' });
  wireSvg.append(svgNode('path', { d: wire, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }));
  garland.append(wireSvg);

  lights.forEach((light, index) => {
    const bulb = document.createElement('span');
    bulb.className = 'winter-bulb';
    bulb.style.setProperty('--x', `${(light.x / 10).toFixed(2)}%`);
    bulb.style.setProperty('--y', `${light.y.toFixed(2)}%`);
    bulb.style.setProperty('--s', `${5 + (index * 5 % 3)}px`);
    bulb.style.setProperty('--bulb', ['#ffd27d', '#ffe1a3', '#ffbb63'][index % 3]);
    bulb.style.setProperty('--delay', `-${((index * 7) % 13) * 0.37}s`);
    bulb.style.setProperty('--twinkle', `${3.8 + (index * 5 % 7) * 0.42}s`);
    garland.append(bulb);
  });

  for (const sprig of SPRIGS) {
    const holder = document.createElement('span');
    holder.className = 'winter-sprig';
    holder.style.setProperty('--x', `${sprig.x}%`);
    holder.style.setProperty('--y', `${sprig.y}%`);
    holder.style.setProperty('--rotate', `${sprig.rotate}deg`);
    holder.style.setProperty('--flip', String(sprig.flip));
    holder.style.setProperty('--scale', String(sprig.scale));
    const svg = svgNode('svg', { viewBox: '0 0 72 32', focusable: 'false' });
    svg.append(
      svgNode('path', { d: sprigStem, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round' }),
      svgNode('path', { d: sprigNeedles, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linecap': 'round' }),
    );
    for (const [cx, cy] of sprigFrost) svg.append(svgNode('circle', { cx: String(cx), cy: String(cy), r: '1.35', fill: 'currentColor', class: 'frost-tip' }));
    holder.append(svg);
    garland.append(holder);
  }

  for (const frost of FROST) {
    const holder = document.createElement('span');
    holder.className = 'winter-frost';
    holder.style.setProperty('--x', `${frost.x}%`);
    holder.style.setProperty('--y', `${frost.y}%`);
    holder.style.setProperty('--rotate', `${frost.rotate}deg`);
    holder.style.setProperty('--scale', String(frost.scale));
    holder.style.setProperty('--delay', `${frost.delay}s`);
    const svg = svgNode('svg', { viewBox: '0 0 24 24', focusable: 'false' });
    svg.append(svgNode('path', { d: crystal, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    holder.append(svg);
    garland.append(holder);
  }

  decor.append(garland);
  return decor;
}

export function initWinterSnow(): void {
  const stage = document.querySelector<HTMLElement>('.stage');
  const scrim = stage?.querySelector('.scrim');
  if (!stage || !scrim || stage.querySelector('.winter-snow') || !isWinterCelebration(new Date())) return;

  const decor = createGarland();
  stage.insertBefore(decor, scrim);

  const layer = document.createElement('div');
  layer.className = 'winter-snow';
  layer.setAttribute('aria-hidden', 'true');

  for (let index = 0; index < 24; index++) {
    const flake = document.createElement('span');
    flake.className = 'winter-flake';
    const duration = 17 + (index * 7 % 12);
    flake.style.setProperty('--x', `${3 + (index * 53 % 94)}%`);
    flake.style.setProperty('--size', `${12 + (index * 11 % 14)}px`);
    flake.style.setProperty('--duration', `${duration}s`);
    flake.style.setProperty('--delay', `-${((index * 13 % 19) + 0.5) / 19 * duration}s`);
    flake.style.setProperty('--sway', `${(index % 2 ? -1 : 1) * (12 + index * 3 % 38)}px`);
    flake.style.setProperty('--rotation', `${index * 23 % 60}deg`);
    flake.style.setProperty('--alpha', String(0.42 + (index * 7 % 8) * 0.045));
    flake.style.setProperty('--static-y', `${13 + (index * 19 % 72)}%`);

    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', crystal);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.45');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    flake.append(svg);
    layer.append(flake);
  }

  // Paint below the existing scrim, labels, timeline, and scrolling story captions.
  stage.insertBefore(layer, scrim);
  let onScreen = true;
  const pauseWhenHidden = (): void => {
    const paused = document.hidden || !onScreen;
    layer.classList.toggle('paused', paused);
    decor.classList.toggle('paused', paused);
  };
  document.addEventListener('visibilitychange', pauseWhenHidden);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      pauseWhenHidden();
    }).observe(stage);
  }
  pauseWhenHidden();
}
