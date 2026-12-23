/**
 * The hero illustration: a miniature city built from the platform's inventory (positions, links)
 * that plays the recorded scenario. It is an illustration; the real product view is the room.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  EdgesGeometry,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import { ASSETS, DURATION, EVENTS, LINKS, type CityAsset, type Incident, type Severity } from '../data';
import * as glsl from './shaders';

export interface City {
  /** Begin or stop the render loop. */
  setRunning(on: boolean): void;
  seek(seconds: number): void;
  dispose(): void;
}

export interface CityOptions {
  canvas: HTMLCanvasElement;
  context: WebGL2RenderingContext;
  stage: HTMLElement;
  labels: HTMLElement;
  startAt: number;
  onTick(seconds: number, latest: Incident | null): void;
  onReady(): void;
  /** A building was clicked. */
  onPick(id: string): void;
}

const SEVERITY_COLOR: Record<Severity, number> = {
  info: 0x5f7ba8,
  low: 0x7f9ccb,
  medium: 0xffb454,
  high: 0xff7a2f,
  critical: 0xff3347,
};
const SEVERITY_HEAT: Record<Severity, number> = { info: 0, low: 0, medium: 0.12, high: 0.3, critical: 0.7 };
/** Pause between two runs of the recording. */
const REST = 5;
const ARC_LIFE = 3.4;
const ARC_FLIGHT = 1.05;
const LABELLED = [
  'asset-egov-portal',
  'asset-akimat-portal',
  'asset-municipal-dc',
  'asset-citizen-registry-db',
  'asset-cctv-network',
];

interface Block {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  role: 0 | 1 | 2;
  asset: number;
}

function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Simple massing per device kind. Returns blocks plus the height arcs should land on. */
function massing(asset: CityAsset, index: number, blocks: Block[]): number {
  const add = (dx: number, y: number, dz: number, w: number, h: number, d: number): void => {
    blocks.push({ x: asset.x + dx, y, z: asset.z + dz, w, h, d, role: 1, asset: index });
  };
  switch (asset.kind) {
    case 'server': // rack hall
      add(0, 0, 0, 7, 0.5, 6);
      for (const dx of [-2.3, 0, 2.3]) for (const dz of [-1.4, 1.4]) add(dx, 0.5, dz, 1.5, 6.4 - Math.abs(dx) * 0.7, 1.9);
      return 7.2;
    case 'db': // stacked storage plates
      for (let i = 0; i < 4; i++) add(0, i * 1.25, 0, 4.4, 0.95, 4.4);
      return 5.2;
    case 'gateway': // gate
      add(-1.6, 0, 0, 1.2, 4.8, 1.8);
      add(1.6, 0, 0, 1.2, 4.8, 1.8);
      add(0, 4.0, 0, 4.6, 0.9, 2);
      return 5.2;
    case 'service': // portal tower with workstations at its foot
      add(0, 0, 0, 2.6, 6.2, 2.6);
      add(0, 6.2, 0, 1.6, 1.5, 1.6);
      for (const dx of [-2.6, 2.6]) {
        add(dx, 0, 1.2, 1.1, 0.5, 0.8);
        add(dx, 0.7, 0.95, 1.1, 0.8, 0.12);
      }
      return 7.9;
    case 'scada': // plant hall with stacks
      add(0, 0, 0, 5, 1.7, 3.4);
      add(-1.5, 1.7, 0.4, 0.7, 2.6, 0.7);
      add(-0.1, 1.7, 0.4, 0.7, 1.7, 0.7);
      return 2.6;
    case 'cctv': // mast
      add(0, 0, 0, 1.7, 0.6, 1.7);
      add(0, 0.6, 0, 0.4, 5.4, 0.4);
      add(0, 5.6, 0.4, 1.5, 0.7, 1.9);
      return 6.4;
    default: // district pad
      blocks.push({ x: asset.x, y: 0, z: asset.z, w: 3.4, h: 0.28, d: 3.4, role: 2, asset: index });
      return 0.4;
  }
}

function glowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,.45)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/** Give the browser a turn between build steps, so starting the scene never blocks input for long. */
const breathe = (): Promise<void> => new Promise((done) => setTimeout(done));

