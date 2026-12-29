/**
 * Connection monitor: one place that knows whether the live feed is up, reconnecting or the API
 * is gone, and tells the HUD, the replay badge, the menu and the offline banner.
 *
 * The WebSocket client (`data/socket.ts`) already reconnects with backoff; this only listens to
 * its status (`reportFeed`). While the feed is down it probes the API with `fetchState`, which has
 * no offline fallback: an answer of any status means the server is there (reconnecting), no answer
 * for `OFFLINE_AFTER_MS` means the app is running on the offline mock.
 *
 * All text is set with textContent.
 */
import './connection.css';
import { subscribeLocale, t } from '../i18n';
import { ApiError, fetchState } from '../data';
import { PROBE_MS, linkFor, type FeedState, type Link } from './connectionState';
import { editorT } from './editorUiMessages';
import { showNotice } from './notice';

export interface ConnectionSnapshot {
  link: Link;
  /** false until the feed has opened once, to tell "connecting" from "reconnecting" */
  connectedBefore: boolean;
}

export interface ConnectionMonitor {
  snapshot(): ConnectionSnapshot;
  /** Subscribe; the listener is called at once with the current state. Returns an unsubscribe. */
  subscribe(listener: (snapshot: ConnectionSnapshot) => void): () => void;
  /** Feed status from `connectFeed({ onStatus })`. */
  reportFeed(status: FeedState): void;
  /** Probe the API now (the banner's Retry). Resolves with the new link. */
  retry(): Promise<Link>;
  /** Called after the feed came back following an outage. */
  onRecovered(listener: () => void): () => void;
  /**
   * Pause/resume background probing when the shell is on a local-only tool page (building, logs,
   * AI). While suspended the monitor keeps its last snapshot but emits nothing and makes no probes.
   */
  setSuspended(suspended: boolean): void;
}

/** True when the API answered at all, even with an error status. */
async function probeApi(): Promise<boolean> {
  try {
    await fetchState(AbortSignal.timeout(2500));
    return true;
  } catch (error) {
    return error instanceof ApiError;
  }
}

export function createConnectionMonitor(probe: () => Promise<boolean> = probeApi): ConnectionMonitor {
  let feed: FeedState = 'connecting';
  let apiUp: boolean | null = null;
  let downSince: number | null = performance.now();
  let connectedBefore = false;
  let current: Link = 'reconnecting';
  let probing = false;
  let suspended = false;
  const listeners = new Set<(snapshot: ConnectionSnapshot) => void>();
  const recovered = new Set<() => void>();

  const snapshot = (): ConnectionSnapshot => ({ link: current, connectedBefore });

  function evaluate(): void {
    if (suspended) return;
    const downMs = downSince === null ? 0 : performance.now() - downSince;
    const next = linkFor({ feed, apiUp, downMs });
    if (next === current) return;
    const wasDown = current !== 'live';
    current = next;
    for (const listener of [...listeners]) listener(snapshot());
    if (next === 'live' && wasDown && connectedBefore) for (const listener of [...recovered]) listener();
  }

  async function probeNow(): Promise<void> {
    if (probing || suspended) return;
    probing = true;
    try {
      apiUp = await probe();
    } finally {
      probing = false;
    }
    evaluate();
  }

  // While the feed is down: re-evaluate every second (so "offline" appears on time) and probe every PROBE_MS.
  let ticks = 0;
  window.setInterval(() => {
    if (suspended || feed === 'open') return;
    ticks += 1;
    if (ticks % Math.round(PROBE_MS / 1000) === 0) void probeNow();
    evaluate();
  }, 1000);

  return {
    snapshot,
    subscribe(listener): () => void {
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    reportFeed(status): void {
      if (suspended) return;
      feed = status;
      if (status === 'open') {
        connectedBefore = true;
        apiUp = true;
        downSince = null;
      } else if (downSince === null) {
        downSince = performance.now();
        ticks = 0;
        void probeNow(); // answer "is the API there?" without waiting for the next tick
      }
      evaluate();
    },
    async retry(): Promise<Link> {
      if (!suspended) await probeNow();
      return current;
    },
    onRecovered(listener): () => void {
      recovered.add(listener);
      return () => recovered.delete(listener);
    },
    setSuspended(next): void {
      if (suspended === next) return;
      suspended = next;
      ticks = 0;
      if (!suspended) {
        // Start a fresh grace period; the feed reports its own state when it reconnects.
        downSince = null;
        evaluate();
      }
    },
  };
}

/** The app-wide monitor. `main.ts` feeds it the socket status. */
export const connection = createConnectionMonitor();

/**
 * Non-blocking banner shown while the link is `offline`: says the data is the offline mock and
 * offers Retry. Says "Reconnected" once when the feed returns.
 */
export function mountConnectionBanner(monitor: ConnectionMonitor = connection): () => void {
  document.querySelector('.conn-banner')?.remove();
  const root = document.createElement('div');
  root.className = 'conn-banner';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  root.hidden = true;
  const text = document.createElement('span');
  text.className = 'conn-banner-text';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'conn-banner-retry';
  let retrying = false;
  const paintCopy = (): void => {
    text.textContent = editorT('conn.bannerOffline');
    retry.textContent = retrying ? editorT('conn.retrying') : t('button.retry');
  };
  paintCopy();
  root.append(text, retry);
  document.body.appendChild(root);

  retry.addEventListener('click', () => {
    retry.disabled = true;
    retrying = true;
    retry.textContent = editorT('conn.retrying');
    void monitor.retry().then(() => {
      retrying = false;
      retry.disabled = false;
      retry.textContent = t('button.retry');
    });
  });

  let previous: Link = monitor.snapshot().link;
  const stop = monitor.subscribe(({ link }) => {
    root.hidden = link !== 'offline';
    if (link === 'live' && previous !== 'live' && monitor.snapshot().connectedBefore && previous === 'offline') {
      showNotice(editorT('conn.reconnected'));
    }
    previous = link;
  });
  const stopLocale = subscribeLocale(() => paintCopy());
  return () => {
    stopLocale();
    stop();
    root.remove();
  };
}
