/**
 * One log line taken apart into four layers. The values are what the platform returns for the line in
 * `backend/tests/fixtures/zeek/notice.log`: parser output, then 10 points x 1.3 for the device.
 */
import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, Mesh, MeshLambertMaterial, QuadraticBezierCurve3, SRGBColorSpace,
  SphereGeometry, TubeGeometry, Vector3, type WebGLRenderer,
} from 'three';
import { FACE, ui } from '../i18n/ui';
import { massing } from './model';
import { smooth } from './track';

const W = 27;
const D = 12;
const GAP = 9;
const PX = 64;
const INK = '#161d26';
const SOFT = '#5b6774';
const RED = '#ff3d14';
const sans = (weight: number, size: number): string => `${weight} ${size}px ${FACE}, system-ui, sans-serif`;
const mono = (size: number): string => `500 ${size}px "Geist Mono", ui-monospace, monospace`;

type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;
/** Writes a line in the largest size, up to `size`, that leaves a margin on the right. */
function fit(g: CanvasRenderingContext2D, text: string, weight: number, size: number, x: number, y: number, w: number): void {
  g.font = sans(weight, size);
  g.font = sans(weight, Math.min(size, (size * (w - x - 60)) / g.measureText(text).width));
  g.fillText(text, x, y);
}
const FACES: Paint[] = [
  (g, _w, h) => {
    g.font = mono(84);
    g.fillStyle = INK;
    g.fillText('SSH::Password_Guessing', 80, h / 2 - 80);
    g.fillText('198.51.100.7 failed 12 logins', 80, h / 2 + 40);
    g.fillText('on egov-portal', 80, h / 2 + 160);
  },
  (g, w, h) => {
    ui.facts.forEach(([name, value], i) => {
      const y = h * (0.27 + i * 0.27);
      g.font = sans(450, 74);
      g.fillStyle = SOFT;
      g.fillText(name, 80, y + 20);
      g.fillStyle = i === 1 ? RED : INK;
      fit(g, value, 680, 122, w * 0.36, y + 34, w);
    });
  },
  (g, w, h) => {
    g.fillStyle = RED;
    g.font = sans(760, 520);
    g.fillText('13', 64, h * 0.74);
    g.fillStyle = INK;
    fit(g, ui.risk[0], 680, 104, w * 0.46, h * 0.38, w);
    g.fillStyle = SOFT;
    fit(g, ui.risk[1], 450, 72, w * 0.46, h * 0.56, w);
    fit(g, ui.risk[2], 450, 72, w * 0.46, h * 0.7, w);
  },
  () => {},
];

export function createPlates(renderer: WebGLRenderer): { group: Group; update(lift: number, open: number): void } {
  const group = new Group();
  const side = new MeshLambertMaterial({ color: 0xdfe4e9 });
  const slab = new BoxGeometry(W, 0.4, D);
  const plates = FACES.map((paint) => {
    const c = document.createElement('canvas');
    c.width = W * PX;
    c.height = D * PX;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fbfcfd';
    g.fillRect(0, 0, c.width, c.height);
    paint(g, c.width, c.height);
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const top = new MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.1 });
    const mesh = new Mesh(slab, [side, side, top, side, side, side]);
    mesh.castShadow = true; // the layers do not shade each other, so their text stays clear
    group.add(mesh);
    return mesh;
  });

  // The last layer is a piece of the finished picture: the portal with a wire landing on it.
  const scene = new Group();
  const { blocks, roof } = massing('service');
  const red = new MeshLambertMaterial({ color: 0xff3d14, emissive: 0xff3d14, emissiveIntensity: 0.25 });
  const white = new MeshLambertMaterial({ color: 0xffffff });
  const tower = new MeshLambertMaterial({ color: 0xffffff });
  const plain = new Color(0xffffff);
  const add = (mesh: Mesh): Mesh => { mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); return mesh; };
  for (const b of blocks) add(new Mesh(new BoxGeometry(b.w, b.h, b.d), tower)).position.set(b.x + 3, b.y + b.h / 2, b.z);
  [[-9, 2, 4.4], [-5, -3, 2.4], [-5.6, 3, 1.4], [8.8, -2.6, 3.2], [9.4, 2.6, 1.8], [-10, -3, 1.6]].forEach(([x, z, h]) =>
    add(new Mesh(new BoxGeometry(2.6, h, 2.2), white)).position.set(x, h / 2, z));
  const wire = new QuadraticBezierCurve3(new Vector3(-13, 9, -5), new Vector3(-6, 19, -3), new Vector3(3, roof, 0));
  const tube = add(new Mesh(new TubeGeometry(wire, 60, 0.17, 8), red));
  const tip = add(new Mesh(new SphereGeometry(0.42, 18, 12), red));
  plates[3].add(scene);
  scene.position.y = 0.2;

  // Threads through the corners, as in an exploded drawing.
  const thread = new MeshLambertMaterial({ color: 0x8b96a2 });
  const threads = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => {
    const mesh = new Mesh(new CylinderGeometry(0.045, 0.045, 1, 5).translate(0, 0.5, 0), thread);
    mesh.position.set(x * (W / 2 - 0.5), 0, z * (D / 2 - 0.5));
    group.add(mesh);
    return mesh;
  });

  return {
    group,
    update(lift, open) {
      group.visible = lift > 0.001;
      if (!group.visible) return;
      plates.forEach((plate, i) => {
        // The line is one row of the page first; then it widens, and the layers follow one by one.
        const own = i ? smooth((i - 1) * 0.27, (i - 1) * 0.27 + 0.42, open) : 1;
        plate.visible = i === 0 || own > 0.001;
        plate.position.y = 0.3 + lift * 1.4 + own * i * GAP;
        plate.scale.set(0.6 + 0.4 * lift, 1, 0.08 + 0.92 * lift);
      });
      const top = plates.reduce((y, p) => (p.visible ? Math.max(y, p.position.y) : y), 0);
      threads.forEach((t) => { t.visible = open > 0.01; t.position.y = plates[0].position.y; t.scale.y = Math.max(0.01, top - t.position.y); });
      const build = smooth(0.72, 0.9, open);
      scene.scale.set(1, Math.max(0.001, build), 1);
      const hit = smooth(0.8, 1, open);
      tube.geometry.setDrawRange(0, Math.floor(hit * 60) * 48);
      tube.visible = tip.visible = hit > 0;
      wire.getPoint(hit, tip.position);
      tower.color.copy(plain).lerp(red.color, smooth(0.94, 1, open));
    },
  };
}
