/**
 * Pure view transform for revealing one map node. No DOM; safe to unit test.
 *
 * If the map is zoomed out below readable label size, the view zooms in around the node to a
 * bounded scale (never past `readableScale`, never out past the user's current zoom) and centres
 * the node in the safe area inside the stage insets. Otherwise it only pans.
 */
import { NODE, clampView, type MapNode, type MapView } from './netLayout';

export interface RevealBounds {
  width: number;
  height: number;
}

export interface RevealViewOptions {
  stageWidth: number;
  stageHeight: number;
  /** Space kept clear of the stage edge (left and right). */
  sideInset: number;
  /** Space kept clear at the top, e.g. the compact zoom controls. */
  topInset: number;
  bottomInset: number;
  /** Padding passed through to `clampView`. */
  pad: number;
  /** Minimum on-screen CSS pixels per map unit; 1 keeps the 12 px node labels readable. */
  readableScale?: number;
}

export function revealViewForNode(
  view: MapView,
  node: Pick<MapNode, 'x' | 'y'>,
  bounds: RevealBounds,
  options: RevealViewOptions,
): MapView {
  const stageWidth = Math.max(1, options.stageWidth);
  const stageHeight = Math.max(1, options.stageHeight);
  const readableScale = Number.isFinite(options.readableScale) && (options.readableScale ?? 0) > 0
    ? (options.readableScale as number)
    : 1;
  const currentScale = Math.min(stageWidth / Math.max(1e-6, view.width), stageHeight / Math.max(1e-6, view.height));
  const zoomIn = currentScale < readableScale;
  const width = zoomIn ? view.width * (currentScale / readableScale) : view.width;
  const height = zoomIn ? view.height * (currentScale / readableScale) : view.height;

  const scale = Math.min(stageWidth / width, stageHeight / height);
  const renderedWidth = width * scale;
  const renderedHeight = height * scale;
  // SVG `xMidYMid meet` letterboxes the viewBox if its aspect differs from the stage.
  const offsetX = (stageWidth - renderedWidth) / 2;
  const offsetY = (stageHeight - renderedHeight) / 2;
  const safeLeft = Math.max(0, Math.min(stageWidth, options.sideInset));
  const safeRight = Math.max(safeLeft, Math.min(stageWidth, stageWidth - options.sideInset));
  const safeTop = Math.max(0, Math.min(stageHeight, options.topInset));
  const safeBottom = Math.max(safeTop, Math.min(stageHeight, stageHeight - options.bottomInset));
  const safeCenterX = (safeLeft + safeRight) / 2;
  const safeCenterY = (safeTop + safeBottom) / 2;
  const nodeX = node.x + NODE.width / 2;
  const nodeY = node.y + NODE.height / 2;
  const next: MapView = {
    x: nodeX - (safeCenterX - offsetX) / scale,
    y: nodeY - (safeCenterY - offsetY) / scale,
    width,
    height,
  };
  return clampView(next, bounds, options.pad);
}
