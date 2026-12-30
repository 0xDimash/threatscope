import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createRenderer, createRenderContext, type RenderContext } from './renderer';
import { disposeObjectTree } from './dispose';
import { layoutLabels, labelSpriteHeight, type LabelCandidate } from './labels';
import { BuildingLabelFactory, avoidTopRightControl, type BuildingPill } from './buildingLabels';
import {
  BUILDING_MODEL,
  findFloor,
  findRoom,
  hasFloorAbove,
  type BuildingDevice,
  type BuildingFloor,
  type BuildingModel,
  type BuildingRoom,
} from './buildingModel';
import {
  DEMO_BUILDING_EVENTS,
  clipPolylineToPieces,
  resolveEvidence,
  samplePolyline,
  type BuildingEvidenceEvent,
  type BuildingEvidenceResult,
  type BuildingSeverity,
} from './buildingEvidence';
import {
  BUILDING_CAMERA_LIMITS,
  BUILDING_FOV,
  advanceTransitionProgress,
  buildingCameraMaxDistance,
  buildingFloorFitBox,
  buildingFootprintBounds,
  buildingMargins,
  buildingOrbitBounds,
  buildingOverviewFitPoints,
  buildingRoomFitBox,
  evidenceCameraDirection,
  fitPose,
  fitPoseToPoints,
  floorCameraDirection,
  focusMargins,
  stepBuildingCameraKey,
  towerCameraDirection,
  towerOverviewFitPoints,
  towerStoreyHeight,
  towerTopElevation,
  type BuildingBox,
  type BuildingCameraLimitSet,
  type BuildingCameraPose,
} from './buildingCamera';
import { buildingBufferSize } from './buildingSizing';
import { createBuildingRoutesLayer } from '../viz/buildingRoutes';
import { TOWER_MODEL } from './towerModel';
import { TOWER_DEMO_EVENTS } from './towerEvidence';
import { towerStageTicks } from './buildingStage';
import type { CameraPose, CityScene, SceneStats } from './types';

export type { BuildingModel } from './buildingModel';
export type {
  BuildingEvidenceEvent,
  BuildingEvidenceResult,
  BuildingEvidenceRouteMeta,
  BuildingSeverity,
} from './buildingEvidence';

export type BuildingView =
  | { kind: 'building' }
  | { kind: 'floor'; floorId: string }
  | { kind: 'room'; floorId: string; roomId: string };

export type BuildingPick =
  | { kind: 'floor'; floorId: string }
  | { kind: 'room'; floorId: string; roomId: string }
  | { kind: 'device'; floorId: string; roomId: string; deviceId: string };

export interface BuildingScene extends CityScene {
  getView(): BuildingView;
  setView(view: BuildingView): boolean;
  getModel(): BuildingModel;
  pickTarget(clientX: number, clientY: number): BuildingPick | null;
  getDemoEvents(): readonly BuildingEvidenceEvent[];
  showEvidence(event: BuildingEvidenceEvent | null): BuildingEvidenceResult;
}

export type BuildingVariant = 'meridian' | 'tower';

export interface BuildingSceneOptions {
  bloom?: boolean;
  labels?: boolean;
  variant?: BuildingVariant;
  startFocusedFloor?: boolean;
  onViewChange?: (view: BuildingView) => void;
}

export type BuildingOverviewStyle = 'cutaway' | 'tower';

/**
 * Trusted, synthetic profile for a building scene. `model` and `demoEvents` must be static
 * fictional fixtures; evidence resolution still validates every requested route against them.
 */
export interface BuildingSceneProfile {
  model: BuildingModel;
  demoEvents: readonly BuildingEvidenceEvent[];
  overviewStyle?: BuildingOverviewStyle;
  initialView?: BuildingView;
}

/** Validates a requested starting view against the model; anything unknown falls back safely. */
export function resolveInitialView(model: BuildingModel, view: BuildingView | undefined): BuildingView {
  if (!view || typeof view !== 'object') return { kind: 'building' };
  if (view.kind === 'building') return { kind: 'building' };
  if (view.kind === 'floor' && typeof view.floorId === 'string' && findFloor(model, view.floorId)) {
    return { kind: 'floor', floorId: view.floorId };
  }
  if (
    view.kind === 'room' &&
    typeof view.floorId === 'string' &&
    typeof view.roomId === 'string' &&
    findRoom(model, view.floorId, view.roomId)
  ) {
    return { kind: 'room', floorId: view.floorId, roomId: view.roomId };
  }
  return { kind: 'building' };
}

// Input colours sit before ACES tone mapping; 0x2a2724 lands on warm graphite ~#1b1815,
// close to the shell's #151513 stage instead of crushing to near-black.
const BG_DARK = 0x2a2724;
const BG_LIGHT = 0xf3f1ec;
const ACCENT_DARK = 0x9fe9f7;
const ACCENT_LIGHT = 0x1c6d80;
const LABEL_NORMAL = '#f3f1e9';
const LABEL_ACCENT = '#b0ecf7';
const LABEL_ROOM = '#ddd7ca';
const LABEL_CAPTION = '#b6ecf6';
const CAPTION_TEXT = 'ILLUSTRATIVE CABLE PATH · SYNTHETIC DEMO';
const XRAY_CAPTION_TEXT = 'ILLUSTRATIVE X-RAY CABLE PATH · SYNTHETIC DEMO';
const NARROW_CAPTION_TEXT = 'ILLUSTRATIVE SYNTHETIC PATH';
const NARROW_XRAY_CAPTION_TEXT = 'SYNTHETIC X-RAY PATH';
const NOTE_TEXT = 'ILLUSTRATIVE ROUTE OUTSIDE THIS VIEW · SEE BUILDING OVERVIEW';
const NARROW_NOTE_TEXT = 'ROUTE OUTSIDE THIS VIEW · OVERVIEW';
/** Below this CSS width, pill labels use compact wording and drop intermediate hop labels. */
const NARROW_LABEL_WIDTH = 600;

/** Visual-only pill wording; full device names stay in the model and shell panels. */
function pillNameFor(device: BuildingDevice): string {
  if (device.kind === 'switch' && /idf-\d+$/.test(device.id)) return 'IDF';
  return device.name;
}

/** The floor caption already names the level, so room pills omit the repeated `L0 ` prefix. */
function compactRoomName(floor: BuildingFloor, room: BuildingRoom): string {
  const prefix = `${floor.shortName} `;
  return room.name.startsWith(prefix) ? room.name.slice(prefix.length) : room.name;
}

const ROOM_COLORS: Record<BuildingRoom['kind'], { dark: number; light: number }> = {
  reception: { dark: 0x383633, light: 0xe9e5dc },
  office: { dark: 0x34322f, light: 0xefede7 },
  workspace: { dark: 0x33312e, light: 0xeeece5 },
  meeting: { dark: 0x312f2c, light: 0xebe8e0 },
  support: { dark: 0x2f2d2a, light: 0xe8e5dd },
  storage: { dark: 0x2d2b28, light: 0xe3e0d8 },
  equipment: { dark: 0x2b2a27, light: 0xe1e0db },
  riser: { dark: 0x272622, light: 0xdad8d1 },
  corridor: { dark: 0x252420, light: 0xd8d5ce },
};

/** Tower exterior palette: warm stone, ivory trim and deep slate-teal glazing. */
const TOWER_DARK = { body: 0x999386, trim: 0xccc6b9, glass: 0x293a3d } as const;
const TOWER_LIGHT = { body: 0xdcd6c9, trim: 0xb8b2a6, glass: 0x8e9ba3 } as const;
const TOWER_GHOST_DARK = { body: 0x3b3a37, trim: 0x666460, glass: 0x222c2f } as const;
const TOWER_GHOST_LIGHT = { body: 0x827f78, trim: 0x9c9790, glass: 0x68747b } as const;

/** Device part colours are baked as vertex colours so one mesh can hold a whole room's equipment. */
const DEVICE_COLORS = {
  body: 0xb5afa2,
  dark: 0x3a3834,
  screen: 0x171c1d,
  trim: 0xd4cec1,
} as const;

const PAINT_TMP = new Color();

class GeometryBatch {
  private parts: BufferGeometry[] = [];

  addBox(w: number, h: number, d: number, x: number, y: number, z: number, color?: number): void {
    const geometry = new BoxGeometry(w, h, d);
    geometry.translate(x, y, z);
    if (color !== undefined) this.paint(geometry, color);
    this.parts.push(geometry);
  }

  addCylinder(radius: number, height: number, x: number, y: number, z: number, color?: number, segments = 16): void {
    const geometry = new CylinderGeometry(radius, radius, height, segments);
    geometry.translate(x, y, z);
    if (color !== undefined) this.paint(geometry, color);
    this.parts.push(geometry);
  }

  private paint(geometry: BufferGeometry, hex: number): void {
    PAINT_TMP.setHex(hex);
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = PAINT_TMP.r;
      colors[i * 3 + 1] = PAINT_TMP.g;
      colors[i * 3 + 2] = PAINT_TMP.b;
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  }

  build(): BufferGeometry | null {
    if (this.parts.length === 0) return null;
    const merged = mergeGeometries(this.parts, false);
    for (const part of this.parts) part.dispose();
    this.parts = [];
    return merged;
  }

  dispose(): void {
    for (const part of this.parts) part.dispose();
    this.parts = [];
  }
}

function addDeviceGeometry(batch: GeometryBatch, device: BuildingDevice): void {
  const { x: px, y: py, z: pz } = device.position;
  const { x: sx, y: sy } = device.size;
  const C = DEVICE_COLORS;
  const box = (color: number, w: number, h: number, d: number, lx: number, ly: number, lz: number): void => {
    batch.addBox(w, h, d, px + lx, py + ly, pz + lz, color);
  };
  const cyl = (color: number, radius: number, height: number, lx: number, ly: number, lz: number): void => {
    batch.addCylinder(radius, height, px + lx, py + ly, pz + lz, color);
  };

  switch (device.kind) {
    case 'workstation': {
      for (const lx of [-0.66, 0.66]) {
        for (const lz of [-0.34, 0.24]) box(C.dark, 0.06, 0.7, 0.06, lx, 0.35, lz);
      }
      box(C.body, 1.48, 0.06, 0.72, 0, 0.73, -0.05);
      box(C.trim, 1.42, 0.012, 0.66, 0, 0.766, -0.05);
      box(C.dark, 0.32, 0.035, 0.2, 0, 0.79, -0.2);
      box(C.dark, 0.055, 0.24, 0.055, 0, 0.89, -0.24);
      box(C.dark, 0.76, 0.46, 0.05, 0, 1.11, -0.24);
      box(C.screen, 0.69, 0.39, 0.02, 0, 1.11, -0.205);
      box(C.trim, 0.52, 0.028, 0.17, 0, 0.77, 0.14);
      box(C.dark, 0.46, 0.06, 0.44, 0, 0.46, 0.4);
      box(C.dark, 0.06, 0.44, 0.06, 0, 0.23, 0.4);
      box(C.dark, 0.42, 0.42, 0.05, 0, 0.72, 0.605);
      break;
    }
    case 'display': {
      box(C.dark, 0.34, 0.3, 0.05, 0, sy * 0.5, -0.02);
      box(C.dark, sx, sy, 0.085, 0, sy * 0.5, 0);
      box(C.screen, Math.max(0.2, sx - 0.12), Math.max(0.2, sy - 0.12), 0.025, 0, sy * 0.5 + 0.01, 0.046);
      box(C.trim, Math.max(0.2, sx * 0.32), 0.03, 0.025, 0, 0.075, 0);
      break;
    }
    case 'ap': {
      box(C.dark, 0.3, 0.035, 0.3, 0, 0.018, 0);
      box(C.dark, 0.045, 1.45, 0.045, 0, 0.74, 0);
      cyl(C.trim, 0.19, 0.025, 0, 1.44, 0);
      cyl(C.body, 0.18, 0.09, 0, 1.5, 0);
      box(C.screen, 0.11, 0.022, 0.02, 0, 1.5, 0.178);
      break;
    }
    case 'switch': {
      box(C.dark, 1.06, 0.05, 0.62, 0, -0.02, 0);
      box(C.dark, 0.08, 0.16, 0.44, -0.42, -0.09, -0.02);
      box(C.dark, 0.08, 0.16, 0.44, 0.42, -0.09, -0.02);
      box(C.body, sx, sy, 0.46, 0, sy / 2, 0);
      box(C.dark, 0.78, 0.055, 0.02, 0, sy * 0.58, 0.236);
      for (let i = 0; i < 6; i += 1) box(C.trim, 0.055, 0.028, 0.012, -0.3 + i * 0.12, sy * 0.58, 0.25);
      break;
    }
    case 'router': {
      box(C.dark, 1.0, 0.05, 0.6, 0, -0.02, 0);
      box(C.body, 0.85, 0.32, 0.46, 0, 0.16, 0);
      box(C.dark, 0.72, 0.06, 0.02, 0, 0.2, 0.236);
      box(C.trim, 0.52, 0.022, 0.012, 0, 0.07, 0.25);
      box(C.dark, 0.03, 0.38, 0.03, -0.3, 0.5, -0.14);
      box(C.dark, 0.03, 0.38, 0.03, 0.3, 0.5, -0.14);
      break;
    }
    case 'server': {
      for (const rx of [-0.33, 0.33]) {
        for (const rz of [-0.36, 0.36]) box(C.dark, 0.07, 1.83, 0.07, rx, 0.915, rz);
      }
      box(C.dark, 0.73, 0.05, 0.08, 0, 1.83, -0.36);
      box(C.dark, 0.73, 0.05, 0.08, 0, 1.83, 0.36);
      box(C.dark, 0.08, 0.05, 0.79, -0.33, 1.83, 0);
      box(C.dark, 0.08, 0.05, 0.79, 0.33, 1.83, 0);
      box(C.body, 0.64, 1.78, 0.72, 0, 0.89, 0);
      box(C.dark, 0.54, 1.58, 0.03, 0, 0.92, 0.372);
      for (const y of [0.3, 0.52, 0.74, 1.16, 1.38]) box(C.trim, 0.46, 0.028, 0.02, 0, y, 0.392);
      break;
    }
    case 'nas': {
      box(C.dark, 0.72, 0.035, 0.66, 0, 0.018, 0);
      box(C.body, 0.6, 0.95, 0.56, 0, 0.5, 0);
      box(C.dark, 0.48, 0.82, 0.02, 0, 0.5, 0.286);
      for (const y of [0.27, 0.5, 0.73]) {
        box(C.trim, 0.42, 0.09, 0.022, 0, y, 0.302);
        box(C.screen, 0.06, 0.028, 0.012, 0.16, y, 0.315);
      }
      break;
    }
    case 'printer': {
      box(C.dark, 0.66, 0.5, 0.52, 0, 0.25, -0.02);
      box(C.body, 0.78, 0.24, 0.62, 0, 0.74, 0);
      box(C.dark, 0.5, 0.035, 0.02, 0, 0.635, 0.271);
      box(C.trim, 0.42, 0.018, 0.3, 0, 0.869, 0.02);
      box(C.screen, 0.16, 0.07, 0.02, 0.22, 0.75, 0.312);
      break;
    }
    case 'access-controller': {
      box(C.body, 0.32, 0.44, 0.12, 0, 0.22, 0);
      box(C.dark, 0.2, 0.24, 0.02, 0, 0.19, 0.066);
      box(C.trim, 0.11, 0.02, 0.012, 0, 0.36, 0.066);
      box(C.screen, 0.035, 0.035, 0.014, 0.1, 0.36, 0.066);
      break;
    }
    case 'ups': {
      box(C.body, 0.74, 1.1, 0.62, 0, 0.56, 0);
      box(C.dark, 0.58, 0.9, 0.02, 0, 0.56, 0.312);
      for (const y of [0.26, 0.42, 0.58]) box(C.trim, 0.5, 0.045, 0.016, 0, y, 0.325);
      box(C.screen, 0.2, 0.12, 0.016, 0, 0.9, 0.323);
      break;
    }
  }
  void sx;
}

