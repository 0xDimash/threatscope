import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Clock,
  CanvasTexture,
  Color,
  DirectionalLight,
  EdgesGeometry,
  HemisphereLight,
  Group,
  Line,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Sprite,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createRenderContext, createRenderer, type RenderContext } from './renderer';
import { createRoomArcsLayer } from '../viz/roomArcs';
import { LabelFactory, labelSpriteHeight, layoutLabels, type LabelCandidate } from './labels';
import type { CameraPose, CityScene, SceneStats } from './types';
import type { SecurityEvent } from '../types/contract';
import { roomBindings } from './roomMap';
import { UNKNOWN_TARGET } from '../viz/arcEndpoints';
import { CAMERA_LIMITS, NARROW_ASPECT, focusPose, roomPose, stepCameraKey, type PoseInput } from './framing';
import { disposeObjectTree } from './dispose';
import { COMPONENT_KINDS, type ComponentKind, type RoomComponent } from './componentKinds';

export { COMPONENT_KINDS, type ComponentKind, type RoomComponent } from './componentKinds';
export { clearRoomArcs } from '../viz/roomArcs';

interface Device {
  id: string;
  name: string;
  kind: ComponentKind;
  pos: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
}

function devicesFromLayout(components: RoomComponent[]): Device[] {
  return components.map((component) => {
    const kindKey: ComponentKind = typeof component.kind === 'string' && Object.prototype.hasOwnProperty.call(COMPONENT_KINDS, component.kind) ? component.kind : 'pc';
    const kind = COMPONENT_KINDS[kindKey];
    // The seeded room keeps rack/switch and the PCs stacked; follow the built-in height by id.
    const base = DEVICES.find((device) => device.id === component.id);
    return {
      id: component.id,
      name: base?.name ?? kind.label,
      kind: kindKey,
      pos: { x: component.x, y: base?.pos.y ?? kind.y, z: component.z },
      size: { ...kind.size },
    };
  });
}

const DEVICES: Device[] = [
  { id: 'room-rack', name: 'Server Rack', kind: 'rack', pos: { x: -4, y: 0, z: -3 }, size: { x: 1.6, y: 3.2, z: 1.2 } },
  { id: 'room-switch', name: 'Switch', kind: 'switch', pos: { x: -4, y: 3.4, z: -3 }, size: { x: 1.6, y: 0.4, z: 1.2 } },
  { id: 'room-pc1', name: 'PC-1', kind: 'pc', pos: { x: 2, y: 0, z: 2 }, size: { x: 1.0, y: 0.6, z: 0.8 } },
  { id: 'room-pc2', name: 'PC-2', kind: 'pc', pos: { x: 2, y: 0.7, z: 2 }, size: { x: 1.0, y: 0.6, z: 0.8 } },
  { id: 'room-monitor', name: 'Monitor', kind: 'monitor', pos: { x: 2, y: 1.4, z: 1.6 }, size: { x: 1.6, y: 1.0, z: 0.15 } },
  { id: 'room-nas', name: 'NAS', kind: 'nas', pos: { x: 5, y: 0, z: -2 }, size: { x: 1.2, y: 0.8, z: 1.0 } },
  { id: 'room-cam', name: 'Camera', kind: 'cam', pos: { x: 0, y: 3.6, z: -4.5 }, size: { x: 0.5, y: 0.5, z: 0.5 } },
  { id: 'room-iot', name: 'IoT Hub', kind: 'iot', pos: { x: -1, y: 0.3, z: 1 }, size: { x: 0.7, y: 0.4, z: 0.7 } },
];

/** The built-in scene layout used only when a space has no components array at all. */
export const DEFAULT_ROOM_COMPONENTS: readonly RoomComponent[] = DEVICES.map((device) => ({
  id: device.id,
  kind: device.kind,
  x: device.pos.x,
  z: device.pos.z,
  asset_id: null,
}));

const ROOM = { w: 12, d: 10, h: 5 };

// Warm graphite stage, matching the Building overview: 0x2e2b27 passes through ACES to ~#1c1915.
const BG_DARK = 0x2e2b27;
const BG_LIGHT = 0xffffff;

// Live device materials vary by kind so the existing boxes read apart without changing geometry.
const DEVICE_STYLES: Record<ComponentKind, { color: number; roughness: number; metalness: number }> = {
  rack: { color: 0x746e65, roughness: 0.58, metalness: 0.3 },
  switch: { color: 0xa39c8f, roughness: 0.46, metalness: 0.35 },
  pc: { color: 0x8f897d, roughness: 0.8, metalness: 0.06 },
  monitor: { color: 0x8aa0a8, roughness: 0.34, metalness: 0.24 },
  nas: { color: 0xb5ad9f, roughness: 0.68, metalness: 0.08 },
  cam: { color: 0xc4bcae, roughness: 0.52, metalness: 0.16 },
  iot: { color: 0x93998d, roughness: 0.66, metalness: 0.12 },
};

