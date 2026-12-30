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

const TEXTURE_HEIGHT = 120;
const FONT_SIZE = 84;
const FONT = `700 ${FONT_SIZE}px "SF Mono", "SFMono-Regular", Menlo, Consolas, monospace`;
const PADDING_X = 32;
/** Keeps each lazy label canvas bounded even for long captions. */
export const MAX_LABEL_TEXTURE_WIDTH = 2048;

export interface ControlAvoidOptions {
  /** Selected/active/evidence labels may move; ordinary labels under the control hide. */
  critical: boolean;
  controlWidth?: number;
  controlHeight?: number;
  edge?: number;
  gap?: number;
}

/**
 * Keeps a screen-space pill clear of the top-right 3D/Floor plan switch overlay. Critical
 * labels slide left or below the control; ordinary labels return null so they are hidden.
 */
export function avoidTopRightControl(
  x: number,
  y: number,
  width: number,
  height: number,
  viewport: { width: number; height: number },
  options: ControlAvoidOptions,
): { x: number; y: number } | null {
  const edge = options.edge ?? 4;
  const gap = options.gap ?? 4;
  const controlLeft = viewport.width - (options.controlWidth ?? 152);
  const controlBottom = options.controlHeight ?? 64;
  const covers = x + width / 2 > controlLeft && y - height / 2 < controlBottom;
  if (!covers) return { x, y };
  if (!options.critical) return null;
  const leftX = Math.min(x, controlLeft - gap - width / 2);
  if (leftX - width / 2 >= edge) return { x: leftX, y };
  const belowY = Math.max(y, controlBottom + gap + height / 2);
  if (belowY + height / 2 <= viewport.height - edge) return { x, y: belowY };
  return null;
}

/** Logical pill metrics scaled down only when a long caption would exceed the texture width cap. */
export function labelTextureSize(textWidth: number): { width: number; height: number; scale: number; logicalWidth: number } {
  const logicalWidth = Math.max(TEXTURE_HEIGHT, Math.ceil(Math.max(0, textWidth) + PADDING_X * 2));
  const scale = Math.min(1, MAX_LABEL_TEXTURE_WIDTH / logicalWidth);
  return {
    logicalWidth,
    scale,
    width: Math.max(1, Math.round(logicalWidth * scale)),
    height: Math.max(1, Math.round(TEXTURE_HEIGHT * scale)),
  };
}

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
    let textWidth = text.length * FONT_SIZE * 0.6;
    if (probe) {
      probe.font = FONT;
      textWidth = probe.measureText(text).width;
    }
    const { logicalWidth, scale, width, height } = labelTextureSize(textWidth);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(scale, scale);
      ctx.font = FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const r = 30;
      const x = 4;
      const y = 8;
      const w = logicalWidth - 8;
      const h = TEXTURE_HEIGHT - 16;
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
      ctx.fillStyle = 'rgba(17, 16, 14, 0.94)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(214, 203, 183, 0.55)';
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillText(text, logicalWidth / 2, TEXTURE_HEIGHT / 2 + 3);
    }
    const texture = new CanvasTexture(canvas);
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.anisotropy = 8;
    texture.colorSpace = SRGBColorSpace;
    const entry = { texture, aspect: width / height };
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
