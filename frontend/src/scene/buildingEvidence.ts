import {
  BUILDING_MODEL,
  deviceAnchor,
  findDevice,
  type BuildingLink,
  type BuildingModel,
  type BuildingPoint,
} from './buildingModel';

export type BuildingSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';

/** Explicit route metadata attached only to predefined synthetic demo events. */
export interface BuildingEvidenceRouteMeta {
  readonly routeId: string;
  /** Ordered explicit cable links; a link may be traversed in either direction. */
  readonly linkIds: readonly string[];
  /** Expected hop order from source device to target device. */
  readonly hopDeviceIds: readonly string[];
}

export interface BuildingEvidenceEvent {
  readonly id: string;
  readonly title: string;
  readonly source: 'demo' | 'imported';
  readonly sourceDeviceId: string | null;
  readonly targetDeviceId: string | null;
  readonly summary: string;
  readonly severity: BuildingSeverity;
  readonly route?: BuildingEvidenceRouteMeta;
}

export interface BuildingEvidenceResult {
  readonly status: 'shown' | 'unmapped' | 'clear';
  readonly message: string;
  readonly routeId?: string;
  readonly hopDeviceIds?: readonly string[];
}

export interface ResolvedEvidence {
  readonly result: BuildingEvidenceResult;
  readonly event?: BuildingEvidenceEvent;
  readonly routeId?: string;
  readonly severity?: BuildingSeverity;
  readonly hopDeviceIds?: readonly string[];
  /** Ordered world-space anchors along the explicit cable path, source to target. */
  readonly points?: readonly BuildingPoint[];
  /** Anchor position of every hop device (same order as hopDeviceIds). */
  readonly hopPositions?: readonly BuildingPoint[];
}

export interface RouteTrace {
  readonly ok: boolean;
  readonly reason?: string;
  readonly hopDeviceIds: readonly string[];
  readonly points: readonly BuildingPoint[];
}

function pointKey(p: BuildingPoint): string {
  return `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`;
}

function samePoint(a: BuildingPoint, b: BuildingPoint): boolean {
  return pointKey(a) === pointKey(b);
}

/**
 * Walks the ordered explicit cable links from `sourceDeviceId` to `targetDeviceId`.
 * Links are physical cables and may be traversed in either direction. Fails instead of guessing.
 */
export function traceLinkRoute(
  model: BuildingModel,
  linkIds: readonly string[],
  sourceDeviceId: string,
  targetDeviceId: string,
): RouteTrace {
  if (!Array.isArray(linkIds) || linkIds.length === 0) {
    return { ok: false, reason: 'route has no explicit cable links', hopDeviceIds: [], points: [] };
  }
  if (sourceDeviceId === targetDeviceId) {
    return { ok: false, reason: 'route source and target are the same device', hopDeviceIds: [], points: [] };
  }
  const linksById = new Map<string, BuildingLink>(model.links.map((link) => [link.id, link]));
  const sourceAnchor = deviceAnchor(model, sourceDeviceId);
  const targetAnchor = deviceAnchor(model, targetDeviceId);
  if (!sourceAnchor || !targetAnchor) {
    return { ok: false, reason: 'route device is missing from the model', hopDeviceIds: [], points: [] };
  }
  const hops: string[] = [sourceDeviceId];
  const points: BuildingPoint[] = [];
  let current = sourceDeviceId;
  for (const linkId of linkIds) {
    const link = linksById.get(linkId);
    if (!link) return { ok: false, reason: `unknown cable link ${String(linkId)}`, hopDeviceIds: [], points: [] };
    if (!Array.isArray(link.path) || link.path.length < 2) {
      return { ok: false, reason: `cable link ${linkId} has no anchor path`, hopDeviceIds: [], points: [] };
    }
    let segment: readonly BuildingPoint[];
    let next: string;
    if (link.fromDeviceId === current) {
      segment = link.path;
      next = link.toDeviceId;
    } else if (link.toDeviceId === current) {
      segment = [...link.path].reverse();
      next = link.fromDeviceId;
    } else {
      return { ok: false, reason: `cable link ${linkId} does not continue from ${current}`, hopDeviceIds: [], points: [] };
    }
    if (hops.includes(next)) {
      return { ok: false, reason: `cable link ${linkId} revisits ${next}`, hopDeviceIds: [], points: [] };
    }
    // Every link must actually start and end on the device anchors it claims. This catches a
    // corrupted intermediate link path even when the outer source/target anchors still match.
    const segmentStart = segment[0];
    const segmentEnd = segment[segment.length - 1];
    const fromAnchor = deviceAnchor(model, current);
    const toAnchor = deviceAnchor(model, next);
    if (!fromAnchor || !toAnchor) {
      return { ok: false, reason: `cable link ${linkId} references a missing device anchor`, hopDeviceIds: [], points: [] };
    }
    for (const p of segment) {
      if (![p.x, p.y, p.z].every(Number.isFinite)) {
        return { ok: false, reason: `cable link ${linkId} has a non-finite anchor`, hopDeviceIds: [], points: [] };
      }
    }
    if (!samePoint(segmentStart, fromAnchor) || !samePoint(segmentEnd, toAnchor)) {
      return { ok: false, reason: `cable link ${linkId} anchors do not match its declared devices`, hopDeviceIds: [], points: [] };
    }
    for (const p of segment) {
      if (points.length === 0 || !samePoint(points[points.length - 1], p)) points.push({ x: p.x, y: p.y, z: p.z });
    }
    current = next;
    hops.push(current);
  }
  if (current !== targetDeviceId) {
    return { ok: false, reason: 'explicit cable chain does not end at the target device', hopDeviceIds: [], points: [] };
  }
  if (points.length < 2 || !samePoint(points[0], sourceAnchor) || !samePoint(points[points.length - 1], targetAnchor)) {
    return { ok: false, reason: 'route anchors do not meet the source and target devices', hopDeviceIds: [], points: [] };
  }
  return { ok: true, hopDeviceIds: hops, points };
}

