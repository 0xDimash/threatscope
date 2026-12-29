/**
 * Pure state core for the 2D building schematic controller.
 *
 * Owns only the validated BuildingView, selected BuildingPick and the active synthetic evidence
 * fixture. All geometry and route projection lives in `buildingSchematicLayout.ts`; DOM wiring
 * lives in `buildingSchematic.ts`. Keeping this pure lets unit tests cover view/device/evidence
 * rejection and dispose semantics without a browser or Three.js.
 */
import {
  DEMO_BUILDING_EVENTS,
  resolveEvidence,
  type BuildingEvidenceEvent,
  type BuildingEvidenceResult,
} from '../scene/buildingEvidence';
import { BUILDING_MODEL, findDevice, findFloor, findRoom, type BuildingModel } from '../scene/buildingModel';
import { TOWER_DEMO_EVENTS } from '../scene/towerEvidence';
import { TOWER_MODEL } from '../scene/towerModel';
import { parseBuildingView, viewKey, type BuildingPick, type BuildingView } from './buildingData';
import {
  buildHopInfos,
  evidenceFloorOrder,
  isTrustedRoute,
  layoutBuildingOverview,
  layoutFloor,
  routeViewForFloor,
  type FloorLayout,
  type HopInfo,
  type OverviewFloor,
  type Point2,
} from './buildingSchematicLayout';

export type SchematicVariant = 'meridian' | 'tower';

export interface SchematicProfile {
  readonly variant: SchematicVariant;
  readonly model: BuildingModel;
  readonly catalog: readonly BuildingEvidenceEvent[];
}

/** Static trusted profiles only; unknown variants fall back to the fictional Meridian House model. */
export function schematicProfile(variant: unknown): SchematicProfile {
  if (variant === 'tower') return { variant: 'tower', model: TOWER_MODEL, catalog: TOWER_DEMO_EVENTS };
  return { variant: 'meridian', model: BUILDING_MODEL, catalog: DEMO_BUILDING_EVENTS };
}

export function initialSchematicView(profile: SchematicProfile, startFocusedFloor: boolean): BuildingView {
  if (profile.variant === 'tower' && startFocusedFloor) {
    const first = profile.model.floors[0];
    if (first) return { kind: 'floor', floorId: first.id };
  }
  return { kind: 'building' };
}

export interface SchematicEvidenceView {
  readonly severity: NonNullable<ReturnType<typeof resolveEvidence>['severity']>;
  readonly routeId: string;
  readonly hopIds: readonly string[];
  readonly logicalHops: readonly HopInfo[];
  readonly routeFloorIds: readonly string[];
  readonly pieces: readonly (readonly Point2[])[];
  readonly continuation: string | null;
  readonly onFloor: boolean;
  readonly hasSegment: boolean;
}

export interface SchematicSnapshot {
  readonly variant: SchematicVariant;
  readonly modelName: string;
  readonly modelTitle: string;
  readonly modelNote: string;
  readonly view: BuildingView;
  readonly floor: FloorLayout | null;
  readonly roomId: string | null;
  readonly selected: BuildingPick | null;
  readonly overview: readonly OverviewFloor[] | null;
  readonly evidence: SchematicEvidenceView | null;
}

export interface SchematicSession {
  getView(): BuildingView;
  getModel(): BuildingModel;
  getDemoEvents(): readonly BuildingEvidenceEvent[];
  getSelected(): BuildingPick | null;
  setView(view: unknown): boolean;
  focusAsset(deviceId: unknown): boolean;
  pickFloor(floorId: unknown): BuildingPick | null;
  pickRoom(floorId: unknown, roomId: unknown): BuildingPick | null;
  pickDevice(deviceId: unknown): BuildingPick | null;
  showEvidence(event: unknown): BuildingEvidenceResult;
  getSnapshot(): SchematicSnapshot | null;
  dispose(): void;
  isDisposed(): boolean;
}

function cloneView(view: BuildingView): BuildingView {
  if (view.kind === 'building') return { kind: 'building' };
  if (view.kind === 'floor') return { kind: 'floor', floorId: view.floorId };
  return { kind: 'room', floorId: view.floorId, roomId: view.roomId };
}

