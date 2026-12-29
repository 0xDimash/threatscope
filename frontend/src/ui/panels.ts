/**
 * Panel controls for the room HUD: collapse and resize the Events panel, minimise the asset card,
 * and hide every panel at once (key `H`) for a clean view of the scene.
 *
 * The Events panel width lives in two CSS variables on the root, so the banner, timeline and replay
 * bar make room for it without knowing about it: `--events-w` (the panel) and `--events-inset`
 * (what the others keep free on the right). State is saved in localStorage; if storage is
 * unavailable the controls still work for the session. All text goes through `textContent`.
 */
import './panels.css';
import { subscribeLocale } from '../i18n';
import { mapT } from './mapUiMessages';
import {
  DEFAULT_LAYOUT,
  KEY_STEP,
  MAX_EVENTS_WIDTH,
  MIN_EVENTS_WIDTH,
  clampWidth,
  insetFor,
  parseLayout,
  serializeLayout,
  widthFromPointer,
  type EventsLayout,
} from './panelLayout';

const STORAGE_KEY = 'threatscope.hud.events';
const HIDDEN_CLASS = 'hud-hidden';

function readStored(): EventsLayout {
  try {
    return parseLayout(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return { ...DEFAULT_LAYOUT };
  }
}

function writeStored(layout: EventsLayout): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, serializeLayout(layout));
  } catch {
    /* private mode or quota: the layout just does not persist */
  }
}

function iconButton(className: string, text: string, label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.setAttribute('aria-label', label);
  button.title = label;
  return button;
}

/** Controls are created and discarded by the HUD without a dispose hook; track live nodes only. */
const localeUpdaters = new Map<() => void, HTMLElement>();
let stopPanelLocale: (() => void) | null = null;

function trackLocaleLabels(element: HTMLElement, update: () => void): () => void {
  for (const [fn, node] of [...localeUpdaters]) {
    if (!node.isConnected) localeUpdaters.delete(fn);
  }
  localeUpdaters.set(update, element);
  if (!stopPanelLocale) {
    stopPanelLocale = subscribeLocale(() => {
      for (const [fn, node] of [...localeUpdaters]) {
        if (!node.isConnected) {
          localeUpdaters.delete(fn);
          continue;
        }
        try {
          fn();
        } catch {
          /* one removed control must not stop the others from updating */
        }
      }
      if (localeUpdaters.size === 0 && stopPanelLocale) {
        const stop = stopPanelLocale;
        stopPanelLocale = null;
        stop();
      }
    });
  }
  return () => {
    localeUpdaters.delete(update);
    if (localeUpdaters.size === 0 && stopPanelLocale) {
      const stop = stopPanelLocale;
      stopPanelLocale = null;
      stop();
    }
  };
}

export interface EventsPanelControls {
  isCollapsed(): boolean;
  setCollapsed(collapsed: boolean): void;
  dispose(): void;
}

/**
 * Adds a collapse button to the Events panel head, a drag handle on its left edge, and a small
 * "Events" tab that brings it back. On phones the panel is a bottom sheet with its own toggle, so
 * the desktop controls are hidden there by CSS and none of this changes the sheet.
 */