const link = (id: string): string => `demo-building-link-${id}`;
const dev = (id: string): string => `demo-building-dev-${id}`;
const eventId = (id: string): string => `demo-building-event-${id}`;
const routeId = (id: string): string => `demo-building-route-${id}`;

const RAW_DEMO_EVENTS: BuildingEvidenceEvent[] = [
  {
    id: eventId('reception-link'),
    title: 'Synthetic demo · reception terminal link',
    source: 'demo',
    sourceDeviceId: dev('reception-terminal'),
    targetDeviceId: dev('idf-0'),
    summary:
      'Fictional demonstration record: a reception terminal session is illustrated reaching the ground-floor distribution switch over one depicted cable. Not observed telemetry.',
    severity: 'low',
    route: {
      routeId: routeId('reception-link'),
      linkIds: [link('reception-terminal-to-idf-0')],
      hopDeviceIds: [dev('reception-terminal'), dev('idf-0')],
    },
  },
  {
    id: eventId('workspace-archive'),
    title: 'Synthetic demo · workspace session to archive NAS',
    source: 'demo',
    sourceDeviceId: dev('ws0-2'),
    targetDeviceId: dev('archive-nas'),
    summary:
      'Fictional demonstration record: a ground-floor workspace terminal is illustrated exchanging data with the archive appliance through the floor switch. Not observed telemetry.',
    severity: 'medium',
    route: {
      routeId: routeId('workspace-archive'),
      linkIds: [link('ws0-2-to-idf-0'), link('archive-nas-to-idf-0')],
      hopDeviceIds: [dev('ws0-2'), dev('idf-0'), dev('archive-nas')],
    },
  },
  {
    id: eventId('studio-to-file-server'),
    title: 'Synthetic demo · studio workstation to file server',
    source: 'demo',
    sourceDeviceId: dev('ws1-2'),
    targetDeviceId: dev('file-server'),
    summary:
      'Fictional demonstration record: a first-floor studio workstation is illustrated reaching the second-floor file server across the service riser and core switch. Not observed telemetry.',
    severity: 'high',
    route: {
      routeId: routeId('studio-to-file-server'),
      linkIds: [
        link('ws1-2-to-idf-1'),
        link('idf-2-to-idf-1'),
        link('core-to-idf-2'),
        link('core-to-file-server'),
      ],
      hopDeviceIds: [dev('ws1-2'), dev('idf-1'), dev('idf-2'), dev('core-switch'), dev('file-server')],
    },
  },
  {
    id: eventId('training-to-backup-nas'),
    title: 'Synthetic demo · training workstation to backup NAS',
    source: 'demo',
    sourceDeviceId: dev('ws2-6'),
    targetDeviceId: dev('backup-nas'),
    summary:
      'Fictional demonstration record: a second-floor training workstation is illustrated reaching the core switch and backup appliance. Not observed telemetry.',
    severity: 'critical',
    route: {
      routeId: routeId('training-to-backup-nas'),
      linkIds: [link('ws2-6-to-idf-2'), link('core-to-idf-2'), link('core-to-backup-nas')],
      hopDeviceIds: [dev('ws2-6'), dev('idf-2'), dev('core-switch'), dev('backup-nas')],
    },
  },
];

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