function clonePick(pick: BuildingPick | null): BuildingPick | null {
  return pick ? { ...pick } : null;
}

/** Validates a view against the model; unknown floors/rooms return null and are never guessed. */
export function validateSchematicView(model: BuildingModel, raw: unknown): BuildingView | null {
  const parsed = parseBuildingView(raw);
  if (!parsed) return null;
  if (parsed.kind === 'building') return { kind: 'building' };
  if (!findFloor(model, parsed.floorId)) return null;
  if (parsed.kind === 'floor') return { kind: 'floor', floorId: parsed.floorId };
  if (!findRoom(model, parsed.floorId, parsed.roomId)) return null;
  return { kind: 'room', floorId: parsed.floorId, roomId: parsed.roomId };
}

function closedEvidence(): BuildingEvidenceResult {
  return { status: 'unmapped', message: 'Schematic view is closed. No route shown.' };
}

function unmappedMismatch(): BuildingEvidenceResult {
  return {
    status: 'unmapped',
    message: 'No building cable route drawn. The event does not match the predefined synthetic demo record. Previous overlay cleared.',
  };
}

/**
 * The canonical resolver trusts the catalog entry once id/source/endpoints match. The schematic
 * additionally rejects records whose own severity or explicit route metadata disagree with that
 * catalog entry, so a mismatched copy can never draw a line here.
 */
function matchesCatalogRecord(raw: unknown, catalogEvent: BuildingEvidenceEvent): boolean {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false;
  const record = raw as Record<string, unknown>;
  if (record.severity !== catalogEvent.severity) return false;
  const route = record.route;
  const expected = catalogEvent.route;
  if (!expected || typeof route !== 'object' || route === null || Array.isArray(route)) return false;
  const candidate = route as Record<string, unknown>;
  if (candidate.routeId !== expected.routeId) return false;
  if (!Array.isArray(candidate.linkIds) || !Array.isArray(candidate.hopDeviceIds)) return false;
  if (candidate.linkIds.length !== expected.linkIds.length || candidate.hopDeviceIds.length !== expected.hopDeviceIds.length) {
    return false;
  }
  return (
    candidate.linkIds.every((id, index) => id === expected.linkIds[index]) &&
    candidate.hopDeviceIds.every((id, index) => id === expected.hopDeviceIds[index])
  );
}

