import {
  ConeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { BuildingSeverity } from '../scene/buildingEvidence';

export interface RoutePoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface StaticCableInput {
  readonly id: string;
  readonly points: readonly RoutePoint[];
}

export interface EvidenceRouteInput {
  readonly routeId: string;
  readonly severity: BuildingSeverity;
  readonly points: readonly RoutePoint[];
  /** Present only when the source/target is part of the visible route segment. */
  readonly source?: RoutePoint | null;
  readonly target?: RoutePoint | null;
}

interface SeverityStyle {
  width: number;
  dashed: boolean;
  dashSize: number;
  gapSize: number;
  opacity: number;
  arrowSpacing: number;
}

const STYLES: Record<BuildingSeverity, SeverityStyle> = {
  critical: { width: 4.2, dashed: false, dashSize: 0, gapSize: 0, opacity: 1, arrowSpacing: 3.2 },
  high: { width: 3.4, dashed: false, dashSize: 0, gapSize: 0, opacity: 0.95, arrowSpacing: 3.8 },
  medium: { width: 2.8, dashed: true, dashSize: 0.62, gapSize: 0.36, opacity: 0.92, arrowSpacing: 4.4 },
  low: { width: 2.3, dashed: true, dashSize: 0.34, gapSize: 0.34, opacity: 0.88, arrowSpacing: 5.0 },
  info: { width: 1.9, dashed: true, dashSize: 0.18, gapSize: 0.34, opacity: 0.8, arrowSpacing: 5.6 },
};

const ACCENT_DARK = 0x9fe9f7;
const ACCENT_LIGHT = 0x1c6d80;
const STATIC_DARK = 0x7f97ad;
const STATIC_LIGHT = 0x6c7884;
const PACKET_SPEED = 4.4; // metres per second along the route

export interface BuildingRoutesLayer {
  group: Group;
  setStaticLinks(links: readonly StaticCableInput[]): void;
  setStaticVisible(ids: ReadonlySet<string>): void;
  showEvidence(route: EvidenceRouteInput): void;
  clearEvidence(): void;
  setReducedMotion(on: boolean): void;
  setTheme(figureMode: boolean): void;
  update(elapsed: number, delta: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
  readonly hasEvidence: boolean;
}

function toVectors(points: readonly RoutePoint[]): Vector3[] {
  return points.map((p) => new Vector3(p.x, p.y, p.z));
}

function cumulativeLengths(points: readonly Vector3[]): { lengths: number[]; total: number } {
  const lengths = [0];
  for (let i = 1; i < points.length; i += 1) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
  return { lengths, total: lengths[lengths.length - 1] ?? 0 };
}

function sampleWithTangent(points: readonly Vector3[], lengths: readonly number[], total: number, distance: number): { position: Vector3; tangent: Vector3 } {
  if (points.length === 0) return { position: new Vector3(), tangent: new Vector3(1, 0, 0) };
  if (points.length === 1 || total <= 1e-6) return { position: points[0].clone(), tangent: new Vector3(1, 0, 0) };
  const target = Math.min(total, Math.max(0, distance));
  for (let i = 1; i < points.length; i += 1) {
    if (lengths[i] >= target || i === points.length - 1) {
      const a = points[i - 1];
      const b = points[i];
      const seg = lengths[i] - lengths[i - 1];
      const t = seg <= 1e-6 ? 0 : Math.min(1, Math.max(0, (target - lengths[i - 1]) / seg));
      return {
        position: new Vector3().lerpVectors(a, b, t),
        tangent: new Vector3().subVectors(b, a).normalize(),
      };
    }
  }
  return { position: points[points.length - 1].clone(), tangent: new Vector3(1, 0, 0) };
}

export function createBuildingRoutesLayer(): BuildingRoutesLayer {
  const group = new Group();
  group.name = 'building-routes';
  const staticGroup = new Group();
  staticGroup.name = 'building-static-cables';
  const evidenceGroup = new Group();
  evidenceGroup.name = 'building-evidence-route';
  group.add(staticGroup, evidenceGroup);

  let resolution = { width: 800, height: 600 };
  let figureMode = false;
  let reducedMotion = false;
  let evidenceActive = false;

  const staticMaterial = new LineMaterial({
    color: STATIC_DARK,
    linewidth: 1.35,
    transparent: true,
    opacity: 0.62,
    dashed: false,
    depthTest: true,
    depthWrite: false,
    resolution: new Vector2(resolution.width, resolution.height),
  });
  const staticLines = new Map<string, Line2>();

  // Shared evidence primitives, allocated once per scene and toggled.
  const accentMaterial = new MeshBasicMaterial({
    color: ACCENT_DARK,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const coneGeometry = new ConeGeometry(0.13, 0.4, 8);
  const ringGeometry = new TorusGeometry(0.46, 0.06, 8, 36);
  const diamondGeometry = new OctahedronGeometry(0.27, 0);
  const packetGeometry = new SphereGeometry(0.13, 12, 8);

  const sourceRing = new Mesh(ringGeometry, accentMaterial);
  sourceRing.rotation.x = Math.PI / 2;
  sourceRing.renderOrder = 16;
  sourceRing.visible = false;
  const targetDiamond = new Mesh(diamondGeometry, accentMaterial);
  targetDiamond.renderOrder = 16;
  targetDiamond.visible = false;
  const packet = new Mesh(packetGeometry, accentMaterial);
  packet.renderOrder = 17;
  packet.visible = false;
  evidenceGroup.add(sourceRing, targetDiamond, packet);

  let arrows: Mesh[] = [];
  let evidenceLine: Line2 | null = null;
  let evidenceGeometry: LineGeometry | null = null;
  let evidenceMaterial: LineMaterial | null = null;
  let routePoints: Vector3[] = [];
  let routeLengths: number[] = [];
  let routeTotal = 0;

  function clearEvidence(): void {
    evidenceActive = false;
    if (evidenceLine) evidenceGroup.remove(evidenceLine);
    evidenceLine = null;
    evidenceGeometry?.dispose();
    evidenceGeometry = null;
    evidenceMaterial?.dispose();
    evidenceMaterial = null;
    for (const arrow of arrows) evidenceGroup.remove(arrow);
    arrows = [];
    sourceRing.visible = false;
    targetDiamond.visible = false;
    packet.visible = false;
    routePoints = [];
    routeLengths = [];
    routeTotal = 0;
  }

  function placePacket(progress: number): void {
    if (!evidenceActive || routePoints.length === 0) return;
    const sample = sampleWithTangent(routePoints, routeLengths, routeTotal, progress * routeTotal);
    packet.position.copy(sample.position);
  }

  function showEvidence(route: EvidenceRouteInput): void {
    clearEvidence();
    if (route.points.length < 2) return;
    const style = STYLES[route.severity] ?? STYLES.info;
    routePoints = toVectors(route.points);
    const measured = cumulativeLengths(routePoints);
    routeLengths = measured.lengths;
    routeTotal = measured.total;
    if (routeTotal <= 1e-6) return;

    evidenceGeometry = new LineGeometry();
    evidenceGeometry.setPositions(routePoints.flatMap((p) => [p.x, p.y, p.z]));
    evidenceMaterial = new LineMaterial({
      color: figureMode ? ACCENT_LIGHT : ACCENT_DARK,
      linewidth: style.width,
      transparent: true,
      opacity: style.opacity,
      dashed: style.dashed,
      dashSize: style.dashSize,
      gapSize: style.gapSize,
      depthTest: false,
      depthWrite: false,
      resolution: new Vector2(resolution.width, resolution.height),
    });
    evidenceLine = new Line2(evidenceGeometry, evidenceMaterial);
    evidenceLine.computeLineDistances();
    evidenceLine.renderOrder = 15;
    evidenceLine.frustumCulled = false;
    evidenceGroup.add(evidenceLine);

    // Direction chevrons/arrows from source to target: shape, not colour alone.
    const firstAt = Math.min(style.arrowSpacing * 0.62, routeTotal * 0.25);
    const lastAt = routeTotal - Math.min(style.arrowSpacing * 0.45, routeTotal * 0.15);
    for (let d = firstAt; d < lastAt; d += style.arrowSpacing) {
      const sample = sampleWithTangent(routePoints, routeLengths, routeTotal, d);
      const arrow = new Mesh(coneGeometry, accentMaterial);
      arrow.position.copy(sample.position);
      if (sample.tangent.lengthSq() > 1e-6) {
        arrow.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), sample.tangent);
      }
      arrow.renderOrder = 16;
      arrows.push(arrow);
      evidenceGroup.add(arrow);
    }

    if (route.source) {
      sourceRing.position.set(route.source.x, route.source.y + 0.1, route.source.z);
      sourceRing.visible = true;
    }
    if (route.target) {
      targetDiamond.position.set(route.target.x, route.target.y + 0.24, route.target.z);
      targetDiamond.visible = true;
    }
    packet.visible = true;
    evidenceActive = true;
    placePacket(reducedMotion ? 0.5 : 0);
  }

  function setStaticLinks(links: readonly StaticCableInput[]): void {
    for (const line of staticLines.values()) {
      staticGroup.remove(line);
      line.geometry.dispose();
    }
    staticLines.clear();
    for (const link of links) {
      if (link.points.length < 2) continue;
      const geometry = new LineGeometry();
      geometry.setPositions(link.points.flatMap((p) => [p.x, p.y, p.z]));
      const line = new Line2(geometry, staticMaterial);
      line.computeLineDistances();
      line.frustumCulled = false;
      line.visible = false;
      line.renderOrder = 4;
      staticGroup.add(line);
      staticLines.set(link.id, line);
    }
  }

  function setStaticVisible(ids: ReadonlySet<string>): void {
    for (const [id, line] of staticLines) line.visible = ids.has(id);
  }

  function setTheme(on: boolean): void {
    if (on === figureMode) return;
    figureMode = on;
    const accent = on ? ACCENT_LIGHT : ACCENT_DARK;
    accentMaterial.color.setHex(accent);
    evidenceMaterial?.color.setHex(accent);
    staticMaterial.color.setHex(on ? STATIC_LIGHT : STATIC_DARK);
  }

  function update(elapsed: number, _delta: number): void {
    if (!evidenceActive || !packet.visible) return;
    if (reducedMotion) {
      placePacket(0.5);
      return;
    }
    const progress = (elapsed * PACKET_SPEED) / Math.max(0.001, routeTotal);
    placePacket(progress - Math.floor(progress));
  }

  function resize(width: number, height: number): void {
    resolution = { width: Math.max(1, width), height: Math.max(1, height) };
    staticMaterial.resolution.set(resolution.width, resolution.height);
    evidenceMaterial?.resolution.set(resolution.width, resolution.height);
  }

  function dispose(): void {
    clearEvidence();
    for (const line of staticLines.values()) {
      staticGroup.remove(line);
      line.geometry.dispose();
    }
    staticLines.clear();
    staticMaterial.dispose();
    accentMaterial.dispose();
    coneGeometry.dispose();
    ringGeometry.dispose();
    diamondGeometry.dispose();
    packetGeometry.dispose();
  }

  return {
    group,
    setStaticLinks,
    setStaticVisible,
    showEvidence,
    clearEvidence,
    setReducedMotion(on: boolean): void {
      reducedMotion = on;
      if (on && evidenceActive) placePacket(0.5);
    },
    setTheme,
    update,
    resize,
    get hasEvidence(): boolean {
      return evidenceActive;
    },
    dispose,
  };
}