function buildWalls(
  floor: BuildingFloor,
  wallBatch: GeometryBatch,
  trimBatch: GeometryBatch,
  wallHeight: number,
): void {
  type Edge = { axis: 'x' | 'z'; fixed: number; lo: number; hi: number; doors: Array<[number, number]> };
  const round2 = (v: number): number => Math.round(v * 100) / 100;
  const edges = new Map<string, Edge>();

  const addEdge = (axis: 'x' | 'z', fixed: number, lo: number, hi: number, door: [number, number] | null): void => {
    const a = round2(Math.min(lo, hi));
    const b = round2(Math.max(lo, hi));
    const key = `${axis}|${round2(fixed)}|${a}|${b}`;
    let edge = edges.get(key);
    if (!edge) {
      edge = { axis, fixed: round2(fixed), lo: a, hi: b, doors: [] };
      edges.set(key, edge);
    }
    if (door) edge.doors.push([round2(Math.max(a, door[0])), round2(Math.min(b, door[1]))]);
  };

  for (const room of floor.rooms) {
    const { x, z, width, depth } = room.bounds;
    const x1 = x - width / 2;
    const x2 = x + width / 2;
    const z1 = z - depth / 2;
    const z2 = z + depth / 2;
    const door = room.door;
    const doorInterval = (side: string): [number, number] | null => {
      if (!door || door.side !== side) return null;
      if (side === 'north' || side === 'south') {
        const centre = x + door.offset;
        return [centre - door.width / 2, centre + door.width / 2];
      }
      const centre = z + door.offset;
      return [centre - door.width / 2, centre + door.width / 2];
    };
    addEdge('x', z1, x1, x2, doorInterval('north'));
    addEdge('x', z2, x1, x2, doorInterval('south'));
    addEdge('z', x1, z1, z2, doorInterval('west'));
    addEdge('z', x2, z1, z2, doorInterval('east'));
  }

  const thickness = 0.1;
  for (const edge of edges.values()) {
    const doors = edge.doors.sort((a, b) => a[0] - b[0]);
    const segments: Array<[number, number]> = [];
    let cursor = edge.lo;
    for (const [start, end] of doors) {
      if (end <= cursor) continue;
      if (start > cursor + 0.015) segments.push([cursor, Math.min(start, edge.hi)]);
      cursor = Math.max(cursor, end);
      if (cursor >= edge.hi) break;
    }
    if (cursor < edge.hi - 0.015) segments.push([cursor, edge.hi]);
    for (const [a, b] of segments) {
      const length = b - a;
      if (length <= 0.01) continue;
      const mid = (a + b) / 2;
      if (edge.axis === 'x') {
        wallBatch.addBox(length, wallHeight, thickness, mid, wallHeight / 2, edge.fixed);
      } else {
        wallBatch.addBox(thickness, wallHeight, length, edge.fixed, wallHeight / 2, mid);
      }
    }
  }

  // Entrance thresholds and jambs.
  for (const room of floor.rooms) {
    const door = room.door;
    if (!door) continue;
    const { x, z, width, depth } = room.bounds;
    const jambH = wallHeight * 1.02;
    if (door.side === 'north' || door.side === 'south') {
      const centreX = x + door.offset;
      const fixedZ = door.side === 'north' ? z - depth / 2 : z + depth / 2;
      trimBatch.addBox(door.width + 0.1, 0.025, 0.2, centreX, 0.058, fixedZ);
      trimBatch.addBox(0.07, jambH, 0.15, centreX - door.width / 2 - 0.035, jambH / 2, fixedZ);
      trimBatch.addBox(0.07, jambH, 0.15, centreX + door.width / 2 + 0.035, jambH / 2, fixedZ);
    } else {
      const centreZ = z + door.offset;
      const fixedX = door.side === 'west' ? x - width / 2 : x + width / 2;
      trimBatch.addBox(0.2, 0.025, door.width + 0.1, fixedX, 0.058, centreZ);
      trimBatch.addBox(0.15, jambH, 0.07, fixedX, jambH / 2, centreZ - door.width / 2 - 0.035);
      trimBatch.addBox(0.15, jambH, 0.07, fixedX, jambH / 2, centreZ + door.width / 2 + 0.035);
    }
  }
}

function boxFromRoom(floor: BuildingFloor, room: BuildingRoom, model: BuildingModel): BuildingBox {
  return buildingRoomFitBox(floor, room, model);
}

function boxFromFloor(floor: BuildingFloor, model: BuildingModel): BuildingBox {
  return buildingFloorFitBox(floor, model);
}

function boxFromBuilding(model: BuildingModel): BuildingBox {
  const fp = buildingFootprintBounds(model);
  const minElev = model.floors.reduce((min, floor) => Math.min(min, floor.elevation), 0);
  const maxElev = model.floors.reduce((max, floor) => Math.max(max, floor.elevation), 0);
  const slab = Math.max(0.35, model.bounds.slabThickness + 0.05);
  const top = Math.max(2.6, model.bounds.wallHeight + 1.75);
  return {
    minX: fp.minX - 0.15,
    maxX: fp.maxX + 0.15,
    minY: minElev - slab,
    maxY: maxElev + top,
    minZ: fp.minZ - 0.15,
    maxZ: fp.maxZ + 0.15,
  };
}

function viewKey(view: BuildingView): string {
  if (view.kind === 'building') return 'building';
  if (view.kind === 'floor') return `floor:${view.floorId}`;
  return `room:${view.floorId}:${view.roomId}`;
}

function sameView(a: BuildingView, b: BuildingView): boolean {
  return viewKey(a) === viewKey(b);
}

function cloneView(view: BuildingView): BuildingView {
  if (view.kind === 'building') return { kind: 'building' };
  if (view.kind === 'floor') return { kind: 'floor', floorId: view.floorId };
  return { kind: 'room', floorId: view.floorId, roomId: view.roomId };
}

function setOpacity(material: Material, opacity: number): void {
  material.opacity = opacity;
  material.transparent = opacity < 0.999;
  material.depthWrite = opacity > 0.85;
}

function polylineSpan(points: readonly { x: number; y: number; z: number }[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y, points[i].z - points[i - 1].z);
  }
  return length;
}

function floorTagName(floor: BuildingFloor): string {
  const tail = floor.name.split('·')[1]?.trim().split(' ')[0] ?? floor.shortName;
  return `${floor.shortName} · ${tail}`;
}

