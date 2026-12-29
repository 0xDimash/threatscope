/**
 * Optional City simulation view for ThreatScope.
 *
 * Northspar is a self-contained, fictional campus drawn as an isometric SVG. Arcs show authored
 * synthetic event relationships between buildings; they are logical links in a local dataset,
 * not observed traffic, network topology, physical routes or proof of cause. The module makes
 * no API, socket, storage or asset request. Mount it with:
 *
 *   const unmount = mountCityWorkspace(hostElement);
 *
 * The only navigation target is the existing verified `#/building` hash route, offered as a
 * plain link with a note that it opens a separate synthetic office, not this fictional campus.
 * Mounting replaces the host's children; the returned cleanup aborts every listener and, if the
 * root is still mounted, clears the host again. Calling it more than once is safe.
 */
import './cityWorkspace.css';
import {
  CITY_BUILDINGS,
  CITY_BUILDINGS_BY_ID,
  CITY_BUILDING_LINK,
  CITY_CATEGORIES,
  CITY_CATEGORIES_BY_ID,
  CITY_COMPACT_VIEWBOX,
  CITY_EVENTS,
  CITY_ISO,
  CITY_VIEWBOX,
  CITY_WINDOWS,
  CITY_WINDOW_LABEL,
  buildingEventCount,
  buildingFloorCounts,
  cityAnchor,
  cityClock,
  cityIso,
  cityTimeWindow,
  countCityEvents,
  filterCityEvents,
  touchesBuilding,
  type CityBuilding,
  type CityBuildingId,
  type CityCategory,
  type CityCategoryFilter,
  type CityCategoryId,
  type CityEvent,
  type CityFloor,
  type CityTimeWindowId,
} from './cityData';

const SVG_NS = 'http://www.w3.org/2000/svg';
const COMPACT_QUERY = '(max-width: 640px)';
let instanceCount = 0;

interface Pt {
  x: number;
  y: number;
}

interface Face {
  tl: Pt;
  tr: Pt;
  br: Pt;
  bl: Pt;
}

interface BoxSpec {
  gx: number;
  gy: number;
  w: number;
  d: number;
  z0: number;
  z1: number;
  rows?: number;
  colsLeft?: number;
  colsRight?: number;
  seed?: number;
  part?: string;
}

type SvgAttrs = Record<string, string | number | undefined>;
type InspectorFocus =
  | { kind: 'detail-back' }
  | { kind: 'overview-building'; id: CityBuildingId }
  | null;
type SelectionSource = 'map' | 'list' | 'back';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: SvgAttrs = {},
  text?: string,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined) node.setAttribute(key, String(value));
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

function ptString(points: readonly Pt[]): string {
  return points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
}

