/**
 * The story as numbers. Scroll gives a position `s`; everything on screen is a pure function of `s`
 * (and the incident clock), so the page plays backwards exactly.
 *
 * Chapter i is on hold from `i` to `i + HOLD`, while its caption is pinned, and travels to the next
 * one from `i + HOLD` to `i + 1`.
 */
export interface ChapterBox { top: number; height: number }

/** Camera around a point: `az` and `el` in degrees, `shift` moves the picture aside for the caption. */
export interface Pose { x: number; y: number; z: number; az: number; el: number; dist: number; shift: number }

export const HOLD = 0.6;
export const CHAPTERS = 10;
export const END = CHAPTERS - 1 + HOLD;

const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function storyAt(scrollY: number, viewport: number, chapters: ChapterBox[]): number {
  let i = 0;
  while (i < chapters.length - 1 && scrollY >= chapters[i + 1].top) i++;
  const { top, height } = chapters[i];
  const y = Math.max(0, scrollY - top);
  const hold = Math.max(1, height - viewport);
  if (y <= hold) return clamp(i + (HOLD * y) / hold, 0, END);
  return clamp(i + HOLD + (1 - HOLD) * clamp((y - hold) / Math.max(1, height - hold)), 0, END);
}

/** The scroll position that shows `s`: the way back from `storyAt`. */
export function scrollAt(s: number, viewport: number, chapters: ChapterBox[]): number {
  const i = Math.min(chapters.length - 1, Math.floor(s));
  const { top, height } = chapters[i];
  const hold = Math.max(1, height - viewport);
  const u = s - i;
  return top + (u <= HOLD ? (u / HOLD) * hold : hold + ((u - HOLD) / (1 - HOLD)) * (height - hold));
}

/** Where reduced motion parks the scene: the end of the chapter whose caption fills the window. */
export const restAt = (s: number): number => Math.min(END, Math.round(s - 0.3 + 0.001) + HOLD);

type Key = readonly [number, number];
function along(keys: readonly Key[], s: number): number {
  if (s <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [b, vb] = keys[i];
    if (s > b) continue;
    const [a, va] = keys[i - 1];
    return va + ((vb - va) * (s - a)) / (b - a);
  }
  return keys[keys.length - 1][1];
}

/** Clock value while no incident is running: early enough that no wire has left yet. */
export const BEFORE = -2;
/** Seconds into the recorded incident. */
const CLOCK: Key[] = [
  [1.75, BEFORE], [2, 2], [2.6, 11.8], [3, 12.6], [3.6, 22], [4, 22.6], [4.6, 33.4],
  [5, 35.4], [5.6, 40], [6, 42], [6.6, 52.4], [7, 52.4], [7.6, 8.1], [7.75, 8.1], [8, BEFORE],
];
export const clockAt = (s: number): number => along(CLOCK, s);

/** 0 is morning, 1 is night. The incident lasts one day on this page, so light tells the time. */
export const nightAt = (clock: number): number => smooth(40.4, 43, clock);
/** 0..1 from morning to sunset; drives the sun. */
export const dayAt = (clock: number): number => clamp(clock / 41);
/** How far the lights have gone out, 0..1. */
export const lockAt = (clock: number): number => clamp((clock - 43.5) / 8.5);

export const riseAt = (s: number): number =>
  s < 4 ? smooth(0.66, 1.12, s) : s < 8.3 ? 1 - smooth(7.7, 8, s) : smooth(8.68, 9.02, s);
export const revealAt = (s: number): number => smooth(0.12, 0.5, s) * (1 - smooth(1, 1.42, s));
/** The single line lifting off the page and coming apart. */
export const liftAt = (s: number): number => smooth(7.82, 8.04, s) * (1 - smooth(8.62, 8.84, s));
export const openAt = (s: number): number => smooth(8.06, 8.52, s);

interface PoseKey extends Pose { s: number }
const k = (s: number, x: number, y: number, z: number, az: number, el: number, dist: number, shift = 1): PoseKey =>
  ({ s, x, y, z, az, el, dist, shift });

const WIDE: PoseKey[] = [
  k(0, 0, 0, 2, 0, 89.9, 104, 0), k(0.6, 0, 0, 0, 0, 89.9, 92, 0),
  k(1, 0, 0, -2, -34, 30, 205), k(1.6, 0, 0, -2, -20, 27, 190),
  k(2, -2, 5, -14, 22, 21, 84), k(2.6, -2, 5, -12, 34, 19, 74),
  k(3, -2, 5, -8, 44, 15, 50), k(3.6, -2, 5, -8, 62, 17, 46),
  k(4, 6, 3, -14, 26, 34, 98), k(4.6, -1, 2, -7, -12, 33, 104),
  k(5, -13, 4, 4, -30, 20, 62), k(5.6, -12, 6, 0, -48, 17, 76),
  k(6, 0, 0, 0, -18, 34, 150), k(6.6, 0, 0, -2, 8, 40, 168),
  k(7, 0, 0, -4, 30, 36, 150), k(7.6, -2, 6, -9, -26, 16, 52),
  k(8, 0, 4, 0, -10, 52, 62), k(8.6, 0, 20, 0, -24, 28, 122),
  k(9, 0, 0, -2, -30, 34, 176), k(9.6, 0, 0, -2, -24, 32, 172),
];

/** Portrait screens see a third of the width, so wide views move back and close views stay put. */
const PHONE_DIST: Record<string, number> = {
  0: 92, 0.6: 84, 1: 330, 1.6: 310, 2: 118, 2.6: 108, 3: 78, 3.6: 74, 4: 165, 4.6: 165, 5: 100, 5.6: 118,
  6: 270, 6.6: 290, 7: 250, 7.6: 84, 8: 104, 8.6: 178, 9: 300, 9.6: 290,
};
const TALL: PoseKey[] = WIDE.map((p) => ({ ...p, dist: PHONE_DIST[p.s] }));

export function poseAt(s: number, phone: boolean): Pose {
  const keys = phone ? TALL : WIDE;
  let i = 1;
  while (i < keys.length - 1 && s > keys[i].s) i++;
  const a = keys[i - 1];
  const b = keys[i];
  const t = i % 2 ? clamp((s - a.s) / (b.s - a.s)) : smooth(a.s, b.s, s);
  const mix = (key: keyof Pose): number => a[key] + (b[key] - a[key]) * t;
  return { x: mix('x'), y: mix('y'), z: mix('z'), az: mix('az'), el: mix('el'), dist: mix('dist'), shift: mix('shift') };
}

/** The first plate lifts from the log, then the remaining three slide apart. */
export function layerCount(s: number): number {
  if (s <= 7.9) return 0;
  const open = openAt(s);
  return 1 + Number(open >= 0.06) + Number(open >= 0.34) + Number(open >= 0.66);
}

/** Use the actual stage edge, since storyAt is already clamped during the exit. */
export const storyVolume = (bottom: number, viewport: number): number =>
  smooth(0, 1, bottom / Math.max(1, viewport));
