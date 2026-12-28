import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  QuadraticBezierCurve3,
  RingGeometry,
  DoubleSide,
  Vector2,
  Vector3,
  type Scene,
} from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { SecurityEvent, Severity } from '../types/contract';
import { UNKNOWN_TARGET, resolveArc } from './arcEndpoints';

export interface RoomArcsLayer {
  group: Group;
  spawn(event: SecurityEvent): void;
  update(elapsed: number, delta: number): void;
  resize(width: number, height: number): void;
  /** Colour of arcs and packets (live and future); white on the dark scene, dark on the print variant. */
  setColor(hex: number): void;
  /** Remove every arc in flight. New spawns are unaffected. */
  clear(): void;
  /** True while an arc with an unmapped destination is on screen (the marker is showing). */
  hasUnknownTarget(): boolean;
  dispose(): void;
}

/** Layers currently alive; lets the UI clear arcs without a handle on the scene internals. */
const liveLayers = new Set<RoomArcsLayer>();

/** Remove every arc in flight in every room (replay seek, live <-> replay switch). */
export function clearRoomArcs(): void {
  for (const layer of liveLayers) layer.clear();
}

interface ArcStyle {
  width: number;
  opacity: number;
  dashed: boolean;
  dashSize: number;
  gapSize: number;
  packetSize: number;
  speed: number;
}

const STYLES: Record<Severity, ArcStyle> = {
  critical: { width: 2.6, opacity: 0.95, dashed: false, dashSize: 0, gapSize: 0, packetSize: 0.22, speed: 1.0 },
  high: { width: 2.0, opacity: 0.82, dashed: false, dashSize: 0, gapSize: 0, packetSize: 0.18, speed: 0.9 },
  medium: { width: 1.6, opacity: 0.68, dashed: true, dashSize: 0.4, gapSize: 0.3, packetSize: 0.16, speed: 0.8 },
  low: { width: 1.2, opacity: 0.5, dashed: true, dashSize: 0.25, gapSize: 0.45, packetSize: 0.14, speed: 0.7 },
  info: { width: 1.0, opacity: 0.32, dashed: true, dashSize: 0.15, gapSize: 0.55, packetSize: 0.12, speed: 0.6 },
};

const LIFETIME = 2.6;
const MARKER_FADE_OUT = 0.6;
/** Arcs on screen at once. Past this, the oldest ones fade out early so the newest stay readable. */
export const MAX_ARCS = 48;
/** Seconds an arc takes to fade once it is pushed out by the cap. */
const EVICT_FADE = 0.35;

interface ActiveArc {
  line: Line2;
  geometry: LineGeometry;
  material: LineMaterial;
  packet: Mesh;
  curve: QuadraticBezierCurve3;
  style: ArcStyle;
  severity: Severity;
  age: number;
  /** Seconds left of the early fade; only meaningful while `evicting`. */
  evict: number;
  /** True once the cap has pushed this arc out. */
  evicting: boolean;
}

/**
 * How an arc is faded: the normal fade-in / fade-out over `progress` (0..1 of its lifetime), times
 * the early fade when the cap pushed it out (`evict` seconds left while `evicting`). Pure.
 */
export function arcOpacity(base: number, progress: number, evicting: boolean, evict: number): number {
  let opacity = base;
  if (progress < 0.1) opacity *= progress / 0.1;
  else if (progress > 0.7) opacity *= 1 - (progress - 0.7) / 0.3;
  if (evicting) opacity *= Math.min(1, Math.max(0, evict) / EVICT_FADE);
  return Math.max(0, opacity);
}

