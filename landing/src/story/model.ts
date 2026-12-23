/** What stands on the board: landmark shapes, word buildings, streets and the attack's wires. */
import { ASSETS, EVENTS, LINKS, type CityAsset, type Severity } from '../data';
import { PAGE, random, type Token } from './log';

export interface Block { x: number; y: number; z: number; w: number; h: number; d: number }
export interface Spot { x: number; y: number; z: number }
export interface Street { a: Spot; b: Spot }
export interface Wire { event: number; at: number; from: Spot; mid: Spot; to: Spot; radius: number; leaves: boolean }

/** Switches and the standby firewall share a cabinet with their neighbours, so they get no building. */
const INDOORS = new Set(['asset-core-switch', 'asset-ics-switch', 'asset-city-perimeter-fw-b']);
export const LANDMARKS: CityAsset[] = ASSETS.filter((a) => a.kind !== 'district' && a.kind !== 'external' && !INDOORS.has(a.id));
export const landmarkIndex = new Map(LANDMARKS.map((a, i) => [a.id, i]));

const SCALE = 1.35;

/** One silhouette per kind of device, plus the height a wire lands on. */
export function massing(kind: string): { blocks: Block[]; roof: number } {
  const blocks: Block[] = [];
  const add = (x: number, y: number, z: number, w: number, h: number, d: number): void => {
    blocks.push({ x: x * SCALE, y: y * SCALE, z: z * SCALE, w: w * SCALE, h: h * SCALE, d: d * SCALE });
  };
  let roof = 1;
  switch (kind) {
    case 'server': // rack hall
      add(0, 0, 0, 7, 0.5, 5.4);
      for (const x of [-2.3, 0, 2.3]) for (const z of [-1.3, 1.3]) add(x, 0.5, z, 1.5, 6.6 - Math.abs(x) * 0.8, 1.8);
      roof = 7.1;
      break;
    case 'db': // stacked storage plates
      for (let i = 0; i < 5; i++) add(0, i * 1.2, 0, 4.6, 0.9, 4.6);
      roof = 5.7;
      break;
    case 'gateway': // gate
      add(-1.7, 0, 0, 1.2, 5, 1.9);
      add(1.7, 0, 0, 1.2, 5, 1.9);
      add(0, 5, 0, 5, 1, 2.1);
      roof = 6;
      break;
    case 'scada': // plant hall with stacks
      add(0, 0, 0, 5.2, 1.8, 3.4);
      add(-1.6, 1.8, 0.4, 0.75, 3, 0.75);
      add(-0.2, 1.8, 0.4, 0.75, 2, 0.75);
      roof = 1.9;
      break;
    case 'cctv': // mast
      add(0, 0, 0, 1.8, 0.6, 1.8);
      add(0, 0.6, 0, 0.4, 5.8, 0.4);
      add(0, 6.2, 0.4, 1.6, 0.8, 2.1);
      roof = 7;
      break;
    default: // public service: a stepped tower
      add(0, 0, 0, 3.8, 1, 3.8);
      add(0, 1, 0, 2.7, 5.6, 2.7);
      add(0, 6.6, 0, 1.7, 1.9, 1.7);
      roof = 8.5;
  }
  return { blocks, roof: roof * SCALE };
}

const shapes = LANDMARKS.map((a) => massing(a.kind));
const reach = shapes.map(({ blocks }) => ({
  x: Math.max(...blocks.map((b) => Math.abs(b.x) + b.w / 2)),
  z: Math.max(...blocks.map((b) => Math.abs(b.z) + b.d / 2)),
}));
export const landmarkBlocks = shapes.flatMap(({ blocks }, asset) =>
  blocks.map((b) => ({ ...b, x: b.x + LANDMARKS[asset].x, z: b.z + LANDMARKS[asset].z, asset })));
export const roofOf = (id: string): Spot => {
  const i = landmarkIndex.get(id)!;
  return { x: LANDMARKS[i].x, y: shapes[i].roof, z: LANDMARKS[i].z };
};

