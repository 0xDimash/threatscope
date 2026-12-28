/**
 * Small non-blocking message strip for API outcomes (offline cache, 404/409/422).
 * Lives above the app so it stays visible after a modal closes; removes itself.
 */
const LIFETIME_MS = 8000;

export function showNotice(message: string): void {
  // On <body>, not inside #modal-root: a fixed root is its own stacking context and would trap
  // the notice below the menu (z-index 20).
  const host = document.body;
  let region = host.querySelector<HTMLElement>('.app-notice');
  if (!region) {
    region = document.createElement('div');
    region.className = 'app-notice';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    host.append(region);
  }

  const item = document.createElement('div');
  item.className = 'app-notice-item';
  item.textContent = message;
  region.append(item);

  const strip = region;
  window.setTimeout(() => {
    item.remove();
    if (strip.children.length === 0) strip.remove();
  }, LIFETIME_MS);
}

const lastShown = new Map<string, number>();

/** `showNotice` at most once per `everyMs` for the same key, so a failing poll cannot stack messages. */
export function showNoticeOnce(key: string, message: string, everyMs = 30_000): void {
  const now = Date.now();
  const last = lastShown.get(key);
  if (last !== undefined && now - last < everyMs) return;
  lastShown.set(key, now);
  showNotice(message);
}
