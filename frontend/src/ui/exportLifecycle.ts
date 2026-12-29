/**
 * Pure lifecycle helpers for async room work and event exports. They hold no DOM or network
 * state, so the guards are covered by `exportLifecycle.test.ts`.
 */
import type { SecurityEvent } from '../types/contract';
import { sortEvents } from './replayMath';

export interface PageResult {
  events: SecurityEvent[];
  next_cursor: string | null;
}

export interface RequestGeneration {
  /** Start a new request; only the latest started request is current. */
  next(): number;
  isCurrent(token: number): boolean;
}

export function createRequestGeneration(): RequestGeneration {
  let current = 0;
  return {
    next(): number {
      current += 1;
      return current;
    },
    isCurrent(token: number): boolean {
      return token === current;
    },
  };
}

/**
 * Follow `next_cursor` like `collectPages`, but re-check ownership before every request and
 * after each settle. Returns null as soon as the caller's view is gone, without another page.
 */
export async function collectOwnedPages(
  fetchPage: (cursor: string | undefined) => Promise<PageResult>,
  max: number,
  isCurrent: () => boolean,
): Promise<{ events: SecurityEvent[]; truncated: boolean } | null> {
  const all: SecurityEvent[] = [];
  let cursor: string | undefined;
  let truncated = false;
  for (let guard = 0; guard < 1000; guard += 1) {
    if (!isCurrent()) return null;
    const page = await fetchPage(cursor);
    if (!isCurrent()) return null;
    all.push(...page.events);
    if (!page.next_cursor || page.events.length === 0) break;
    if (all.length >= max) {
      truncated = true;
      break;
    }
    cursor = page.next_cursor;
  }
  const sorted = sortEvents(all);
  return truncated ? { events: sorted.slice(Math.max(0, sorted.length - max)), truncated } : { events: sorted, truncated };
}
