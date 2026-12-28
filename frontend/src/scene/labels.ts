import { Sprite, SpriteMaterial, type Texture } from 'three';
import { createLabelTexture, createPillTexture } from './textures';

/**
 * World-space sprite height that keeps a label at `targetPx` CSS pixels tall at `distance`.
 * Keeping labels screen-sized stops them growing over the device when the camera focuses on it.
 */
export function labelSpriteHeight(distance: number, fovDeg: number, viewportHeight: number, targetPx: number): number {
  const d = Math.max(0.1, distance);
  const h = Math.max(1, viewportHeight);
  const tanHalf = Math.tan((Math.max(1, fovDeg) * Math.PI) / 360);
  return (2 * d * tanHalf * Math.max(1, targetPx)) / h;
}

/**
 * World-space lift along the camera's up axis for a screen-space label shift. `offsetY` is CSS
 * "positive = down" (as returned by layoutLabels), the world up axis is the opposite sign.
 */
export function labelWorldLift(offsetY: number, worldHeight: number, targetPx: number): number {
  return (-offsetY * worldHeight) / Math.max(1, targetPx);
}

export interface LabelCandidate {
  id: string;
  /** Screen-space centre of the label anchor, CSS px. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Lower wins. The selected or hovered device is 0, so it is placed and shifted first. */
  priority: number;
}

export interface PlacedLabel {
  id: string;
  visible: boolean;
  /** Screen-space top-left-ish centre after collision avoidance, CSS px. */
  x: number;
  y: number;
  /** Vertical shift applied to avoid a collision, CSS px (negative = up). */
  offsetY: number;
}

export interface LabelLayoutOptions {
  gap?: number;
  step?: number;
  maxNudges?: number;
}

/**
 * Place screen-space labels without overlap. Higher-priority labels keep their anchor; a colliding
 * lower-priority label first tries nudging straight up/down (away from the device, not sideways
 * across it), then hides. Pure so the rule is testable without WebGL.
 */
export function layoutLabels(
  items: readonly LabelCandidate[],
  viewport: { width: number; height: number },
  options: LabelLayoutOptions = {},
): PlacedLabel[] {
  const gap = Math.max(0, options.gap ?? 4);
  const step = Math.max(1, options.step ?? 12);
  const maxNudges = Math.max(0, options.maxNudges ?? 2);
  const order = items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.priority - b.item.priority || a.index - b.index);
  const placed: Array<{ x: number; y: number; width: number; height: number }> = [];
  const result: PlacedLabel[] = items.map((item) => ({ id: item.id, visible: false, x: item.x, y: item.y, offsetY: 0 }));

  for (const { item, index } of order) {
    const halfW = item.width / 2;
    const halfH = item.height / 2;
    // Upward nudges first (away from the device body), downward ones only as a last resort.
    const offsets: number[] = [0];
    for (let n = 1; n <= maxNudges; n += 1) offsets.push(-n * step);
    for (let n = 1; n <= maxNudges; n += 1) offsets.push(n * step);
    let chosen: number | null = null;
    for (const offset of offsets) {
      const y = item.y + offset;
      const onScreen = item.x + halfW > 0 && item.x - halfW < viewport.width && y + halfH > 0 && y - halfH < viewport.height;
      if (!onScreen) continue;
      const clash = placed.some(
        (box) => Math.abs(item.x - box.x) < (item.width + box.width) / 2 + gap && Math.abs(y - box.y) < (item.height + box.height) / 2 + gap,
      );
      if (!clash) {
        chosen = offset;
        break;
      }
    }
    result[index] = { id: item.id, visible: chosen !== null, x: item.x, y: item.y + (chosen ?? 0), offsetY: chosen ?? 0 };
    if (chosen !== null) placed.push({ x: item.x, y: item.y + chosen, width: item.width, height: item.height });
  }
  return result;
}

export interface PillLabel {
  sprite: Sprite;
  /** Natural width / height of the pill texture. */
  aspect: number;
}

export class LabelFactory {
  private readonly cache = new Map<string, Texture>();
  private readonly pillCache = new Map<string, { texture: Texture; aspect: number }>();
  private readonly materials = new Set<SpriteMaterial>();

  constructor(private readonly enabled: boolean) {}

  private sprite(texture: Texture): Sprite {
    const material = new SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.materials.add(material);
    const sprite = new Sprite(material);
    sprite.renderOrder = 10;
    return sprite;
  }

  create(text: string, color: string, width: number, height: number, pill = false): Sprite | null {
    if (!this.enabled) {
      return null;
    }
    const key = `${text}|${color}|${pill ? 'pill' : 'plain'}`;
    let texture = this.cache.get(key);
    if (!texture) {
      texture = createLabelTexture(text, color, pill);
      this.cache.set(key, texture);
    }
    const sprite = this.sprite(texture);
    sprite.scale.set(width, height, 1);
    return sprite;
  }

  /** Tight pill whose sprite aspect equals the drawn pill, for screen-space collision layout. */
  createPill(text: string, color = '#ffffff'): PillLabel | null {
    if (!this.enabled) {
      return null;
    }
    const key = `${text}|${color}`;
    let entry = this.pillCache.get(key);
    if (!entry) {
      const { texture, aspect } = createPillTexture(text, color);
      entry = { texture, aspect };
      this.pillCache.set(key, entry);
    }
    return { sprite: this.sprite(entry.texture), aspect: entry.aspect };
  }

  dispose(): void {
    this.materials.forEach((material) => material.dispose());
    this.materials.clear();
    this.cache.forEach((texture) => texture.dispose());
    this.cache.clear();
    this.pillCache.forEach((entry) => entry.texture.dispose());
    this.pillCache.clear();
  }
}
