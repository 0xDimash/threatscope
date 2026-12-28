/**
 * Pure rules for the connection chip: no DOM, no timers, no network, so they are covered by
 * `connectionState.test.ts`.
 *
 * Three states, each with its own words and shape (never colour alone):
 *   live          the WebSocket is open; events are arriving.
 *   reconnecting  the feed is down and the client is retrying; the screen is frozen, not quiet.
 *   offline       the feed has been down for a while AND the API does not answer; the app runs on
 *                 the offline mock.
 */
export type Link = 'live' | 'reconnecting' | 'offline';
export type FeedState = 'connecting' | 'open' | 'closed';

/** How long the feed must be down, with the API silent, before the chip says "offline". */
export const OFFLINE_AFTER_MS = 5_000;
/** How often the API is probed while the feed is down. */
export const PROBE_MS = 2_000;

export interface LinkInput {
  feed: FeedState;
  /** null until a probe has answered; false when the API did not answer at all */
  apiUp: boolean | null;
  /** ms since the feed went down; 0 while it is open */
  downMs: number;
}

export function linkFor({ feed, apiUp, downMs }: LinkInput): Link {
  if (feed === 'open') return 'live';
  if (apiUp === false && downMs >= OFFLINE_AFTER_MS) return 'offline';
  return 'reconnecting';
}

export interface ChipView {
  glyph: string;
  label: string;
  /** read by assistive tech; says what the state means for the screen */
  hint: string;
}

/** Text and shape of the chip. `connectedBefore` tells a first connect from a lost connection. */
export function chipFor(link: Link, connectedBefore: boolean): ChipView {
  // "CONNECTED" describes the feed link only; the replay badge says LIVE when live data is shown.
  if (link === 'live') return { glyph: '●', label: 'CONNECTED', hint: 'Connected to the live feed.' };
  if (link === 'offline') {
    return { glyph: '✕', label: 'OFFLINE · MOCK', hint: 'The API is unreachable. Showing the offline mock.' };
  }
  return {
    glyph: '◐',
    label: connectedBefore ? 'RECONNECTING' : 'CONNECTING',
    hint: 'The live feed is down. What you see may be out of date.',
  };
}

/** Badge text for the replay panel's Live mode, so it never says LIVE while the feed is down. */
export function liveBadge(link: Link): string {
  if (link === 'live') return 'LIVE';
  return link === 'reconnecting' ? 'LIVE · RECONNECTING' : 'LIVE · OFFLINE';
}

/** Placeholder for an empty event list. */
export function emptyEventsText(link: Link): string {
  if (link === 'live') return 'No events yet. They appear here as they arrive.';
  if (link === 'reconnecting') return 'No events shown. The feed is reconnecting.';
  return 'No events shown. The API is offline.';
}

/** Empty-list text while a replay is selected, where "as they arrive" would be wrong. */
export function replayEmptyText(mode: 'demo' | 'history'): string {
  return mode === 'demo'
    ? 'No events in the recorded demo scenario.'
    : 'No events in this history window. Try a longer one, or Demo.';
}

/** Empty-list text when a replay has events loaded but the playhead is still before the first one. */
export const REPLAY_PENDING_TEXT = 'No events played yet. Press play or scrub forward.';