export function createBuildingSceneWithProfile(
  canvas: HTMLCanvasElement,
  options: BuildingSceneOptions,
  profile: BuildingSceneProfile,
): BuildingScene {
  const model = profile.model;
  const demoEvents = profile.demoEvents;
  const overviewStyle: BuildingOverviewStyle = profile.overviewStyle ?? 'cutaway';
  const initialView = resolveInitialView(model, profile.initialView);
  const towerStyle = overviewStyle === 'tower';
  const bgDark = BG_DARK;
  const accentDark = towerStyle ? 0x7cd9bd : ACCENT_DARK;
  const accentLight = towerStyle ? 0x1d6a57 : ACCENT_LIGHT;
  const labelAccent = towerStyle ? '#a9ead8' : LABEL_ACCENT;
  const labelCaption = towerStyle ? '#e9c07d' : LABEL_CAPTION;
  const cameraLimits: BuildingCameraLimitSet = {
    ...BUILDING_CAMERA_LIMITS,
    maxDistance: buildingCameraMaxDistance(model),
  };
  const orbitBounds = buildingOrbitBounds(model, overviewStyle);
  const scene = new Scene();
  scene.background = new Color(bgDark);
  const renderer = createRenderer(canvas, { pixelRatio: 1.5 });
  // The building scene is the single owner of its device-pixel buffer: renderer ratio stays 1
  // and resize() feeds one already-capped device-pixel size (no double DPR scaling).
  renderer.setPixelRatio(1);
  renderer.setClearColor(bgDark, 1);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.info.autoReset = false;

  const themed: Array<{ material: Material & { color: Color }; dark: number; light: number }> = [];
  function themedMaterial<T extends Material & { color: Color }>(material: T, lightHex: number): T {
    themed.push({ material, dark: material.color.getHex(), light: lightHex });
    return material;
  }

  const unitBox = new BoxGeometry(1, 1, 1);
  const unitEdges = new EdgesGeometry(unitBox);
  const addUnitBox = (parent: Object3D, material: Material, w: number, h: number, d: number, x: number, y: number, z: number): Mesh => {
    const mesh = new Mesh(unitBox, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const labels = new BuildingLabelFactory(options.labels ?? true);
  const routes = createBuildingRoutesLayer();
  scene.add(routes.group);
  const labelGroup = new Group();
  labelGroup.name = 'building-labels';
  scene.add(labelGroup);

  const pickMaterial = new MeshBasicMaterial({ visible: false });
  const roomPlates: Mesh[] = [];

  interface RoomMeta {
    room: BuildingRoom;
    floor: BuildingFloor;
    labelAnchor: Vector3;
    frontLabelAnchor: Vector3;
  }
  interface RoomVisual {
    room: BuildingRoom;
    floor: BuildingFloor;
    floorMat: MeshStandardMaterial;
    devicesMat: MeshStandardMaterial;
  }
  interface FloorVisual {
    floor: BuildingFloor;
    group: Group;
    slabMat: MeshStandardMaterial;
    slabEdgeMat: LineBasicMaterial;
    wallMat: MeshStandardMaterial;
    wallTrimMat: MeshStandardMaterial;
    rooms: Map<string, RoomVisual>;
    ownedGeometries: BufferGeometry[];
    ownedMaterials: Array<Material & { color: Color }>;
    plates: Mesh[];
    deviceIds: string[];
  }
  interface DeviceVisual {
    device: BuildingDevice;
    floor: BuildingFloor;
    room: BuildingRoom;
    anchor: Vector3;
    center: Vector3;
    size: Vector3;
    pick: Mesh | null;
  }

  const floorVisuals = new Map<string, FloorVisual>();
  const roomVisuals = new Map<string, RoomVisual>();
  const roomMeta = new Map<string, RoomMeta>();
  const deviceVisuals = new Map<string, DeviceVisual>();
  const devicePickByRoom = new Map<string, Mesh[]>();
  const devicePickByFloor = new Map<string, Mesh[]>();
  const roomLinks = new Map<string, Set<string>>();
  const floorDetailOrder: string[] = [];
  // Only the focused floor(s) get detailed geometry; the tower overview builds none.
  const MAX_DETAILED_FLOORS = 3;
  let staticLinksRoomId: string | null = null;

  let totalDevices = 0;
  for (const floor of model.floors) {
    for (const room of floor.rooms) {
      const r = room.bounds;
      roomMeta.set(room.id, {
        room,
        floor,
        labelAnchor: new Vector3(r.x, floor.elevation + model.bounds.wallHeight + 0.82, r.z),
        frontLabelAnchor: new Vector3(
          r.x,
          floor.elevation + model.bounds.wallHeight + 0.24,
          r.z + r.depth / 2 - 0.35,
        ),
      });
      const ids = new Set<string>();
      const deviceIds = new Set(room.devices.map((d) => d.id));
      for (const link of model.links) {
        if (!deviceIds.has(link.fromDeviceId) && !deviceIds.has(link.toDeviceId)) continue;
        if (room.kind === 'riser' && !link.riser && !link.id.includes('core-to-idf')) continue;
        ids.add(link.id);
      }
      roomLinks.set(room.id, ids);
      for (const device of room.devices) {
        const anchor = new Vector3(
          device.position.x,
          floor.elevation + device.position.y + device.size.y + 0.28,
          device.position.z,
        );
        const center = new Vector3(
          device.position.x,
          floor.elevation + device.position.y + device.size.y / 2,
          device.position.z,
        );
        deviceVisuals.set(device.id, {
          device,
          floor,
          room,
          anchor,
          center,
          size: new Vector3(device.size.x, device.size.y, device.size.z),
          pick: null,
        });
        totalDevices += 1;
      }
    }
  }

  const riserMat = themedMaterial(
    new MeshStandardMaterial({ color: 0x6e6b64, roughness: 0.78, metalness: 0.18, transparent: true, opacity: 0.7 }),
    0xa9a398,
  );
  const riserX = model.riser.x + model.riser.width / 2 - 0.6;

  function disposeFloorDetail(floorId: string): void {
    const detail = floorVisuals.get(floorId);
    if (!detail) return;
    detail.group.removeFromParent();
    for (const roomId of detail.rooms.keys()) {
      roomVisuals.delete(roomId);
      devicePickByRoom.delete(roomId);
    }
    devicePickByFloor.delete(floorId);
    for (const deviceId of detail.deviceIds) {
      const visual = deviceVisuals.get(deviceId);
      if (visual) visual.pick = null;
    }
    for (const plate of detail.plates) {
      const index = roomPlates.indexOf(plate);
      if (index >= 0) roomPlates.splice(index, 1);
    }
    for (const geometry of detail.ownedGeometries) geometry.dispose();
    const owned = new Set<Material>(detail.ownedMaterials);
    for (const material of detail.ownedMaterials) material.dispose();
    for (let i = themed.length - 1; i >= 0; i -= 1) {
      if (owned.has(themed[i].material)) themed.splice(i, 1);
    }
    detail.group.clear();
    floorVisuals.delete(floorId);
    const orderIndex = floorDetailOrder.indexOf(floorId);
    if (orderIndex >= 0) floorDetailOrder.splice(orderIndex, 1);
  }

  function buildFloorDetail(floor: BuildingFloor): FloorVisual {
    const group = new Group();
    group.name = floor.id;
    group.position.y = floor.elevation;
    const ownedMaterials: Array<Material & { color: Color }> = [];
    const ownedGeometries: BufferGeometry[] = [];
    const plates: Mesh[] = [];
    const deviceIds: string[] = [];
    const mat = <T extends Material & { color: Color }>(material: T, lightHex: number): T => {
      const themedMat = themedMaterial(material, lightHex);
      ownedMaterials.push(themedMat);
      if (figureMode) themedMat.color.setHex(lightHex);
      return themedMat;
    };

    const slabMat = mat(
      new MeshStandardMaterial({ color: 0x282623, roughness: 0.94, metalness: 0.05, transparent: true }),
      0xe4e1da,
    );
    const slabEdgeMat = mat(
      new LineBasicMaterial({ color: 0x837f77, transparent: true, opacity: 0.8 }),
      0x8d877c,
    );
    const wallMat = mat(
      new MeshStandardMaterial({ color: 0x7f7b73, roughness: 0.9, metalness: 0.04, transparent: true }),
      0xb8b2a5,
    );
    const wallTrimMat = mat(
      new MeshStandardMaterial({ color: 0xa7a299, roughness: 0.85, metalness: 0.06, transparent: true }),
      0x938c80,
    );

    const b = floor.bounds;
    addUnitBox(group, slabMat, b.width, model.bounds.slabThickness, b.depth, b.x, -model.bounds.slabThickness / 2, b.z);
    const slabEdges = new LineSegments(unitEdges, slabEdgeMat);
    slabEdges.scale.set(b.width, model.bounds.slabThickness, b.depth);
    slabEdges.position.set(b.x, -model.bounds.slabThickness / 2, b.z);
    group.add(slabEdges);

    const wallBatch = new GeometryBatch();
    const trimBatch = new GeometryBatch();
    buildWalls(floor, wallBatch, trimBatch, model.bounds.wallHeight);
    const wallGeometry = wallBatch.build();
    if (wallGeometry) {
      ownedGeometries.push(wallGeometry);
      group.add(new Mesh(wallGeometry, wallMat));
    }
    const trimGeometry = trimBatch.build();
    if (trimGeometry) {
      ownedGeometries.push(trimGeometry);
      group.add(new Mesh(trimGeometry, wallTrimMat));
    }

    // Riser shaft segment belonging to this floor (kept inside the floor group so hidden floors hide it).
    const riserH = model.bounds.wallHeight + 0.3;
    addUnitBox(group, riserMat, 0.11, riserH, 0.11, riserX, riserH / 2, model.riser.z);
    addUnitBox(group, riserMat, 0.3, 0.05, 0.3, riserX, 0.03, model.riser.z);

    const rooms = new Map<string, RoomVisual>();
    const floorPicks: Mesh[] = [];
    devicePickByFloor.set(floor.id, floorPicks);
    for (const room of floor.rooms) {
      const colors = ROOM_COLORS[room.kind];
      const floorMat = mat(
        new MeshStandardMaterial({ color: colors.dark, roughness: 0.96, metalness: 0.02, transparent: true }),
        colors.light,
      );
      const devicesMat = mat(
        new MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.74, metalness: 0.12, transparent: true }),
        0xc6c0b4,
      );

      const r = room.bounds;
      const plate = addUnitBox(group, floorMat, r.width - 0.06, 0.05, r.depth - 0.06, r.x, 0.026, r.z);
      plate.userData.floorId = floor.id;
      plate.userData.roomId = room.id;
      plates.push(plate);
      roomPlates.push(plate);

      const deviceBatch = new GeometryBatch();
      const devicePicks: Mesh[] = [];
      for (const device of room.devices) {
        addDeviceGeometry(deviceBatch, device);
        const pick = new Mesh(unitBox, pickMaterial);
        pick.visible = false;
        pick.scale.set(device.size.x + 0.1, device.size.y + 0.1, device.size.z + 0.1);
        pick.position.set(device.position.x, device.position.y + device.size.y / 2, device.position.z);
        pick.userData.deviceId = device.id;
        pick.userData.floorId = floor.id;
        pick.userData.roomId = room.id;
        group.add(pick);
        devicePicks.push(pick);
        const visual = deviceVisuals.get(device.id);
        if (visual) visual.pick = pick;
        deviceIds.push(device.id);
      }
      const deviceGeometry = deviceBatch.build();
      if (deviceGeometry) {
        ownedGeometries.push(deviceGeometry);
        group.add(new Mesh(deviceGeometry, devicesMat));
      }

      const roomVisual: RoomVisual = { room, floor, floorMat, devicesMat };
      rooms.set(room.id, roomVisual);
      roomVisuals.set(room.id, roomVisual);
      devicePickByRoom.set(room.id, devicePicks);
      floorPicks.push(...devicePicks);
    }
    group.visible = false;
    scene.add(group);
    const detail: FloorVisual = {
      floor,
      group,
      slabMat,
      slabEdgeMat,
      wallMat,
      wallTrimMat,
      rooms,
      ownedGeometries,
      ownedMaterials,
      plates,
      deviceIds,
    };
    floorVisuals.set(floor.id, detail);
    floorDetailOrder.push(floor.id);
    return detail;
  }

  function ensureFloorDetail(floorId: string, protectedFloorId: string | null = floorId): FloorVisual | null {
    const existing = floorVisuals.get(floorId);
    if (existing) {
      const orderIndex = floorDetailOrder.indexOf(floorId);
      if (orderIndex >= 0) {
        floorDetailOrder.splice(orderIndex, 1);
        floorDetailOrder.push(floorId);
      }
      return existing;
    }
    const floor = findFloor(model, floorId);
    if (!floor) return null;
    while (floorVisuals.size >= MAX_DETAILED_FLOORS) {
      const victim = floorDetailOrder.find((candidate) => candidate !== protectedFloorId) ?? floorDetailOrder[0];
      if (!victim) break;
      disposeFloorDetail(victim);
    }
    return buildFloorDetail(floor);
  }

  interface TowerVisual {
    group: Group;
    bodyMat: MeshStandardMaterial;
    trimMat: MeshStandardMaterial;
    glassMat: MeshStandardMaterial;
    markerMat: LineBasicMaterial;
    markerMutedMat: LineBasicMaterial;
    markers: Map<string, LineSegments>;
    picks: Mesh[];
  }
  let tower: TowerVisual | null = null;
  if (overviewStyle === 'tower') {
    const group = new Group();
    group.name = 'tower-massing';
    const bodyMat = themedMaterial(
      new MeshStandardMaterial({ color: TOWER_DARK.body, roughness: 0.86, metalness: 0.04, transparent: true }),
      TOWER_LIGHT.body,
    );
    const trimMat = themedMaterial(
      new MeshStandardMaterial({ color: TOWER_DARK.trim, roughness: 0.78, metalness: 0.06, transparent: true }),
      TOWER_LIGHT.trim,
    );
    const glassMat = themedMaterial(
      new MeshStandardMaterial({ color: TOWER_DARK.glass, roughness: 0.36, metalness: 0.22, transparent: true }),
      TOWER_LIGHT.glass,
    );
    const markerMat = themedMaterial(
      new LineBasicMaterial({ color: accentDark, transparent: true, opacity: 0.95, depthTest: false }),
      accentLight,
    );
    const markerMutedMat = themedMaterial(
      new LineBasicMaterial({ color: 0x939991, transparent: true, opacity: 0.3, depthTest: false }),
      0x8d897f,
    );
    const bodyBatch = new GeometryBatch();
    const trimBatch = new GeometryBatch();
    const glassBatch = new GeometryBatch();
    const markers = new Map<string, LineSegments>();
    const picks: Mesh[] = [];
    const slab = Math.max(0.1, model.bounds.slabThickness);
    model.floors.forEach((floor, index) => {
      const b = floor.bounds;
      const storeyH = Math.max(0.5, towerStoreyHeight(model, index));
      const isTop = index === model.floors.length - 1;
      const roofDrop = isTop ? Math.min(0.95, storeyH * 0.24) : 0;
      const bodyH = Math.max(0.5, storeyH - roofDrop);
      const bw = Math.max(0.2, b.width - 0.2);
      const bd = Math.max(0.2, b.depth - 0.2);
      bodyBatch.addBox(bw, bodyH, bd, b.x, floor.elevation + bodyH / 2, b.z);
      // Slim floor bands and broad corner piers: one merged trim mesh keeps the silhouette cheap.
      trimBatch.addBox(b.width + 0.16, Math.max(0.15, slab * 0.55), b.depth + 0.16, b.x, floor.elevation + 0.06, b.z);
      const ribW = 0.34;
      const ribH = bodyH + 0.04;
      const ribY = floor.elevation + bodyH / 2;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          trimBatch.addBox(ribW, ribH, ribW, b.x + sx * (bw / 2), ribY, b.z + sz * (bd / 2));
        }
      }
      if (isTop) {
        const roofY = floor.elevation + bodyH;
        trimBatch.addBox(b.width + 0.2, 0.18, b.depth + 0.2, b.x, roofY + 0.09, b.z);
        const crownW = Math.min(b.width * 0.42, 6.0);
        const crownD = Math.min(b.depth * 0.38, 4.2);
        bodyBatch.addBox(crownW, 0.78, crownD, b.x, roofY + 0.18 + 0.39, b.z - 0.4);
        trimBatch.addBox(crownW + 0.16, 0.16, crownD + 0.16, b.x, roofY + 0.18 + 0.78 + 0.08, b.z - 0.4);
      }
      // Glazed curtain-wall bands with light mullions between panes; merged into two meshes.
      const lobby = index === 0;
      const winH = Math.min(lobby ? 2.45 : 1.95, bodyH * (lobby ? 0.62 : 0.52));
      const winY = floor.elevation + bodyH * (lobby ? 0.52 : 0.55);
      const paneCountX = 4;
      const paneCountZ = 3;
      const gap = 0.14;
      const edgeInset = 0.38;
      const addRow = (count: number, span: number, place: (centre: number, width: number) => void): void => {
        const usable = span - edgeInset * 2 - gap * (count - 1);
        if (usable <= 0.3) return;
        const paneW = usable / count;
        for (let i = 0; i < count; i += 1) {
          place(-span / 2 + edgeInset + i * (paneW + gap) + paneW / 2, paneW);
        }
      };
      addRow(paneCountX, bw, (cx, w) => {
        glassBatch.addBox(w, winH, 0.065, b.x + cx, winY, b.z + bd / 2 + 0.03);
        glassBatch.addBox(w, winH, 0.065, b.x + cx, winY, b.z - bd / 2 - 0.03);
      });
      addRow(paneCountZ, bd, (cz, w) => {
        glassBatch.addBox(0.065, winH, w, b.x + bw / 2 + 0.03, winY, b.z + cz);
        glassBatch.addBox(0.065, winH, w, b.x - bw / 2 - 0.03, winY, b.z + cz);
      });

      const marker = new LineSegments(unitEdges, markerMutedMat);
      marker.scale.set(b.width + 0.5, 0.16, b.depth + 0.5);
      marker.position.set(b.x, floor.elevation + 0.12, b.z);
      marker.renderOrder = 12;
      marker.visible = false;
      group.add(marker);
      markers.set(floor.id, marker);

      const pick = new Mesh(unitBox, pickMaterial);
      pick.visible = false;
      pick.scale.set(b.width + 0.2, storeyH, b.depth + 0.2);
      pick.position.set(b.x, floor.elevation + storeyH / 2, b.z);
      pick.userData.floorId = floor.id;
      group.add(pick);
      picks.push(pick);
    });
    const bodyGeometry = bodyBatch.build();
    if (bodyGeometry) group.add(new Mesh(bodyGeometry, bodyMat));
    const trimGeometry = trimBatch.build();
    if (trimGeometry) group.add(new Mesh(trimGeometry, trimMat));
    const glassGeometry = glassBatch.build();
    if (glassGeometry) group.add(new Mesh(glassGeometry, glassMat));
    group.visible = false;
    scene.add(group);
    tower = { group, bodyMat, trimMat, glassMat, markerMat, markerMutedMat, markers, picks };
  }

  interface TowerStageLabel {
    sprite: Sprite;
    anchor: Vector3;
    aspect: number;
  }
  interface TowerStage {
    group: Group;
    labels: TowerStageLabel[];
    textures: Texture[];
  }
  let towerStage: TowerStage | null = null;
  if (overviewStyle === 'tower') {
    const fp = buildingFootprintBounds(model);
    const cx = (fp.minX + fp.maxX) / 2;
    const cz = (fp.minZ + fp.maxZ) / 2;
    const width = fp.maxX - fp.minX;
    const depth = fp.maxZ - fp.minZ;
    const minElev = model.floors.reduce((min, floor) => Math.min(min, floor.elevation), 0);
    const groundY = minElev - 0.34;
    const halfX = Math.max(24, Math.ceil(width * 2));
    const halfZ = Math.max(22, Math.ceil(depth * 2));
    const group = new Group();
    group.name = 'tower-stage';
    group.visible = false;

    const groundMat = themedMaterial(
      new MeshBasicMaterial({ color: 0x34322e, transparent: true, opacity: 0.72, depthWrite: false }),
      0xe6e0d4,
    );
    const ground = new Mesh(new PlaneGeometry(halfX * 2, halfZ * 2), groundMat);
    ground.name = 'tower-stage-ground';
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(cx, groundY, cz);
    ground.renderOrder = -2;
    group.add(ground);

    const minorPositions: number[] = [];
    const majorPositions: number[] = [];
    const gridY = groundY + 0.02;
    for (let dx = -halfX; dx <= halfX; dx += 2) {
      const x = cx + dx;
      const list = dx % 8 === 0 ? majorPositions : minorPositions;
      list.push(x, gridY, cz - halfZ, x, gridY, cz + halfZ);
    }
    for (let dz = -halfZ; dz <= halfZ; dz += 2) {
      const z = cz + dz;
      const list = dz % 8 === 0 ? majorPositions : minorPositions;
      list.push(cx - halfX, gridY, z, cx + halfX, gridY, z);
    }
    const addStageLines = (positions: number[], color: number, light: number, opacity: number): void => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
      const material = themedMaterial(new LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), light);
      group.add(new LineSegments(geometry, material));
    };
    addStageLines(minorPositions, 0xbfb8aa, 0x8d8577, 0.06);
    addStageLines(majorPositions, 0xccc4b3, 0x7d766a, 0.13);

    // Site datum frame around the footprint plus corner registration ticks.
    const frameY = groundY + 0.035;
    const fx = width / 2 + 3;
    const fz = depth / 2 + 3;
    const framePositions: number[] = [
      cx - fx, frameY, cz - fz, cx + fx, frameY, cz - fz,
      cx + fx, frameY, cz - fz, cx + fx, frameY, cz + fz,
      cx + fx, frameY, cz + fz, cx - fx, frameY, cz + fz,
      cx - fx, frameY, cz + fz, cx - fx, frameY, cz - fz,
    ];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = cx + sx * fx;
        const z = cz + sz * fz;
        framePositions.push(x, frameY, z, x + sx * 1.4, frameY, z);
        framePositions.push(x, frameY, z, x, frameY, z + sz * 1.4);
      }
    }
    addStageLines(framePositions, 0xd0c8b8, 0x756e62, 0.3);

    // Low foundation plinth grounds the tower instead of leaving it floating in the void.
    const plinthH = 0.36;
    const plinthMat = themedMaterial(
      new MeshStandardMaterial({ color: 0x4b4740, roughness: 0.93, metalness: 0.04 }),
      0xd6cfc1,
    );
    const plinth = new Mesh(unitBox, plinthMat);
    plinth.name = 'tower-plinth';
    plinth.scale.set(width + 2.6, plinthH, depth + 2.6);
    plinth.position.set(cx, groundY + plinthH / 2, cz);
    group.add(plinth);

    // Elevation ruler sits left of the tower because floor tags live on the right.
    const rulerX = fp.minX - 6.0;
    const rulerZ = cz;
    const ticks = towerStageTicks(model);
    const rulerPositions: number[] = [];
    if (ticks.length > 0) {
      const firstTick = ticks[0];
      const lastTick = ticks[ticks.length - 1];
      const bottomY = firstTick.y + 0.42;
      const topY = Math.max(towerTopElevation(model), lastTick.y + 0.42);
      rulerPositions.push(rulerX, bottomY, rulerZ, rulerX, topY, rulerZ);
      for (const tick of ticks) {
        const y = tick.y + 0.42;
        const length = tick.label ? 2.2 : tick.major ? 1.4 : 0.7;
        rulerPositions.push(rulerX, y, rulerZ, rulerX - length, y, rulerZ);
      }
    }
    const rulerGeometry = new BufferGeometry();
    rulerGeometry.setAttribute('position', new Float32BufferAttribute(rulerPositions, 3));
    const rulerMat = themedMaterial(
      new LineBasicMaterial({ color: 0xc9c0b0, transparent: true, opacity: 0.72, depthWrite: false }),
      0x5d564a,
    );
    const ruler = new LineSegments(rulerGeometry, rulerMat);
    ruler.name = 'tower-elevation-ruler';
    ruler.renderOrder = 6;
    group.add(ruler);

    const labels: TowerStageLabel[] = [];
    const textures: Texture[] = [];
    const drawStageLabel = (text: string): { texture: CanvasTexture; aspect: number } | null => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const font = '600 44px "SF Mono", "SFMono-Regular", Menlo, Consolas, monospace';
      ctx.font = font;
      const textWidth = Math.ceil(ctx.measureText(text).width);
      canvas.width = Math.max(16, textWidth + 8);
      canvas.height = 56;
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
      const texture = new CanvasTexture(canvas);
      texture.minFilter = LinearFilter;
      texture.magFilter = LinearFilter;
      texture.colorSpace = SRGBColorSpace;
      textures.push(texture);
      return { texture, aspect: canvas.width / canvas.height };
    };
    for (const tick of ticks) {
      if (!tick.label) continue;
      const drawn = drawStageLabel(tick.text);
      if (!drawn) continue;
      const material = themedMaterial(
        new SpriteMaterial({ map: drawn.texture, transparent: true, depthTest: false, depthWrite: false, color: 0xc7bfb1 }),
        0x5d564a,
      );
      const sprite = new Sprite(material);
      sprite.name = `tower-stage-label-${tick.level}`;
      sprite.center.set(1, 0.5);
      const anchor = new Vector3(rulerX - 2.65, tick.y + 0.42, rulerZ);
      sprite.position.copy(anchor);
      sprite.visible = false;
      sprite.renderOrder = 19;
      group.add(sprite);
      labels.push({ sprite, anchor, aspect: drawn.aspect });
    }

    scene.add(group);
    towerStage = { group, labels, textures };
  }

  // Lights.
  scene.add(new AmbientLight(0xfff8ee, 0.38));
  scene.add(new HemisphereLight(0xfff8ef, 0x2a2826, 1.0));
  const keyLight = new DirectionalLight(0xfff7ec, 2.35);
  keyLight.position.set(28, 34, 10);
  scene.add(keyLight);
  const fillLight = new DirectionalLight(0xd0d8dc, 0.65);
  fillLight.position.set(-12, 16, 28);
  scene.add(fillLight);

  const camera = new PerspectiveCamera(BUILDING_FOV, 1, 0.1, Math.max(400, cameraLimits.maxDistance * 2));
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enableZoom = true;
  controls.zoomSpeed = 0.8;
  controls.rotateSpeed = 0.55;
  controls.panSpeed = 0.6;
  controls.minDistance = cameraLimits.minDistance;
  controls.maxDistance = cameraLimits.maxDistance;
  controls.minPolarAngle = cameraLimits.minPolar;
  controls.maxPolarAngle = cameraLimits.maxPolar;

  const renderContext: RenderContext = createRenderContext(renderer, scene, camera, { bloom: false });
  const composerRatio = renderer.getPixelRatio();

  let currentView: BuildingView = cloneView(initialView);
  let highlightedId: string | null = null;
  let hoveredId: string | null = null;
  let focusedDeviceId: string | null = null;
  let userAdjusted = false;
  let viewWidth = 1;
  let viewHeight = 1;
  let bufferSize = { width: 1, height: 1 };
  let disposed = false;
  let running = false;
  /** True while the page has paused this scene for a lost WebGL context (stop() until start()). */
  let graphicsSuspended = false;
  let raf = 0;
  let elapsed = 0;
  let figureMode = false;
  let reducedMotion = false;
  let focusAnim: {
    fromPos: Vector3;
    fromTarget: Vector3;
    toPos: Vector3;
    toTarget: Vector3;
    t: number;
    duration: number;
  } | null = null;

  const motionQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  reducedMotion = Boolean(motionQuery?.matches);
  controls.enableDamping = !reducedMotion;
  routes.setReducedMotion(reducedMotion);

  const focusFrameMat = new LineBasicMaterial({ color: accentDark, transparent: true, opacity: 0.95, depthTest: false });
  const focusFrame = new LineSegments(unitEdges, focusFrameMat);
  focusFrame.renderOrder = 18;
  focusFrame.visible = false;
  scene.add(focusFrame);

  // Labels.
  type LabelKind = 'floor' | 'floorTag' | 'room' | 'device' | 'caption' | 'note';
  interface LabelEntry {
    id: string;
    kind: LabelKind;
    floorId?: string;
    roomId?: string;
    deviceId?: string;
    anchor: Vector3;
    px: number;
    text: string;
    activeText: string;
    normalColor: string;
    normal: BuildingPill | null;
    active: BuildingPill | null;
  }
  const labelEntries: LabelEntry[] = [];

  function makePill(text: string, color: string): BuildingPill | null {
    const pill = labels.createPill(text, color);
    if (pill) labelGroup.add(pill.sprite);
    return pill;
  }

  function addLabel(
    entry: Omit<LabelEntry, 'normal' | 'active' | 'text' | 'activeText' | 'normalColor'>,
    text: string,
    activeText: string = text,
    normalColor: string = LABEL_NORMAL,
  ): LabelEntry {
    const full: LabelEntry = { ...entry, text, activeText, normalColor, normal: null, active: null };
    labelEntries.push(full);
    return full;
  }

  /** Pill textures/canvases are allocated only when a label is actually first shown or active. */
  function entryPill(entry: LabelEntry, active: boolean): BuildingPill | null {
    if (active) {
      if (!entry.active) {
        entry.active = makePill(entry.activeText, labelAccent);
        if (entry.active) entry.active.sprite.visible = false;
      }
      return entry.active;
    }
    if (!entry.normal) {
      entry.normal = makePill(entry.text, entry.normalColor);
      if (entry.normal) entry.normal.sprite.visible = false;
    }
    return entry.normal;
  }

  for (const floor of model.floors) {
    addLabel(
      {
        id: `floor:${floor.id}`,
        kind: 'floor',
        floorId: floor.id,
        anchor: new Vector3(floor.bounds.x, floor.elevation + 0.3, floor.bounds.z + floor.bounds.depth / 2 + 0.45),
        px: 19,
      },
      floor.name,
    );
    addLabel(
      {
        id: `floorTag:${floor.id}`,
        kind: 'floorTag',
        floorId: floor.id,
        anchor: new Vector3(
          floor.bounds.x + floor.bounds.width / 2 + (overviewStyle === 'tower' ? 0.72 : 0.55),
          floor.elevation + 0.42,
          floor.bounds.z + 1.2,
        ),
        px: 19,
      },
      floorTagName(floor),
    );
    for (const room of floor.rooms) {
      addLabel(
        {
          id: `room:${room.id}`,
          kind: 'room',
          floorId: floor.id,
          roomId: room.id,
          anchor: roomMeta.get(room.id)?.labelAnchor ?? new Vector3(room.bounds.x, floor.elevation + 1.5, room.bounds.z),
          px: 17,
        },
        compactRoomName(floor, room),
        room.name,
        LABEL_ROOM,
      );
      for (const device of room.devices) {
        const visual = deviceVisuals.get(device.id);
        if (!visual) continue;
        const shortName = pillNameFor(device);
        const normalText = shortName === 'IDF'
          ? (device.name.startsWith(`${floor.shortName} `) ? device.name : 'IDF Switch')
          : device.name;
        const activeText = shortName === 'IDF'
          ? `${floor.shortName} · IDF`
          : device.name.startsWith(`${floor.shortName} `)
            ? device.name
            : `${floor.shortName} · ${shortName}`;
        addLabel(
          {
            id: `device:${device.id}`,
            kind: 'device',
            floorId: floor.id,
            roomId: room.id,
            deviceId: device.id,
            anchor: visual.anchor,
            px: 16.5,
          },
          normalText,
          activeText,
          LABEL_NORMAL,
        );
      }
    }
  }
  const captionEntry = addLabel(
    { id: 'caption:evidence', kind: 'caption', anchor: new Vector3(0, 6, 0), px: 18 },
    CAPTION_TEXT,
    CAPTION_TEXT,
    labelCaption,
  );
  const noteEntry = addLabel(
    { id: 'note:evidence', kind: 'note', anchor: new Vector3(0, 6, 0), px: 17 },
    NOTE_TEXT,
    NOTE_TEXT,
    labelCaption,
  );
  const xrayCaptionPill = makePill(XRAY_CAPTION_TEXT, labelCaption);
  const narrowCaptionPill = makePill(NARROW_CAPTION_TEXT, labelCaption);
  const narrowXrayCaptionPill = makePill(NARROW_XRAY_CAPTION_TEXT, labelCaption);
  const narrowNotePill = makePill(NARROW_NOTE_TEXT, labelCaption);

  interface ActiveEvidence {
    result: BuildingEvidenceResult;
    routeId: string;
    severity: BuildingSeverity;
    hopDeviceIds: readonly string[];
    hopSet: Set<string>;
    points: readonly { x: number; y: number; z: number }[];
    hopPositions: readonly { x: number; y: number; z: number }[];
  }
  interface RouteViewState {
    mode: 'full' | 'floor' | 'none';
    floorId?: string;
    hopLabelIds: Set<string>;
    continuationFloorIds: Set<string>;
    showNote: boolean;
  }
  const EMPTY_ROUTE_VIEW: RouteViewState = {
    mode: 'none',
    hopLabelIds: new Set(),
    continuationFloorIds: new Set(),
    showNote: false,
  };
  let evidence: ActiveEvidence | null = null;
  let visibleRoute: RouteViewState = EMPTY_ROUTE_VIEW;
  const continuationSprites = new Map<
    string,
    { wide: BuildingPill | null; narrow: BuildingPill | null; anchor: Vector3 }
  >();

  function clearContinuation(): void {
    for (const entry of continuationSprites.values()) {
      labels.release(entry.wide);
      labels.release(entry.narrow);
    }
    continuationSprites.clear();
  }

  function buildContinuation(ev: ActiveEvidence): void {
    clearContinuation();
    // Floors in explicit hop order, so continuation wording keeps the real route direction.
    const orderedFloors: BuildingFloor[] = [];
    const seenFloorIds = new Set<string>();
    for (const id of ev.hopDeviceIds) {
      const visual = deviceVisuals.get(id);
      if (!visual || seenFloorIds.has(visual.floor.id)) continue;
      seenFloorIds.add(visual.floor.id);
      orderedFloors.push(visual.floor);
    }
    orderedFloors.forEach((floor, index) => {
      const before = orderedFloors.slice(0, index);
      const after = orderedFloors.slice(index + 1);
      if (before.length === 0 && after.length === 0) return;
      let text = '';
      let compact = '';
      if (after.length > 0 && before.length === 0) {
        const destination = after[after.length - 1];
        const direction = destination.level > floor.level ? 'UP' : destination.level < floor.level ? 'DOWN' : '';
        text = `CONTINUES ${direction ? `${direction} ` : ''}TO ${destination.shortName} VIA RISER`;
        compact = `${direction ? `${direction} ` : ''}TO ${destination.shortName} VIA RISER`;
      } else if (before.length > 0 && after.length === 0) {
        const origin = before[0];
        text = `ARRIVES FROM ${origin.shortName} VIA RISER`;
        compact = `FROM ${origin.shortName} VIA RISER`;
      } else {
        const origin = before[0];
        const destination = after[after.length - 1];
        text = `FROM ${origin.shortName} TO ${destination.shortName} VIA RISER`;
        compact = `${origin.shortName} TO ${destination.shortName} VIA RISER`;
      }
      continuationSprites.set(floor.id, {
        wide: makePill(text, labelAccent),
        narrow: makePill(compact, labelAccent),
        anchor: new Vector3(riserX, floor.elevation + model.bounds.wallHeight + 0.35, model.riser.z + 0.55),
      });
    });
  }

  function refreshEvidenceRoute(): void {
    if (!evidence) {
      routes.clearEvidence();
      visibleRoute = EMPTY_ROUTE_VIEW;
      return;
    }
    const ev = evidence;
    const view = currentView;
    const first = ev.hopPositions[0];
    const last = ev.hopPositions[ev.hopPositions.length - 1];
    if (view.kind === 'building') {
      routes.showEvidence({ routeId: ev.routeId, severity: ev.severity, pieces: [ev.points], source: first, target: last });
      const top = model.floors[model.floors.length - 1];
      const captionY = overviewStyle === 'tower' ? towerTopElevation(model) + 1.6 : (top?.elevation ?? 0) + 3.25;
      captionEntry.anchor.set(0, captionY, buildingFootprintBounds(model).minZ - 0.4);
      visibleRoute = {
        mode: 'full',
        hopLabelIds: new Set(ev.hopDeviceIds),
        continuationFloorIds: new Set(),
        showNote: false,
      };
      return;
    }
    const floor = findFloor(model, view.floorId);
    const floorHopIds = ev.hopDeviceIds.filter((id) => deviceVisuals.get(id)?.floor.id === floor?.id);
    const scopedHopIds = view.kind === 'room'
      ? floorHopIds.filter((id) => deviceVisuals.get(id)?.room.id === view.roomId)
      : floorHopIds;
    if (!floor || scopedHopIds.length === 0) {
      routes.clearEvidence();
      visibleRoute = {
        mode: 'none',
        floorId: floor?.id,
        hopLabelIds: new Set(),
        continuationFloorIds: new Set(),
        showNote: true,
      };
      return;
    }
    const minY = floor.elevation + 0.03;
    const maxY = floor.elevation + model.bounds.floorSpacing - 0.22;
    const pieces = clipPolylineToPieces(ev.points, minY, maxY);
    if (pieces.length === 0) {
      routes.clearEvidence();
      visibleRoute = {
        mode: 'none',
        floorId: floor.id,
        hopLabelIds: new Set(),
        continuationFloorIds: new Set(),
        showNote: true,
      };
      return;
    }
    const sourceVisible = deviceVisuals.get(ev.hopDeviceIds[0])?.floor.id === floor.id;
    const targetVisible = deviceVisuals.get(ev.hopDeviceIds[ev.hopDeviceIds.length - 1])?.floor.id === floor.id;
    routes.showEvidence({
      routeId: ev.routeId,
      severity: ev.severity,
      pieces,
      source: sourceVisible ? first : null,
      target: targetVisible ? last : null,
    });
    const longest = pieces.reduce((best, piece) => (polylineSpan(piece) > polylineSpan(best) ? piece : best), pieces[0]);
    const mid = samplePolyline(longest, 0.5);
    captionEntry.anchor.set(mid.x, mid.y + 0.85, mid.z);
    visibleRoute = {
      mode: 'floor',
      floorId: floor.id,
      hopLabelIds: new Set(scopedHopIds),
      continuationFloorIds: new Set(continuationSprites.has(floor.id) ? [floor.id] : []),
      showNote: false,
    };
  }

  function activeDeviceId(): string | null {
    return highlightedId ?? hoveredId;
  }

  /** True when the building overview ghosts at least one floor above the route's source floor. */
  function showsGhostedUpperFloor(): boolean {
    if (!evidence) return false;
    if (overviewStyle === 'tower') return true;
    const sourceFloor = deviceVisuals.get(evidence.hopDeviceIds[0])?.floor;
    return Boolean(sourceFloor && hasFloorAbove(model, sourceFloor.level));
  }

  /** Floors worth marking/labelling in the whole-tower overview (evidence hops + active device). */
  function towerRelevantFloorIds(): Set<string> {
    const floors = new Set<string>();
    if (currentView.kind !== 'building') return floors;
    if (evidence) {
      for (const id of evidence.hopDeviceIds) {
        const visual = deviceVisuals.get(id);
        if (visual) floors.add(visual.floor.id);
      }
    }
    for (const id of [figureMode ? highlightedId : activeDeviceId(), highlightedId, focusedDeviceId]) {
      if (!id) continue;
      const visual = deviceVisuals.get(id);
      if (visual) floors.add(visual.floor.id);
    }
    return floors;
  }

  /** Compact tower-overview floor tags: route endpoints (not every hop) and the active floor. */
  function towerOverviewLabelFloorIds(): Set<string> {
    const floors = new Set<string>();
    if (currentView.kind !== 'building') return floors;
    if (evidence) {
      for (const id of [evidence.hopDeviceIds[0], evidence.hopDeviceIds[evidence.hopDeviceIds.length - 1]]) {
        const visual = id ? deviceVisuals.get(id) : undefined;
        if (visual) floors.add(visual.floor.id);
      }
    }
    for (const id of [figureMode ? highlightedId : activeDeviceId(), highlightedId, focusedDeviceId]) {
      if (!id) continue;
      const visual = deviceVisuals.get(id);
      if (visual) floors.add(visual.floor.id);
    }
    return floors;
  }

  function updateTowerMarkers(): void {
    if (!tower) return;
    const relevant = towerRelevantFloorIds();
    const accent = new Set<string>();
    if (evidence) {
      for (const id of [evidence.hopDeviceIds[0], evidence.hopDeviceIds[evidence.hopDeviceIds.length - 1]]) {
        const visual = id ? deviceVisuals.get(id) : undefined;
        if (visual) accent.add(visual.floor.id);
      }
    }
    for (const id of [figureMode ? highlightedId : activeDeviceId(), highlightedId, focusedDeviceId]) {
      if (!id) continue;
      const visual = deviceVisuals.get(id);
      if (visual) accent.add(visual.floor.id);
    }
    for (const [floorId, marker] of tower.markers) {
      const visible = overviewStyle === 'tower' && currentView.kind === 'building' && relevant.has(floorId);
      marker.visible = visible;
      if (visible) marker.material = accent.has(floorId) ? tower.markerMat : tower.markerMutedMat;
    }
  }

  function evidenceHopFloors(): Map<string, BuildingFloor> {
    const floors = new Map<string, BuildingFloor>();
    if (!evidence) return floors;
    for (const id of evidence.hopDeviceIds) {
      const visual = deviceVisuals.get(id);
      if (visual) floors.set(visual.floor.id, visual.floor);
    }
    return floors;
  }

  /** Tower exterior colours: warm stone normally, dark graphite ghost silhouette for X-ray routes. */
  function applyTowerOverviewMaterials(): void {
    if (!tower) return;
    const ghost = Boolean(evidence);
    if (ghost) {
      const colors = figureMode ? TOWER_GHOST_LIGHT : TOWER_GHOST_DARK;
      tower.bodyMat.color.setHex(colors.body);
      tower.trimMat.color.setHex(colors.trim);
      tower.glassMat.color.setHex(colors.glass);
      setOpacity(tower.bodyMat, figureMode ? 0.34 : 0.52);
      setOpacity(tower.trimMat, figureMode ? 0.42 : 0.58);
      setOpacity(tower.glassMat, figureMode ? 0.24 : 0.4);
      return;
    }
    const colors = figureMode ? TOWER_LIGHT : TOWER_DARK;
    tower.bodyMat.color.setHex(colors.body);
    tower.trimMat.color.setHex(colors.trim);
    tower.glassMat.color.setHex(colors.glass);
    setOpacity(tower.bodyMat, 1);
    setOpacity(tower.trimMat, 1);
    setOpacity(tower.glassMat, 1);
  }

  function applyViewState(): void {
    const view = currentView;
    const towerOverview = overviewStyle === 'tower' && view.kind === 'building';
    if (tower) tower.group.visible = towerOverview;
    if (towerStage) towerStage.group.visible = towerOverview;
    if (towerOverview && tower) {
      // Tower overview draws one merged facade massing; detailed floor groups are dropped so
      // offices/devices cost no draw calls or retained GPU memory until a floor/room is focused.
      applyTowerOverviewMaterials();
      for (const floorId of [...floorVisuals.keys()]) disposeFloorDetail(floorId);
      riserMat.opacity = 0.55;
      riserMat.transparent = true;
      if (staticLinksRoomId !== null) {
        routes.setStaticLinks([]);
        staticLinksRoomId = null;
      }
      routes.setStaticVisible(new Set());
      updateFocusFrame();
      return;
    }
    if (view.kind === 'building') {
      for (const floor of model.floors) ensureFloorDetail(floor.id, null);
    } else {
      ensureFloorDetail(view.floorId, view.floorId);
    }
    const hopFloorIds = new Set(evidenceHopFloors().keys());
    const sourceFloorLevel = evidence
      ? deviceVisuals.get(evidence.hopDeviceIds[0])?.floor.level ?? null
      : null;
    for (const fv of floorVisuals.values()) {
      const floorId = fv.floor.id;
      if (view.kind === 'building') {
        fv.group.visible = true;
        const focusHopFloors = hopFloorIds.size > 0;
        if (focusHopFloors && sourceFloorLevel !== null && fv.floor.level > sourceFloorLevel) {
          // Ghost floors above the source so an illustrative cross-floor path is never hidden
          // beneath an opaque plate; their route/labels stay crisp and floor-tagged (x-ray view).
          setOpacity(fv.slabMat, 0.2);
          fv.slabEdgeMat.opacity = 0.35;
          setOpacity(fv.wallMat, 0.12);
          setOpacity(fv.wallTrimMat, 0.12);
          for (const rv of fv.rooms.values()) {
            setOpacity(rv.floorMat, 0.13);
            setOpacity(rv.devicesMat, 0.2);
          }
          continue;
        }
        const emphasized = !focusHopFloors || hopFloorIds.has(floorId) || fv.floor.level === sourceFloorLevel;
        setOpacity(fv.slabMat, emphasized ? 1 : 0.45);
        fv.slabEdgeMat.opacity = emphasized ? 0.8 : 0.3;
        setOpacity(fv.wallMat, emphasized ? 0.95 : 0.38);
        setOpacity(fv.wallTrimMat, emphasized ? 0.95 : 0.38);
        for (const rv of fv.rooms.values()) {
          setOpacity(rv.floorMat, emphasized ? 1 : 0.45);
          setOpacity(rv.devicesMat, emphasized ? 1 : 0.38);
        }
        continue;
      }
      const activeFloor = floorId === view.floorId;
      fv.group.visible = activeFloor;
      if (!activeFloor) continue;
      setOpacity(fv.slabMat, 1);
      fv.slabEdgeMat.opacity = 0.85;
      fv.slabEdgeMat.transparent = false;
      const wallOpacity = view.kind === 'floor' ? 0.95 : 0.62;
      setOpacity(fv.wallMat, wallOpacity);
      setOpacity(fv.wallTrimMat, wallOpacity);
      for (const rv of fv.rooms.values()) {
        const isTarget = view.kind === 'floor' || rv.room.id === view.roomId;
        setOpacity(rv.floorMat, isTarget ? 1 : 0.17);
        setOpacity(rv.devicesMat, isTarget ? 1 : 0.13);
      }
    }
    riserMat.opacity = view.kind === 'building' ? 0.7 : 0.55;
    riserMat.transparent = true;
    if (view.kind === 'room') {
      const ids = roomLinks.get(view.roomId) ?? new Set<string>();
      if (staticLinksRoomId !== view.roomId) {
        routes.setStaticLinks(
          model.links
            .filter((link) => ids.has(link.id))
            .map((link) => ({ id: link.id, points: link.path })),
        );
        staticLinksRoomId = view.roomId;
      }
      routes.setStaticVisible(ids);
    } else {
      if (staticLinksRoomId !== null) {
        routes.setStaticLinks([]);
        staticLinksRoomId = null;
      }
      routes.setStaticVisible(new Set());
    }
    updateFocusFrame();
  }

  function updateFocusFrame(): void {
    updateTowerMarkers();
    const active = figureMode ? highlightedId : activeDeviceId();
    const visual = active ? deviceVisuals.get(active) : undefined;
    if (!visual) {
      focusFrame.visible = false;
      return;
    }
    if (currentView.kind === 'floor' && visual.floor.id !== currentView.floorId) {
      focusFrame.visible = false;
      return;
    }
    if (currentView.kind === 'room' && visual.room.id !== currentView.roomId) {
      focusFrame.visible = false;
      return;
    }
    focusFrame.visible = true;
    focusFrame.position.copy(visual.center);
    focusFrame.scale.set(visual.size.x + 0.2, visual.size.y + 0.2, visual.size.z + 0.2);
  }

  function currentBox(): BuildingBox {
    if (focusedDeviceId) {
      const visual = deviceVisuals.get(focusedDeviceId);
      if (visual) {
        const padX = Math.max(1.0, visual.size.x * 0.5 + 0.85);
        const padY = Math.max(0.8, visual.size.y * 0.5 + 0.75);
        const padZ = Math.max(1.0, visual.size.z * 0.5 + 0.85);
        return {
          minX: visual.center.x - padX,
          maxX: visual.center.x + padX,
          minY: visual.center.y - padY,
          maxY: visual.center.y + padY,
          minZ: visual.center.z - padZ,
          maxZ: visual.center.z + padZ,
        };
      }
    }
    if (currentView.kind === 'floor') {
      const floor = findFloor(model, currentView.floorId);
      if (floor) return boxFromFloor(floor, model);
    }
    if (currentView.kind === 'room') {
      const floor = findFloor(model, currentView.floorId);
      const room = findRoom(model, currentView.floorId, currentView.roomId);
      if (floor && room) return boxFromRoom(floor, room, model);
    }
    return boxFromBuilding(model);
  }

  function fitBox(box: BuildingBox): BuildingCameraPose {
    const aspect = camera.aspect || 1;
    return fitPose(box, aspect, BUILDING_FOV, floorCameraDirection(aspect), focusMargins(aspect), cameraLimits);
  }

  function poseForCurrentBox(): BuildingCameraPose {
    const aspect = camera.aspect || 1;
    if (!focusedDeviceId && currentView.kind === 'building') {
      if (overviewStyle === 'tower') {
        return fitPoseToPoints(
          towerOverviewFitPoints(model),
          aspect,
          BUILDING_FOV,
          towerCameraDirection(aspect),
          buildingMargins(aspect),
          cameraLimits,
        );
      }
      const direction = evidence ? evidenceCameraDirection(aspect) : undefined;
      return fitPoseToPoints(
        buildingOverviewFitPoints(model),
        aspect,
        BUILDING_FOV,
        direction,
        buildingMargins(aspect),
        cameraLimits,
      );
    }
    return fitBox(currentBox());
  }

  function applyPose(pose: BuildingCameraPose): void {
    camera.position.set(...pose.position);
    controls.target.set(...pose.target);
    controls.update();
  }

  function moveToPose(pose: BuildingCameraPose, duration = 0.6): void {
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

  function onMotionChange(): void {
    reducedMotion = Boolean(motionQuery?.matches);
    controls.enableDamping = !reducedMotion;
    routes.setReducedMotion(reducedMotion);
    if (reducedMotion && focusAnim) {
      const toPos = focusAnim.toPos;
      const toTarget = focusAnim.toTarget;
      focusAnim = null;
      camera.position.copy(toPos);
      controls.target.copy(toTarget);
      controls.update();
    }
  }
  motionQuery?.addEventListener?.('change', onMotionChange);
  const onControlsStart = (): void => {
    userAdjusted = true;
    focusAnim = null;
  };
  controls.addEventListener('start', onControlsStart);

  function validateView(view: unknown): view is BuildingView {
    if (!view || typeof view !== 'object') return false;
    const candidate = view as { kind?: unknown; floorId?: unknown; roomId?: unknown };
    if (candidate.kind === 'building') return true;
    if (candidate.kind === 'floor') return typeof candidate.floorId === 'string' && findFloor(model, candidate.floorId) !== null;
    if (candidate.kind === 'room') {
      if (typeof candidate.floorId !== 'string' || typeof candidate.roomId !== 'string') return false;
      return findRoom(model, candidate.floorId, candidate.roomId) !== null;
    }
    return false;
  }

  function deviceInScope(deviceId: string, view: BuildingView): boolean {
    const visual = deviceVisuals.get(deviceId);
    if (!visual || view.kind === 'building') return false;
    if (view.kind === 'floor') return visual.floor.id === view.floorId;
    return visual.room.id === view.roomId;
  }

  function applyView(view: BuildingView): void {
    const changed = !sameView(currentView, view);
    currentView = cloneView(view);
    focusedDeviceId = null;
    if (highlightedId && !deviceInScope(highlightedId, currentView)) highlightedId = null;
    hoveredId = null;
    userAdjusted = false;
    focusAnim = null;
    refreshEvidenceRoute();
    applyViewState();
    moveToPose(poseForCurrentBox());
    canvas.style.cursor = '';
    if (changed) options.onViewChange?.(cloneView(currentView));
  }

  const raycaster = new Raycaster();
  const ndc = new Vector2();

  function setNdc(clientX: number, clientY: number): boolean {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    return ndc.x >= -1.05 && ndc.x <= 1.05 && ndc.y >= -1.05 && ndc.y <= 1.05;
  }

  function pickProxyFromRay(proxies: Mesh[]): Mesh | null {
    if (proxies.length === 0) return null;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(proxies, false);
    return (hits[0]?.object as Mesh | undefined) ?? null;
  }

  function nearestDeviceByScreen(clientX: number, clientY: number, proxies: Mesh[], reachPx: number): Mesh | null {
    const rect = canvas.getBoundingClientRect();
    let best: Mesh | null = null;
    let bestDist = reachPx;
    const projected = new Vector3();
    for (const proxy of proxies) {
      const id = proxy.userData.deviceId;
      if (typeof id !== 'string') continue;
      const visual = deviceVisuals.get(id);
      if (!visual) continue;
      projected.copy(visual.center).project(camera);
      if (projected.z > 1) continue;
      const dx = ((projected.x + 1) / 2) * rect.width + rect.left - clientX;
      const dy = ((1 - projected.y) / 2) * rect.height + rect.top - clientY;
      const distance = Math.hypot(dx, dy);
      if (distance < bestDist) {
        best = proxy;
        bestDist = distance;
      }
    }
    return best;
  }

  function deviceProxiesForView(): Mesh[] {
    if (currentView.kind === 'building') return [];
    if (currentView.kind === 'floor') return devicePickByFloor.get(currentView.floorId) ?? [];
    return devicePickByRoom.get(currentView.roomId) ?? [];
  }

  function pickDeviceAt(clientX: number, clientY: number): BuildingPick | null {
    if (!setNdc(clientX, clientY)) return null;
    const proxies = deviceProxiesForView();
    if (proxies.length === 0) return null;
    let proxy = pickProxyFromRay(proxies);
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (!proxy && coarse) proxy = nearestDeviceByScreen(clientX, clientY, proxies, 30);
    if (!proxy) return null;
    const deviceId = proxy.userData.deviceId;
    const floorId = proxy.userData.floorId;
    const roomId = proxy.userData.roomId;
    if (typeof deviceId !== 'string' || typeof floorId !== 'string' || typeof roomId !== 'string') return null;
    return { kind: 'device', floorId, roomId, deviceId };
  }

  function pickTargetInternal(clientX: number, clientY: number): BuildingPick | null {
    if (disposed || graphicsSuspended) return null;
    if (!setNdc(clientX, clientY)) return null;
    const device = pickDeviceAt(clientX, clientY);
    if (device) return device;
    const view = currentView;
    if (view.kind === 'building' && overviewStyle === 'tower' && tower) {
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(tower.picks, false)[0];
      const floorId = hit?.object.userData.floorId;
      return typeof floorId === 'string' ? { kind: 'floor', floorId } : null;
    }
    let plates: Mesh[] = [];
    if (view.kind === 'building') {
      plates = roomPlates;
    } else if (view.kind === 'floor') {
      plates = roomPlates.filter((plate) => plate.userData.floorId === view.floorId);
    } else {
      plates = roomPlates.filter((plate) => plate.userData.roomId === view.roomId);
    }
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(plates, false)[0];
    if (!hit) return null;
    const floorId = hit.object.userData.floorId;
    const roomId = hit.object.userData.roomId;
    if (typeof floorId !== 'string') return null;
    if (view.kind === 'building') return { kind: 'floor', floorId };
    if (typeof roomId !== 'string') return null;
    return { kind: 'room', floorId, roomId };
  }

  function updateHover(clientX: number, clientY: number): void {
    if (figureMode || graphicsSuspended) return;
    let nextId: string | null = null;
    if (setNdc(clientX, clientY)) {
      const proxy = pickProxyFromRay(deviceProxiesForView());
      const id = proxy?.userData.deviceId;
      if (typeof id === 'string') nextId = id;
    }
    if (nextId !== hoveredId) {
      hoveredId = nextId;
      updateFocusFrame();
    }
    const cursor = nextId ? 'pointer' : '';
    if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
  }

  function onPointerMove(event: PointerEvent): void {
    if (graphicsSuspended || event.pointerType === 'touch') return;
    updateHover(event.clientX, event.clientY);
  }
  function onPointerLeave(): void {
    if (graphicsSuspended) return;
    if (hoveredId !== null) {
      hoveredId = null;
      updateFocusFrame();
    }
    if (canvas.style.cursor) canvas.style.cursor = '';
  }
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);

  // Labels.
  let visibleLabelCount = 0;
  const labelProjection = new Vector3();

  function anchorForView(entry: LabelEntry): Vector3 | null {
    if (entry.kind === 'caption') return captionEntry.anchor;
    if (entry.kind === 'note') {
      if (currentView.kind === 'floor') {
        const floor = findFloor(model, currentView.floorId);
        if (!floor) return null;
        return new Vector3(floor.bounds.x, floor.elevation + model.bounds.wallHeight + 1.7, floor.bounds.z);
      }
      if (currentView.kind === 'room') {
        const meta = roomMeta.get(currentView.roomId);
        if (meta) return meta.frontLabelAnchor.clone().add(new Vector3(0, 1.45, 0));
      }
      return null;
    }
    return entry.anchor;
  }

  function updateLabels(): void {
    for (const entry of labelEntries) {
      if (entry.normal) entry.normal.sprite.visible = false;
      if (entry.active) entry.active.sprite.visible = false;
    }
    for (const cont of continuationSprites.values()) {
      if (cont.wide) cont.wide.sprite.visible = false;
      if (cont.narrow) cont.narrow.sprite.visible = false;
    }
    if (xrayCaptionPill) xrayCaptionPill.sprite.visible = false;
    if (narrowCaptionPill) narrowCaptionPill.sprite.visible = false;
    if (narrowXrayCaptionPill) narrowXrayCaptionPill.sprite.visible = false;
    if (narrowNotePill) narrowNotePill.sprite.visible = false;
    if (towerStage) for (const stageLabel of towerStage.labels) stageLabel.sprite.visible = false;

    const narrow = viewWidth < NARROW_LABEL_WIDTH;
    const active = figureMode ? highlightedId : activeDeviceId();
    const view = currentView;
    const hopSet = evidence?.hopSet ?? new Set<string>();
    const sourceHopId = evidence?.hopDeviceIds[0] ?? null;
    const targetHopId = evidence?.hopDeviceIds[evidence.hopDeviceIds.length - 1] ?? null;
    const items: Array<{ key: string; pill: BuildingPill; anchor: Vector3; px: number; priority: number }> = [];
    const roomFront = view.kind === 'room' ? roomMeta.get(view.roomId)?.frontLabelAnchor : undefined;
    const towerLabelFloors = overviewStyle === 'tower' && view.kind === 'building' ? towerOverviewLabelFloorIds() : null;
    const evidenceEndpointFloorIds = new Set<string>();
    if (evidence) {
      for (const id of [evidence.hopDeviceIds[0], evidence.hopDeviceIds[evidence.hopDeviceIds.length - 1]]) {
        const visual = id ? deviceVisuals.get(id) : undefined;
        if (visual) evidenceEndpointFloorIds.add(visual.floor.id);
      }
    }

    for (const entry of labelEntries) {
      if (entry.kind === 'caption' || entry.kind === 'note') continue;
      let visible = false;
      let useActive = false;
      let priority = 3;
      let px = entry.px;
      let anchor = entry.anchor;

      if (entry.kind === 'floor') {
        if (view.kind === 'floor' && entry.floorId === view.floorId) {
          visible = true;
          useActive = true;
          priority = 1.5;
          px = 19;
        }
      } else if (entry.kind === 'floorTag') {
        if (view.kind === 'building' && entry.floorId && (!towerLabelFloors || towerLabelFloors.has(entry.floorId))) {
          visible = true;
          useActive = Boolean(evidence && evidenceEndpointFloorIds.has(entry.floorId));
          priority = useActive ? 1.02 : 2;
          px = narrow ? 17 : 19;
        }
      } else if (entry.kind === 'room') {
        if (view.kind === 'floor' && entry.floorId === view.floorId) {
          visible = true;
          useActive = false;
          priority = 2.6;
          px = 16.5;
        } else if (view.kind === 'room' && entry.floorId === view.floorId && entry.roomId === view.roomId) {
          visible = true;
          useActive = true;
          priority = 1.25;
          px = 18;
          if (roomFront) anchor = roomFront;
        }
      } else if (entry.kind === 'device' && entry.deviceId) {
        const isActive = entry.deviceId === active;
        const isHop = hopSet.has(entry.deviceId);
        const visual = deviceVisuals.get(entry.deviceId);
        const distance = visual ? camera.position.distanceTo(visual.center) : 0;
        if (view.kind === 'building') {
          const endpoint = entry.deviceId === sourceHopId || entry.deviceId === targetHopId;
          // Keep the overview readable: endpoints and floor markers win; intermediate hop pills
          // are left to the floor/room views (especially on the tall tower overview).
          const towerOverview = overviewStyle === 'tower';
          if (isActive || (isHop && (endpoint || (!narrow && !towerOverview)))) {
            visible = true;
            useActive = true;
            priority = isActive ? 0 : endpoint ? 0.9 : 1.12;
            px = isActive ? (narrow ? 16.5 : 18) : narrow ? 16 : 17;
          }
        } else if (view.kind === 'floor') {
          if (entry.floorId === view.floorId && (isActive || (isHop && visibleRoute.hopLabelIds.has(entry.deviceId)))) {
            visible = true;
            useActive = true;
            priority = isActive ? 0 : 1.0;
            px = isActive ? (narrow ? 17 : 18) : narrow ? 16 : 17;
          }
        } else if (view.kind === 'room') {
          const inRoom = entry.roomId === view.roomId;
          const hopHere = visibleRoute.hopLabelIds.has(entry.deviceId);
          if (inRoom) {
            visible = true;
            useActive = isActive || hopHere;
            priority = isActive ? 0 : hopHere ? 0.95 : 2.2 + distance * 0.015;
            px = useActive ? (narrow ? 17 : 18) : narrow ? 15.5 : 16.5;
          }
        }
      }
      if (!visible) continue;
      const pill = entryPill(entry, useActive);
      if (!pill) continue;
      items.push({ key: entry.id, pill, anchor, px, priority });
    }

    // Caption when a visible segment of the illustrative route is on screen.
    if (evidence && visibleRoute.mode !== 'none') {
      /* Say x-ray only when the overview actually ghosts a floor above the route source;
         a top-floor-only route has no upper plate over it and keeps the normal caption. */
      const useXray = view.kind === 'building' && showsGhostedUpperFloor() && Boolean(xrayCaptionPill);
      const baseCaption = entryPill(captionEntry, true);
      const pill = useXray
        ? narrow ? narrowXrayCaptionPill ?? xrayCaptionPill : xrayCaptionPill
        : narrow ? narrowCaptionPill ?? baseCaption : baseCaption;
      const anchor = view.kind === 'room' && roomFront
        ? roomFront.clone().add(new Vector3(0, 1.95, 0))
        : anchorForView(captionEntry);
      if (pill && anchor) items.push({ key: 'caption', pill, anchor, px: narrow ? 16 : 17.5, priority: 0.65 });
    }
    // Out-of-view note.
    if (evidence && visibleRoute.showNote) {
      const baseNote = entryPill(noteEntry, true);
      const pill = narrow ? narrowNotePill ?? baseNote : baseNote;
      const anchor = anchorForView(noteEntry);
      if (pill && anchor) items.push({ key: 'note', pill, anchor, px: narrow ? 15.5 : 17, priority: 0.6 });
    }
    // Riser continuation pills in floor/room views.
    for (const [floorId, cont] of continuationSprites) {
      if (!visibleRoute.continuationFloorIds.has(floorId)) continue;
      const pill = narrow ? cont.narrow ?? cont.wide : cont.wide;
      if (!pill) continue;
      if (view.kind === 'floor') {
        items.push({ key: `cont:${floorId}`, pill, anchor: cont.anchor, px: narrow ? 15 : 16.5, priority: 0.9 });
      } else if (view.kind === 'room' && roomFront) {
        const anchor = roomFront.clone().add(new Vector3(0, 0.95, 0));
        items.push({ key: `cont:${floorId}`, pill, anchor, px: narrow ? 15 : 16.5, priority: 0.9 });
      }
    }

    const candidates: LabelCandidate[] = [];
    const itemsForProjection: Array<{ sprite: Sprite; pixelWorld: number; drawY: number }> = [];
    const camRight = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const camUp = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const edge = 4;
    for (const item of items) {
      labelProjection.copy(item.anchor).applyMatrix4(camera.matrixWorldInverse);
      const depth = -labelProjection.z;
      if (depth <= 0.15) continue;
      const worldHeight = labelSpriteHeight(depth, camera.fov, viewHeight, item.px);
      item.pill.sprite.position.copy(item.anchor);
      item.pill.sprite.scale.set(worldHeight * item.pill.aspect, worldHeight, 1);
      labelProjection.copy(item.anchor).project(camera);
      if (labelProjection.z <= -1 || labelProjection.z >= 1) continue;
      const x = ((labelProjection.x + 1) / 2) * viewWidth;
      const y = ((1 - labelProjection.y) / 2) * viewHeight;
      const width = item.px * item.pill.aspect;
      const height = item.px;
      // Fully off-screen labels are never drawn.
      if (x + width / 2 <= edge || x - width / 2 >= viewWidth - edge || y + height / 2 <= edge || y - height / 2 >= viewHeight - edge) {
        continue;
      }
      // Partially clipped labels: selected/active/evidence labels are nudged just inside the
      // viewport at their own depth; ordinary labels are hidden instead of being cut off.
      const pixelWorld = (2 * depth * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, viewHeight);
      const overflow = x - width / 2 < edge || x + width / 2 > viewWidth - edge || y - height / 2 < edge || y + height / 2 > viewHeight - edge;
      const critical = item.priority <= 1.25;
      let drawX = x;
      let drawY = y;
      if (overflow) {
        if (!critical || width > viewWidth - edge * 2 || height > viewHeight - edge * 2) continue;
        drawX = Math.min(viewWidth - edge - width / 2, Math.max(edge + width / 2, x));
        drawY = Math.min(viewHeight - edge - height / 2, Math.max(edge + height / 2, y));
      }
      // Keep the top-right 3D/Floor plan switch clear of captions and labels.
      const clear = avoidTopRightControl(drawX, drawY, width, height, { width: viewWidth, height: viewHeight }, { critical });
      if (!clear) continue;
      drawX = clear.x;
      drawY = clear.y;
      if (drawX !== x || drawY !== y) {
        item.pill.sprite.position
          .addScaledVector(camRight, (drawX - x) * pixelWorld)
          .addScaledVector(camUp, -(drawY - y) * pixelWorld);
      }
      candidates.push({ id: item.key, x: drawX, y: drawY, width, height, priority: item.priority });
      itemsForProjection.push({ sprite: item.pill.sprite, pixelWorld, drawY });
    }
    // Elevation-ruler labels: pixel-constant sprites at true storey heights; they join the same
    // collision pass as ordinary labels so floor tags and evidence endpoints always win.
    if (towerStage && towerStyle && view.kind === 'building') {
      const stagePx = viewWidth < NARROW_LABEL_WIDTH ? 13 : 14;
      for (const stageLabel of towerStage.labels) {
        labelProjection.copy(stageLabel.anchor).applyMatrix4(camera.matrixWorldInverse);
        const depth = -labelProjection.z;
        if (depth <= 0.15) continue;
        const worldHeight = labelSpriteHeight(depth, camera.fov, viewHeight, stagePx);
        stageLabel.sprite.position.copy(stageLabel.anchor);
        stageLabel.sprite.scale.set(worldHeight * stageLabel.aspect, worldHeight, 1);
        labelProjection.copy(stageLabel.anchor).project(camera);
        if (labelProjection.z <= -1 || labelProjection.z >= 1) continue;
        const width = stagePx * stageLabel.aspect;
        const height = stagePx;
        // Sprite center.x = 1 right-aligns the text to the ruler; convert to its box centre.
        const centerX = ((labelProjection.x + 1) / 2) * viewWidth - width / 2;
        const y = ((1 - labelProjection.y) / 2) * viewHeight;
        if (centerX + width / 2 <= edge || centerX - width / 2 >= viewWidth - edge || y + height / 2 <= edge || y - height / 2 >= viewHeight - edge) {
          continue;
        }
        const pixelWorld = (2 * depth * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, viewHeight);
        const clear = avoidTopRightControl(centerX, y, width, height, { width: viewWidth, height: viewHeight }, { critical: false });
        if (!clear) continue;
        candidates.push({ id: `stage:${stageLabel.sprite.name}`, x: centerX, y, width, height, priority: 3.2 });
        itemsForProjection.push({ sprite: stageLabel.sprite, pixelWorld, drawY: y });
      }
    }
    // One short nudge lets three stacked labels (caption, riser continuation, room name) stay
    // readable on phones while device labels remain anchored to their own equipment.
    const placed = layoutLabels(candidates, { width: viewWidth, height: viewHeight }, { gap: 4, maxNudges: narrow ? 2 : 1 });
    let visibleCount = 0;
    for (let i = 0; i < placed.length; i += 1) {
      const result = placed[i];
      const { sprite, pixelWorld, drawY } = itemsForProjection[i];
      sprite.visible = result.visible;
      if (result.visible) {
        if (!sprite.name.startsWith('tower-stage-label-')) visibleCount += 1;
        const shift = result.y - drawY;
        if (Math.abs(shift) > 1e-6) sprite.position.addScaledVector(camUp, -shift * pixelWorld);
      }
    }
    visibleLabelCount = visibleCount;
  }

  function showEvidence(event: BuildingEvidenceEvent | null): BuildingEvidenceResult {
    const resolved = resolveEvidence(event, model, demoEvents);
    if (
      resolved.result.status === 'shown' &&
      resolved.routeId &&
      resolved.severity &&
      resolved.points &&
      resolved.hopPositions &&
      resolved.hopDeviceIds
    ) {
      evidence = {
        result: resolved.result,
        routeId: resolved.routeId,
        severity: resolved.severity,
        hopDeviceIds: resolved.hopDeviceIds,
        hopSet: new Set(resolved.hopDeviceIds),
        points: resolved.points,
        hopPositions: resolved.hopPositions,
      };
      buildContinuation(evidence);
    } else {
      evidence = null;
      clearContinuation();
    }
    refreshEvidenceRoute();
    applyViewState();
    // In the whole-building view, evidence selection reframes to the overview (lower, more
    // frontal angle for cross-floor routes). Floor/room views keep the user's camera.
    if (currentView.kind === 'building') {
      userAdjusted = false;
      moveToPose(poseForCurrentBox());
    }
    return resolved.result;
  }

  // Keyboard.
  const BUILDING_ARIA_LABEL = '3D building view. Drag or use the arrow keys to orbit, plus and minus to zoom, Home to reset the view.';
  const previousTabIndex = canvas.getAttribute('tabindex');
  if (previousTabIndex === null) canvas.tabIndex = 0;
  const previousAriaLabel = canvas.getAttribute('aria-label');
  if (previousAriaLabel !== BUILDING_ARIA_LABEL) canvas.setAttribute('aria-label', BUILDING_ARIA_LABEL);
  function resetView(): void {
    userAdjusted = false;
    focusedDeviceId = null;
    moveToPose(poseForCurrentBox());
  }
  function onCanvasKeyDown(event: KeyboardEvent): void {
    if (graphicsSuspended || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Home' || event.key === '0') {
      event.preventDefault();
      resetView();
      return;
    }
    const next = stepBuildingCameraKey(event.key, {
      position: camera.position.toArray() as [number, number, number],
      target: controls.target.toArray() as [number, number, number],
    }, cameraLimits);
    if (!next) return;
    event.preventDefault();
    focusAnim = null;
    userAdjusted = true;
    applyPose(next);
  }
  canvas.addEventListener('keydown', onCanvasKeyDown);

  // Resize.
  function viewportSize(): { width: number; height: number } {
    const rect = canvas.getBoundingClientRect();
    return {
      width: Math.max(1, Math.round(rect.width || window.innerWidth)),
      height: Math.max(1, Math.round(rect.height || window.innerHeight)),
    };
  }
  function resize(): void {
    if (disposed || graphicsSuspended) return;
    const { width, height } = viewportSize();
    if (width < 1 || height < 1) return;
    const buffer = buildingBufferSize(width, height, window.devicePixelRatio || 1);
    const aspect = width / height;
    const aspectChanged = Math.abs(aspect - camera.aspect) > 1e-4;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    viewWidth = width;
    viewHeight = height;
    // Renderer pixel ratio is 1, so this size is the actual drawing buffer; composer targets
    // and LineMaterial resolution all use the same device-pixel dimensions.
    renderContext.setSize(buffer.width, buffer.height);
    bufferSize = { width: canvas.width, height: canvas.height };
    routes.resize(bufferSize.width, bufferSize.height);
    if (aspectChanged && !focusAnim && !userAdjusted) applyPose(poseForCurrentBox());
  }
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => resize());
  window.addEventListener('resize', resize);
  resize();
  applyPose(poseForCurrentBox());
  applyViewState();

  // Figure mode / capture.
  function setFigureMode(on: boolean): void {
    if (on === figureMode) return;
    figureMode = on;
    (scene.background as Color).setHex(on ? BG_LIGHT : bgDark);
    renderer.setClearColor(on ? BG_LIGHT : bgDark, 1);
    for (const entry of themed) entry.material.color.setHex(on ? entry.light : entry.dark);
    if (tower && currentView.kind === 'building') applyTowerOverviewMaterials();
    focusFrameMat.color.setHex(on ? accentLight : accentDark);
    routes.setTheme(on);
    renderer.toneMapping = on ? NoToneMapping : ACESFilmicToneMapping;
    if (on) {
      hoveredId = null;
      canvas.style.cursor = '';
    }
    updateFocusFrame();
  }

  function captureFrame(width: number, height: number): HTMLCanvasElement {
    const w = Math.round(width);
    const h = Math.round(height);
    const limit = renderer.capabilities.maxTextureSize;
    if (w < 1 || h < 1 || w > limit || h > limit) {
      throw new Error(`Cannot render ${w}×${h}: this GPU allows at most ${limit}px per side.`);
    }
    const prevRatio = renderer.getPixelRatio();
    const prevAspect = camera.aspect;
    const prevW = viewWidth;
    const prevH = viewHeight;
    try {
      renderer.setPixelRatio(1);
      renderContext.composer.setPixelRatio(1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderContext.setSize(w, h);
      routes.resize(canvas.width, canvas.height);
      viewWidth = w;
      viewHeight = h;
      updateLabels();
      renderer.info.reset();
      renderContext.render();
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('2D canvas is not available.');
      ctx.drawImage(canvas, 0, 0);
      return out;
    } finally {
      renderer.setPixelRatio(prevRatio);
      renderContext.composer.setPixelRatio(composerRatio);
      camera.aspect = prevAspect;
      camera.updateProjectionMatrix();
      renderContext.setSize(bufferSize.width, bufferSize.height);
      routes.resize(canvas.width, canvas.height);
      viewWidth = prevW;
      viewHeight = prevH;
      updateLabels();
      renderContext.render();
    }
  }

  // Frame loop.
  const clock = { last: 0 };
  const frameTimes: number[] = [];
  function clampOrbitTarget(): void {
    const t = controls.target;
    const x = Math.max(orbitBounds.minX, Math.min(orbitBounds.maxX, t.x));
    const y = Math.max(orbitBounds.minY, Math.min(orbitBounds.maxY, t.y));
    const z = Math.max(orbitBounds.minZ, Math.min(orbitBounds.maxZ, t.z));
    if (x === t.x && y === t.y && z === t.z) return;
    camera.position.x += x - t.x;
    camera.position.y += y - t.y;
    camera.position.z += z - t.z;
    t.set(x, y, z);
  }

  function frame(now: number): void {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const nowSec = now / 1000;
    // Wall-clock delta drives camera transitions and FPS stats; only hidden-tab spikes are
    // bounded. Packet motion keeps a smaller visual cap so a resumed tab does not jump.
    const rawDelta = clock.last === 0 ? 0.016 : Math.max(0, nowSec - clock.last);
    clock.last = nowSec;
    const visualDelta = Math.min(0.1, rawDelta);
    elapsed += visualDelta;

    if (focusAnim) {
      controls.enableDamping = false;
      focusAnim.t = advanceTransitionProgress(focusAnim.t, rawDelta, focusAnim.duration);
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
    routes.update(elapsed, visualDelta);
    updateLabels();
    renderer.info.reset();
    renderContext.render();

    frameTimes.push(Math.min(1000, rawDelta * 1000));
    if (frameTimes.length > 60) frameTimes.shift();
  }

  function loop(now: number): void {
    if (!running) return;
    frame(now);
  }

  const sceneApi: BuildingScene = {
    assetIds: model.floors.flatMap((floor) => floor.rooms.flatMap((room) => room.devices.map((device) => device.id))),
    start(): void {
      if (running || disposed) return;
      graphicsSuspended = false;
      controls.enabled = true;
      clock.last = 0;
      resize();
      running = true;
      raf = requestAnimationFrame(loop);
      observer?.observe(canvas);
    },
    stop(): void {
      graphicsSuspended = true;
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
      observer?.disconnect();
      controls.enabled = false;
      if (hoveredId !== null) {
        hoveredId = null;
        updateFocusFrame();
      }
      if (canvas.style.cursor) canvas.style.cursor = '';
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      sceneApi.stop();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('keydown', onCanvasKeyDown);
      if (previousTabIndex === null) canvas.removeAttribute('tabindex');
      else canvas.setAttribute('tabindex', previousTabIndex);
      if (previousAriaLabel === null) canvas.removeAttribute('aria-label');
      else canvas.setAttribute('aria-label', previousAriaLabel);
      motionQuery?.removeEventListener?.('change', onMotionChange);
      controls.removeEventListener('start', onControlsStart);
      observer?.disconnect();
      controls.dispose();
      clearContinuation();
      labels.dispose();
      routes.dispose();
      scene.remove(routes.group);
      disposeObjectTree(scene);
      pickMaterial.dispose();
      focusFrameMat.dispose();
      scene.clear();
      labelGroup.clear();
      // Drop every scene-side reference so a retained disposed sceneApi pins no geometry,
      // label sprites, canvases, or pick maps.
      labelEntries.length = 0;
      themed.length = 0;
      roomPlates.length = 0;
      deviceVisuals.clear();
      devicePickByRoom.clear();
      devicePickByFloor.clear();
      roomVisuals.clear();
      roomMeta.clear();
      floorVisuals.clear();
      floorDetailOrder.length = 0;
      staticLinksRoomId = null;
      roomLinks.clear();
      if (tower) {
        tower.group.clear();
        tower.markers.clear();
        tower.picks.length = 0;
        tower = null;
      }
      if (towerStage) {
        for (const texture of towerStage.textures) texture.dispose();
        towerStage = null;
      }
      renderContext.dispose();
      canvas.style.cursor = '';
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
        assets: totalDevices,
        labelCount: visibleLabelCount,
      };
    },
    pick(clientX: number, clientY: number): string | null {
      const target = pickTargetInternal(clientX, clientY);
      return target?.kind === 'device' ? target.deviceId : null;
    },
    pickTarget(clientX: number, clientY: number): BuildingPick | null {
      return pickTargetInternal(clientX, clientY);
    },
    focusAsset(id: string, distance?: number): void {
      const visual = deviceVisuals.get(id);
      if (!visual) return;
      const targetView: BuildingView = { kind: 'room', floorId: visual.floor.id, roomId: visual.room.id };
      const viewChanged = !sameView(currentView, targetView);
      if (viewChanged) {
        currentView = targetView;
        focusedDeviceId = null;
        hoveredId = null;
        refreshEvidenceRoute();
        options.onViewChange?.(cloneView(currentView));
      }
      focusedDeviceId = id;
      highlightedId = id;
      userAdjusted = false;
      applyViewState();
      const padX = Math.max(0.9, visual.size.x * 0.5 + (Number.isFinite(distance) && distance ? distance * 0.22 : 0.85));
      const box: BuildingBox = {
        minX: visual.center.x - padX,
        maxX: visual.center.x + padX,
        minY: visual.center.y - Math.max(0.75, visual.size.y * 0.5 + 0.7),
        maxY: visual.center.y + Math.max(0.75, visual.size.y * 0.5 + 0.7),
        minZ: visual.center.z - Math.max(0.95, visual.size.z * 0.5 + 0.8),
        maxZ: visual.center.z + Math.max(0.95, visual.size.z * 0.5 + 0.8),
      };
      moveToPose(fitBox(box));
    },
    spawnArc: (): void => {
      // Deliberately no-op: generic/live events never draw inferred physical routes on the building.
    },
    highlight(id: string | null): void {
      const next = id !== null && deviceVisuals.has(id) ? id : null;
      if (next === highlightedId) return;
      highlightedId = next;
      updateFocusFrame();
    },
    getView(): BuildingView {
      return cloneView(currentView);
    },
    setView(view: BuildingView): boolean {
      if (!validateView(view)) return false;
      if (sameView(currentView, view)) return true;
      applyView(view);
      return true;
    },
    getModel(): BuildingModel {
      return model;
    },
    getDemoEvents(): readonly BuildingEvidenceEvent[] {
      return demoEvents;
    },
    showEvidence,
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
  };

  return sceneApi;
}