export function createRoomArcsLayer(options: {
  scene: Scene;
  devicePositions: Map<string, Vector3>;
  viewportWidth: number;
  viewportHeight: number;
}): RoomArcsLayer {
  const { scene, devicePositions } = options;
  const group = new Group();
  group.name = 'room-arcs';
  scene.add(group);

  const arcs: ActiveArc[] = [];
  // Arcs come and go at up to tens per second, so what does not change between them is built once:
  // one packet geometry per severity, one packet material, and line materials returned to a free
  // list instead of being rebuilt (each rebuild is a new GPU program lookup and garbage).
  const packetGeometries = new Map<Severity, BoxGeometry>();
  const packetMaterial = new MeshBasicMaterial({ color: 0xffffff });
  const materialPool = new Map<Severity, LineMaterial[]>();
  const allMaterials = new Set<LineMaterial>();
  let resolution = { width: options.viewportWidth, height: options.viewportHeight };
  let arcColor = 0xffffff;

  // Neutral "unknown target" marker: hollow diamond on the floor, shown only while an arc
  // with an unmapped destination is in flight. It is not a device and carries no asset.
  const markerGeometry = new RingGeometry(0.3, 0.4, 4);
  const markerMaterial = new MeshBasicMaterial({
    color: arcColor,
    transparent: true,
    opacity: 0,
    side: DoubleSide,
    depthWrite: false,
  });
  const marker = new Mesh(markerGeometry, markerMaterial);
  marker.name = 'room-arcs-unknown-target';
  marker.rotation.x = -Math.PI / 2;
  marker.rotation.z = Math.PI / 4;
  marker.position.copy(UNKNOWN_TARGET);
  marker.visible = false;
  group.add(marker);
  let markerRemaining = 0; // seconds the marker stays visible

  function takeMaterial(severity: Severity, style: ArcStyle): LineMaterial {
    const pooled = materialPool.get(severity)?.pop();
    if (pooled) {
      pooled.opacity = 0;
      return pooled;
    }
    const material = new LineMaterial({
      color: arcColor,
      linewidth: style.width,
      transparent: true,
      opacity: 0,
      dashed: style.dashed,
      dashSize: style.dashSize,
      gapSize: style.gapSize,
      resolution: new Vector2(resolution.width, resolution.height),
    });
    material.depthWrite = false;
    allMaterials.add(material);
    return material;
  }

  /** Take an arc off the scene; its line material goes back to the pool, its geometry is freed. */
  function release(arc: ActiveArc): void {
    group.remove(arc.line, arc.packet);
    arc.geometry.dispose();
    const free = materialPool.get(arc.severity);
    if (free) free.push(arc.material);
    else materialPool.set(arc.severity, [arc.material]);
  }

  function spawn(event: SecurityEvent): void {
    const { start, end, unknownTarget } = resolveArc(event, devicePositions);
    if (unknownTarget) {
      markerRemaining = LIFETIME;
      // Show the marker on the same frame as the arc so its caption never lags a frame behind.
      marker.visible = true;
      markerMaterial.opacity = 0.85;
    }
    // Own-property lookup: unknown values such as "constructor" or "toString" must fall back to
    // the info style, not resolve to inherited Object members.
    const severity: Severity = Object.prototype.hasOwnProperty.call(STYLES, event.severity) ? event.severity : 'info';
    const style = STYLES[severity];

    const mid = new Vector3().addVectors(start, end).multiplyScalar(0.5);
    const distance = start.distanceTo(end);
    mid.y += distance * 0.35 + 1.2;

    const curve = new QuadraticBezierCurve3(start, mid, end);
    const sampled = curve.getPoints(28);
    const positionsArray: number[] = [];
    for (const p of sampled) positionsArray.push(p.x, p.y, p.z);

    const geometry = new LineGeometry();
    geometry.setPositions(positionsArray);

    const material = takeMaterial(severity, style);
    const line = new Line2(geometry, material);
    line.computeLineDistances();
    group.add(line);

    let packetGeometry = packetGeometries.get(severity);
    if (!packetGeometry) {
      packetGeometry = new BoxGeometry(style.packetSize, style.packetSize, style.packetSize);
      packetGeometries.set(severity, packetGeometry);
    }
    const packet = new Mesh(packetGeometry, packetMaterial);
    packet.position.copy(start);
    group.add(packet);

    arcs.push({ line, geometry, material, packet, curve, style, severity, age: 0, evict: EVICT_FADE, evicting: false });

    // Over the cap: start the early fade on the oldest arcs that are not already leaving.
    let living = 0;
    for (const arc of arcs) if (!arc.evicting) living += 1;
    for (let i = 0; living > MAX_ARCS && i < arcs.length; i += 1) {
      if (!arcs[i].evicting) {
        arcs[i].evicting = true;
        living -= 1;
      }
    }
  }

  function update(_elapsed: number, delta: number): void {
    markerRemaining = Math.max(0, markerRemaining - delta);
    markerMaterial.opacity = 0.85 * Math.min(1, markerRemaining / MARKER_FADE_OUT);
    marker.visible = markerRemaining > 0;
    for (let i = arcs.length - 1; i >= 0; i -= 1) {
      const arc = arcs[i];
      arc.age += delta;
      if (arc.evicting) arc.evict -= delta;
      const progress = arc.age / LIFETIME;
      arc.material.opacity = arcOpacity(arc.style.opacity, progress, arc.evicting, arc.evict);

      const t = Math.min(1, progress / 0.85);
      arc.packet.position.copy(arc.curve.getPoint(t));
      arc.packet.visible = progress < 0.85 && !arc.evicting; // the packet shares one material, so it hides instead of fading

      if (progress >= 1 || (arc.evicting && arc.evict <= 0)) {
        release(arc);
        arcs.splice(i, 1);
      }
    }
  }

  function resize(width: number, height: number): void {
    resolution = { width, height };
    for (const material of allMaterials) material.resolution.set(width, height);
  }

  function setColor(hex: number): void {
    arcColor = hex;
    markerMaterial.color.setHex(hex);
    packetMaterial.color.setHex(hex);
    for (const material of allMaterials) material.color.setHex(hex);
  }

  function clear(): void {
    for (const arc of arcs) release(arc);
    arcs.length = 0;
    markerRemaining = 0;
    marker.visible = false;
  }

  function dispose(): void {
    clear();
    liveLayers.delete(layer);
    group.remove(marker);
    for (const material of allMaterials) material.dispose();
    allMaterials.clear();
    materialPool.clear();
    for (const geometry of packetGeometries.values()) geometry.dispose();
    packetGeometries.clear();
    packetMaterial.dispose();
    markerGeometry.dispose();
    markerMaterial.dispose();
    scene.remove(group);
  }

  const layer: RoomArcsLayer = {
    group, spawn, update, resize, setColor, clear, dispose,
    hasUnknownTarget: () => marker.visible,
  };
  liveLayers.add(layer);
  return layer;
}
