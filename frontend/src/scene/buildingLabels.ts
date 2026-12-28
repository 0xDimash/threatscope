import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from 'three';

export interface BuildingPill {
  sprite: Sprite;
  /** Natural width / height of the pill texture. */
  aspect: number;
}

const TEXTURE_HEIGHT = 88;
const FONT = '600 60px "SF Mono", "SFMono-Regular", Menlo, Consolas, monospace';
const PADDING_X = 26;

/**
 * Screen-legible pill labels sized to their text. New file so the existing room label textures
 * stay untouched; the pill draws larger type relative to its height than the room pills.
 */
export class BuildingLabelFactory {
  private readonly cache = new Map<string, { texture: CanvasTexture; aspect: number }>();
  private readonly materials = new Set<SpriteMaterial>();

  constructor(private readonly enabled: boolean) {}

  private texture(text: string, color: string): { texture: CanvasTexture; aspect: number } {
    const key = `${text}|${color}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const probe = document.createElement('canvas').getContext('2d');
    let textWidth = text.length * 36;
    if (probe) {
      probe.font = FONT;
      textWidth = probe.measureText(text).width;
    }
    const width = Math.max(88, Math.ceil(textWidth + PADDING_X * 2));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = TEXTURE_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const r = 22;
      const x = 3;
      const y = 6;
      const w = width - 6;
      const h = TEXTURE_HEIGHT - 12;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(8, 12, 17, 0.9)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(190, 208, 224, 0.38)';
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillText(text, width / 2, TEXTURE_HEIGHT / 2 + 2);
    }
    const texture = new CanvasTexture(canvas);
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.anisotropy = 8;
    texture.colorSpace = SRGBColorSpace;
    const entry = { texture, aspect: width / TEXTURE_HEIGHT };
    this.cache.set(key, entry);
    return entry;
  }

  createPill(text: string, color = '#e9f0f7'): BuildingPill | null {
    if (!this.enabled) return null;
    const entry = this.texture(text, color);
    const material = new SpriteMaterial({
      map: entry.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.materials.add(material);
    const sprite = new Sprite(material);
    sprite.renderOrder = 20;
    sprite.visible = false;
    return { sprite, aspect: entry.aspect };
  }

  /** Removes one sprite without evicting its cached texture (used for dynamic route captions). */
  release(pill: BuildingPill | null): void {
    if (!pill) return;
    pill.sprite.removeFromParent();
    const material = pill.sprite.material;
    material.map = null;
    if (this.materials.delete(material)) material.dispose();
  }

  dispose(): void {
    this.materials.forEach((material) => {
      material.map = null;
      material.dispose();
    });
    this.materials.clear();
    this.cache.forEach((entry) => {
      entry.texture.dispose();
      // Drop the backing canvas so a retained disposed scene cannot pin the label bitmaps.
      (entry.texture as unknown as { image: unknown }).image = null;
    });
    this.cache.clear();
  }
}