function lerp(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function facePoint(face: Face, u: number, v: number): Pt {
  const top = lerp(face.tl, face.tr, u);
  const bottom = lerp(face.bl, face.br, u);
  return lerp(top, bottom, v);
}

function faceQuad(face: Face, u0: number, u1: number, v0: number, v1: number): Pt[] {
  return [
    facePoint(face, u0, v0),
    facePoint(face, u1, v0),
    facePoint(face, u1, v1),
    facePoint(face, u0, v1),
  ];
}

function faceCircle(face: Face, cu: number, cv: number, ru: number, rv: number, steps: number): Pt[] {
  const points: Pt[] = [];
  for (let i = 0; i < steps; i += 1) {
    const angle = (Math.PI * 2 * i) / steps;
    points.push(facePoint(face, cu + Math.cos(angle) * ru, cv + Math.sin(angle) * rv));
  }
  return points;
}

function polygon(
  parent: Element,
  points: readonly Pt[],
  className: string,
  attrs: SvgAttrs = {},
): SVGPolygonElement {
  const node = svgEl('polygon', { class: className, points: ptString(points), ...attrs });
  parent.append(node);
  return node;
}

function line(parent: Element, a: Pt, b: Pt, className: string): SVGLineElement {
  const node = svgEl('line', { class: className, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  parent.append(node);
  return node;
}

function boxFaces(gx: number, gy: number, w: number, d: number, z0: number, z1: number): {
  left: Face;
  right: Face;
  top: Pt[];
  base: Pt[];
} {
  const x0 = gx - w / 2;
  const x1 = gx + w / 2;
  const y0 = gy - d / 2;
  const y1 = gy + d / 2;
  const a = cityIso(x0, y0, z0);
  const e = cityIso(x1, y0, z0);
  const s = cityIso(x1, y1, z0);
  const west = cityIso(x0, y1, z0);
  const at = cityIso(x0, y0, z1);
  const et = cityIso(x1, y0, z1);
  const st = cityIso(x1, y1, z1);
  const wt = cityIso(x0, y1, z1);
  return {
    left: { tl: wt, tr: st, br: s, bl: west },
    right: { tl: st, tr: et, br: e, bl: s },
    top: [at, et, st, wt],
    base: [a, e, s, west],
  };
}

function addWindows(
  parent: Element,
  face: Face,
  side: 'left' | 'right',
  cols: number,
  rows: number,
  seed: number,
): void {
  if (cols <= 0 || rows <= 0) return;
  const u0 = 0.08;
  const u1 = 0.92;
  const v0 = 0.07;
  const v1 = 0.93;
  const cellW = (u1 - u0) / cols;
  const cellH = (v1 - v0) / rows;
  const sideSalt = side === 'left' ? 3 : 8;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const a = u0 + col * cellW + cellW * 0.2;
      const b = u0 + (col + 1) * cellW - cellW * 0.2;
      const c = v0 + row * cellH + cellH * 0.2;
      const d = v0 + (row + 1) * cellH - cellH * 0.2;
      const lit = (seed * 13 + row * 7 + col * 5 + sideSalt) % 11 < 3;
      polygon(
        parent,
        faceQuad(face, a, b, c, d),
        `city-window${lit ? ' is-lit' : ''}`,
      );
    }
  }
}

function drawBox(parent: Element, spec: BoxSpec): ReturnType<typeof boxFaces> {
  const faces = boxFaces(spec.gx, spec.gy, spec.w, spec.d, spec.z0, spec.z1);
  const part = spec.part ?? 'city-part';
  const group = svgEl('g', { class: part });
  parent.append(group);
  polygon(group, [faces.left.tl, faces.left.tr, faces.left.br, faces.left.bl], 'city-bld-edge city-bld-left');
  polygon(group, [faces.right.tl, faces.right.tr, faces.right.br, faces.right.bl], 'city-bld-edge city-bld-right');
  polygon(group, faces.top, 'city-bld-edge city-bld-top');
  const rows = spec.rows ?? 0;
  if (rows > 0) {
    const seed = spec.seed ?? 1;
    addWindows(group, faces.left, 'left', spec.colsLeft ?? 0, rows, seed);
    addWindows(group, faces.right, 'right', spec.colsRight ?? 0, rows, seed);
  }
  return faces;
}

function addMast(parent: Element, base: Pt, top: Pt, beacon = false): void {
  line(parent, base, top, 'city-mast');
  if (beacon) parent.append(svgEl('circle', { class: 'city-beacon', cx: top.x, cy: top.y, r: 3.6 }));
}

function drawRoofDetails(parent: Element, building: CityBuilding): void {
  const { gx, gy } = building;
  switch (building.style) {
    case 'tower': {
      const mastBase = cityIso(gx, gy, 4.3);
      const mastTop = cityIso(gx, gy, 5.35);
      addMast(parent, mastBase, mastTop, true);
      const crossA = cityIso(gx - 0.22, gy, 4.9);
      const crossB = cityIso(gx + 0.22, gy, 4.9);
      line(parent, crossA, crossB, 'city-mast-thin');
      break;
    }
    case 'dishes': {
      const mastA = cityIso(gx + 0.62, gy + 0.25, 2.95);
      const mastATop = cityIso(gx + 0.62, gy + 0.25, 4.3);
      addMast(parent, mastA, mastATop, false);
      const dish = cityIso(gx + 0.62, gy + 0.25, 3.88);
      parent.append(
        svgEl('ellipse', {
          class: 'city-dish',
          cx: dish.x,
          cy: dish.y,
          rx: 13,
          ry: 8,
          transform: `rotate(-28 ${dish.x.toFixed(1)} ${dish.y.toFixed(1)})`,
        }),
      );
      line(parent, dish, cityIso(gx + 0.36, gy + 0.25, 4.08), 'city-mast-thin');
      const mastB = cityIso(gx - 0.72, gy - 0.48, 2.95);
      const mastBTop = cityIso(gx - 0.72, gy - 0.48, 3.62);
      addMast(parent, mastB, mastBTop, true);
      break;
    }
    case 'vault': {
      const faces = boxFaces(gx, gy, building.width, building.depth, 0, 1.85);
      polygon(parent, faceCircle(faces.right, 0.52, 0.55, 0.25, 0.34, 20), 'city-vault-door');
      polygon(parent, faceCircle(faces.right, 0.52, 0.55, 0.18, 0.245, 20), 'city-vault-ring');
      const hub = facePoint(faces.right, 0.52, 0.55);
      parent.append(svgEl('circle', { class: 'city-vault-hub', cx: hub.x, cy: hub.y, r: 3.2 }));
      line(parent, facePoint(faces.right, 0.4, 0.55), facePoint(faces.right, 0.64, 0.55), 'city-vault-spoke');
      line(parent, facePoint(faces.right, 0.52, 0.38), facePoint(faces.right, 0.52, 0.72), 'city-vault-spoke');
      drawBox(parent, { gx: gx - 0.6, gy: gy - 0.25, w: 0.62, d: 0.56, z0: 1.85, z1: 2.15 });
      drawBox(parent, { gx: gx + 0.48, gy: gy + 0.1, w: 0.52, d: 0.5, z0: 1.85, z1: 2.08 });
      break;
    }
    case 'stacks': {
      const stacks = [
        { gx: gx - 1.15, gy: gy - 0.55, top: 3.35 },
        { gx: gx + 0.95, gy: gy - 0.15, top: 2.95 },
      ];
      for (const stack of stacks) {
        drawBox(parent, { gx: stack.gx, gy: stack.gy, w: 0.54, d: 0.54, z0: 1.55, z1: stack.top, part: 'city-stack' });
        drawBox(parent, { gx: stack.gx, gy: stack.gy, w: 0.68, d: 0.68, z0: stack.top, z1: stack.top + 0.14, part: 'city-stack-cap' });
      }
      break;
    }
    case 'cross': {
      const base = cityIso(gx - 0.35, gy - 0.1, 2.9);
      parent.append(svgEl('circle', { class: 'city-roof-lamp', cx: base.x, cy: base.y, r: 4.2 }));
      break;
    }
    case 'barrel': {
      const x0 = gx - building.width / 2;
      const x1 = gx + building.width / 2;
      const y0 = gy - building.depth / 2;
      const y1 = gy + building.depth / 2;
      const steps = 8;
      const profile = Array.from({ length: steps + 1 }, (_, index) => {
        const t = index / steps;
        return { y: y0 + (y1 - y0) * t, z: 1.2 + Math.sin(Math.PI * t) * 0.62 };
      });
      const cap = [
        cityIso(x1, y0, 1.2),
        ...profile.map((point) => cityIso(x1, point.y, point.z)),
        cityIso(x1, y1, 1.2),
      ];
      polygon(parent, cap, 'city-bld-edge city-bld-right city-roof-cap');
      for (let index = 0; index < steps; index += 1) {
        const a = profile[index];
        const b = profile[index + 1];
        polygon(
          parent,
          [cityIso(x0, a.y, a.z), cityIso(x1, a.y, a.z), cityIso(x1, b.y, b.z), cityIso(x0, b.y, b.z)],
          'city-bld-edge city-bld-top city-roof-strip',
        );
      }
      const faces = boxFaces(gx, gy, building.width, building.depth, 0, 1.2);
      polygon(parent, faceQuad(faces.right, 0.27, 0.73, 0.24, 0.93), 'city-garage-door');
      for (const v of [0.41, 0.58, 0.75]) {
        line(
          parent,
          facePoint(faces.right, 0.3, v),
          facePoint(faces.right, 0.7, v),
          'city-garage-rib',
        );
      }
      break;
    }
    case 'stepped': {
      const faces = boxFaces(gx, gy, 1.8, 1.4, 2.65, 2.75);
      polygon(parent, faces.top, 'city-bld-edge city-bld-top city-roof-cap');
      break;
    }
  }
}

function drawBuilding(g: SVGGElement, building: CityBuilding): void {
  const { gx, gy } = building;
  const base = cityIso(gx, gy, 0);
  const extent = (building.width + building.depth) / 2;
  g.append(
    svgEl('ellipse', {
      class: 'city-shadow',
      cx: base.x,
      cy: base.y + extent * CITY_ISO.y * 0.32 + 4,
      rx: extent * CITY_ISO.x * 0.9,
      ry: extent * CITY_ISO.y * 0.82,
    }),
  );

  const style = building.style;
  if (style === 'tower') {
    drawBox(g, { gx, gy, w: 2.6, d: 2.6, z0: 0, z1: 3.3, rows: 4, colsLeft: 3, colsRight: 3, seed: 4 });
    drawBox(g, { gx, gy, w: 1.75, d: 1.75, z0: 3.3, z1: 4.3, rows: 1, colsLeft: 2, colsRight: 2, seed: 5, part: 'city-tier' });
  } else if (style === 'dishes') {
    drawBox(g, { gx, gy, w: 2.4, d: 2.6, z0: 0, z1: 2.55, rows: 3, colsLeft: 3, colsRight: 3, seed: 6 });
    drawBox(g, { gx: gx - 0.3, gy: gy - 0.35, w: 1.3, d: 1.2, z0: 2.55, z1: 2.95, part: 'city-tier' });
  } else if (style === 'vault') {
    drawBox(g, { gx, gy, w: 2.8, d: 2.4, z0: 0, z1: 1.85, rows: 2, colsLeft: 3, colsRight: 3, seed: 8 });
  } else if (style === 'stacks') {
    drawBox(g, { gx, gy, w: 3.6, d: 2.4, z0: 0, z1: 1.55, rows: 3, colsLeft: 4, colsRight: 5, seed: 9 });
    drawBox(g, { gx, gy: gy - 0.25, w: 2.2, d: 1.1, z0: 1.55, z1: 1.92, rows: 1, colsLeft: 2, colsRight: 4, seed: 10, part: 'city-tier' });
  } else if (style === 'cross') {
    drawBox(g, { gx, gy: gy - 0.25, w: 3.2, d: 1.7, z0: 0, z1: 2.0, rows: 4, colsLeft: 2, colsRight: 4, seed: 11 });
    drawBox(g, { gx, gy: gy + 0.15, w: 1.7, d: 3.0, z0: 0, z1: 2.35, rows: 4, colsLeft: 4, colsRight: 2, seed: 12, part: 'city-wing' });
    drawBox(g, { gx, gy: gy - 0.1, w: 1.45, d: 1.45, z0: 2.35, z1: 2.9, rows: 1, colsLeft: 2, colsRight: 2, seed: 13, part: 'city-tier' });
  } else if (style === 'barrel') {
    drawBox(g, { gx, gy, w: 4.4, d: 2.2, z0: 0, z1: 1.2, rows: 2, colsLeft: 3, colsRight: 5, seed: 14 });
  } else {
    drawBox(g, { gx, gy, w: 3.0, d: 2.6, z0: 0, z1: 1.1, rows: 1, colsLeft: 3, colsRight: 3, seed: 15 });
    drawBox(g, { gx, gy, w: 2.4, d: 2.0, z0: 1.1, z1: 1.85, rows: 1, colsLeft: 2, colsRight: 2, seed: 16, part: 'city-tier' });
    drawBox(g, { gx, gy, w: 1.8, d: 1.4, z0: 1.85, z1: 2.65, rows: 1, colsLeft: 2, colsRight: 2, seed: 17, part: 'city-tier' });
  }

  drawRoofDetails(g, building);

  const anchor = cityIso(gx, gy, building.anchorZ);
  g.append(
    svgEl('circle', { class: 'city-port', cx: anchor.x, cy: anchor.y, r: 4 }),
    svgEl('circle', { class: 'city-port-core', cx: anchor.x, cy: anchor.y, r: 1.5 }),
  );

  const faces = boxFaces(gx, gy, building.width, building.depth, 0, 0).base;
  const xs = faces.map((point) => point.x);
  const ys = faces.map((point) => point.y);
  const minX = Math.min(...xs) - 12;
  const maxX = Math.max(...xs) + 12;
  const minY = anchor.y - 26;
  const maxY = Math.max(...ys) + 14;
  g.append(
    svgEl('rect', {
      class: 'city-bld-focus',
      x: minX - 4,
      y: minY - 4,
      width: maxX - minX + 8,
      height: maxY - minY + 8,
      rx: 10,
    }),
    svgEl('rect', {
      class: 'city-bld-hit',
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
      rx: 8,
    }),
  );
}

function glyphShape(category: CityCategory): SVGGElement {
  const group = svgEl('g');
  const color = category.color;
  if (category.shape === 'circle') {
    group.append(svgEl('circle', { r: 4.2, fill: color }));
  } else if (category.shape === 'diamond') {
    group.append(svgEl('polygon', { points: '0,-5 5,0 0,5 -5,0', fill: color }));
  } else if (category.shape === 'square') {
    group.append(svgEl('rect', { x: -4, y: -4, width: 8, height: 8, rx: 1.2, fill: color }));
  } else if (category.shape === 'triangle') {
    group.append(svgEl('polygon', { points: '0,-5 5.2,4.2 -5.2,4.2', fill: color }));
  } else {
    group.append(svgEl('circle', { r: 4, fill: 'none', stroke: color, 'stroke-width': 2.2 }));
  }
  return group;
}

function glyphSvg(category: CityCategory, className: string): SVGSVGElement {
  const svg = svgEl('svg', {
    class: className,
    viewBox: '-7 -7 14 14',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  svg.append(glyphShape(category));
  return svg;
}

function legendSwatch(category: CityCategory): SVGSVGElement {
  const svg = svgEl('svg', {
    class: 'city-swatch',
    viewBox: '0 0 52 16',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  svg.append(
    svgEl('line', {
      x1: 1,
      y1: 8,
      x2: 51,
      y2: 8,
      stroke: category.color,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-dasharray': category.dash || undefined,
    }),
    svgEl('circle', { cx: 26, cy: 8, r: 7, fill: '#11110f', stroke: '#11110f', 'stroke-width': 1 }),
  );
  const glyph = glyphShape(category);
  glyph.setAttribute('transform', 'translate(26 8) scale(0.82)');
  svg.append(glyph);
  return svg;
}

function quadMidpoint(from: Pt, control: Pt, to: Pt): Pt {
  return {
    x: (from.x + 2 * control.x + to.x) / 4,
    y: (from.y + 2 * control.y + to.y) / 4,
  };
}

export function mountCityWorkspace(host: HTMLElement): () => void {
  let disposed = false;
  const controller = new AbortController();
  const { signal } = controller;
  const instance = ++instanceCount;

  // ---------- State ----------
  let category: CityCategoryFilter = 'all';
  let timeWindowId: CityTimeWindowId = 'all';
  let selectedBuildingId: CityBuildingId | null = null;
  let activeEventId: string | null = null;
  let hotEventId: string | null = null;
  let visibleIds = new Set<string>(CITY_EVENTS.map((event) => event.id));
  const visibleBuildingCounts = new Map<CityBuildingId, number>(
    CITY_BUILDINGS.map((building) => [building.id, buildingEventCount(building.id, CITY_EVENTS)]),
  );

  const eventsById = new Map(CITY_EVENTS.map((event) => [event.id, event]));
  const buildingEls = new Map<CityBuildingId, SVGGElement>();
  const labelEls = new Map<CityBuildingId, HTMLSpanElement>();
  const arcEls = new Map<string, SVGGElement>();
  const categoryButtons = new Map<CityCategoryFilter, HTMLButtonElement>();
  const windowButtons = new Map<CityTimeWindowId, HTMLButtonElement>();

  // ---------- Helpers over state ----------
  const currentVisible = (): CityEvent[] => filterCityEvents(CITY_EVENTS, category, timeWindowId);
  const totalEvents = CITY_EVENTS.length;
  const totalBuildings = CITY_BUILDINGS.length;

  function categoryLabel(filter: CityCategoryFilter): string {
    return filter === 'all' ? 'All categories' : CITY_CATEGORIES_BY_ID[filter].label;
  }

  function windowLabel(id: CityTimeWindowId): string {
    const window = cityTimeWindow(id);
    return window.id === 'all' ? 'full night' : window.label;
  }

  // ---------- Root skeleton ----------
  const root = el('section', 'city-ws');
  root.dataset.cityRoot = 'true';
  const titleId = `city-ws-${instance}-title`;
  const categoryLabelId = `city-ws-${instance}-category-label`;
  const windowLabelId = `city-ws-${instance}-window-label`;
  root.setAttribute('aria-labelledby', titleId);

  const shell = el('div', 'city-shell');

  // ---------- Header ----------
  const header = el('header', 'city-head');
  const headMain = el('div', 'city-head-main');
  const kicker = el('p', 'city-kicker', 'ThreatScope · City simulation');
  const title = el('h1', 'city-title', 'Northspar after hours');
  title.id = titleId;
  const lead = el(
    'p',
    'city-lead',
    'Read authored events across a fictional campus. Arcs are logical links in synthetic records — not live telemetry, physical routes, or proof of cause.',
  );
  headMain.append(kicker, title, lead);

  const headMeta = el('aside', 'city-head-meta');
  headMeta.setAttribute('aria-label', 'Provenance and dataset size');
  const badges = el('p', 'city-badges');
  badges.append(
    el('span', 'city-badge city-badge-synthetic', 'Synthetic · not observed'),
    el('span', 'city-badge', 'No live feed'),
  );
  const facts = el('ul', 'city-facts');
  const factBuildings = el('li');
  factBuildings.append(el('strong', '', pad2(totalBuildings)), document.createTextNode(' buildings'));
  const factEvents = el('li');
  factEvents.append(el('strong', '', pad2(totalEvents)), document.createTextNode(' synthetic events'));
  const factWindow = el('li');
  factWindow.append(el('strong', '', CITY_WINDOW_LABEL), document.createTextNode(' window'));
  facts.append(factBuildings, factEvents, factWindow);
  headMeta.append(badges, facts);
  header.append(headMain, headMeta);

  // ---------- Controls ----------
  const controls = el('section', 'city-controls');
  controls.setAttribute('aria-label', 'Filter synthetic events');

  const categoryGroup = el('div', 'city-control-group');
  const catLabel = el('span', 'city-control-label', 'Event category');
  catLabel.id = categoryLabelId;
  const categoryChips = el('div', 'city-chips');
  categoryChips.setAttribute('role', 'group');
  categoryChips.setAttribute('aria-labelledby', categoryLabelId);

  const categoryFilters: CityCategoryFilter[] = ['all', ...CITY_CATEGORIES.map((item) => item.id)];
  for (const filter of categoryFilters) {
    const button = el('button', 'city-chip city-chip-category');
    button.type = 'button';
    button.dataset.category = filter;
    const label = el('span', 'city-chip-label', filter === 'all' ? 'All' : CITY_CATEGORIES_BY_ID[filter].label);
    const count = filter === 'all' ? totalEvents : countCityEvents(CITY_EVENTS, filter as CityCategoryId);
    const countEl = el('span', 'city-chip-count', pad2(count));
    if (filter === 'all') {
      button.setAttribute('aria-label', `All categories, ${plural(totalEvents, 'synthetic event')}`);
      button.append(label, countEl);
    } else {
      button.append(glyphSvg(CITY_CATEGORIES_BY_ID[filter], 'city-chip-glyph'), label, countEl);
      button.setAttribute('aria-label', `${categoryLabel(filter)} category, ${plural(count, 'synthetic event')}`);
    }
    button.addEventListener(
      'click',
      () => {
        if (category === filter) return;
        category = filter;
        applyFilters(true);
      },
      { signal },
    );
    categoryButtons.set(filter, button);
    categoryChips.append(button);
  }
  categoryGroup.append(catLabel, categoryChips);

  const windowGroup = el('div', 'city-control-group');
  const winLabel = el('span', 'city-control-label', 'Time window');
  winLabel.id = windowLabelId;
  const windowChips = el('div', 'city-chips');
  windowChips.setAttribute('role', 'group');
  windowChips.setAttribute('aria-labelledby', windowLabelId);
  for (const window of CITY_WINDOWS) {
    const button = el('button', 'city-chip city-chip-window', window.label);
    button.type = 'button';
    button.dataset.window = window.id;
    button.setAttribute('aria-label', window.ariaLabel);
    button.addEventListener(
      'click',
      () => {
        if (timeWindowId === window.id) return;
        timeWindowId = window.id;
        applyFilters(true);
      },
      { signal },
    );
    windowButtons.set(window.id, button);
    windowChips.append(button);
  }
  windowGroup.append(winLabel, windowChips);

  const resetButton = el('button', 'city-reset city-reset-top', 'Reset filters');
  resetButton.type = 'button';
  resetButton.addEventListener('click', () => resetFilters(false), { signal });

  controls.append(categoryGroup, windowGroup, resetButton);

  // ---------- Main grid: map column + rail ----------
  const main = el('div', 'city-main');
  const mapCol = el('div', 'city-map-col');
  const stage = el('div', 'city-stage');
  const plate = el('div', 'city-stage-plate');
  plate.setAttribute('aria-hidden', 'true');
  plate.append(el('span', 'city-plate-fig', 'Fig. 01'), el('span', 'city-plate-note', 'Logical links · not physical routes'));

  const clipId = `city-ws-${instance}-ground-clip`;
  const map = svgEl('svg', {
    class: 'city-map',
    viewBox: `${CITY_VIEWBOX.x} ${CITY_VIEWBOX.y} ${CITY_VIEWBOX.width} ${CITY_VIEWBOX.height}`,
    preserveAspectRatio: 'xMidYMid meet',
    role: 'group',
    'aria-label':
      'Isometric map of seven fictional Northspar campus buildings. Arcs show logical links in authored synthetic events, not observed routes. Select a building to inspect its fictional floors.',
  });

  const defs = svgEl('defs');
  const clipPath = svgEl('clipPath', { id: clipId });
  const groundCorners = [
    cityIso(-9, -9, 0),
    cityIso(9, -9, 0),
    cityIso(9, 9, 0),
    cityIso(-9, 9, 0),
  ];
  clipPath.append(svgEl('polygon', { points: ptString(groundCorners) }));
  defs.append(clipPath);
  for (const item of CITY_CATEGORIES) {
    const marker = svgEl('marker', {
      id: `city-ws-${instance}-arrow-${item.id}`,
      viewBox: '0 0 10 10',
      refX: 8,
      refY: 5,
      markerWidth: 7,
      markerHeight: 7,
      orient: 'auto',
      markerUnits: 'strokeWidth',
    });
    marker.append(svgEl('path', { d: 'M0,1 L9,5 L0,9 Z', fill: item.color }));
    defs.append(marker);
  }
  map.append(defs);

  const groundLayer = svgEl('g', { class: 'city-ground', 'aria-hidden': 'true' });
  groundLayer.append(svgEl('polygon', { class: 'city-ground-plate', points: ptString(groundCorners) }));
  const groundDetail = svgEl('g', { 'clip-path': `url(#${clipId})` });
  for (let step = -8; step <= 8; step += 2) {
    line(groundDetail, cityIso(step, -9, 0), cityIso(step, 9, 0), 'city-grid-line');
    line(groundDetail, cityIso(-9, step, 0), cityIso(9, step, 0), 'city-grid-line');
  }
  groundDetail.append(
    svgEl('ellipse', { class: 'city-ground-ring city-ground-ring-outer', cx: 500, cy: 320, rx: 322, ry: 161 }),
    svgEl('ellipse', { class: 'city-ground-ring', cx: 500, cy: 320, rx: 232, ry: 116 }),
  );
  groundLayer.append(groundDetail);
  map.append(groundLayer);

  const buildingsLayer = svgEl('g', { class: 'city-buildings' });
  map.append(buildingsLayer);
  const drawOrder = [...CITY_BUILDINGS].sort((a, b) => a.gx + a.gy - (b.gx + b.gy));

  function handleBuildingKey(event: KeyboardEvent, building: CityBuilding): void {
    const key = event.key;
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      selectBuilding(building.id, 'map');
      return;
    }
    if (key === 'Escape' && selectedBuildingId !== null) {
      event.preventDefault();
      clearSelection();
      announce('Selection cleared.');
      return;
    }
    let targetIndex: number | null = null;
    const currentIndex = CITY_BUILDINGS.findIndex((item) => item.id === building.id);
    if (key === 'ArrowRight' || key === 'ArrowDown') targetIndex = (currentIndex + 1) % totalBuildings;
    if (key === 'ArrowLeft' || key === 'ArrowUp') targetIndex = (currentIndex - 1 + totalBuildings) % totalBuildings;
    if (key === 'Home') targetIndex = 0;
    if (key === 'End') targetIndex = totalBuildings - 1;
    if (targetIndex !== null) {
      event.preventDefault();
      buildingEls.get(CITY_BUILDINGS[targetIndex].id)?.focus();
    }
  }

  for (const building of drawOrder) {
    const group = svgEl('g', {
      class: 'city-bld',
      role: 'button',
      tabindex: 0,
      'aria-pressed': 'false',
      'data-building-id': building.id,
    });
    drawBuilding(group, building);
    group.addEventListener('click', () => selectBuilding(building.id, 'map'), { signal });
    group.addEventListener('keydown', (event) => handleBuildingKey(event, building), { signal });
    buildingsLayer.append(group);
    buildingEls.set(building.id, group);
  }

  const linkLayer = svgEl('g', { class: 'city-links', 'aria-hidden': 'true' });
  const pairSlots = new Map<string, number>();
  for (const event of CITY_EVENTS) {
    const categoryInfo = CITY_CATEGORIES_BY_ID[event.category];
    const from = cityAnchor(event.sourceId);
    const to = cityAnchor(event.targetId);
    const pairKey = [event.sourceId, event.targetId].sort().join('|');
    const slot = pairSlots.get(pairKey) ?? 0;
    pairSlots.set(pairKey, slot + 1);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const bend = 44 + slot * 14;
    const control = {
      x: (from.x + to.x) / 2 + (-dy / length) * bend,
      y: (from.y + to.y) / 2 + (dx / length) * bend,
    };
    const pathData = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${control.x.toFixed(1)} ${control.y.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
    const link = svgEl('g', { class: 'city-link', 'data-event-id': event.id });
    link.append(
      svgEl('path', {
        class: 'city-link-path',
        d: pathData,
        stroke: categoryInfo.color,
        'stroke-dasharray': categoryInfo.dash || undefined,
        'stroke-linecap': 'round',
        'marker-end': `url(#city-ws-${instance}-arrow-${categoryInfo.id})`,
      }),
    );
    const mid = quadMidpoint(from, control, to);
    const badge = svgEl('g', {
      class: 'city-link-badge',
      transform: `translate(${mid.x.toFixed(1)} ${mid.y.toFixed(1)})`,
    });
    badge.append(svgEl('circle', { class: 'city-link-badge-bg', r: 10 }));
    const glyph = glyphShape(categoryInfo);
    glyph.setAttribute('transform', 'scale(0.84)');
    badge.append(glyph);
    link.append(badge);
    linkLayer.append(link);
    arcEls.set(event.id, link);
  }
  map.append(linkLayer);

  const labelsLayer = el('div', 'city-labels');
  labelsLayer.setAttribute('aria-hidden', 'true');
  for (const building of CITY_BUILDINGS) {
    const label = el('span', 'city-label', `${pad2(building.index)} ${building.shortName}`);
    label.dataset.buildingId = building.id;
    labelsLayer.append(label);
    labelEls.set(building.id, label);
  }

  stage.append(plate, map, labelsLayer);

  const stageMeta = el('div', 'city-stage-meta');
  const stageStatus = el('p', 'city-stage-status', `${totalEvents} of ${totalEvents} synthetic events shown`);
  stageStatus.setAttribute('aria-hidden', 'true');
  const stageHint = el('p', 'city-stage-hint', 'Select a building with tap, click or Enter.');
  stageMeta.append(stageStatus, stageHint);

  const legend = el('div', 'city-legend');
  legend.setAttribute('role', 'group');
  legend.setAttribute('aria-label', 'Legend');
  legend.append(el('span', 'city-legend-title', 'Legend'));
  for (const item of CITY_CATEGORIES) {
    const entry = el('span', 'city-legend-item');
    entry.append(legendSwatch(item), el('span', '', item.label));
    legend.append(entry);
  }
  legend.append(
    el(
      'p',
      'city-legend-note',
      'Logical connection only: not a cable, physical route, observed traffic, or proof that one event caused another.',
    ),
  );

  mapCol.append(stage, stageMeta, legend);

  // ---------- Rail: inspector + ledger ----------
  const rail = el('aside', 'city-rail');
  const inspector = el('section', 'city-inspector');
  inspector.setAttribute('aria-label', 'Building inspector');
  const inspectorBody = el('div', 'city-inspector-body');
  inspector.append(inspectorBody);

  const ledger = el('section', 'city-ledger');
  ledger.setAttribute('aria-labelledby', `city-ws-${instance}-ledger-title`);
  const ledgerHead = el('div', 'city-ledger-head');
  const ledgerHeadText = el('div');
  const ledgerKicker = el('p', 'city-kicker', 'Recorded synthetic ledger');
  const ledgerTitle = el('h2', 'city-ledger-title', 'Synthetic event ledger');
  ledgerTitle.id = `city-ws-${instance}-ledger-title`;
  ledgerHeadText.append(ledgerKicker, ledgerTitle);
  const ledgerCount = el('span', 'city-ledger-count', `${pad2(totalEvents)} / ${totalEvents} shown`);
  ledgerHead.append(ledgerHeadText, ledgerCount);
  const ledgerNote = el(
    'p',
    'city-ledger-note',
    'Each row is one authored fictional event. Source → destination is a logical relationship in the dataset, not a network path.',
  );
  const eventList = el('ol', 'city-event-list');
  eventList.setAttribute('aria-label', 'Filtered synthetic events');
  const emptyState = el('div', 'city-ledger-empty');
  emptyState.hidden = true;
  const emptyText = el('p', 'city-ledger-empty-text');
  const emptyReset = el('button', 'city-reset city-reset-empty', 'Reset filters');
  emptyReset.type = 'button';
  emptyReset.addEventListener('click', () => resetFilters(true), { signal });
  emptyState.append(emptyText, emptyReset);
  ledger.append(ledgerHead, ledgerNote, emptyState, eventList);

  rail.append(inspector, ledger);
  main.append(mapCol, rail);

  // ---------- Footer ----------
  const footer = el('footer', 'city-foot');
  footer.append(
    el('span', 'city-foot-mark', 'Northspar civic campus · fictional'),
    el(
      'span',
      'city-foot-note',
      'No API, storage or live feed is used. All buildings, floors and events are authored for this view; the campus is not a real place or network.',
    ),
  );

  const announcer = el('p', 'city-visually-hidden');
  announcer.setAttribute('role', 'status');
  announcer.setAttribute('aria-live', 'polite');
  announcer.setAttribute('aria-atomic', 'true');

  shell.append(header, controls, main, footer, announcer);
  root.append(shell);
  host.replaceChildren(root);

  // ---------- Rendering ----------
  function announce(message: string): void {
    announcer.textContent = message;
  }

  function applyViewBox(): void {
    const compact = window.matchMedia(COMPACT_QUERY).matches;
    const vb = compact ? CITY_COMPACT_VIEWBOX : CITY_VIEWBOX;
    map.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.width} ${vb.height}`);
    for (const building of CITY_BUILDINGS) {
      const label = labelEls.get(building.id);
      if (!label) continue;
      label.style.left = `${((building.label.x - vb.x) / vb.width) * 100}%`;
      label.style.top = `${((building.label.y - vb.y) / vb.height) * 100}%`;
    }
  }

  function updateBuildingAria(building: CityBuilding): void {
    const group = buildingEls.get(building.id);
    if (!group) return;
    const count = visibleBuildingCounts.get(building.id) ?? 0;
    const selected = building.id === selectedBuildingId;
    group.setAttribute(
      'aria-label',
      `${building.name}, fictional ${building.kind.toLowerCase()}, ${plural(building.floors.length, 'floor')}, ${plural(count, 'visible synthetic event')} touching this building.${selected ? ' Selected.' : ''} Press Enter or Space to ${selected ? 'return to the campus index' : 'inspect it'}.`,
    );
  }

  function updateFilterControls(): void {
    for (const [id, button] of categoryButtons) {
      button.setAttribute('aria-pressed', String(category === id));
    }
    for (const [id, button] of windowButtons) {
      button.setAttribute('aria-pressed', String(timeWindowId === id));
    }
    resetButton.dataset.idle = String(category === 'all' && timeWindowId === 'all');
  }

  function updateStageStatus(visible: readonly CityEvent[]): void {
    stageStatus.textContent =
      visible.length === 0
        ? 'No synthetic events match this filter'
        : `${visible.length} of ${totalEvents} synthetic events shown`;
    ledgerCount.textContent = `${pad2(visible.length)} / ${totalEvents} shown`;
  }

  function updateSceneVisibility(visible: readonly CityEvent[]): void {
    visibleIds = new Set(visible.map((event) => event.id));
    for (const [id, arc] of arcEls) {
      arc.classList.toggle('is-off', !visibleIds.has(id));
    }
    for (const building of CITY_BUILDINGS) {
      const count = buildingEventCount(building.id, visible);
      visibleBuildingCounts.set(building.id, count);
      const quiet = visible.length > 0 && count === 0;
      buildingEls.get(building.id)?.classList.toggle('is-quiet', quiet);
      labelEls.get(building.id)?.classList.toggle('is-quiet', quiet);
      updateBuildingAria(building);
    }
  }

  function updateEventRowsActive(): void {
    for (const row of eventList.querySelectorAll<HTMLButtonElement>('.city-event')) {
      const active = row.dataset.eventId === activeEventId;
      row.classList.toggle('is-active', active);
      row.setAttribute('aria-pressed', String(active));
    }
  }

  function applyEmphasis(): void {
    const focusId = hotEventId ?? activeEventId;
    const focusEvent = focusId ? eventsById.get(focusId) ?? null : null;
    for (const [id, arc] of arcEls) {
      if (!visibleIds.has(id)) {
        arc.classList.remove('is-focus', 'is-related', 'is-dim');
        continue;
      }
      const event = eventsById.get(id);
      if (!event) continue;
      const isFocus = focusId === id;
      const related = !focusEvent && selectedBuildingId !== null && touchesBuilding(event, selectedBuildingId);
      const dim = focusEvent ? !isFocus : selectedBuildingId !== null ? !related : false;
      arc.classList.toggle('is-focus', isFocus);
      arc.classList.toggle('is-related', related);
      arc.classList.toggle('is-dim', dim);
    }
    for (const building of CITY_BUILDINGS) {
      const group = buildingEls.get(building.id);
      const label = labelEls.get(building.id);
      if (!group || !label) continue;
      const selected = building.id === selectedBuildingId;
      const endpoint = focusEvent ? touchesBuilding(focusEvent, building.id) : false;
      group.classList.toggle('is-selected', selected);
      group.classList.toggle('is-endpoint', endpoint);
      group.setAttribute('aria-pressed', String(selected));
      label.classList.toggle('is-selected', selected);
      label.classList.toggle('is-endpoint', endpoint);
      updateBuildingAria(building);
    }
    updateEventRowsActive();
  }

  function renderInspector(visible: readonly CityEvent[], focusAfter: InspectorFocus = null): void {
    inspectorBody.replaceChildren();
    const building = selectedBuildingId ? CITY_BUILDINGS_BY_ID[selectedBuildingId] : null;

    if (!building) {
      const overKicker = el('p', 'city-kicker', `Campus index · ${totalBuildings} buildings`);
      const heading = el('h2', 'city-inspector-title', 'Choose a building');
      const summary = el(
        'p',
        'city-inspector-summary',
        'Select a building on the map or in this index to inspect its fictional floors and the visible synthetic events that touch it.',
      );
      const list = el('ul', 'city-building-list');
      for (const item of CITY_BUILDINGS) {
        const count = buildingEventCount(item.id, visible);
        const li = el('li');
        const button = el('button', 'city-building-btn');
        button.type = 'button';
        button.dataset.buildingId = item.id;
        button.setAttribute(
          'aria-label',
          `Inspect ${item.name}, fictional ${item.kind.toLowerCase()}, ${plural(item.floors.length, 'floor')}, ${plural(count, 'visible synthetic event')} touching it.`,
        );
        const index = el('span', 'city-building-index', pad2(item.index));
        const mainText = el('span', 'city-building-main');
        mainText.append(
          el('span', 'city-building-name', item.name),
          el('span', 'city-building-kind', item.kind),
        );
        const countEl = el('span', 'city-building-count', `${pad2(count)} ${count === 1 ? 'event' : 'events'}`);
        button.append(index, mainText, countEl);
        button.addEventListener('click', () => selectBuilding(item.id, 'list'), { signal });
        li.append(button);
        list.append(li);
      }
      inspectorBody.append(overKicker, heading, summary, list);
      if (focusAfter?.kind === 'overview-building') {
        inspectorBody
          .querySelector<HTMLButtonElement>(`.city-building-btn[data-building-id="${focusAfter.id}"]`)
          ?.focus({ preventScroll: true });
      }
      return;
    }

    const counts = buildingFloorCounts(building.id, visible);
    const touching = buildingEventCount(building.id, visible);
    const back = el('button', 'city-back', '← Campus index');
    back.type = 'button';
    back.setAttribute('aria-label', 'Back to campus index');
    back.addEventListener('click', () => selectBuilding(building.id, 'back'), { signal });

    const detailKicker = el(
      'p',
      'city-kicker',
      `Building ${pad2(building.index)} / ${pad2(totalBuildings)} · ${building.kind}`,
    );
    const heading = el('h2', 'city-inspector-title', building.name);
    const summary = el('p', 'city-inspector-summary', building.summary);
    const stat = el(
      'p',
      'city-inspector-stat',
      `${touching} of ${visible.length} visible synthetic events touch this building.`,
    );
    const floors = el('ul', 'city-floors');
    floors.setAttribute('aria-label', `${building.name} fictional floors`);
    for (const floor of [...building.floors].reverse()) {
      const count = counts[floor.level] ?? 0;
      const item = floorRow(floor, count);
      floors.append(item);
    }
    const actions = el('div', 'city-inspector-actions');
    const link = el('a', 'city-nav-link');
    link.href = CITY_BUILDING_LINK;
    link.append(document.createTextNode('Open existing building workspace '), el('span', 'city-nav-arrow', '↗'));
    link.setAttribute('aria-label', 'Open the existing building workspace, hash building. Separate synthetic office demo.');
    const linkNote = el(
      'p',
      'city-nav-note',
      'Goes to #/building, the separate synthetic office demo. It is not this fictional campus building.',
    );
    actions.append(link, linkNote);

    inspectorBody.append(back, detailKicker, heading, summary, stat, floors, actions);

    if (focusAfter?.kind === 'detail-back') back.focus({ preventScroll: true });
  }

  function floorRow(floor: CityFloor, count: number): HTMLLIElement {
    const item = el('li', `city-floor${count > 0 ? ' is-hit' : ''}`);
    item.setAttribute(
      'aria-label',
      `${floor.level}, ${floor.name}: ${plural(count, 'visible synthetic event')}`,
    );
    item.append(
      el('span', 'city-floor-level', floor.level),
      el('span', 'city-floor-name', floor.name),
      el('span', 'city-floor-count', `${count} ${count === 1 ? 'event' : 'events'}`),
    );
    return item;
  }

  function eventRow(event: CityEvent): HTMLLIElement {
    const categoryInfo = CITY_CATEGORIES_BY_ID[event.category];
    const source = CITY_BUILDINGS_BY_ID[event.sourceId];
    const target = CITY_BUILDINGS_BY_ID[event.targetId];
    const li = el('li');
    const button = el('button', 'city-event');
    button.type = 'button';
    button.dataset.eventId = event.id;
    button.setAttribute('aria-pressed', String(activeEventId === event.id));
    button.setAttribute(
      'aria-label',
      `${event.id}, ${cityClock(event.minute)}, ${categoryInfo.label}. ${source.name} ${event.sourceFloor} to ${target.name} ${event.targetFloor}. Authored synthetic logical link. Press to focus this link.`,
    );
    const time = el('span', 'city-event-time', cityClock(event.minute));
    const glyph = el('span', 'city-event-glyph');
    glyph.append(glyphSvg(categoryInfo, 'city-event-glyph-svg'));
    const mainText = el('span', 'city-event-main');
    const categoryLine = el('span', 'city-event-cat', categoryInfo.label);
    const route = el('span', 'city-event-route');
    route.append(
      document.createTextNode(`${source.shortName} `),
      el('span', 'city-event-floor', event.sourceFloor),
      el('span', 'city-event-arrow', ' → '),
      document.createTextNode(`${target.shortName} `),
      el('span', 'city-event-floor', event.targetFloor),
    );
    mainText.append(categoryLine, route);
    const id = el('span', 'city-event-id', event.id);
    const note = el('span', 'city-event-note', event.note);
    button.append(time, glyph, mainText, id, note);
    li.append(button);
    return li;
  }

  function renderLedger(visible: readonly CityEvent[]): void {
    eventList.replaceChildren();
    const empty = visible.length === 0;
    emptyState.hidden = !empty;
    eventList.hidden = empty;
    if (empty) {
      emptyText.textContent = `No authored events match ${categoryLabel(category)} in ${windowLabel(timeWindowId)}. Reset to see all ${totalEvents} synthetic events.`;
      return;
    }
    const fragment = document.createDocumentFragment();
    for (const event of visible) fragment.append(eventRow(event));
    eventList.append(fragment);
  }

  function applyFilters(reportChange: boolean): void {
    const visible = currentVisible();
    if (activeEventId && !visible.some((event) => event.id === activeEventId)) activeEventId = null;
    hotEventId = null;
    updateFilterControls();
    updateStageStatus(visible);
    updateSceneVisibility(visible);
    renderLedger(visible);
    renderInspector(visible);
    applyEmphasis();
    if (reportChange) {
      announce(
        `${categoryLabel(category)}, ${windowLabel(timeWindowId)}. ${visible.length} of ${totalEvents} synthetic events shown.`,
      );
    }
  }

  function resetFilters(focusFirstFilter: boolean): void {
    category = 'all';
    timeWindowId = 'all';
    applyFilters(true);
    if (focusFirstFilter) categoryButtons.get('all')?.focus({ preventScroll: true });
  }

  function clearSelection(focusAfter: InspectorFocus = null): void {
    selectedBuildingId = null;
    activeEventId = null;
    hotEventId = null;
    renderInspector(currentVisible(), focusAfter);
    applyEmphasis();
  }

  function selectBuilding(id: CityBuildingId, source: SelectionSource): void {
    if (selectedBuildingId === id) {
      selectedBuildingId = null;
      activeEventId = null;
      hotEventId = null;
      if (source === 'back') {
        renderInspector(currentVisible(), { kind: 'overview-building', id });
        announce('Campus index. Building selection cleared.');
      } else {
        renderInspector(currentVisible());
        announce('Building selection cleared. Campus index shown.');
      }
      applyEmphasis();
      return;
    }

    selectedBuildingId = id;
    activeEventId = null;
    hotEventId = null;
    const visible = currentVisible();
    renderInspector(visible, source === 'list' ? { kind: 'detail-back' } : null);
    applyEmphasis();
    const building = CITY_BUILDINGS_BY_ID[id];
    const count = visibleBuildingCounts.get(id) ?? 0;
    announce(
      `${building.name} selected. ${plural(count, 'visible synthetic event')} touch this building out of ${visible.length} shown.`,
    );
  }

  function toggleActiveEvent(event: CityEvent): void {
    if (activeEventId === event.id) {
      activeEventId = null;
      renderInspector(currentVisible());
      applyEmphasis();
      announce(`${event.id} link focus cleared.`);
      return;
    }
    activeEventId = event.id;
    selectedBuildingId = event.targetId;
    renderInspector(currentVisible());
    applyEmphasis();
    const source = CITY_BUILDINGS_BY_ID[event.sourceId];
    const target = CITY_BUILDINGS_BY_ID[event.targetId];
    announce(
      `${event.id} selected: ${CITY_CATEGORIES_BY_ID[event.category].label} event at ${cityClock(event.minute)}, ${source.name} to ${target.name}. ${target.name} shown in the inspector.`,
    );
  }

  function setHotEvent(id: string | null): void {
    if (hotEventId === id) return;
    hotEventId = id;
    applyEmphasis();
  }

  function eventRowFromTarget(target: EventTarget | null): HTMLButtonElement | null {
    if (!(target instanceof Element)) return null;
    return target.closest<HTMLButtonElement>('.city-event');
  }

  eventList.addEventListener(
    'click',
    (event) => {
      const row = eventRowFromTarget(event.target);
      if (!row?.dataset.eventId) return;
      const item = eventsById.get(row.dataset.eventId);
      if (item) toggleActiveEvent(item);
    },
    { signal },
  );
  eventList.addEventListener(
    'pointerover',
    (event) => {
      const row = eventRowFromTarget(event.target);
      if (!row || (event.relatedTarget instanceof Node && row.contains(event.relatedTarget))) return;
      setHotEvent(row.dataset.eventId ?? null);
    },
    { signal },
  );
  eventList.addEventListener(
    'pointerout',
    (event) => {
      const row = eventRowFromTarget(event.target);
      if (!row || (event.relatedTarget instanceof Node && row.contains(event.relatedTarget))) return;
      if (hotEventId === row.dataset.eventId) setHotEvent(null);
    },
    { signal },
  );
  eventList.addEventListener(
    'focusin',
    (event) => {
      const row = eventRowFromTarget(event.target);
      if (row?.dataset.eventId) setHotEvent(row.dataset.eventId);
    },
    { signal },
  );
  eventList.addEventListener(
    'focusout',
    (event) => {
      const row = eventRowFromTarget(event.target);
      if (row && hotEventId === row.dataset.eventId) setHotEvent(null);
    },
    { signal },
  );

  // ---------- Lifecycle ----------
  applyViewBox();
  const compactQuery = window.matchMedia(COMPACT_QUERY);
  compactQuery.addEventListener('change', applyViewBox, { signal });
  applyFilters(false);
  for (const building of CITY_BUILDINGS) updateBuildingAria(building);

  return () => {
    if (disposed) return;
    disposed = true;
    controller.abort();
    if (root.parentNode === host) host.replaceChildren();
  };
}
