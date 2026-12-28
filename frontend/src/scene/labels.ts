import { Sprite, SpriteMaterial, type Texture } from 'three';
import { createLabelTexture } from './textures';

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

export class LabelFactory {
  private readonly cache = new Map<string, Texture>();

  constructor(private readonly enabled: boolean) {}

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
    const sprite = new Sprite(
      new SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    sprite.scale.set(width, height, 1);
    sprite.renderOrder = 10;
    return sprite;
  }

  dispose(): void {
    this.cache.forEach((texture) => texture.dispose());
    this.cache.clear();
  }
}
