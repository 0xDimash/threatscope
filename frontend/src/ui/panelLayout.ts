/**
 * Pure rules for the Events panel width and collapse state, so the DOM code stays thin and the
 * limits are covered by `panelLayout.test.ts`. No DOM, no storage access here.
 */
export const DEFAULT_EVENTS_WIDTH = 320;
export const MIN_EVENTS_WIDTH = 240;
export const MAX_EVENTS_WIDTH = 560;
/** The scene must keep at least this share of the window next to the panel. */
export const MAX_EVENTS_SHARE = 0.45;
/** Space the panel takes from the right edge besides its own width: its margin plus a gutter. */
export const EVENTS_GUTTER = 30;
/** Right inset the other panels keep when the Events panel is hidden. */
export const COLLAPSED_INSET = 18;
/** Keyboard step on the resize handle, px. */
export const KEY_STEP = 16;

export interface EventsLayout {
  width: number;
  collapsed: boolean;
}

export const DEFAULT_LAYOUT: EventsLayout = { width: DEFAULT_EVENTS_WIDTH, collapsed: false };

/** Keep a requested width inside the limits for this window. */
export function clampWidth(width: number, viewportWidth: number): number {
  if (!Number.isFinite(width)) return DEFAULT_EVENTS_WIDTH;
  const max = Math.max(MIN_EVENTS_WIDTH, Math.min(MAX_EVENTS_WIDTH, Math.floor(viewportWidth * MAX_EVENTS_SHARE)));
  return Math.round(Math.min(max, Math.max(MIN_EVENTS_WIDTH, width)));
}

/** Right inset, in px, the banner, timeline and replay bar leave for the Events panel. */
export function insetFor(layout: EventsLayout): number {
  return layout.collapsed ? COLLAPSED_INSET : layout.width + EVENTS_GUTTER;
}

/** Read what was saved. Anything that is not the expected shape gives the defaults, never throws. */
export function parseLayout(raw: string | null | undefined): EventsLayout {
  if (!raw) return { ...DEFAULT_LAYOUT };
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return { ...DEFAULT_LAYOUT };
    const { width, collapsed } = value as { width?: unknown; collapsed?: unknown };
    return {
      width: typeof width === 'number' && Number.isFinite(width) ? width : DEFAULT_EVENTS_WIDTH,
      collapsed: collapsed === true,
    };
  } catch {
    return { ...DEFAULT_LAYOUT };
  }
}

export function serializeLayout(layout: EventsLayout): string {
  return JSON.stringify({ width: layout.width, collapsed: layout.collapsed });
}

/** Width after dragging the panel's left edge: the edge follows the pointer, so left is wider. */
export function widthFromPointer(pointerX: number, viewportWidth: number, rightMargin = 18): number {
  return clampWidth(viewportWidth - rightMargin - pointerX, viewportWidth);
}
