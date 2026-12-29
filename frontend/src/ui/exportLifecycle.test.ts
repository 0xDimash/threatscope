import { collectOwnedPages, createRequestGeneration } from './exportLifecycle';
import type { SecurityEvent } from '../types/contract';

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

function event(id: string, ts: string): SecurityEvent {
  return {
    id,
    ts,
    severity: 'low',
    type: 'test',
    description: 'Synthetic fixture event',
    src: { ip: '192.0.2.1', asset_id: null, host: null },
    dst: { ip: '192.0.2.2', asset_id: null, host: null },
    mitre: null,
    risk_delta: null,
    raw_source: 'fixture',
    meta: {},
  };
}

const gen = createRequestGeneration();
const first = gen.next();
eq(gen.isCurrent(first), true, 'new request is current');
const second = gen.next();
eq(gen.isCurrent(first), false, 'older request is stale after a newer one starts');
eq(gen.isCurrent(second), true, 'latest request is current');

let current = true;
const requested: Array<string | undefined> = [];
const pages = [
  { events: [event('b', '2026-01-01T00:00:02Z')], next_cursor: 'cursor-2' },
  { events: [event('a', '2026-01-01T00:00:01Z')], next_cursor: null },
];
const ok = await collectOwnedPages(async (cursor) => {
  requested.push(cursor);
  return pages[requested.length - 1];
}, 10, () => current);
eq(requested, [undefined, 'cursor-2'], 'owns pages until cursor ends');
eq(ok?.events.map((item) => item.id), ['a', 'b'], 'owned pages are sorted oldest first');
eq(ok?.truncated, false, 'not truncated under cap');

current = true;
const staleRequested: Array<string | undefined> = [];
const releases: Array<() => void> = [];
const stalePromise = collectOwnedPages(async (cursor) => {
  staleRequested.push(cursor);
  if (cursor === undefined) return { events: [event('one', '2026-01-01T00:00:01Z')], next_cursor: 'next' };
  await new Promise<void>((resolve) => { releases.push(resolve); });
  return { events: [event('two', '2026-01-01T00:00:02Z')], next_cursor: null };
}, 10, () => current);
while (releases.length === 0) await Promise.resolve();
current = false;
releases[0]();
eq(await stalePromise, null, 'stale pagination returns null');
eq(staleRequested, [undefined, 'next'], 'stale pagination stops after the in-flight page');

current = true;
const capped = await collectOwnedPages(async (cursor) => ({
  events: cursor === undefined
    ? [event('newer', '2026-01-01T00:00:03Z')]
    : [event('older', '2026-01-01T00:00:01Z')],
  next_cursor: cursor === undefined ? 'more' : null,
}), 1, () => current);
eq(capped, { events: [event('newer', '2026-01-01T00:00:03Z')], truncated: true }, 'cap keeps newest event and reports truncation');

console.log('exportLifecycle: ok');
