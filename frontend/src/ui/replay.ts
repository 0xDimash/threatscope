/**
 * Replay and time controls: Live / Demo / History switch, play-pause, speed and a scrub bar.
 *
 * Replayed events leave through `host.applyEvent`, the same function the WebSocket feed calls, so
 * arcs, HUD rows and counters take one render path. All text is set with textContent.
 */
import './replay.css';
import { subscribeLocale, t, type MessageKey, type MessageParams } from '../i18n';
import type { SecurityEvent } from '../types/contract';
import type { AggregateState } from './hud';
import { ApiError, fetchEvents } from '../data/api';
import type { Link } from './connectionState';
import { createReplay, type ReplaySnapshot } from './replayController';
import { roomT, type RoomMessageKey } from './roomUiMessages';
import {
  SPEEDS, collectPages, fractionOf, formatClock, killChainOf, lastWindow, levelOf, positionFromFraction,
  tally, topTypes,
} from './replayMath';
import demoScenario from './demoScenario.json';
import { isCompact } from './compact';
import { addToDock, announceOpen, closeWhenOtherOpens } from './dock';
import { clearReplayQuery, parseReplayLink } from './replayLink';

export type ReplayMode = 'live' | 'demo' | 'history';

export interface ReplayHost {
  /** Draw one event: arc (when `animate`) and HUD row. Must be the live feed's own handler. */
  applyEvent(event: SecurityEvent, animate: boolean): void;
  applyState(state: AggregateState): void;
  /** Remove arcs in flight and HUD rows. */
  clear(): void;
  /** Relative HUD times follow this clock while replaying; null returns to wall time. */
  setClock(clock: (() => number) | null): void;
  /** Back to live: refetch the aggregate counters. */
  restoreLive(): void;
  /** The events a replay just loaded, or null when it was unloaded (the timeline draws these). */
  onLoad?(loaded: { events: readonly SecurityEvent[]; source: 'demo' | 'history'; truncated: boolean } | null): void;
  /** The playhead moved or the play state changed. */
  onProgress?(progress: { position: number; duration: number; playing: boolean }): void;
  /** The user switched between live, demo and history, before the previous rows are cleared. */
  onMode?(mode: ReplayMode): void;
  /** Empty-list text for the HUD while replaying (`null` restores the feed text). */
  onHint?(hint: string | null): void;
}

export interface ReplayUi {
  /** True while the live feed should drive the screen. */
  isLive(): boolean;
  /** Jump to a window offset in ms (the timeline's playhead and marks). */
  seek(positionMs: number): void;
  /** While true the playhead holds still (a drag on the timeline). */
  hold(on: boolean): void;
  toggle(): void;
  pause(): void;
  /** Feed state, so the Live badge never says LIVE while the feed is down. */
  setLink(link: Link): void;
  dispose(): void;
}

const WINDOWS: Array<{ labelKey: RoomMessageKey; minutes: number }> = [
  { labelKey: 'replay.window5m', minutes: 5 },
  { labelKey: 'replay.window15m', minutes: 15 },
  { labelKey: 'replay.window1h', minutes: 60 },
  { labelKey: 'replay.window24h', minutes: 1440 },
];
type NoteSpec =
  | { shared: true; key: MessageKey; params?: MessageParams }
  | { shared?: false; key: RoomMessageKey; params?: MessageParams };

type HintSpec =
  | { shared: true; key: MessageKey }
  | { shared?: false; key: RoomMessageKey }
  | null;
const PAGE_SIZE = 500;
const MAX_EVENTS = 3000;
const TICK_MS = 50;

