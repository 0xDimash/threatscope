import type { BufferGeometry, Material, Object3D } from 'three';

interface Renderable {
  geometry?: BufferGeometry;
  material?: Material | Material[];
  isSprite?: boolean;
}

/**
 * Free every GPU geometry and material under `root`, once each even when several meshes share
 * them. Sprite geometry is skipped because three shares one quad geometry across all sprites;
 * sprite materials and textures are owned and disposed by LabelFactory.
 */
export function disposeObjectTree(root: Object3D): void {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  root.traverse((object) => {
    const item = object as unknown as Renderable;
    if (!item.isSprite && item.geometry) geometries.add(item.geometry);
    if (Array.isArray(item.material)) {
      for (const material of item.material) materials.add(material);
    } else if (item.material) {
      materials.add(item.material);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}
