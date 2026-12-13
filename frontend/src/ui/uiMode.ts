/**
 * Easy and Full mode. Easy hides the secondary buttons (History and its window and speed rows,
 * the Events filters, the timeline's attack and asset filters); Full shows all of them.
 * Unset, a phone starts in Easy and a desktop in Full. The Settings switch stores an explicit choice.
 */
import '../styles/easy.css';
import { COMPACT_QUERY } from './compact';

const KEY = 'ts.settings.easy';

/** Effective mode right now. */
export function isEasy(): boolean {
  const raw = window.localStorage.getItem(KEY);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return window.matchMedia(COMPACT_QUERY).matches;
}

/** What the Settings switch shows when nothing was chosen yet. */
export function defaultEasy(): boolean {
  return window.matchMedia(COMPACT_QUERY).matches;
}

export function applyUiMode(): void {
  document.body.classList.toggle('ui-easy', isEasy());
}

/** Apply now and again when the window moves between phone and desktop sizes (if the user never chose). */
export function mountUiMode(): void {
  applyUiMode();
  window.matchMedia(COMPACT_QUERY).addEventListener('change', applyUiMode);
}
