import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';

const GLOW_SIZE = 256;

export function createGlowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = GLOW_SIZE;
  canvas.height = GLOW_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(
      GLOW_SIZE / 2,
      GLOW_SIZE / 2,
      0,
      GLOW_SIZE / 2,
      GLOW_SIZE / 2,
      GLOW_SIZE / 2,
    );
    gradient.addColorStop(0, 'rgba(47,129,247,0.85)');
    gradient.addColorStop(0.35, 'rgba(47,129,247,0.28)');
    gradient.addColorStop(1, 'rgba(47,129,247,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createLabelTexture(text: string, color: string, pill = false): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = '600 76px "SF Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (pill) {
      const width = Math.min(canvas.width - 12, Math.ceil(ctx.measureText(text).width + 64));
      const x = (canvas.width - width) / 2;
      const y = 34;
      const h = 124;
      const r = 28;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + width - r, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + r);
      ctx.lineTo(x + width, y + h - r);
      ctx.quadraticCurveTo(x + width, y + h, x + width - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillText(text, 512, 98);
    } else {
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(text, 512, 96);
      ctx.fillStyle = color;
      ctx.fillText(text, 512, 96);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const ROOM_PILL_HEIGHT = 144;
export const MAX_ROOM_PILL_TEXTURE_WIDTH = 2048;

/** Bound source texture memory without changing the pill's logical text proportions. */
export function roomPillTextureSize(textWidth: number): { logicalWidth: number; scale: number; width: number; height: number } {
  const logicalWidth = Math.max(ROOM_PILL_HEIGHT, Math.ceil(Math.max(0, Number.isFinite(textWidth) ? textWidth : 0) + 66));
  const scale = Math.min(1, MAX_ROOM_PILL_TEXTURE_WIDTH / logicalWidth);
  return { logicalWidth, scale, width: Math.max(1, Math.round(logicalWidth * scale)), height: Math.max(1, Math.round(ROOM_PILL_HEIGHT * scale)) };
}

/**
 * Compact pill label on a canvas sized to its text, so the sprite quad matches the drawn pill and
 * collision boxes in screen space are exact. `aspect` is width / height of the texture.
 */
export function createPillTexture(text: string, color = '#ffffff'): { texture: CanvasTexture; aspect: number } {
  const height = ROOM_PILL_HEIGHT;
  const font = '600 80px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
  const probe = document.createElement('canvas').getContext('2d');
  let textWidth = text.length * 44;
  if (probe) {
    probe.font = font;
    textWidth = probe.measureText(text).width;
  }
  const dimensions = roomPillTextureSize(textWidth);
  const { logicalWidth: width, scale } = dimensions;
  const canvas = document.createElement('canvas');
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(scale, scale);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const r = 30;
    const x = 5;
    const y = 12;
    const w = width - 10;
    const h = height - 24;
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
    ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.stroke();
    ctx.fillStyle = color;
    // Small optical shift keeps the mixed-case interface type vertically centered.
    ctx.fillText(text, width / 2, height / 2 + 3);
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: canvas.width / canvas.height };
}

export function createGroundTexture(size = 1024): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#04080f';
    ctx.fillRect(0, 0, size, size);

    const glow = ctx.createRadialGradient(
      size / 2,
      size * 0.46,
      size * 0.04,
      size / 2,
      size * 0.46,
      size * 0.62,
    );
    glow.addColorStop(0, 'rgba(22,64,116,0.38)');
    glow.addColorStop(0.6, 'rgba(10,32,60,0.18)');
    glow.addColorStop(1, 'rgba(4,8,15,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(47,129,247,0.10)';
    ctx.lineWidth = 1;
    const step = size / 28;
    for (let x = 0; x <= size; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = 0; y <= size; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(47,129,247,0.07)';
    for (let i = 1; i <= 7; i += 1) {
      ctx.beginPath();
      ctx.arc(size / 2, size * 0.46, (size * 0.055 * i) / 1.6, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(90,140,200,0.045)';
    ctx.font = `bold ${Math.round(size * 0.055)}px "SF Mono", Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('ALMATY', size / 2, size * 0.52);

    const vignette = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.3,
      size / 2,
      size / 2,
      size * 0.72,
    );
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