/** The complete predefined synthetic demo catalog. Imported/live events are never added here. */
export const DEMO_BUILDING_EVENTS: readonly BuildingEvidenceEvent[] = deepFreeze(RAW_DEMO_EVENTS);

export function getDemoEvents(): readonly BuildingEvidenceEvent[] {
  return DEMO_BUILDING_EVENTS;
}

const SEVERITIES: readonly BuildingSeverity[] = ['critical', 'high', 'medium', 'low', 'info'];
const UNMAPPED_PREFIX = 'No building cable route drawn.';

function unmapped(message: string): ResolvedEvidence {
  return { result: { status: 'unmapped', message: `${UNMAPPED_PREFIX} ${message} Previous overlay cleared.` } };
}

/**
 * Pure evidence resolver. Only catalog demo records whose id, source, target and explicit cable
 * chain all match the model are shown; imported, unmatched, or malformed records never draw a path.
 * `catalog` is a trusted synthetic fixture (defaults to the Meridian House demo catalog).
 */
export function resolveEvidence(
  event: BuildingEvidenceEvent | null | undefined,
  model: BuildingModel = BUILDING_MODEL,
  catalog: readonly BuildingEvidenceEvent[] = DEMO_BUILDING_EVENTS,
): ResolvedEvidence {
  if (event === null || event === undefined) {
    return { result: { status: 'clear', message: 'Evidence overlay cleared. No route shown.' } };
  }
  if (typeof event !== 'object') return unmapped('The evidence record is malformed.');
  if (event.source !== 'demo') {
    return unmapped('Imported or live events have no verified building cable mapping.');
  }
  if (typeof event.id !== 'string' || typeof event.sourceDeviceId !== 'string' || typeof event.targetDeviceId !== 'string') {
    return unmapped('The evidence record is missing a demo id, source device, or target device.');
  }
  if (!SEVERITIES.includes(event.severity)) return unmapped('The evidence record has an unknown severity.');
  const catalogEvent = Array.isArray(catalog) ? catalog.find((candidate) => candidate?.id === event.id) : undefined;
  if (!catalogEvent) {
    return unmapped('The event is not in the predefined synthetic demo catalog.');
  }
  if (catalogEvent.source !== 'demo' || !SEVERITIES.includes(catalogEvent.severity)) {
    return unmapped('The demo catalog entry is not a validated synthetic record.');
  }
  if (
    catalogEvent.sourceDeviceId !== event.sourceDeviceId ||
    catalogEvent.targetDeviceId !== event.targetDeviceId
  ) {
    return unmapped('The event endpoints do not match the predefined synthetic demo route.');
  }
  const sourceDeviceId = catalogEvent.sourceDeviceId;
  const targetDeviceId = catalogEvent.targetDeviceId;
  if (!sourceDeviceId || !targetDeviceId) return unmapped('The demo event has no mapped endpoints.');
  if (!findDevice(model, sourceDeviceId) || !findDevice(model, targetDeviceId)) {
    return unmapped('A demo endpoint is missing from the building model.');
  }
  const meta = catalogEvent.route;
  if (!meta || typeof meta.routeId !== 'string' || !Array.isArray(meta.linkIds) || !Array.isArray(meta.hopDeviceIds)) {
    return unmapped('The demo event has no explicit cable route metadata.');
  }
  const trace = traceLinkRoute(model, meta.linkIds, sourceDeviceId, targetDeviceId);
  if (!trace.ok) {
    return unmapped(`The explicit demo cable route is invalid (${trace.reason ?? 'unknown reason'}).`);
  }
  if (trace.hopDeviceIds.length !== meta.hopDeviceIds.length ||
    trace.hopDeviceIds.some((id, index) => id !== meta.hopDeviceIds[index])) {
    return unmapped('The explicit demo route does not match its declared hop order.');
  }
  const hopPositions: BuildingPoint[] = [];
  for (const hop of trace.hopDeviceIds) {
    const position = deviceAnchor(model, hop);
    if (!position) return unmapped('A route hop is missing from the building model.');
    hopPositions.push(position);
  }
  const hopDeviceIds = Object.freeze([...trace.hopDeviceIds]);
  const points = Object.freeze(trace.points.map((p) => Object.freeze({ ...p })));
  const result: BuildingEvidenceResult = Object.freeze({
    status: 'shown',
    message: `Illustrative synthetic cable path shown across ${hopDeviceIds.length} devices and ${meta.linkIds.length} depicted cables (${catalogEvent.severity}). Simulated demo only — not observed telemetry.`,
    routeId: meta.routeId,
    hopDeviceIds,
  });
  return {
    result,
    event: catalogEvent,
    routeId: meta.routeId,
    severity: catalogEvent.severity,
    hopDeviceIds,
    points,
    hopPositions: Object.freeze(hopPositions),
  };
}