export function createSchematicSession(
  profile: SchematicProfile,
  initialView?: BuildingView,
): SchematicSession {
  const model = profile.model;
  const catalog = profile.catalog;
  let view: BuildingView = validateSchematicView(model, initialView) ?? { kind: 'building' };
  let selected: BuildingPick | null = null;
  let evidence: { event: BuildingEvidenceEvent; resolved: ReturnType<typeof resolveEvidence> } | null = null;
  let disposed = false;
  let snapshotCache: { key: string; value: SchematicSnapshot } | null = null;

  function invalidate(): void {
    snapshotCache = null;
  }

  function setSelected(pick: BuildingPick | null): void {
    selected = pick;
    invalidate();
  }

  function syncSelectionForView(next: BuildingView): void {
    if (!selected) return;
    if (next.kind === 'building') {
      setSelected(null);
      return;
    }
    if (selected.kind === 'floor') {
      setSelected(null);
      return;
    }
    if (selected.floorId !== next.floorId) {
      setSelected(null);
      return;
    }
    if (next.kind === 'room' && selected.roomId !== next.roomId) setSelected(null);
  }

  function setView(raw: unknown): boolean {
    if (disposed) return false;
    const next = validateSchematicView(model, raw);
    if (!next) return false;
    if (viewKey(next) !== viewKey(view)) {
      view = next;
      syncSelectionForView(next);
      invalidate();
    }
    return true;
  }

  function focusAsset(deviceId: unknown): boolean {
    if (disposed || typeof deviceId !== 'string') return false;
    const entry = findDevice(model, deviceId);
    if (!entry) return false;
    view = { kind: 'room', floorId: entry.floor.id, roomId: entry.room.id };
    selected = { kind: 'device', floorId: entry.floor.id, roomId: entry.room.id, deviceId: entry.device.id };
    invalidate();
    return true;
  }

  function pickFloor(floorId: unknown): BuildingPick | null {
    if (disposed || typeof floorId !== 'string') return null;
    if (!findFloor(model, floorId)) return null;
    view = { kind: 'floor', floorId };
    selected = { kind: 'floor', floorId, roomId: null, deviceId: null };
    invalidate();
    return clonePick(selected);
  }

  function pickRoom(floorId: unknown, roomId: unknown): BuildingPick | null {
    if (disposed || typeof floorId !== 'string' || typeof roomId !== 'string') return null;
    if (!findRoom(model, floorId, roomId)) return null;
    view = { kind: 'room', floorId, roomId };
    selected = { kind: 'room', floorId, roomId, deviceId: null };
    invalidate();
    return clonePick(selected);
  }

  function pickDevice(deviceId: unknown): BuildingPick | null {
    if (disposed || typeof deviceId !== 'string') return null;
    const entry = findDevice(model, deviceId);
    if (!entry) return null;
    view = { kind: 'room', floorId: entry.floor.id, roomId: entry.room.id };
    selected = { kind: 'device', floorId: entry.floor.id, roomId: entry.room.id, deviceId: entry.device.id };
    invalidate();
    return clonePick(selected);
  }

  function showEvidence(raw: unknown): BuildingEvidenceResult {
    if (disposed) return closedEvidence();
    const resolved = resolveEvidence(raw as BuildingEvidenceEvent | null | undefined, model, catalog);
    if (isTrustedRoute(resolved) && matchesCatalogRecord(raw, resolved.event)) {
      evidence = { event: resolved.event, resolved };
      invalidate();
      return resolved.result;
    }
    evidence = null;
    invalidate();
    if (resolved.result.status === 'shown') return unmappedMismatch();
    return resolved.result;
  }

  function getSnapshot(): SchematicSnapshot | null {
    if (disposed) return null;
    const floor = view.kind === 'building' ? null : findFloor(model, view.floorId);
    const roomId = view.kind === 'room' ? view.roomId : null;
    let evidenceView: SchematicEvidenceView | null = null;
    let routeKey = '';
    if (evidence && isTrustedRoute(evidence.resolved)) {
      const resolved = evidence.resolved;
      const hopIds = resolved.hopDeviceIds;
      const routeFloorIds = evidenceFloorOrder(model, hopIds).map((floorItem) => floorItem.id);
      routeKey = `${resolved.routeId}|${hopIds.join(',')}|${resolved.points.length}`;
      const base = {
        severity: resolved.severity,
        routeId: resolved.routeId,
        hopIds,
        logicalHops: buildHopInfos(model, hopIds),
        routeFloorIds,
      };
      if (floor) {
        const route = routeViewForFloor(model, floor, resolved);
        evidenceView = {
          ...base,
          pieces: route.pieces,
          continuation: route.continuation,
          onFloor: route.onFloor,
          hasSegment: route.pieces.length > 0,
        };
      } else {
        evidenceView = { ...base, pieces: [], continuation: null, onFloor: false, hasSegment: false };
      }
    }
    const cacheKey = JSON.stringify([
      view,
      selected,
      routeKey,
      floor?.id ?? '',
      evidenceView?.continuation ?? '',
      evidenceView?.pieces.length ?? 0,
    ]);
    if (snapshotCache && snapshotCache.key === cacheKey) return snapshotCache.value;
    const snapshot: SchematicSnapshot = {
      variant: profile.variant,
      modelName: model.name,
      modelTitle: model.title,
      modelNote: model.note,
      view: cloneView(view),
      floor: floor ? layoutFloor(model, floor) : null,
      roomId,
      selected: clonePick(selected),
      overview: view.kind === 'building' ? layoutBuildingOverview(model) : null,
      evidence: evidenceView,
    };
    snapshotCache = { key: cacheKey, value: snapshot };
    return snapshot;
  }

  return {
    getView: () => cloneView(view),
    getModel: () => model,
    getDemoEvents: () => catalog,
    getSelected: () => clonePick(selected),
    setView,
    focusAsset,
    pickFloor,
    pickRoom,
    pickDevice,
    showEvidence,
    getSnapshot,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      view = { kind: 'building' };
      selected = null;
      evidence = null;
      snapshotCache = null;
    },
    isDisposed: () => disposed,
  };
}