function node<K extends keyof HTMLElementTagNameMap>(
  tag: K, className: string, text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function button(className: string, text: string, label?: string): HTMLButtonElement {
  const b = node('button', className, text);
  b.type = 'button';
  if (label) b.setAttribute('aria-label', label);
  return b;
}

export function mountReplay(hudHost: HTMLElement, host: ReplayHost): ReplayUi {
  hudHost.querySelector('.replay')?.remove();
  hudHost.querySelector('.replay-toggle')?.remove();
  // Read the defence link once when the room opens; later Demo clicks start normally from 0.
  const deepLink = parseReplayLink(window.location.search);
  let initialAt: number | null = deepLink.demo ? deepLink.at : null;

  const root = node('section', 'replay');

  const modeRow = node('div', 'replay-row replay-modes');
  const modeButtons: Record<ReplayMode, HTMLButtonElement> = {
    live: button('replay-mode', ''),
    demo: button('replay-mode', ''),
    history: button('replay-mode', ''),
  };
  const badge = node('span', 'replay-badge');
  badge.setAttribute('role', 'status');
  // phones only (hidden by CSS elsewhere): folds the controls down to this row so the scene stays visible
  const foldBtn = button('replay-fold', '▾', '');
  for (const key of Object.keys(modeButtons) as ReplayMode[]) modeButtons[key].dataset.mode = key;
  modeRow.append(modeButtons.live, modeButtons.demo, modeButtons.history, badge, foldBtn);

  // the bar button that opens this panel on a phone (hidden on a desktop, where the panel floats)
  const toggleBtn = button('replay-toggle', '', '');
  toggleBtn.setAttribute('aria-expanded', 'false');
  addToDock(hudHost, toggleBtn, 'replay');

  const windowRow = node('div', 'replay-row replay-windows');
  const windowLabelEl = node('span', 'replay-label');
  const windowButtons = WINDOWS.map((w) => {
    const b = button('replay-win', '', '');
    b.dataset.minutes = String(w.minutes);
    return b;
  });
  windowRow.append(windowLabelEl, ...windowButtons);

  const transport = node('div', 'replay-row replay-transport');
  const playBtn = button('replay-play', '▶', '');
  const speedButtons = SPEEDS.map((s) => {
    const b = button('replay-speed', `${s}x`, '');
    b.dataset.speed = String(s);
    return b;
  });
  const timeLabel = node('span', 'replay-time', '00:00 / 00:00');
  transport.append(playBtn, ...speedButtons, timeLabel);

  const scrub = node('input', 'replay-scrub');
  scrub.type = 'range';
  scrub.min = '0';
  scrub.max = '1000';
  scrub.step = '1';
  scrub.value = '0';

  const note = node('div', 'replay-note');
  note.setAttribute('role', 'status');
  note.setAttribute('aria-live', 'polite');
  root.append(modeRow, windowRow, transport, scrub, note);
  hudHost.appendChild(root);

  let mode: ReplayMode = 'live';
  let folded = isCompact();
  let minutes = 15;
  let loadToken = 0;
  let dragging = false;
  let lastSnapshot: ReplaySnapshot | null = null;
  let link: Link = 'live';
  let noteSpec: NoteSpec | null = null;
  let hintSpec: HintSpec = null;

  function windowText(minutes: number): string {
    const match = WINDOWS.find((w) => w.minutes === minutes);
    return match ? roomT(match.labelKey) : '';
  }

  function noteText(spec: NoteSpec): string {
    return spec.shared ? t(spec.key, spec.params) : roomT(spec.key, spec.params);
  }

  function paintStatic(): void {
    root.setAttribute('aria-label', roomT('replay.controls'));
    modeButtons.live.textContent = roomT('replay.live');
    modeButtons.demo.textContent = roomT('replay.demo');
    modeButtons.history.textContent = roomT('replay.history');
    foldBtn.textContent = '✕';
    foldBtn.setAttribute('aria-label', roomT('replay.closeControls'));
    windowLabelEl.textContent = roomT('replay.window');
    for (const b of windowButtons) {
      const label = windowText(Number(b.dataset.minutes));
      b.textContent = label;
      b.setAttribute('aria-label', roomT('replay.lastWindow', { label }));
    }
    for (const b of speedButtons) {
      b.setAttribute('aria-label', roomT('replay.speedAria', { speed: Number(b.dataset.speed) }));
    }
    scrub.setAttribute('aria-label', roomT('replay.scrubAria'));
  }

  function setHint(next: HintSpec): void {
    hintSpec = next;
    host.onHint?.(hintSpec ? (hintSpec.shared ? t(hintSpec.key) : roomT(hintSpec.key)) : null);
  }

  const replay = createReplay({
    emit: (event, animate) => host.applyEvent(event, animate),
    clear: () => host.clear(),
    progress(played, snapshot) {
      lastSnapshot = snapshot;
      host.onProgress?.({ position: snapshot.position, duration: snapshot.duration, playing: snapshot.status === 'playing' });
      if (mode !== 'live') {
        const counts = tally(played);
        host.applyState({
          threat_level: levelOf(counts),
          counts,
          compromised_assets: 0,
          kill_chain: killChainOf(played),
          top_types: topTypes(played),
        });
      }
      paint();
    },
  });

  function modeLabel(): string {
    if (mode === 'live') {
      if (link === 'live') return roomT('replay.badgeLive');
      return link === 'reconnecting' ? roomT('replay.badgeReconnecting') : roomT('replay.badgeOffline');
    }
    if (mode === 'demo') return roomT('replay.badgeDemo');
    return roomT('replay.badgeHistory', { window: windowText(minutes) });
  }

  function setNoteStatus(spec: NoteSpec | null): void {
    noteSpec = spec;
    paint();
  }

  function paint(): void {
    const replaying = mode !== 'live';
    document.body.classList.toggle('replay-mode', replaying);
    root.classList.toggle('is-replay', replaying);
    root.classList.toggle('is-folded', folded);
    foldBtn.textContent = '✕';
    foldBtn.setAttribute('aria-label', roomT('replay.closeControls'));
    toggleBtn.classList.toggle('open', !folded);
    toggleBtn.textContent = replaying ? roomT('replay.toggleReplaying') : roomT('replay.toggle');
    toggleBtn.setAttribute('aria-expanded', String(!folded));
    toggleBtn.setAttribute('aria-label', folded ? roomT('replay.openControls') : roomT('replay.closeControls'));
    badge.textContent = modeLabel();
    for (const key of Object.keys(modeButtons) as ReplayMode[]) {
      modeButtons[key].classList.toggle('active', key === mode);
      modeButtons[key].setAttribute('aria-pressed', String(key === mode));
    }
    windowRow.hidden = mode !== 'history';
    transport.hidden = !replaying;
    scrub.hidden = !replaying;
    windowButtons.forEach((b) => {
      const active = Number(b.dataset.minutes) === minutes;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });

    const snap = lastSnapshot ?? replay.snapshot();
    const playing = snap.status === 'playing';
    playBtn.textContent = playing ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', t(playing ? 'button.pause' : 'button.play'));
    playBtn.disabled = snap.status === 'empty';
    scrub.disabled = snap.status === 'empty';
    speedButtons.forEach((b) => {
      const active = Number(b.dataset.speed) === snap.speed;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    timeLabel.textContent = `${formatClock(snap.position)} / ${formatClock(snap.duration)}`;
    if (!dragging) scrub.value = String(Math.round(fractionOf(snap.position, snap.duration) * 1000));
    scrub.setAttribute(
      'aria-valuetext',
      snap.status === 'empty'
        ? roomT('replay.noEventsLoaded')
        : roomT('replay.scrubValue', {
            position: formatClock(snap.position),
            duration: formatClock(snap.duration),
            index: snap.index,
            total: snap.total,
          }),
    );
    const progress = snap.status === 'empty' ? '' : roomT('replay.progress', { index: snap.index, total: snap.total });
    note.textContent = [noteSpec ? noteText(noteSpec) : '', progress].filter(Boolean).join(' · ');
  }

  async function enter(next: ReplayMode, fromDeepLink = false): Promise<void> {
    loadToken += 1;
    const token = loadToken;
    mode = next;
    // Only the initial auto-start keeps the defence-link query; any later choice cleans the URL.
    if (next !== 'demo' || !fromDeepLink) clearReplayQuery();
    host.onMode?.(next);
    if (next !== 'live' && folded) {
      folded = false; // they asked for a replay: show its controls, they can close them again
      announceOpen('replay');
    }
    replay.unload(); // clears arcs in flight and HUD rows
    host.onLoad?.(null);
    if (next === 'live') {
      host.setClock(null);
      setNoteStatus({ key: 'replay.liveShowing' });
      setHint(null);
      host.restoreLive();
      return;
    }
    host.setClock(() => replay.snapshot().clock);
    if (next === 'demo') {
      setNoteStatus({ key: 'replay.demoNote' });
      const events = demoScenario.events as SecurityEvent[];
      setHint(
        events.length === 0
          ? { shared: true, key: 'status.noReplayEvents' }
          : { shared: true, key: 'status.noEventsPlayed' },
      );
      host.onLoad?.({ events, source: 'demo', truncated: false });
      replay.load(events);
      // Only the initial `?replay=demo&at=32` seek uses `at`; it is consumed once.
      const at = initialAt;
      initialAt = null;
      if (at === null) {
        replay.play();
      } else {
        replay.seek(at * 1000); // `?replay=demo&at=32` opens paused at 32 s (screenshots, rehearsal)
      }
      return;
    }
    setNoteStatus({ key: 'replay.loading' });
    setHint({ key: 'replay.loading' });
    const win = lastWindow(Date.now(), minutes);
    try {
      const result = await collectPages(
        (cursor) => fetchEvents({ from: win.from, to: win.to, limit: PAGE_SIZE, cursor }),
        MAX_EVENTS,
      );
      if (token !== loadToken) return; // the user switched away while loading
      if (result.events.length === 0) {
        setNoteStatus({ key: 'replay.noHistoryNote' });
        setHint({ shared: true, key: 'status.noHistoryEvents' });
        return;
      }
      setNoteStatus(result.truncated ? { key: 'replay.truncated', params: { count: result.events.length } } : null);
      setHint({ shared: true, key: 'status.noEventsPlayed' });
      host.onLoad?.({ events: result.events, source: 'history', truncated: result.truncated });
      replay.load(result.events);
      replay.play();
    } catch (error) {
      if (token !== loadToken) return;
      setNoteStatus(
        error instanceof ApiError
          ? { key: 'replay.httpError', params: { status: error.status } }
          : { key: 'replay.unreachable' },
      );
      setHint({ key: 'replay.loadFailedHint' });
    }
  }

  modeButtons.live.addEventListener('click', () => void enter('live'));
  modeButtons.demo.addEventListener('click', () => void enter('demo'));
  modeButtons.history.addEventListener('click', () => void enter('history'));
  windowButtons.forEach((b) =>
    b.addEventListener('click', () => {
      minutes = Number(b.dataset.minutes);
      void enter('history');
    }),
  );
  const toggleOpen = (): void => {
    folded = !folded;
    if (!folded) announceOpen('replay');
    paint();
  };
  foldBtn.addEventListener('click', toggleOpen);
  toggleBtn.addEventListener('click', toggleOpen);
  const stopDock = closeWhenOtherOpens('replay', () => {
    if (!folded) {
      folded = true;
      paint();
    }
  });
  playBtn.addEventListener('click', () => {
    replay.toggle();
  });
  speedButtons.forEach((b) => b.addEventListener('click', () => replay.setSpeed(Number(b.dataset.speed))));

  scrub.addEventListener('pointerdown', () => {
    dragging = true;
    replay.hold(true);
  });
  const endDrag = (): void => {
    dragging = false;
    replay.hold(false);
    paint();
  };
  scrub.addEventListener('pointerup', endDrag);
  scrub.addEventListener('pointercancel', endDrag);
  scrub.addEventListener('blur', endDrag);
  scrub.addEventListener('input', () => {
    const duration = replay.snapshot().duration;
    replay.seek(positionFromFraction(Number(scrub.value) / 1000, duration));
  });

  let last = performance.now();
  const timer = window.setInterval(() => {
    const now = performance.now();
    replay.advance(now - last);
    last = now;
  }, TICK_MS);

  const stopLocale = subscribeLocale(() => {
    paintStatic();
    setHint(hintSpec);
    paint();
  });

  paintStatic();
  paint();

  // Publish the measured height so the desktop Events panel can end above the docked replay bar.
  let disposed = false;
  const rootEl = document.documentElement;
  const publishHeight = (): void => {
    if (disposed || !root.isConnected) return;
    rootEl.style.setProperty('--replay-h', `${root.offsetHeight}px`);
  };
  const heightObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publishHeight);
  heightObserver?.observe(root);
  publishHeight();

  // `?replay=demo` opens the recorded scenario straight away on this intentional room URL.
  if (deepLink.demo) void enter('demo', true);

  return {
    isLive: () => mode === 'live',
    seek: (positionMs) => replay.seek(positionMs),
    hold: (on) => replay.hold(on),
    toggle: () => replay.toggle(),
    pause: () => replay.pause(),
    setLink(next): void {
      link = next;
      paint();
    },
    dispose(): void {
      disposed = true;
      heightObserver?.disconnect();
      rootEl.style.removeProperty('--replay-h');
      window.clearInterval(timer);
      stopLocale();
      loadToken += 1;
      replay.unload();
      host.onLoad?.(null);
      host.setClock(null);
      document.body.classList.remove('replay-mode');
      stopDock();
      toggleBtn.remove();
      root.remove();
    },
  };
}