export function attachEventsPanel(panel: HTMLElement, head: HTMLElement): EventsPanelControls {
  const root = document.documentElement;
  let layout = readStored();
  layout.width = clampWidth(layout.width, window.innerWidth);

  const collapse = iconButton('hud-panel-collapse', '›', mapT('panels.hide'));
  head.appendChild(collapse);

  const handle = document.createElement('div');
  handle.className = 'hud-panel-resize';
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-orientation', 'vertical');
  handle.setAttribute('aria-label', mapT('panels.resizeAria'));
  handle.setAttribute('aria-valuemin', String(MIN_EVENTS_WIDTH));
  handle.title = mapT('panels.resizeTitle');
  handle.tabIndex = 0;
  panel.appendChild(handle);

  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'hud-panel-tab';
  tab.textContent = mapT('panels.showTab');
  tab.setAttribute('aria-label', mapT('panels.showTabAria'));
  tab.hidden = true;
  panel.parentElement?.appendChild(tab);

  const untrackLabels = trackLocaleLabels(panel, () => {
    const hide = mapT('panels.hide');
    collapse.setAttribute('aria-label', hide);
    collapse.title = hide;
    handle.setAttribute('aria-label', mapT('panels.resizeAria'));
    handle.title = mapT('panels.resizeTitle');
    tab.textContent = mapT('panels.showTab');
    tab.setAttribute('aria-label', mapT('panels.showTabAria'));
  });

  function apply(save: boolean): void {
    root.style.setProperty('--events-w', `${layout.width}px`);
    root.style.setProperty('--events-inset', `${insetFor(layout)}px`);
    panel.classList.toggle('is-collapsed', layout.collapsed);
    panel.setAttribute('aria-hidden', String(layout.collapsed));
    // a hidden panel must not be reachable by keyboard
    (panel as HTMLElement & { inert: boolean }).inert = layout.collapsed;
    tab.hidden = !layout.collapsed;
    handle.setAttribute('aria-valuenow', String(layout.width));
    handle.setAttribute('aria-valuemax', String(clampWidth(MAX_EVENTS_WIDTH, window.innerWidth)));
    collapse.setAttribute('aria-expanded', String(!layout.collapsed));
    if (save) writeStored(layout);
  }

  /** `moveFocus` is for keyboard users: the control that just disappeared hands focus to its counterpart. */
  function setCollapsed(collapsed: boolean, moveFocus = false): void {
    if (layout.collapsed === collapsed) return;
    layout = { ...layout, collapsed };
    apply(true);
    if (!moveFocus) return;
    if (collapsed) tab.focus({ preventScroll: true });
    else collapse.focus({ preventScroll: true });
  }

  // a click with detail 0 came from the keyboard (Enter or Space)
  collapse.addEventListener('click', (event) => setCollapsed(true, event.detail === 0));
  tab.addEventListener('click', (event) => setCollapsed(false, event.detail === 0));

  // drag the left edge; pointer capture keeps the drag alive over the 3D canvas
  let dragging = false;
  handle.addEventListener('pointerdown', (event) => {
    dragging = true;
    handle.setPointerCapture(event.pointerId);
    document.body.classList.add('hud-resizing');
    event.preventDefault();
  });
  handle.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    layout = { ...layout, width: widthFromPointer(event.clientX, window.innerWidth) };
    apply(false);
  });
  const endDrag = (event: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
    document.body.classList.remove('hud-resizing');
    apply(true);
  };
  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);
  handle.addEventListener('dblclick', () => {
    layout = { ...layout, width: DEFAULT_LAYOUT.width };
    apply(true);
  });
  handle.addEventListener('keydown', (event) => {
    let next = layout.width;
    if (event.key === 'ArrowLeft') next += KEY_STEP;
    else if (event.key === 'ArrowRight') next -= KEY_STEP;
    else if (event.key === 'Home') next = DEFAULT_LAYOUT.width;
    else return;
    event.preventDefault();
    layout = { ...layout, width: clampWidth(next, window.innerWidth) };
    apply(true);
  });

  // a smaller window can make a saved width too wide
  const onResize = (): void => {
    const width = clampWidth(layout.width, window.innerWidth);
    if (width !== layout.width) {
      layout = { ...layout, width };
      apply(false);
    }
  };
  window.addEventListener('resize', onResize);

  apply(false);

  return {
    isCollapsed: () => layout.collapsed,
    setCollapsed: (collapsed: boolean) => setCollapsed(collapsed, false),
    dispose(): void {
      untrackLabels();
      window.removeEventListener('resize', onResize);
      document.body.classList.remove('hud-resizing');
      root.style.removeProperty('--events-w');
      root.style.removeProperty('--events-inset');
      tab.remove();
    },
  };
}

/** Minimise the asset card to its title row. The body stays in the DOM, so updates keep working. */
export function attachCardMinimise(card: HTMLElement, head: HTMLElement): HTMLButtonElement {
  const button = iconButton('hud-detail-min', '–', mapT('panels.cardMinimise'));
  button.setAttribute('aria-expanded', 'true');
  const syncLabel = (): void => {
    const minimised = card.classList.contains('is-minimised');
    button.textContent = minimised ? '+' : '–';
    const label = mapT(minimised ? 'panels.cardExpand' : 'panels.cardMinimise');
    button.setAttribute('aria-label', label);
    button.title = label;
    button.setAttribute('aria-expanded', String(!minimised));
  };
  trackLocaleLabels(button, syncLabel);
  button.addEventListener('click', () => {
    card.classList.toggle('is-minimised');
    syncLabel();
  });
  head.insertBefore(button, head.lastElementChild);
  return button;
}

/**
 * `H` hides every HUD panel for a clean view of the room, `H` again (or the small button) brings
 * them back. Ignored while typing in a field or with a modifier held. Returns a cleanup.
 */
export function mountHideAll(host: HTMLElement): () => void {
  const reveal = document.createElement('button');
  reveal.type = 'button';
  reveal.className = 'hud-reveal';
  reveal.textContent = mapT('panels.showPanels');
  reveal.setAttribute('aria-label', mapT('panels.showPanelsAria'));
  reveal.hidden = true;
  host.appendChild(reveal);
  const untrackLabels = trackLocaleLabels(host, () => {
    reveal.textContent = mapT('panels.showPanels');
    reveal.setAttribute('aria-label', mapT('panels.showPanelsAria'));
  });

  let previousFocus: HTMLElement | null = null;
  function set(hidden: boolean, moveFocus = false): void {
    if (hidden && moveFocus) {
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    document.body.classList.toggle(HIDDEN_CLASS, hidden);
    reveal.hidden = !hidden;
    if (!moveFocus) return;
    if (hidden) {
      reveal.focus({ preventScroll: true });
    } else if (previousFocus && previousFocus.isConnected) {
      previousFocus.focus({ preventScroll: true });
    } else {
      host.querySelector<HTMLElement>('.hud-panel button, .dock-bar button, .replay button')?.focus({ preventScroll: true });
    }
  }

  reveal.addEventListener('click', () => set(false, true));
  const onKey = (event: KeyboardEvent): void => {
    if (event.key.toLowerCase() !== 'h' || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || /^(input|textarea|select)$/i.test(target.tagName))) return;
    // not over a modal such as Settings
    if (document.querySelector('.modal, [role="dialog"]')) return;
    set(!document.body.classList.contains(HIDDEN_CLASS), true);
  };
  document.addEventListener('keydown', onKey);

  return () => {
    untrackLabels();
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove(HIDDEN_CLASS);
    reveal.remove();
  };
}
