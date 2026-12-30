/**
 * Pure view transform for revealing one map node. No DOM; safe to unit test.
 *
 * If the map is zoomed out below readable label size, the view zooms in around the node to a
 * bounded scale (never past `readableScale`, never out past the user's current zoom) and centres
 * the node in the safe area inside the stage insets. Otherwise it only pans as far as needed, so
 * an already-safe selection leaves its neighbors in view.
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

export interface NodeBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function screenBox(
  view: MapView,
  node: NodeBox,
  stageWidth: number,
  stageHeight: number,
): { scale: number; left: number; top: number; right: number; bottom: number } {
  const scale = Math.min(stageWidth / Math.max(1e-6, view.width), stageHeight / Math.max(1e-6, view.height));
  const offsetX = (stageWidth - view.width * scale) / 2;
  const offsetY = (stageHeight - view.height * scale) / 2;
  const left = (node.x - view.x) * scale + offsetX;
  const top = (node.y - view.y) * scale + offsetY;
  return { scale, left, top, right: left + node.width * scale, bottom: top + node.height * scale };
}

/**
 * Pan-only reveal for keyboard focus: keep the current zoom (never resize the viewBox) and pan
 * only as far as needed to bring the whole node inside the safe screen rectangle. A node already
 * inside it leaves the view untouched, so moving focus between nearby nodes does not jump.
 */
export function panViewForNode(
  view: MapView,
  node: NodeBox,
  bounds: RevealBounds,
  options: Omit<RevealViewOptions, 'readableScale'>,
): MapView {
  const stageWidth = Math.max(1, options.stageWidth);
  const stageHeight = Math.max(1, options.stageHeight);
  const safeLeft = Math.max(0, Math.min(stageWidth, options.sideInset));
  const safeRight = Math.max(safeLeft, Math.min(stageWidth, stageWidth - options.sideInset));
  const safeTop = Math.max(0, Math.min(stageHeight, options.topInset));
  const safeBottom = Math.max(safeTop, Math.min(stageHeight, stageHeight - options.bottomInset));
  const box = screenBox(view, node, stageWidth, stageHeight);
  if (!Number.isFinite(box.scale) || box.scale <= 0) return clampView(view, bounds, options.pad);

  const boxWidth = box.right - box.left;
  const boxHeight = box.bottom - box.top;
  let dx = 0;
  if (boxWidth > safeRight - safeLeft) {
    dx = (box.left + box.right) / 2 - (safeLeft + safeRight) / 2;
  } else if (box.right > safeRight) {
    dx = box.right - safeRight;
  } else if (box.left < safeLeft) {
    dx = box.left - safeLeft;
  }
  let dy = 0;
  if (boxHeight > safeBottom - safeTop) {
    dy = (box.top + box.bottom) / 2 - (safeTop + safeBottom) / 2;
  } else if (box.bottom > safeBottom) {
    dy = box.bottom - safeBottom;
  } else if (box.top < safeTop) {
    dy = box.top - safeTop;
  }
  if (dx === 0 && dy === 0) return view;
  return clampView(
    { ...view, x: view.x + dx / box.scale, y: view.y + dy / box.scale },
    bounds,
    options.pad,
  );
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
  if (!zoomIn) {
    return panViewForNode(
      view,
      { x: node.x, y: node.y, width: NODE.width, height: NODE.height },
      bounds,
      options,
    );
  }
  const width = view.width * (currentScale / readableScale);
  const height = view.height * (currentScale / readableScale);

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
