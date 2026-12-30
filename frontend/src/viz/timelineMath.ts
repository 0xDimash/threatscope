/**
 * Pure helpers for the drill-down timeline: rows, offsets, aggregation into count badges,
 * keyboard stepping. No DOM, no clock, no network, so everything is covered by `timelineMath.test.ts`.
 */
import type { SecurityEvent, Severity } from '../types/contract';
import { rowOf, ROWS, type Row } from './killChain';

/** The timeline never draws more than this many events; the newest are kept and the panel says so. */
export const MAX_TIMELINE_EVENTS = 2000;

/** Marks closer than this (px, in the same row) merge into one count badge; a badge is ~24 px wide. */
export const BADGE_GAP_PX = 28;

export interface TimelineItem {
  event: SecurityEvent;
  /** ms from the start of the replay window, never negative */
  offset: number;
  row: Row;
}

const RANK: Record<Severity, number> = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };

/** A severity the contract knows, else `info` (the same fallback `STYLES` uses for arcs). */
export function severityOf(value: unknown): Severity {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(RANK, value) ? (value as Severity) : 'info';
}

export function severityRank(value: unknown): number {
  return RANK[severityOf(value)];
}

function tsOf(event: SecurityEvent): number {
  const ms = Date.parse(event.ts);
  return Number.isFinite(ms) ? ms : 0;
}

/** Events oldest first, each with its row and its offset from `origin` (epoch ms). */
export function buildItems(events: readonly SecurityEvent[], origin: number): TimelineItem[] {
  return events
    .map((event) => ({ event, offset: Math.max(0, tsOf(event) - origin), row: rowOf(event.type) }))
    .sort((a, b) => a.offset - b.offset || (a.event.id < b.event.id ? -1 : a.event.id > b.event.id ? 1 : 0));
}

/** Keep the newest `max` items. `dropped` is how many older ones were left out. */
export function capItems<T>(items: readonly T[], max: number = MAX_TIMELINE_EVENTS): { items: T[]; dropped: number } {
  if (items.length <= max) return { items: [...items], dropped: 0 };
  return { items: items.slice(items.length - max), dropped: items.length - max };
}

/** Events whose destination is `assetId` (the API's `asset_id` filter matches the destination). */
export function forAsset(items: readonly TimelineItem[], assetId: string | null): TimelineItem[] {
  if (!assetId) return [...items];
  return items.filter((item) => item.event.dst.asset_id === assetId);
}

/**
 * The attack an event belongs to: the scenario named in `meta.scenario`, which the simulator
 * writes. `meta` is free-form, so anything that is not a non-blank string means "no attack" (null).
 * Real incidents from the correlation engine would replace this; until then a scenario is an attack.
 */
export function attackOf(event: SecurityEvent): string | null {
  const meta: unknown = event.meta;
  if (typeof meta !== 'object' || meta === null) return null;
  const scenario = (meta as Record<string, unknown>).scenario;
  if (typeof scenario !== 'string') return null;
  const name = scenario.trim();
  return name === '' ? null : name;
}

export interface AttackOption {
  name: string;
  /** how many of the given items belong to it */
  count: number;
}

/** Each attack present in `items` once, in the order it first appears, with its event count. */
export function attacksIn(items: readonly TimelineItem[]): AttackOption[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const name = attackOf(item.event);
    if (name !== null) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count }));
}

/** Events of one attack. null keeps everything, including events that name no attack. */
export function forAttack(items: readonly TimelineItem[], attack: string | null): TimelineItem[] {
  if (attack === null) return [...items];
  return items.filter((item) => attackOf(item.event) === attack);
}

/** Rows that have at least one item, in kill-chain order; `other` only when it is used. */
export function visibleRows(items: readonly TimelineItem[]): Row[] {
  const used = new Set<Row>(items.map((item) => item.row));
  return ROWS.filter((row) => row !== 'other' || used.has(row));
}

/** How many items have happened by `position`. Position 0 means "before the first event". */
export function playedCount(items: readonly TimelineItem[], position: number): number {
  if (!(position > 0)) return 0;
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (items[mid].offset <= position) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Horizontal pixel of an offset inside a plot `width` px wide. A zero-length window maps to 0. */
export function xOf(offset: number, duration: number, width: number): number {
  if (!(duration > 0) || !(width > 0)) return 0;
  return Math.min(1, Math.max(0, offset / duration)) * width;
}

/** Inverse of `xOf`: pixel inside the plot to a window offset. */
export function offsetAt(x: number, duration: number, width: number): number {
  if (!(duration > 0) || !(width > 0)) return 0;
  return Math.min(1, Math.max(0, x / width)) * duration;
}

export interface Mark {
  row: Row;
  /** px inside the plot; the mean of the merged marks for a badge */
  x: number;
  count: number;
  /** indexes into the items array, `first` <= `last` */
  first: number;
  last: number;
  /** index of the most severe item (earliest on a tie) */
  lead: number;
}

export type MarkHit =
  | { x: number; y: number; radius: number }
  | { x: number; y: number; halfWidth: number; halfHeight: number };

/**
 * Index of the mark whose hit area contains `(x, y)` and whose visible centre is nearest to it.
 * Overlapping 44 px halos still pick the mark the pointer is visibly over; ties go to the first mark.
 */
export function pickMark(hits: readonly MarkHit[], x: number, y: number): number | null {
  let best: number | null = null;
  let bestDistance = Infinity;
  hits.forEach((hit, index) => {
    const dx = x - hit.x;
    const dy = y - hit.y;
    const inside = 'radius' in hit
      ? dx * dx + dy * dy <= hit.radius * hit.radius
      : Math.abs(dx) <= hit.halfWidth && Math.abs(dy) <= hit.halfHeight;
    if (!inside) return;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

/**
 * One mark per event, except that events in the same row closer than `gap` px collapse into a
 * badge with a count. `items` must be sorted by offset (as `buildItems` returns them).
 */
export function layoutMarks(
  items: readonly TimelineItem[],
  duration: number,
  width: number,
  gap: number = BADGE_GAP_PX,
): Mark[] {
  const marks: Mark[] = [];
  const open = new Map<Row, { mark: Mark; sumX: number; anchor: number }>();
  items.forEach((item, index) => {
    const x = xOf(item.offset, duration, width);
    const current = open.get(item.row);
    if (current && x - current.anchor < gap) {
      const { mark } = current;
      mark.count += 1;
      mark.last = index;
      current.sumX += x;
      mark.x = current.sumX / mark.count;
      if (severityRank(item.event.severity) > severityRank(items[mark.lead].event.severity)) mark.lead = index;
      return;
    }
    const mark: Mark = { row: item.row, x, count: 1, first: index, last: index, lead: index };
    marks.push(mark);
    open.set(item.row, { mark, sumX: x, anchor: x });
  });
  return marks;
}

/**
 * The item to select when stepping with the arrow keys. With a selection, the neighbour in that
 * direction (null at the ends). Without one, the first item after (`1`) or last at/before (`-1`)
 * the playhead.
 */
export function stepIndex(
  items: readonly TimelineItem[],
  selected: number | null,
  position: number,
  direction: 1 | -1,
): number | null {
  if (items.length === 0) return null;
  if (selected !== null) {
    const next = selected + direction;
    return next >= 0 && next < items.length ? next : null;
  }
  const played = playedCount(items, position);
  if (direction === 1) return played < items.length ? played : null;
  return played > 0 ? played - 1 : null;
}
