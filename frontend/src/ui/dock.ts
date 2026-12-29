/**
 * The dock: one bar that holds the buttons which open the Replay, Timeline and Events panels, and
 * the rules for how those panels share the screen.
 *
 * On a phone the bar sits at the bottom (portrait) or down the left edge (landscape) and the open
 * panel takes its own grid cell, so the 3D view is resized instead of covered. On a desktop the bar
 * is `display: contents`: the buttons are not shown and the panels float as they always did.
 * Only one panel is open at a time; they tell each other through `dock:open`.
 */
import './dock.css';
import { subscribeLocale } from '../i18n';
import { isCompact } from './compact';
import { roomT } from './roomUiMessages';

export type DockPanel = 'replay' | 'timeline' | 'events';

const OPEN_EVENT = 'dock:open';

/** The bar inside the HUD host, created on first use. */
export function dockBar(host: HTMLElement): HTMLElement {
  let bar = host.querySelector<HTMLElement>(':scope > .dock-bar');
  if (!bar) {
    bar = document.createElement('nav');
    bar.className = 'dock-bar';
    host.appendChild(bar);
  }
  bar.setAttribute('aria-label', roomT('dock.panels'));
  return bar;
}

const ORDER: DockPanel[] = ['replay', 'timeline', 'events'];

/** Put a panel's button in the bar, in the fixed order Replay, Timeline, Events (Tab follows what you see). */
export function addToDock(host: HTMLElement, button: HTMLButtonElement, panel: DockPanel): void {
  button.dataset.dock = panel;
  const bar = dockBar(host);
  bar.appendChild(button);
  const rank = (el: Element): number => ORDER.indexOf((el as HTMLElement).dataset.dock as DockPanel);
  [...bar.children].sort((a, b) => rank(a) - rank(b)).forEach((child) => bar.appendChild(child));
}

/** Say that `panel` just opened, so every other panel closes itself. */
export function announceOpen(panel: DockPanel): void {
  document.dispatchEvent(new CustomEvent<DockPanel>(OPEN_EVENT, { detail: panel }));
}

/** Run `close` whenever a panel other than `self` opens. Returns the way to stop listening. */
export function closeWhenOtherOpens(self: DockPanel, close: () => void): () => void {
  const handler = (event: Event): void => {
    if ((event as CustomEvent<DockPanel>).detail !== self) close();
  };
  document.addEventListener(OPEN_EVENT, handler);
  return () => document.removeEventListener(OPEN_EVENT, handler);
}

/**
 * Keeps `body.dock-open` in step with the panels (the landscape grid gives the left half to them
 * only while one is open) and closes the open panel on Escape. Returns the disposer.
 */
export function mountDockSync(host: HTMLElement): () => void {
  const isOpen = (): boolean =>
    host.querySelector('.timeline.open, .hud-panel.open, .replay:not(.is-folded), .hud-detail:not([hidden])') !== null;
  const sync = (): void => {
    document.body.classList.toggle('dock-open', isOpen());
    document.body.classList.toggle('has-card', host.querySelector('.hud-detail:not([hidden])') !== null);
  };
  const paintLabel = (): void => {
    host.querySelectorAll<HTMLElement>('.dock-bar').forEach((bar) => bar.setAttribute('aria-label', roomT('dock.panels')));
  };
  const observer = new MutationObserver(sync);
  observer.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  const stopLocale = subscribeLocale(paintLabel);
  paintLabel();
  sync();

  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || !isCompact()) return;
    if (document.querySelector('dialog[open], .modal-backdrop')) return; // native/custom modal owns Escape
    const target = event.target as HTMLElement | null;
    if (target && target.matches('select, input[type="text"], textarea')) return;
    // a toggle that is open is also the control to close it: the same code path as a click
    const openToggle = host.querySelector<HTMLButtonElement>('.dock-bar > button.open');
    if (openToggle) {
      openToggle.click();
      openToggle.focus();
      event.preventDefault();
    }
  };
  window.addEventListener('keydown', onKey);

  return () => {
    stopLocale();
    observer.disconnect();
    window.removeEventListener('keydown', onKey);
    document.body.classList.remove('dock-open', 'has-card');
  };
}
