import { overlaps } from './labels';

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
const check = (ok: boolean, what: string): void => { if (!ok) throw new Error(what); };

check(overlaps(box(0, 0, 10, 10), box(5, 5, 15, 15)), 'overlapping boxes');
check(!overlaps(box(0, 0, 10, 10), box(10, 0, 20, 10)), 'touching boxes do not overlap');
check(!overlaps(box(0, 0, 10, 10), box(14, 0, 20, 10), 4), 'gap covers padding');
check(overlaps(box(0, 0, 10, 10), box(13, 0, 20, 10), 4), 'padding catches close boxes');