const MERIDIAN_PROFILE: BuildingSceneProfile = Object.freeze({
  model: BUILDING_MODEL,
  demoEvents: DEMO_BUILDING_EVENTS,
  overviewStyle: 'cutaway',
});

/**
 * Static trusted catalog lookup. Only the two predefined fictional synthetic profiles exist;
 * anything else falls back to the existing Meridian House demo, never to supplied data.
 */
export function resolveBuildingProfile(
  variant: BuildingVariant | undefined,
  startFocusedFloor = false,
): BuildingSceneProfile {
  if (variant === 'tower') {
    const firstFloor = TOWER_MODEL.floors[0];
    return {
      model: TOWER_MODEL,
      demoEvents: TOWER_DEMO_EVENTS,
      overviewStyle: 'tower',
      initialView: startFocusedFloor && firstFloor ? { kind: 'floor', floorId: firstFloor.id } : { kind: 'building' },
    };
  }
  return MERIDIAN_PROFILE;
}

/**
 * Default scene: no variant keeps the Meridian House three-floor cutaway behaviour. The optional
 * `tower` variant selects the static fictional Aster Tower model and its own demo catalog.
 */
export function createBuildingScene(canvas: HTMLCanvasElement, options: BuildingSceneOptions = {}): BuildingScene {
  return createBuildingSceneWithProfile(
    canvas,
    options,
    resolveBuildingProfile(options.variant, options.startFocusedFloor === true),
  );
}