export async function createCity(options: CityOptions): Promise<City> {
  const { canvas, stage, labels } = options;
  const small = matchMedia('(max-width: 900px)');
  const renderer = new WebGLRenderer({ canvas, context: options.context });
  renderer.setClearColor(0x06080d, 1);
  let ratio = Math.min(devicePixelRatio, small.matches ? 1.5 : 2);
  renderer.setPixelRatio(ratio);

  await breathe();

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 1, 400);
  const time = { value: 0 };
  const ripple = { value: Array.from({ length: 6 }, () => new Vector4(0, 0, -1, 0)) };
  const rippleColor = { value: Array.from({ length: 6 }, () => new Color()) };
  const shared = { uTime: time, uRipple: ripple, uRippleColor: rippleColor };

  // ---- Buildings -------------------------------------------------------------------------------
  const assetIndex = new Map(ASSETS.map((a, i) => [a.id, i]));
  const external = ASSETS.filter((a) => a.kind === 'external');
  const inner = ASSETS.filter((a) => a.kind !== 'external');
  const blocks: Block[] = [];
  const roof = new Map<string, number>();
  for (const asset of inner) roof.set(asset.id, massing(asset, assetIndex.get(asset.id)!, blocks));

  // Links run along the street grid: first across, then down.
  const routes = LINKS.flatMap((link, i) => {
    const a = ASSETS[assetIndex.get(link.source)!];
    const b = ASSETS[assetIndex.get(link.target)!];
    if (!a || !b || a.kind === 'external') return [];
    return [{ a, b, bend: i % 2 ? { x: b.x, z: a.z } : { x: a.x, z: b.z }, phase: (i * 0.37) % 1 }];
  });
  const nearRoute = (x: number, z: number, gap: number): boolean =>
    routes.some(({ a, b, bend }) =>
      [[a, bend], [bend, b]].some(([p, q]) => {
        const x0 = Math.min(p.x, q.x) - gap, x1 = Math.max(p.x, q.x) + gap;
        const z0 = Math.min(p.z, q.z) - gap, z1 = Math.max(p.z, q.z) + gap;
        return x > x0 && x < x1 && z > z0 && z < z1;
      }),
    );

  const coreCount = blocks.length;
  const rnd = random(20260312);
  const cell = 3.1;
  for (let gx = -18; gx <= 18; gx++) {
    for (let gz = -19; gz <= 17; gz++) {
      const x = gx * cell + (rnd() - 0.5) * 0.7;
      const z = gz * cell - 2 + (rnd() - 0.5) * 0.7;
      const away = Math.hypot(x, z + 4);
      const keep = rnd();
      const tall = rnd();
      const w = 1.3 + rnd() * 1.1;
      const d = 1.3 + rnd() * 1.1;
      if (away > 56 || keep < 0.2 + away / 140) continue;
      if (inner.some((a) => Math.abs(a.x - x) < 5 && Math.abs(a.z - z) < 4.6)) continue;
      if (nearRoute(x, z, 1.5)) continue;
      // Keep the neighbours of an asset low so they never hide it.
      const beside = inner.some((a) => a.kind !== 'district' && Math.abs(a.x - x) < 9 && Math.abs(a.z - z) < 9);
      const h = beside ? 0.4 + tall * 0.9 : 0.5 + tall * tall * (4.6 - away * 0.045) + (tall > 0.93 ? 2.4 : 0);
      blocks.push({ x, y: 0, z, w, h, d, role: 0, asset: -1 });
      if (tall > 0.8 && !beside) blocks.push({ x, y: h, z, w: w * 0.55, h: 0.5 + rnd(), d: d * 0.55, role: 0, asset: -1 });
    }
  }

  await breathe();
  const box = new BoxGeometry(1, 1, 1);
  const sizes = new Float32Array(blocks.length * 3);
  const info = new Float32Array(blocks.length * 3);
  const heatAttribute = new InstancedBufferAttribute(new Float32Array(blocks.length), 1);
  const buildingMaterial = new ShaderMaterial({
    uniforms: shared,
    vertexShader: glsl.buildingVertex,
    fragmentShader: glsl.buildingFragment,
  });
  const buildings = new InstancedMesh(box, buildingMaterial, blocks.length);
  const m = new Matrix4();
  blocks.forEach((b, i) => {
    m.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y + b.h / 2, b.z);
    buildings.setMatrixAt(i, m);
    sizes.set([b.w, b.h, b.d], i * 3);
    info.set([rnd(), b.role, b.asset], i * 3);
  });
  box.setAttribute('aSize', new InstancedBufferAttribute(sizes, 3));
  box.setAttribute('aInfo', new InstancedBufferAttribute(info, 3));
  box.setAttribute('aHeat', heatAttribute);
  buildings.frustumCulled = false;
  scene.add(buildings);

  const ground = new Mesh(
    new PlaneGeometry(260, 260).rotateX(-Math.PI / 2),
    new ShaderMaterial({ uniforms: shared, vertexShader: glsl.groundVertex, fragmentShader: glsl.groundFragment }),
  );
  scene.add(ground);

  // ---- Links with travelling packets -----------------------------------------------------------
  {
    const pos: number[] = [];
    const flow: number[] = [];
    const half = 0.13;
    for (const { a, b, bend, phase } of routes) {
      let run = 0;
      for (const [p, q] of [[a, bend], [bend, b]] as const) {
        const len = Math.hypot(q.x - p.x, q.z - p.z);
        if (len < 0.01) continue;
        const nx = (-(q.z - p.z) / len) * half;
        const nz = ((q.x - p.x) / len) * half;
        const v = (o: { x: number; z: number }, s: number, dist: number): void => {
          pos.push(o.x + nx * s, 0.06, o.z + nz * s);
          flow.push(dist, s, phase);
        };
        v(p, -1, run); v(q, -1, run + len); v(q, 1, run + len);
        v(p, -1, run); v(q, 1, run + len); v(p, 1, run);
        run += len;
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geometry.setAttribute('aFlow', new BufferAttribute(new Float32Array(flow), 3));
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: shared,
        vertexShader: glsl.linkVertex,
        fragmentShader: glsl.linkFragment,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      }),
    );
    scene.add(mesh);
  }

  await breathe();

  // ---- Outside sources, floating behind the city -----------------------------------------------
  const glow = glowTexture();
  const sources = external.map((asset, i) => {
    const group = new Group();
    group.position.set(asset.x * 1.1 - 13, 9 + (i % 2) * 2, asset.z + 5 - i * 1.5);
    const solid = new OctahedronGeometry(1.5, 0);
    group.add(new Mesh(solid, new MeshBasicMaterial({ color: 0x1a0a10 })));
    group.add(new LineSegments(new EdgesGeometry(solid), new LineBasicMaterial({ color: 0xff5a4a })));
    const halo = new Sprite(
      new SpriteMaterial({ map: glow, color: 0xff4438, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.34 }),
    );
    halo.scale.setScalar(8);
    group.add(halo);
    scene.add(group);
    return group;
  });
  /** Outside addresses have no inventory entry; each one always leaves from the same marker. */
  const sourceFor = (ip: string | null): Vector3 =>
    sources[Number(ip?.split('.').pop() ?? 0) % sources.length].position;

  const anchor = (id: string): Vector3 => {
    const a = ASSETS[assetIndex.get(id)!];
    return new Vector3(a.x, roof.get(id) ?? 1, a.z);
  };

  // ---- Attack arcs -----------------------------------------------------------------------------
  const tube = new CylinderGeometry(1, 1, 1, 8, 56, true).translate(0, 0.5, 0);
  const makeArc = () => {
    const uniforms = {
      uA: { value: new Vector3() },
      uB: { value: new Vector3() },
      uC: { value: new Vector3() },
      uColor: { value: new Color() },
      uHead: { value: 0 },
      uFade: { value: 0 },
      uDash: { value: 0 },
    };
    const layer = (radius: number, soft: number): Mesh => {
      const mesh = new Mesh(
        tube,
        new ShaderMaterial({
          uniforms: { ...uniforms, uRadius: { value: radius }, uSoft: { value: soft } },
          vertexShader: glsl.arcVertex,
          fragmentShader: glsl.arcFragment,
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
        }),
      );
      mesh.frustumCulled = false;
      return mesh;
    };
    const head = new Sprite(
      new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false, transparent: true }),
    );
    head.scale.setScalar(2.6);
    const beam = new Mesh(
      new CylinderGeometry(0.12, 0.12, 1, 6, 1, true).translate(0, 0.5, 0),
      new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false }),
    );
    const group = new Group();
    group.add(layer(0.1, 0), layer(0.62, 1), head, beam);
    group.visible = false;
    scene.add(group);
    return { group, uniforms, head, beam, born: -99, landed: false, event: null as Incident | null };
  };
  const arcs = Array.from({ length: 9 }, makeArc);
  let nextRipple = 0;

  function launch(event: Incident, at: number): void {
    const arc = arcs.reduce((old, a) => (a.born < old.born ? a : old));
    const { uA, uB, uC, uColor, uDash } = arc.uniforms;
    uA.value.copy(event.srcAsset ? anchor(event.srcAsset) : sourceFor(event.srcIp));
    uC.value.copy(anchor(event.dstAsset));
    const reach = uA.value.distanceTo(uC.value);
    uB.value.copy(uA.value).lerp(uC.value, 0.5);
    uB.value.y = Math.max(uA.value.y, uC.value.y) + 2.5 + reach * (event.srcAsset ? 0.42 : 0.2);
    uColor.value.setHex(SEVERITY_COLOR[event.severity]);
    uDash.value = event.severity === 'low' || event.severity === 'medium' ? 1 : 0;
    arc.beam.position.copy(uC.value);
    (arc.beam.material as MeshBasicMaterial).color.copy(uColor.value);
    arc.head.material.color.copy(uColor.value).lerp(new Color(0xffffff), 0.35);
    arc.born = at;
    arc.landed = false;
    arc.event = event;
    arc.group.visible = true;
  }

  // ---- Heat: how hard each asset has been hit so far in the run --------------------------------
  const heat = new Float32Array(ASSETS.length);
  const heatShown = new Float32Array(ASSETS.length);
  const addHeat = (event: Incident): void => {
    const i = assetIndex.get(event.dstAsset)!;
    heat[i] = Math.min(1.4, heat[i] + SEVERITY_HEAT[event.severity]);
  };

  // ---- Labels ----------------------------------------------------------------------------------
  const tags = [
    ...inner.filter((a) => a.kind !== 'district').map((a) => ({ id: a.id, name: a.name, at: anchor(a.id) })),
    { id: 'external', name: 'Outside sources', at: sources[1].position },
  ].map((tag) => {
    const el = document.createElement(tag.id === 'external' ? 'span' : 'button');
    el.className = 'tag';
    if (el instanceof HTMLButtonElement) {
      el.type = 'button';
      el.addEventListener('click', () => options.onPick(tag.id));
      // The rest get a label only while pointed at or picked, so the scene stays readable.
      if (!LABELLED.includes(tag.id)) {
        el.classList.add('quiet');
        el.tabIndex = -1;
      }
    }
    el.dataset.asset = tag.id;
    el.textContent = tag.name;
    labels.append(el);
    return { ...tag, el };
  });

  // ---- Clock -----------------------------------------------------------------------------------
  let now = 0; // animation time, only advances while running
  let played = options.startAt; // position in the recording
  let cursor = 0; // next event to launch
  let latest: Incident | null = null;

  function rewind(to: number): void {
    played = to;
    cursor = 0;
    latest = null;
    heat.fill(0);
    arcs.forEach((a) => { a.group.visible = false; a.born = -99; });
    ripple.value.forEach((r) => (r.z = -1));
    while (cursor < EVENTS.length && EVENTS[cursor].t <= to - ARC_FLIGHT) {
      latest = EVENTS[cursor];
      addHeat(latest);
      cursor++;
    }
  }
  rewind(options.startAt);

  // ---- Camera ----------------------------------------------------------------------------------
  let width = 0;
  let height = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const target = new Vector3(0, 0, -3);
  let turn = 0; // how far the visitor has turned the city

  function resize(): void {
    const rect = stage.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    lastOrbit = -1;
    camera.updateProjectionMatrix();
  }

  const project = new Vector3();
  const hero = stage.parentElement!;
  let lastOrbit = -1;
  function place(): void {
    const progress = Math.min(1, Number(hero.style.getPropertyValue('--orbit')) / 0.78);
    const orbit = progress * progress * (3 - 2 * progress);
    if (orbit !== lastOrbit) {
      buildings.count = coreCount + Math.round((blocks.length - coreCount) * orbit);
      const offset = small.matches ? -0.05 : 0.025;
      camera.setViewOffset(width, height, 0, height * (offset - (1 - orbit) * (small.matches ? 0.005 : 0.12)), width, height);
      lastOrbit = orbit;
    }
    sources.forEach(source => { source.visible = progress > 0.8; });
    arcs.forEach(arc => { if (arc.group.visible) arc.group.scale.setScalar(progress > 0.8 ? 1 : 0); });
    const angle = 0.62 - (1 - orbit) * 2.45 + Math.sin(now * 0.07) * 0.09 + pointer.sx * 0.1 + turn;
    const lift = 0.62 - (1 - orbit) * (small.matches ? 0.02 : 0.19) + Math.cos(now * 0.055) * 0.025 - pointer.sy * 0.05;
    // Keep the city's width on screen on narrow stages.
    const distance = (1 + (1 - orbit) * (small.matches ? 0.27 : 0.39)) * (small.matches ? 118 * Math.max(1, 0.94 / camera.aspect) : 121 * Math.max(1, 1.55 / camera.aspect));
    camera.position.set(
      target.x + Math.sin(angle) * Math.cos(lift) * distance,
      target.y + Math.sin(lift) * distance,
      target.z + Math.cos(angle) * Math.cos(lift) * distance,
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();
    for (const tag of tags) {
      project.copy(tag.at);
      project.y += tag.id === 'external' ? 2.6 : 1;
      project.project(camera);
      const x = (project.x * 0.5 + 0.5) * width;
      const margin = small.matches ? tag.el.offsetWidth / 2 + 4 : 0;
      const labelX = small.matches ? Math.max(margin, Math.min(width - margin, x)) : x;
      tag.el.style.transform =
        `translate(${labelX.toFixed(1)}px, ${((-project.y * 0.5 + 0.5) * height).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  function step(delta: number): void {
    now += delta;
    if (hero.classList.contains('exploring')) played += delta;
    time.value = now;
    if (played > DURATION + REST) rewind(0);
    while (hero.classList.contains('exploring') && cursor < EVENTS.length && EVENTS[cursor].t <= played) {
      latest = EVENTS[cursor];
      launch(latest, now);
      cursor++;
    }

    for (const arc of arcs) {
      if (!arc.group.visible || !arc.event) continue;
      const age = now - arc.born;
      if (age > ARC_LIFE) { arc.group.visible = false; continue; }
      const p = Math.min(1, age / ARC_FLIGHT);
      const head = p * p * (3 - 2 * p);
      const fade = 1 - Math.max(0, (age - 1.9) / (ARC_LIFE - 1.9));
      arc.uniforms.uHead.value = head;
      arc.uniforms.uFade.value = fade;
      const { uA, uB, uC } = arc.uniforms;
      const k = 1 - head;
      arc.head.position.set(0, 0, 0)
        .addScaledVector(uA.value, k * k)
        .addScaledVector(uB.value, 2 * k * head)
        .addScaledVector(uC.value, head * head);
      arc.head.material.opacity = p < 1 ? 1 : Math.max(0, 1 - (age - ARC_FLIGHT) * 1.6);
      const beam = p < 1 ? 0 : Math.max(0, 1 - (age - ARC_FLIGHT) / 1.5);
      arc.beam.visible = beam > 0;
      arc.beam.scale.set(1, 4 + 9 * (1 - beam), 1);
      (arc.beam.material as MeshBasicMaterial).opacity = beam * 0.55;
      if (p >= 1 && !arc.landed) {
        arc.landed = true;
        addHeat(arc.event);
        const strength = { info: 0.1, low: 0.28, medium: 0.5, high: 0.75, critical: 1 }[arc.event.severity];
        ripple.value[nextRipple].set(uC.value.x, uC.value.z, 0, strength);
        rippleColor.value[nextRipple].copy(arc.uniforms.uColor.value);
        nextRipple = (nextRipple + 1) % 6;
      }
    }
    for (const r of ripple.value) if (r.z >= 0) r.z = r.z > 2.6 ? -1 : r.z + delta;

    let changed = false;
    heat.forEach((value, i) => {
      const next = heatShown[i] + (value - heatShown[i]) * Math.min(1, delta * 3);
      if (Math.abs(next - heatShown[i]) > 0.0005) { heatShown[i] = next; changed = true; }
    });
    if (changed) {
      blocks.forEach((b, i) => { if (b.asset >= 0) heatAttribute.setX(i, heatShown[b.asset]); });
      heatAttribute.needsUpdate = true;
      tags.forEach((tag) => {
        const i = assetIndex.get(tag.id);
        if (i !== undefined) tag.el.dataset.level = heatShown[i] > 0.65 ? 'critical' : heatShown[i] > 0.1 ? 'high' : '';
      });
    }

    sources.forEach((s, i) => { s.rotation.y = now * 0.5 + i; });
    pointer.sx += (pointer.x - pointer.sx) * Math.min(1, delta * 2.5);
    pointer.sy += (pointer.y - pointer.sy) * Math.min(1, delta * 2.5);
    place();
    renderer.render(scene, camera);
    options.onTick(Math.min(DURATION, played), latest);
  }

  // ---- Loop ------------------------------------------------------------------------------------
  let frame = 0;
  let last = 0;
  let slow = 0;
  let running = false;
  function loop(stamp: number): void {
    frame = requestAnimationFrame(loop);
    const elapsed = (stamp - last) / 1000;
    last = stamp;
    // Drop resolution on machines that cannot hold ~35 fps.
    slow = elapsed > 0.028 && elapsed < 0.4 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 40 && ratio > 0.8) {
      ratio = Math.max(0.8, ratio * 0.75);
      renderer.setPixelRatio(ratio);
      resize();
      slow = 0;
    }
    step(Math.min(0.05, elapsed));
  }

  const onPointer = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    pointer.x = (event.clientX / innerWidth) * 2 - 1;
    pointer.y = (event.clientY / innerHeight) * 2 - 1;
  };
  addEventListener('pointermove', onPointer, { passive: true });

  // ---- Turning and picking ---------------------------------------------------------------------
  const foot = new Vector3();
  const onScreen = (v: Vector3): [number, number] => [(v.x * 0.5 + 0.5) * width, (-v.y * 0.5 + 0.5) * height];
  function buildingAt(event: PointerEvent): (typeof tags)[number] | null {
    const rect = canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    let best = null;
    let reach = 30;
    for (const tag of tags) {
      if (tag.id === 'external') continue;
      const [ax, ay] = onScreen(project.copy(tag.at).project(camera));
      const [bx, by] = onScreen(foot.set(tag.at.x, 0, tag.at.z).project(camera));
      const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      const gap = Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay));
      if (gap < reach) { reach = gap; best = tag; }
    }
    return best;
  }
  let grab: { x: number; turn: number; moved: boolean } | null = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    grab = { x: event.clientX, turn, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (grab) {
      const dx = event.clientX - grab.x;
      if (Math.abs(dx) > 6) grab.moved = true;
      if (!grab.moved) return;
      turn = grab.turn - dx * 0.006;
      canvas.style.cursor = 'grabbing';
      if (!running) step(0);
      return;
    }
    const over = buildingAt(event);
    canvas.style.cursor = over ? 'pointer' : 'grab';
    tags.forEach((tag) => tag.el.classList.toggle('hot', tag === over));
  });
  canvas.addEventListener('pointerup', (event) => {
    const over = grab && !grab.moved ? buildingAt(event) : null;
    grab = null;
    canvas.style.cursor = 'grab';
    if (over) options.onPick(over.id);
  });
  canvas.addEventListener('pointercancel', () => (grab = null));
  canvas.addEventListener('pointerleave', () => tags.forEach((tag) => tag.el.classList.remove('hot')));
  // A paused replay freezes event time, but the camera still follows scroll.
  const cameraObserver = new MutationObserver(() => {
    if (!running && !document.hidden && hero.getBoundingClientRect().bottom > 0) step(0);
  });
  cameraObserver.observe(hero, { attributes: true, attributeFilter: ['style'] });
  const observer = new ResizeObserver(() => { resize(); step(0); });
  resize();
  place();
  await breathe();
  await renderer.compileAsync(scene, camera);
  await breathe();
  step(0);
  observer.observe(stage);
  options.onReady();

  return {
    setRunning(on) {
      if (on === running) return;
      running = on;
      cancelAnimationFrame(frame);
      if (on) {
        last = performance.now();
        frame = requestAnimationFrame(loop);
      }
    },
    seek(seconds) {
      rewind(Math.max(0, Math.min(DURATION, seconds)));
      step(0);
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      cameraObserver.disconnect();
      removeEventListener('pointermove', onPointer);
      renderer.dispose();
    },
  };
}
