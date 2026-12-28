/**
 * Tests for GPU resource cleanup. Plain script; run from `frontend/`:
 *   node_modules/.bin/esbuild src/scene/dispose.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import { BoxGeometry, Group, LineBasicMaterial, LineSegments, EdgesGeometry, Mesh, MeshBasicMaterial, Scene, Sprite, SpriteMaterial } from 'three';
import { disposeObjectTree } from './dispose';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

const scene = new Scene();
const shared = new MeshBasicMaterial();
const sharedGeo = new BoxGeometry(1, 1, 1);
const a = new Mesh(sharedGeo, shared);
const b = new Mesh(sharedGeo, shared);
const edgeGeo = new EdgesGeometry(new BoxGeometry(2, 2, 2));
const lineMat = new LineBasicMaterial();
const edges = new LineSegments(edgeGeo, lineMat);
const group = new Group();
const twoMaterials = [new MeshBasicMaterial(), new MeshBasicMaterial()];
const multiGeo = new BoxGeometry(1, 2, 3);
group.add(new Mesh(multiGeo, twoMaterials));
const sprite = new Sprite(new SpriteMaterial());
scene.add(a, b, edges, group, sprite);

const counts = new Map<object, number>();
function watch(target: object): void {
  (target as { addEventListener: (type: string, listener: () => void) => void })
    .addEventListener('dispose', () => counts.set(target, (counts.get(target) ?? 0) + 1));
}
watch(shared);
watch(sharedGeo);
watch(edgeGeo);
watch(lineMat);
watch(multiGeo);
for (const material of twoMaterials) watch(material);
watch(sprite.material);
watch(sprite.geometry);

disposeObjectTree(scene);

check('shared geometry disposed once', counts.get(sharedGeo) === 1);
check('shared material disposed once', counts.get(shared) === 1);
check('edge geometry and line material disposed', counts.get(edgeGeo) === 1 && counts.get(lineMat) === 1);
check('multi-material mesh disposes geometry and every material', counts.get(multiGeo) === 1 && twoMaterials.every((m) => counts.get(m) === 1));
check('sprite material is disposed', counts.get(sprite.material) === 1);
check('shared sprite geometry is left alive', counts.get(sprite.geometry) === undefined);

if (failures > 0) throw new Error(`${failures} dispose check(s) failed`);
console.log('all dispose checks passed');