/** Streets follow the inventory's connections between the buildings, each with one corner. */
export const streets: Street[] = (() => {
  const out: Street[] = [];
  const seen = new Set<string>();
  for (const { source, target } of LINKS) {
    const a = LANDMARKS[landmarkIndex.get(source) ?? -1];
    const b = LANDMARKS[landmarkIndex.get(target) ?? -1];
    const key = [source, target].sort().join();
    if (!a || !b || seen.has(key)) continue;
    seen.add(key);
    const corner = { x: b.x, y: 0, z: a.z };
    out.push({ a: { x: a.x, y: 0, z: a.z }, b: corner }, { a: corner, b: { x: b.x, y: 0, z: b.z } });
  }
  return out;
})();

export interface WordBlock { x: number; z: number; w: number; h: number; seed: number; event: number }

/** Every word becomes a terrace of narrow houses. Words under a landmark or on a street stay flat. */
export function wordBlocks(tokens: Token[]): WordBlock[] {
  const rnd = random(77);
  const half = PAGE.word / 2;
  const out: WordBlock[] = [];
  for (const token of tokens) {
    const parts = token.text.match(/[^._-]+[._-]?/g) ?? [token.text];
    let x = token.x;
    for (const part of parts) {
      const w = part.length * PAGE.char;
      const cx = x + w / 2;
      const seed = rnd();
      const tall = rnd();
      const away = Math.hypot(cx, token.z + 3);
      let h = 0.5 + tall ** 2.4 * Math.max(1.2, 6.4 - away * 0.075) + (tall > 0.95 ? 2 : 0);
      LANDMARKS.forEach((a, i) => {
        const dx = Math.abs(a.x - cx) - w / 2 - reach[i].x;
        const dz = Math.abs(a.z - token.z) - half - reach[i].z;
        if (dx < 0.7 && dz < 0.7) h = 0;
        else if (dx < 5 && dz < 6) h = Math.min(h, 0.45 + tall * 0.9);
      });
      for (const { a, b } of streets) {
        if (cx + w / 2 > Math.min(a.x, b.x) - 0.5 && cx - w / 2 < Math.max(a.x, b.x) + 0.5
          && token.z + half > Math.min(a.z, b.z) - 0.35 && token.z - half < Math.max(a.z, b.z) + 0.35) h = 0;
      }
      out.push({ x, z: token.z, w, h, seed, event: token.event });
      x += w;
    }
  }
  return out;
}

/** Outside addresses are four pins beyond the north edge of the board. */
const ADDRESSES = [...new Set(EVENTS.filter((e) => !e.srcAsset).map((e) => e.srcIp!))];
export const PINS: Spot[] = ADDRESSES.map((_, i) => ({ x: -27 + i * 18, y: 11 + (i % 2) * 5, z: -62 - (i % 2) * 5 }));

const RADIUS: Record<Severity, number> = { info: 0.07, low: 0.08, medium: 0.12, high: 0.17, critical: 0.24 };

export const wires: Wire[] = (() => {
  const used = new Map<string, number>();
  return EVENTS.map((e, event) => {
    const source = e.srcAsset ? roofOf(e.srcAsset) : PINS[ADDRESSES.indexOf(e.srcIp!)];
    const target = roofOf(e.dstAsset);
    // The log names the attacker first, but stolen data travels the other way.
    const leaves = e.type === 'data_exfiltration';
    const [from, to] = leaves ? [target, source] : [source, target];
    const key = `${e.srcAsset ?? e.srcIp}>${e.dstAsset}`;
    const n = used.get(key) ?? 0;
    used.set(key, n + 1);
    const span = Math.hypot(to.x - from.x, to.z - from.z);
    const side = (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 2.4;
    const mid = {
      x: (from.x + to.x) / 2 + side,
      y: Math.max(from.y, to.y) + 3 + span * (e.srcAsset ? 0.42 : 0.24) + n * 1.6,
      z: (from.z + to.z) / 2 + side * 0.4,
    };
    return { event, at: e.t, from, mid, to, radius: RADIUS[e.severity], leaves };
  });
})();
