/**
 * Pure state and view math for the compact Network map detail pane. No DOM, so it can be tested.
 */
import { clampView, type MapView } from './netLayout';

export type DetailPreference = 'open' | 'closed' | null;

export interface DetailStateInput {
  compact: boolean;
  /** Explicit choice made in this dialog; null follows the default for the current content. */
  preference: DetailPreference;
  hasEvent: boolean;
  hasSelection: boolean;
}

/** Desktop always shows the side pane; compact opens for a selection or event unless overridden. */
export function detailsOpenFor(input: DetailStateInput): boolean {
  if (!input.compact) return true;
  if (input.preference === 'open') return true;
  if (input.preference === 'closed') return false;
  return input.hasEvent || input.hasSelection;
}

export interface StageSize {
  width: number;
  height: number;
}

export interface PaneInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface MapNodeBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ResizeViewOptions {
  /** Padding passed through to `clampView`. */
  pad: number;
  /** Screen-space insets that count as the usable stage before the resize. */
  oldSafe: PaneInsets;
  /** Screen-space insets that count as the usable stage after the resize. */
  newSafe: PaneInsets;
  /** 'top' keeps the compact map anchored under the top controls; 'center' is for desktop. */
  anchor: 'top' | 'center';
  /** Selected node in map units; kept in the safe area only if it was visible before. */
  node?: MapNodeBox | null;
}

const finite = (value: number): boolean => Number.isFinite(value) && value > 0;

/**
 * Resize the viewBox without letterboxing or resetting the fit: keep the on-screen scale, keep the
 * old top or centre anchored, and only pan enough to keep a previously visible selected node inside
 * the new safe area. A node the user panned away from is left alone.
 */
export function resizeMapView(
  view: MapView,
  bounds: { width: number; height: number },
  oldStage: StageSize,
  newStage: StageSize,
  options: ResizeViewOptions,
): MapView {
  const oldValid = finite(oldStage.width) && finite(oldStage.height);
  const newValid = finite(newStage.width) && finite(newStage.height);
  const viewValid = finite(view.width) && finite(view.height) && Number.isFinite(view.x) && Number.isFinite(view.y);
  if (!oldValid || !newValid || !viewValid) return clampView(view, bounds, options.pad);

  const oldScale = Math.min(oldStage.width / view.width, oldStage.height / view.height);
  if (!finite(oldScale)) return clampView(view, bounds, options.pad);

  const oldOffsetX = (oldStage.width - view.width * oldScale) / 2;
  const oldOffsetY = (oldStage.height - view.height * oldScale) / 2;
  const nodeVisible = Boolean(options.node) && (() => {
    const node = options.node as MapNodeBox;
    const left = node.x * oldScale + oldOffsetX - view.x * oldScale;
    const top = node.y * oldScale + oldOffsetY - view.y * oldScale;
    const right = left + node.width * oldScale;
    const bottom = top + node.height * oldScale;
    const safeLeft = options.oldSafe.left;
    const safeTop = options.oldSafe.top;
    const safeRight = oldStage.width - options.oldSafe.right;
    const safeBottom = oldStage.height - options.oldSafe.bottom;
    return right > safeLeft && left < safeRight && bottom > safeTop && top < safeBottom;
  })();

  const width = newStage.width / oldScale;
  const height = newStage.height / oldScale;
  let next: MapView = {
    x: view.x + view.width / 2 - width / 2,
    y: options.anchor === 'top' ? view.y : view.y + view.height / 2 - height / 2,
    width,
    height,
  };
  next = clampView(next, bounds, options.pad);

  if (nodeVisible && options.node) {
    const node = options.node;
    const scale = Math.min(newStage.width / next.width, newStage.height / next.height);
    const left = (node.x - next.x) * scale;
    const top = (node.y - next.y) * scale;
    const right = left + node.width * scale;
    const bottom = top + node.height * scale;
    const safeLeft = options.newSafe.left;
    const safeTop = options.newSafe.top;
    const safeRight = newStage.width - options.newSafe.right;
    const safeBottom = newStage.height - options.newSafe.bottom;
    let shiftX = 0;
    let shiftY = 0;
    if (right > safeRight) shiftX = right - safeRight;
    else if (left < safeLeft) shiftX = left - safeLeft;
    if (bottom > safeBottom) shiftY = bottom - safeBottom;
    else if (top < safeTop) shiftY = top - safeTop;
    if (shiftX !== 0 || shiftY !== 0) {
      next = {
        ...next,
        x: next.x + shiftX / scale,
        y: next.y + shiftY / scale,
      };
    }
  }
  return clampView(next, bounds, options.pad);
}