function createWorldMap(): { canvas: HTMLCanvasElement; texture: CanvasTexture; update: (elapsed: number, delta: number, reducedMotion: boolean) => void } {
  const W = 96;
  const H = 48;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return { canvas, texture, update: () => {} };
  }

  const blobs: Array<[number, number, number, number]> = [
    [28, 22, 17, 12], [35, 33, 5, 6], [40, 10, 6, 5],
    [41, 43, 8, 13], [61, 18, 8, 7], [63, 35, 11, 14],
    [88, 20, 24, 12], [83, 31, 6, 7], [95, 33, 7, 5],
    [101, 45, 10, 6], [60, 58, 30, 2],
  ];

  const CELL = 4;
  const SIZE = CELL - 1;
  const COLS = W / CELL;
  const ROWS = H / CELL;
  const landGrid: boolean[] = new Array(COLS * ROWS).fill(false);
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const rx = (c + 0.5) / COLS * 120;
      const ry = (r + 0.5) / ROWS * 60;
      for (const [cx, cy, erx, ery] of blobs) {
        const dx = (rx - cx) / erx;
        const dy = (ry - cy) / ery;
        if (dx * dx + dy * dy <= 1) { landGrid[r * COLS + c] = true; break; }
      }
    }
  }

  // locations (120x60 space -> cell coords)
  const cities: Array<{ c: number; r: number; phase: number }> = [
    { c: 86, r: 16, phase: 0.0 }, { c: 60, r: 13, phase: 1.3 },
    { c: 35, r: 17, phase: 2.1 }, { c: 45, r: 39, phase: 3.4 },
    { c: 95, r: 30, phase: 4.2 }, { c: 107, r: 18, phase: 5.1 },
    { c: 111, r: 42, phase: 0.7 }, { c: 79, r: 22, phase: 2.8 },
    { c: 66, r: 42, phase: 4.9 }, { c: 19, r: 17, phase: 3.0 },
  ].map((city) => ({
    c: Math.round((city.c / 120) * (COLS - 1)),
    r: Math.round((city.r / 60) * (ROWS - 1)),
    phase: city.phase,
  }));

  interface Pulse { a: number; b: number; t: number; speed: number; }
  const pulses: Pulse[] = [];
  let nextSpawn = 0.4;
  let elapsed = 0;

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;

  function draw(step: number): void {
    ctx!.fillStyle = '#2e2b27';
    ctx!.fillRect(0, 0, W, H);

    // dim land pixels
    ctx!.fillStyle = 'rgba(243,241,233,0.2)';
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (landGrid[r * COLS + c]) {
          ctx!.fillRect(c * CELL, r * CELL, SIZE, SIZE);
        }
      }
    }

    // pulses (advance by real time, so throttling the redraw does not slow the animation)
    nextSpawn -= step;
    if (step > 0 && nextSpawn <= 0) {
      let a = Math.floor(Math.random() * cities.length);
      let b = Math.floor(Math.random() * cities.length);
      if (a === b) b = (b + 1) % cities.length;
      pulses.push({ a, b, t: 0, speed: 0.3 + Math.random() * 0.4 });
      nextSpawn = 1.2 + Math.random() * 1.6;
    }
    for (let i = pulses.length - 1; i >= 0; i -= 1) {
      const p = pulses[i];
      p.t += p.speed * step;
      if (p.t > 1) { pulses.splice(i, 1); continue; }
      const a = cities[p.a];
      const b = cities[p.b];
      // faint path
      ctx!.fillStyle = 'rgba(243,241,233,0.07)';
      const steps = 12;
      for (let s = 0; s <= steps; s += 1) {
        const tt = s / steps;
        const cx = Math.round((a.c + (b.c - a.c) * tt) * CELL);
        const cy = Math.round((a.r + (b.r - a.r) * tt) * CELL);
        ctx!.fillRect(cx, cy, SIZE, SIZE);
      }
      // bright head with trail
      for (let tr = 0; tr < 4; tr += 1) {
        const tt = p.t - tr * 0.02;
        if (tt < 0) break;
        const cx = Math.round((a.c + (b.c - a.c) * tt) * CELL);
        const cy = Math.round((a.r + (b.r - a.r) * tt) * CELL);
        ctx!.fillStyle = `rgba(243,241,233,${(0.85 - tr * 0.2).toFixed(2)})`;
        ctx!.fillRect(cx, cy, SIZE, SIZE);
      }
    }

    // location highlights
    for (const city of cities) {
      const breathe = 0.5 + Math.sin(elapsed * 1.6 + city.phase) * 0.5;
      ctx!.fillStyle = `rgba(243,241,233,${(0.4 + breathe * 0.5).toFixed(3)})`;
      const size = breathe > 0.7 ? CELL * 2 : CELL;
      const off = breathe > 0.7 ? -CELL / 2 : 0;
      ctx!.fillRect(city.c * CELL + off, city.r * CELL + off, size, size);
    }

    texture.needsUpdate = true;
  }

  // The map is decorative: redraw at ~15 Hz instead of uploading a canvas texture every frame,
  // and hold a single static frame when the user prefers reduced motion.
  const REDRAW_INTERVAL = 1 / 15;
  let accumulator = REDRAW_INTERVAL;
  let staticFrameDrawn = false;

  function update(e: number, delta: number, reducedMotion: boolean): void {
    if (reducedMotion) {
      if (staticFrameDrawn) return;
      staticFrameDrawn = true;
      pulses.length = 0;
      elapsed = 0.8;
      draw(0);
      return;
    }
    staticFrameDrawn = false;
    accumulator += delta;
    if (accumulator < REDRAW_INTERVAL) return;
    elapsed = e;
    draw(Math.min(0.25, accumulator));
    accumulator = 0;
  }

  draw(0);
  return { canvas, texture, update };
}