/**
 * Clips a polyline to the inclusive world-y band [minY, maxY], returning separate contiguous
 * pieces. A route that leaves the band and re-enters yields two pieces, never a fabricated bridge
 * across the gap. Used to show only the part of a cross-floor route on the floor in view.
 */
export function clipPolylineToPieces(
  points: readonly BuildingPoint[],
  minY: number,
  maxY: number,
): BuildingPoint[][] {
  const pieces: BuildingPoint[][] = [];
  let current: BuildingPoint[] = [];
  const flush = (): void => {
    if (current.length >= 2) pieces.push(current);
    current = [];
  };
  const append = (p: BuildingPoint): void => {
    if (current.length === 0 || !samePoint(current[current.length - 1], p)) current.push({ x: p.x, y: p.y, z: p.z });
  };
  const lerp = (a: BuildingPoint, b: BuildingPoint, t: number): BuildingPoint => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  });
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (![a.x, a.y, a.z, b.x, b.y, b.z].every(Number.isFinite)) {
      flush();
      continue;
    }
    const dy = b.y - a.y;
    let t0 = 0;
    let t1 = 1;
    if (Math.abs(dy) < 1e-12) {
      if (a.y < minY || a.y > maxY) {
        flush();
        continue;
      }
    } else {
      const ta = (minY - a.y) / dy;
      const tb = (maxY - a.y) / dy;
      const lo = Math.min(ta, tb);
      const hi = Math.max(ta, tb);
      t0 = Math.max(0, lo);
      t1 = Math.min(1, hi);
      if (t0 > t1 + 1e-9) {
        flush();
        continue;
      }
    }
    const p0 = lerp(a, b, t0);
    const p1 = lerp(a, b, t1);
    // The segment starts outside the band: whatever came before is a separate piece.
    if (t0 > 1e-9) flush();
    append(p0);
    append(p1);
    // The segment leaves the band: close the piece so a later re-entry cannot be bridged.
    if (t1 < 1 - 1e-9) flush();
  }
  flush();
  return pieces;
}

/** Total length of a polyline in metres. */
export function polylineLength(points: readonly BuildingPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y, points[i].z - points[i - 1].z);
  }
  return total;
}

/** Samples position along a polyline at `progress` (0..1). Returns the nearest anchor if degenerate. */
export function samplePolyline(points: readonly BuildingPoint[], progress: number): BuildingPoint {
  if (points.length === 0) return { x: 0, y: 0, z: 0 };
  if (points.length === 1) return { ...points[0] };
  const total = polylineLength(points);
  if (total <= 1e-9) return { ...points[0] };
  const target = Math.min(1, Math.max(0, progress)) * total;
  let walked = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (walked + seg >= target || i === points.length - 1) {
      const t = seg <= 1e-9 ? 0 : Math.min(1, Math.max(0, (target - walked) / seg));
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
      };
    }
    walked += seg;
  }
  return { ...points[points.length - 1] };
}