export function createRoomScene(canvas: HTMLCanvasElement, options: { bloom?: boolean; labels?: boolean; pixelRatio?: number; events?: readonly SecurityEvent[]; eventIntervalMs?: number; layout?: RoomComponent[] } = {}): CityScene {
  const scene = new Scene();
  scene.background = new Color(BG_DARK);

  // Materials that swap to a print-friendly colour in figure mode (dark = live look).
  const themed: Array<{ material: MeshBasicMaterial | LineBasicMaterial; dark: number; light: number }> = [];
  function themedMaterial<T extends MeshBasicMaterial | LineBasicMaterial>(material: T, light: number): T {
    themed.push({ material, dark: material.color.getHex(), light });
    return material;
  }

  const renderer = createRenderer(canvas, { pixelRatio: options.pixelRatio });
  renderer.info.autoReset = false;

  const devices = options.layout ? devicesFromLayout(options.layout) : DEVICES;
  // Event endpoints and the external-origin caption must stay in frame on narrow screens too,
  // otherwise an unmapped-destination arc would leave the screen on a phone.
  const framePoints: Array<[number, number, number]> = [
    [UNKNOWN_TARGET.x, UNKNOWN_TARGET.y, UNKNOWN_TARGET.z],
    [0, 6.1, -6.0],
  ];
  const motionQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reducedMotion = Boolean(motionQuery?.matches);

  // Phones (narrow canvas) use the fitted axis view whenever they get taller than wide; a wide
  // desktop canvas made narrower by the Events panel keeps the diagonal room view, which already
  // fits its devices at a narrower aspect.
  function poseFor(width: number, height: number, fov: number): PoseInput {
    const aspect = width / Math.max(1, height);
    const narrow = width <= 900 ? aspect < NARROW_ASPECT : aspect < 0.95;
    return roomPose(devices, aspect, fov, framePoints, narrow);
  }

  const initialAspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
  const camera = new PerspectiveCamera(55, initialAspect, 0.1, 200);
  const startPose = poseFor(canvas.clientWidth, canvas.clientHeight, camera.fov);
  camera.position.set(...startPose.position);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.08;
  controls.minDistance = CAMERA_LIMITS.minDistance;
  controls.maxDistance = CAMERA_LIMITS.maxDistance;
  controls.minPolarAngle = CAMERA_LIMITS.minPolar;
  controls.maxPolarAngle = CAMERA_LIMITS.maxPolar;
  controls.target.set(...startPose.target);
  controls.update();

  // Smooth camera transitions; skipped entirely when the user prefers reduced motion.
  let focusAnim: {
    fromPos: Vector3;
    fromTarget: Vector3;
    toPos: Vector3;
    toTarget: Vector3;
    t: number;
    duration: number;
  } | null = null;
  let userAdjusted = false;

  function applyPose(pose: PoseInput): void {
    camera.position.set(...pose.position);
    controls.target.set(...pose.target);
    controls.update();
  }

  function moveToPose(pose: PoseInput, duration = 0.7): void {
    if (reducedMotion || duration <= 0) {
      focusAnim = null;
      applyPose(pose);
      return;
    }
    focusAnim = {
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      toPos: new Vector3(...pose.position),
      toTarget: new Vector3(...pose.target),
      t: 0,
      duration,
    };
  }

  const onMotionChange = (): void => {
    reducedMotion = Boolean(motionQuery?.matches);
    controls.enableDamping = !reducedMotion;
    if (reducedMotion && focusAnim) {
      const toPos = focusAnim.toPos;
      const toTarget = focusAnim.toTarget;
      focusAnim = null;
      camera.position.copy(toPos);
      controls.target.copy(toTarget);
      controls.update();
    }
  };
  motionQuery?.addEventListener?.('change', onMotionChange);
  const onControlsStart = (): void => {
    userAdjusted = true;
    focusAnim = null;
  };
  controls.addEventListener('start', onControlsStart);

  const ambient = new AmbientLight(0xfff8ee, 0.42);
  const sky = new HemisphereLight(0xfff8ef, 0x2a2826, 0.8);
  const key = new DirectionalLight(0xfff7ec, 2.3);
  key.position.set(8, 14, 10);
  const fill = new DirectionalLight(0xd0d8dc, 0.55);
  fill.position.set(-9, 11, -8);
  scene.add(ambient, sky, key, fill);

  // room shell: floor slab + 3 translucent walls, warm graphite like the Building stage
  const roomGroup = new Group();
  roomGroup.name = 'room';
  const floor = new Mesh(
    new BoxGeometry(ROOM.w, 0.1, ROOM.d),
    themedMaterial(new MeshBasicMaterial({ color: 0x39342f }), 0xe6e6e2),
  );
  floor.position.y = -0.05;
  roomGroup.add(floor);

  const wallMat = themedMaterial(new MeshBasicMaterial({ color: 0x4a443d, transparent: true, opacity: 0.22, depthWrite: false }), 0xd4d4ce);
  const back = new Mesh(new BoxGeometry(ROOM.w, ROOM.h, 0.1), wallMat);
  back.position.set(0, ROOM.h / 2, -ROOM.d / 2);
  roomGroup.add(back);
  const left = new Mesh(new BoxGeometry(0.1, ROOM.h, ROOM.d), wallMat);
  left.position.set(-ROOM.w / 2, ROOM.h / 2, 0);
  roomGroup.add(left);
  const right = new Mesh(new BoxGeometry(0.1, ROOM.h, ROOM.d), wallMat);
  right.position.set(ROOM.w / 2, ROOM.h / 2, 0);
  roomGroup.add(right);

  // Floor grid: one-metre drafting lines with a stronger perimeter and two-metre majors.
  // Drawn as two line sets instead of 24 slab meshes (same coordinates, 22 fewer draw calls).
  const minorPositions: number[] = [];
  const majorPositions: number[] = [];
  const pushGridLine = (target: number[], x1: number, z1: number, x2: number, z2: number): void => {
    target.push(x1, 0.01, z1, x2, 0.01, z2);
  };
  for (let i = -ROOM.w / 2; i <= ROOM.w / 2; i += 1) {
    const target = i === -ROOM.w / 2 || i === ROOM.w / 2 || i % 2 === 0 ? majorPositions : minorPositions;
    pushGridLine(target, i, -ROOM.d / 2, i, ROOM.d / 2);
  }
  for (let i = -ROOM.d / 2; i <= ROOM.d / 2; i += 1) {
    const target = i === -ROOM.d / 2 || i === ROOM.d / 2 || i % 2 === 0 ? majorPositions : minorPositions;
    pushGridLine(target, -ROOM.w / 2, i, ROOM.w / 2, i);
  }
  const gridMinorMat = themedMaterial(new LineBasicMaterial({ color: 0xc9c2b4, transparent: true, opacity: 0.14, depthWrite: false }), 0xb8b8b2);
  const gridMajorMat = themedMaterial(new LineBasicMaterial({ color: 0xd8d0c0, transparent: true, opacity: 0.3, depthWrite: false }), 0xb8b8b2);
  const buildGrid = (positions: number[], material: LineBasicMaterial): LineSegments => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    return new LineSegments(geometry, material);
  };
  roomGroup.add(buildGrid(minorPositions, gridMinorMat), buildGrid(majorPositions, gridMajorMat));

  scene.add(roomGroup);

  const labels = new LabelFactory(options.labels ?? true);
  const labelPos = new Vector3();
  interface RoomLabel {
    sprite: Sprite;
    aspect: number;
    anchor: Vector3;
    px: number;
    kind: 'device' | 'external' | 'unknown';
    deviceId?: string;
    /** Another device's box sits where this label would go; show it only while this device is active. */
    covered: boolean;
    /** Anchor above the whole stack, used when a covered device becomes active. */
    lifted?: Vector3;
  }
  const labelEntries: RoomLabel[] = [];

  function addPill(
    text: string, anchor: Vector3, px: number, kind: RoomLabel['kind'], deviceId?: string, extra: Partial<RoomLabel> = {},
  ): void {
    const pill = labels.createPill(text, '#ffffff');
    if (!pill) return;
    pill.sprite.position.copy(anchor);
    devicesGroup.add(pill.sprite);
    labelEntries.push({ sprite: pill.sprite, aspect: pill.aspect, anchor, px, kind, deviceId, covered: false, ...extra });
  }

  const devicesGroup = new Group();
  devicesGroup.name = 'devices';
  scene.add(devicesGroup);

  const clickables: Mesh[] = [];
  const positions = new Map<string, Vector3>();
  const meshById = new Map<string, Mesh>();
  const materialById = new Map<string, MeshStandardMaterial>();
  const deviceById = new Map<string, Device>();

  const edgeMaterial = new LineBasicMaterial({ color: 0x000000 });

  /** True when another device's box occupies the label anchor point (e.g. a switch on the rack). */
  function anchorCovered(dev: Device, point: Vector3): boolean {
    return devices.some((other) => other !== dev
      && Math.abs(point.x - other.pos.x) <= other.size.x / 2
      && Math.abs(point.z - other.pos.z) <= other.size.z / 2
      && point.y >= other.pos.y && point.y <= other.pos.y + other.size.y);
  }

  /** Top of every device sharing this footprint: where an active covered device's label goes. */
  function stackTop(dev: Device): number {
    let top = dev.pos.y + dev.size.y;
    for (const other of devices) {
      if (other === dev) continue;
      const overlapX = Math.abs(other.pos.x - dev.pos.x) < (other.size.x + dev.size.x) / 2 - 0.05;
      const overlapZ = Math.abs(other.pos.z - dev.pos.z) < (other.size.z + dev.size.z) / 2 - 0.05;
      if (overlapX && overlapZ) top = Math.max(top, other.pos.y + other.size.y);
    }
    return top;
  }

  // Figure mode keeps the original flat print material on every device; live mode uses lit,
  // kind-specific materials on the same boxes.
  const figureDeviceMaterial = new MeshBasicMaterial({ color: 0xdde1e7, transparent: true, opacity: 1.0 });
  for (const dev of devices) {
    const style = DEVICE_STYLES[dev.kind] ?? DEVICE_STYLES.pc;
    const mat = new MeshStandardMaterial({
      color: style.color,
      roughness: style.roughness,
      metalness: style.metalness,
      transparent: true,
      opacity: 1.0,
    });
    const box = new Mesh(
      new BoxGeometry(dev.size.x, dev.size.y, dev.size.z),
      mat,
    );
    box.position.set(dev.pos.x, dev.pos.y + dev.size.y / 2, dev.pos.z);
    box.userData.assetId = dev.id;
    clickables.push(box);
    meshById.set(dev.id, box);
    materialById.set(dev.id, mat);
    deviceById.set(dev.id, dev);
    devicesGroup.add(box);

    // Crisp silhouette edges only: a triangle wireframe draws a diagonal across every face.
    const edges = new LineSegments(
      new EdgesGeometry(new BoxGeometry(dev.size.x, dev.size.y, dev.size.z)),
      edgeMaterial,
    );
    edges.position.copy(box.position);
    devicesGroup.add(edges);

    positions.set(dev.id, box.position.clone());
    const anchor = new Vector3(dev.pos.x, dev.pos.y + dev.size.y + 0.45, dev.pos.z);
    const covered = anchorCovered(dev, anchor);
    addPill(dev.name, anchor, 26, 'device', dev.id, {
      covered,
      lifted: new Vector3(dev.pos.x, Math.max(dev.pos.y + dev.size.y, stackTop(dev)) + 0.45, dev.pos.z),
    });
  }

  // Focus frame for the selected/hovered device: crisp outside edge, never animated.
  const focusFrame = new LineSegments(
    new EdgesGeometry(new BoxGeometry(1, 1, 1)),
    themedMaterial(new LineBasicMaterial({ color: 0xf3f1e9, depthTest: false, transparent: true }), 0x15171a),
  );
  focusFrame.renderOrder = 8;
  focusFrame.visible = false;
  devicesGroup.add(focusFrame);

  // Leader from a lifted active label back to its own box (only when the box hid the label anchor).
  const stemGeometry = new BufferGeometry();
  stemGeometry.setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
  const stemLine = new Line(
    stemGeometry,
    themedMaterial(new LineBasicMaterial({ color: 0xf3f1e9, transparent: true, opacity: 0.7, depthTest: false }), 0x15171a),
  );
  stemLine.renderOrder = 7;
  stemLine.frustumCulled = false;
  stemLine.visible = false;
  devicesGroup.add(stemLine);

  // external origin marker (where attacks come from)
  // external origin marker: torus frame enclosing a pixel world map
  const uplinkGroup = new Group();
  uplinkGroup.position.set(0, 5.2, -6.0);

  const uplinkRing = new Mesh(
    new TorusGeometry(0.55, 0.06, 8, 32),
    themedMaterial(new MeshBasicMaterial({ color: 0xf3f1e9 }), 0x15171a),
  );
  uplinkRing.rotation.x = Math.PI / 2;
  uplinkGroup.add(uplinkRing);

  const worldMap = createWorldMap();
  const mapPlane = new Mesh(
    new BoxGeometry(0.9, 0.01, 0.9),
    new MeshBasicMaterial({ map: worldMap.texture, transparent: true, opacity: 1.0 }),
  );
  uplinkGroup.add(mapPlane);

  devicesGroup.add(uplinkGroup);
  addPill('EXTERNAL ORIGIN', new Vector3(0, 6.1, -6.0), 20, 'external');
  // Slightly right of the marker so its pill stays on screen at the left floor edge on phones.
  addPill('UNKNOWN TARGET', UNKNOWN_TARGET.clone().add(new Vector3(0.9, 1.0, 0.35)), 20, 'unknown');

  // Events carry inventory asset ids; give the arc layer the same coordinates under
  // those ids so an arc lands on the device that represents the asset.
  const layoutBindings = options.layout
    ? options.layout.map((component) => [component.id, component.asset_id] as const)
    : roomBindings();
  for (const [deviceId, assetId] of layoutBindings) {
    if (!assetId) continue;
    const p = positions.get(deviceId);
    if (p) positions.set(assetId, p);
  }

  const arcs = createRoomArcsLayer({
    scene,
    devicePositions: positions,
    viewportWidth: canvas.clientWidth,
    viewportHeight: canvas.clientHeight,
  });

  const renderContext: RenderContext = createRenderContext(renderer, scene, camera, {
    bloom: false,
  });

  // EffectComposer sizes its targets with the pixel ratio the renderer had when it was created.
  const composerRatio = renderer.getPixelRatio();
  const clock = new Clock();
  const frameTimes: number[] = [];
  let raf = 0;
  let running = false;
  let disposed = false;
  let elapsed = 0;
  let eventTimer = 0;
  let figureMode = false;
  let bufferSize = { width: 0, height: 0 };
  let viewWidth = Math.max(1, window.innerWidth);
  let viewHeight = Math.max(1, window.innerHeight);

  function viewportSize(): { width: number; height: number } {
    const rect = canvas.getBoundingClientRect();
    return { width: Math.max(1, Math.round(rect.width || window.innerWidth)), height: Math.max(1, Math.round(rect.height || window.innerHeight)) };
  }

  function resize(): void {
    const { width, height } = viewportSize();
    if (width < 1 || height < 1) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const MAX = 2048;
    let bufW = Math.round(width * dpr);
    let bufH = Math.round(height * dpr);
    if (bufW > MAX) { const s = MAX / bufW; bufW = MAX; bufH = Math.round(bufH * s); }
    if (bufH > MAX) { const s = MAX / bufH; bufH = MAX; bufW = Math.round(bufW * s); }
    const aspect = width / height;
    const aspectChanged = Math.abs(aspect - camera.aspect) > 1e-4;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    // Reframe an untouched view when the canvas shape changes (phone panel open, rotate); an
    // explicit orbit/zoom/focus always stays where the user put it.
    if (aspectChanged && !focusAnim && !userAdjusted) applyPose(poseFor(width, height, camera.fov));
    viewWidth = Math.max(1, width);
    viewHeight = Math.max(1, height);
    renderContext.setSize(bufW, bufH);
    arcs.resize(bufW, bufH);
    bufferSize = { width: bufW, height: bufH };
  }

  let hoveredId: string | null = null;
  let highlightedId: string | null = null;
  const labelOcclusion = new Raycaster();
  const occlusionDir = new Vector3();

  /** A device label anchor hidden behind another box is not drawn (its name would sit on that box). */
  function anchorOccluded(anchor: Vector3, own: Mesh | undefined): boolean {
    occlusionDir.copy(anchor).sub(camera.position);
    const distance = occlusionDir.length();
    if (distance < 0.05) return false;
    labelOcclusion.set(camera.position, occlusionDir.normalize());
    labelOcclusion.near = 0;
    labelOcclusion.far = distance - 0.08;
    for (const mesh of clickables) {
      if (mesh !== own && labelOcclusion.intersectObject(mesh, false).length > 0) return true;
    }
    return false;
  }

  function activeDeviceId(): string | null {
    return figureMode ? null : hoveredId ?? highlightedId;
  }

  /** Focus the selected/hovered device by fading the others and framing it, never by pulsing. */
  function applyActiveVisuals(): void {
    const active = activeDeviceId();
    for (const [id, mat] of materialById) mat.opacity = active === null || id === active ? 1 : 0.3;
    const dev = active ? deviceById.get(active) : undefined;
    focusFrame.visible = Boolean(dev);
    if (dev) {
      focusFrame.position.set(dev.pos.x, dev.pos.y + dev.size.y / 2, dev.pos.z);
      focusFrame.scale.set(dev.size.x + 0.14, dev.size.y + 0.14, dev.size.z + 0.14);
    }
    canvas.style.cursor = figureMode ? 'none' : active ? 'pointer' : '';
  }

  /** Keep the orbit pivot inside the room so panning can never leave an empty black view. */
  function clampOrbitTarget(): void {
    const t = controls.target;
    const x = Math.max(-7, Math.min(7, t.x));
    const y = Math.max(0.2, Math.min(5.5, t.y));
    const z = Math.max(-6, Math.min(6, t.z));
    if (x === t.x && y === t.y && z === t.z) return;
    camera.position.x += x - t.x;
    camera.position.y += y - t.y;
    camera.position.z += z - t.z;
    t.set(x, y, z);
  }

  function render(): void {
    const delta = Math.min(0.05, clock.getDelta());
    elapsed += delta;
    if (focusAnim) {
      controls.enableDamping = false;
      focusAnim.t = Math.min(1, focusAnim.t + delta / focusAnim.duration);
      const e = 1 - Math.pow(1 - focusAnim.t, 3);
      camera.position.lerpVectors(focusAnim.fromPos, focusAnim.toPos, e);
      controls.target.lerpVectors(focusAnim.fromTarget, focusAnim.toTarget, e);
      controls.update();
      if (focusAnim.t >= 1) {
        focusAnim = null;
        controls.enableDamping = !reducedMotion;
      }
    } else {
      controls.enableDamping = !reducedMotion;
      controls.update();
    }
    clampOrbitTarget();
    camera.updateMatrixWorld();
    // Each label stays on its own device: a pill is never moved onto another box. Labels that
    // collide on screen are hidden by priority (active device first, then nearer devices), and a
    // device whose anchor sits inside a box stacked above it shows its name only while active.
    // Sizes use camera-space depth (not radial distance) so labels stay exactly `px` tall off-axis.
    const active = activeDeviceId();
    const candidates: LabelCandidate[] = [];
    const candidateEntry: number[] = [];
    const liftedUsed: boolean[] = [];
    for (let i = 0; i < labelEntries.length; i += 1) {
      const entry = labelEntries[i];
      if (entry.kind === 'unknown' && !arcs.hasUnknownTarget()) {
        entry.sprite.visible = false;
        continue;
      }
      if (entry.kind === 'device' && entry.covered && entry.deviceId !== active) {
        entry.sprite.visible = false;
        continue;
      }
      let anchor = entry.anchor;
      let lifted = false;
      if (entry.kind === 'device') {
        const own = entry.deviceId ? meshById.get(entry.deviceId) : undefined;
        const hidden = anchorOccluded(entry.anchor, own);
        if (hidden) {
          if (entry.deviceId === active && entry.lifted) {
            anchor = entry.lifted;
            lifted = true;
          } else if (entry.deviceId !== active) {
            entry.sprite.visible = false;
            continue;
          }
        }
      }
      entry.sprite.position.copy(anchor);
      labelPos.copy(anchor).applyMatrix4(camera.matrixWorldInverse);
      const depth = -labelPos.z;
      const distance = camera.position.distanceTo(anchor);
      const worldHeight = labelSpriteHeight(depth, camera.fov, viewHeight, entry.px);
      entry.sprite.scale.set(worldHeight * entry.aspect, worldHeight, 1);
      labelPos.applyMatrix4(camera.projectionMatrix);
      if (labelPos.z <= -1 || labelPos.z >= 1) {
        entry.sprite.visible = false;
        continue;
      }
      const x = ((labelPos.x + 1) / 2) * viewWidth;
      const y = ((1 - labelPos.y) / 2) * viewHeight;
      // Device names always beat context markers; only the active device beats other devices.
      let priority = entry.kind === 'device' ? 10 + distance : entry.kind === 'unknown' ? 5 : 100;
      if (entry.kind === 'device' && entry.deviceId === active) priority = -1;
      candidates.push({
        id: String(i), x, y, width: entry.px * entry.aspect, height: entry.px, priority,
      });
      candidateEntry.push(i);
      liftedUsed.push(lifted);
    }
    const placed = layoutLabels(candidates, { width: viewWidth, height: viewHeight }, { gap: 4, maxNudges: 0 });
    let stem: { from: Vector3; to: Vector3 } | null = null;
    for (let c = 0; c < placed.length; c += 1) {
      const index = candidateEntry[c];
      const entry = labelEntries[index];
      entry.sprite.visible = placed[c].visible;
      if (placed[c].visible && liftedUsed[c] && entry.deviceId === active) {
        const dev = deviceById.get(entry.deviceId);
        if (dev) {
          const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
          const worldHeight = labelSpriteHeight(camera.position.distanceTo(entry.sprite.position), camera.fov, viewHeight, entry.px);
          stem = {
            from: entry.sprite.position.clone().addScaledVector(up, -worldHeight / 2),
            to: new Vector3(dev.pos.x, dev.pos.y + dev.size.y, dev.pos.z + dev.size.z / 2 + 0.03),
          };
        }
      }
    }
    stemLine.visible = stem !== null;
    if (stem) {
      const positions = stemGeometry.getAttribute('position') as BufferAttribute;
      positions.setXYZ(0, stem.from.x, stem.from.y, stem.from.z);
      positions.setXYZ(1, stem.to.x, stem.to.y, stem.to.z);
      positions.needsUpdate = true;
    }
    worldMap.update(elapsed, delta, reducedMotion);
    arcs.update(elapsed, delta);
    renderer.info.reset();
    renderContext.render();
    frameTimes.push(delta * 1000);
    if (frameTimes.length > 60) frameTimes.shift();
  }

  function loop(): void {
    raf = requestAnimationFrame(loop);
    render();
  }

  const hoverRaycaster = new Raycaster();
  const hoverPointer = new Vector2();

  function updateHover(clientX: number, clientY: number): void {
    if (figureMode) return;
    const rect = canvas.getBoundingClientRect();
    hoverPointer.set(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    );
    hoverRaycaster.setFromCamera(hoverPointer, camera);
    const hits = hoverRaycaster.intersectObjects(clickables, false);
    const id = (hits[0]?.object.userData.assetId as string | undefined) ?? null;
    if (id === hoveredId) return;
    hoveredId = id;
    applyActiveVisuals();
  }

  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => resize());
  observer?.observe(canvas);
  window.addEventListener('resize', resize);
  resize();

  const onHoverMove = (e: MouseEvent): void => updateHover(e.clientX, e.clientY);
  const onHoverLeave = (): void => {
    if (hoveredId === null) return;
    hoveredId = null;
    applyActiveVisuals();
  };
  canvas.addEventListener('mousemove', onHoverMove);
  canvas.addEventListener('mouseleave', onHoverLeave);

  // Keyboard orbit/zoom once the canvas has focus, without stealing keys from HUD controls.
  const addedTabIndex = !canvas.hasAttribute('tabindex');
  if (addedTabIndex) canvas.tabIndex = 0;
  const addedAriaLabel = !canvas.hasAttribute('aria-label');
  if (addedAriaLabel) {
    canvas.setAttribute('aria-label', '3D room view. Drag or use the arrow keys to orbit, plus and minus to zoom, Home to reset the view.');
  }
  const onCanvasKeyDown = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Home' || e.key === '0') {
      e.preventDefault();
      resetView();
      return;
    }
    const next = stepCameraKey(e.key, {
      position: camera.position.toArray() as [number, number, number],
      target: controls.target.toArray() as [number, number, number],
    });
    if (!next) return;
    e.preventDefault();
    focusAnim = null;
    userAdjusted = true;
    applyPose(next);
  };
  // Keyboard orbit/zoom works after Tab reaches the canvas; pointer interaction never moves focus
  // here, so clicking or tapping the scene does not paint a keyboard focus ring around it.
  canvas.addEventListener('keydown', onCanvasKeyDown);

  function resetView(): void {
    userAdjusted = false;
    moveToPose(poseFor(viewWidth, viewHeight, camera.fov));
  }

  function setFigureMode(on: boolean): void {
    if (on === figureMode) return;
    figureMode = on;
    (scene.background as Color).setHex(on ? BG_LIGHT : BG_DARK);
    for (const entry of themed) entry.material.color.setHex(on ? entry.light : entry.dark);
    wallMat.opacity = on ? 0.35 : 0.22;
    gridMinorMat.opacity = on ? 1 : 0.14;
    gridMajorMat.opacity = on ? 1 : 0.3;
    for (const [id, mesh] of meshById) {
      const material = materialById.get(id);
      if (material) mesh.material = on ? figureDeviceMaterial : material;
    }
    arcs.setColor(on ? 0x15171a : 0xffffff);
    // Literal colours for print: ACES would turn the white page into light grey.
    renderer.toneMapping = on ? NoToneMapping : ACESFilmicToneMapping;
    if (on) hoveredId = null;
    applyActiveVisuals();
  }

  function captureFrame(width: number, height: number): HTMLCanvasElement {
    const w = Math.round(width);
    const h = Math.round(height);
    const limit = renderer.capabilities.maxTextureSize;
    if (w < 1 || h < 1 || w > limit || h > limit) {
      throw new Error(`Cannot render ${w}×${h}: this GPU allows at most ${limit}px per side.`);
    }
    const previousRatio = renderer.getPixelRatio();
    const previousAspect = camera.aspect;
    try {
      renderer.setPixelRatio(1);
      renderContext.composer.setPixelRatio(1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderContext.setSize(w, h);
      arcs.resize(w, h);
      renderContext.render();
      // The drawing buffer is only valid until this task ends (no preserveDrawingBuffer),
      // so copy it out right here instead of calling canvas.toBlob later.
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('2D canvas is not available.');
      ctx.drawImage(canvas, 0, 0);
      return out;
    } finally {
      renderer.setPixelRatio(previousRatio);
      renderContext.composer.setPixelRatio(composerRatio);
      camera.aspect = previousAspect;
      camera.updateProjectionMatrix();
      renderContext.setSize(bufferSize.width, bufferSize.height);
      arcs.resize(bufferSize.width, bufferSize.height);
      renderContext.render();
    }
  }

  const sceneApi: CityScene = {
    assetIds: devices.map((d) => d.id),
    start(): void {
      if (running || disposed) return;
      running = true;
      clock.start();
      loop();
    },
    stop(): void {
      if (!running) return;
      running = false;
      cancelAnimationFrame(raf);
      clock.stop();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      sceneApi.stop();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('mousemove', onHoverMove);
      canvas.removeEventListener('mouseleave', onHoverLeave);
      canvas.removeEventListener('keydown', onCanvasKeyDown);
      if (addedTabIndex) canvas.removeAttribute('tabindex');
      if (addedAriaLabel) canvas.removeAttribute('aria-label');
      motionQuery?.removeEventListener?.('change', onMotionChange);
      controls.removeEventListener('start', onControlsStart);
      observer?.disconnect();
      if (eventTimer) window.clearInterval(eventTimer);
      controls.dispose();
      labels.dispose();
      worldMap.texture.dispose();
      arcs.dispose();
      // Reattach the live materials before tree disposal so each material is freed exactly once.
      for (const [id, mesh] of meshById) {
        const material = materialById.get(id);
        if (material) mesh.material = material;
      }
      disposeObjectTree(scene);
      figureDeviceMaterial.dispose();
      scene.clear();
      renderContext.dispose();
    },
    resize,
    resetView,
    getStats(): SceneStats {
      const frameMs = frameTimes.length === 0 ? 0 : frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      return {
        fps: frameMs > 0 ? Math.round((1000 / frameMs) * 10) / 10 : 0,
        frameMs: Math.round(frameMs * 100) / 100,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        assets: devices.length,
        labelCount: devices.length,
      };
    },
    pick(clientX: number, clientY: number): string | null {
      const rect = canvas.getBoundingClientRect();
      const pointer = new Vector2();
      pointer.set(
        ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
      );
      const raycaster = new Raycaster();
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      const direct = hits[0]?.object.userData.assetId;
      if (typeof direct === 'string') return direct;
      // A fingertip is far wider than a mouse pointer: when the tap misses every box by a few
      // pixels, take the nearest box whose centre is within reach (not on a fine pointer).
      if (!window.matchMedia('(pointer: coarse)').matches) return null;
      const reach = 28; // CSS px
      let best: string | null = null;
      let bestDist = reach;
      const centre = new Vector3();
      for (const mesh of clickables) {
        const id = mesh.userData.assetId;
        if (typeof id !== 'string') continue;
        mesh.getWorldPosition(centre).project(camera);
        if (centre.z > 1) continue; // behind the camera
        const dx = ((centre.x + 1) / 2) * rect.width + rect.left - clientX;
        const dy = ((1 - centre.y) / 2) * rect.height + rect.top - clientY;
        const dist = Math.hypot(dx, dy);
        if (dist < bestDist) {
          best = id;
          bestDist = dist;
        }
      }
      return best;
    },
    focusAsset(id: string, distance = 6): void {
      const dev = devices.find((d) => d.id === id);
      if (!dev) return;
      highlightedId = dev.id;
      applyActiveVisuals();
      userAdjusted = true;
      // Frame the device together with its label above the stack, so a focused tall or stacked
      // device never loses its own name off the top edge.
      const labelTop = Math.max(dev.pos.y + dev.size.y, stackTop(dev)) + 0.45;
      const target: [number, number, number] = [
        dev.pos.x,
        (dev.pos.y + dev.size.y / 2 + labelTop) / 2,
        dev.pos.z,
      ];
      const span = labelTop - dev.pos.y;
      moveToPose(focusPose(target, camera.aspect, Math.max(distance, span * 1.9)));
    },
    spawnArc(event: SecurityEvent): void {
      arcs.spawn(event);
    },
    captureFrame,
    setFigureMode,
    getCameraPose(): CameraPose {
      const round = (v: number): number => Math.round(v * 1000) / 1000;
      return {
        position: [round(camera.position.x), round(camera.position.y), round(camera.position.z)],
        target: [round(controls.target.x), round(controls.target.y), round(controls.target.z)],
        fov: camera.fov,
      };
    },
    highlight(id: string | null): void {
      const next = id && meshById.has(id) ? id : null;
      if (next === highlightedId) return;
      highlightedId = next;
      applyActiveVisuals();
    },
  };

  return sceneApi;
}