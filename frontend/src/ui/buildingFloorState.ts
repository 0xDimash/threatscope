/**
 * Pure floor navigation state for the standalone floor picker (buildingFloorPicker.ts).
 *
 * Model order is the only order the picker trusts: index 0 is the first floor in `model.floors`
 * (the "previous"/lower end) and the last index is the final floor (the "next"/higher end). No
 * floor numbers or names are invented; every label comes from the parsed BuildingModel, and
 * malformed or duplicate floor IDs are dropped (the first entry wins).
 *
 * Overview is a toggle: from a floor/room view it targets the whole building; when the whole
 * building is already shown it returns to the last valid floor seen, or, when none is remembered
 * (or it no longer exists), the first floor in model order. A view whose floor ID is missing or
 * unknown degrades to overview and never produces an out-of-range step.
 */
import type { BuildingModel, BuildingView } from './buildingData';

export interface FloorEntry {
  readonly id: string;
  readonly name: string;
  /** Position in sanitized model order; 0 is the first floor entry. */
  readonly index: number;
}

export interface FloorStep {
  /** Floor view for this step, or null when the step is disabled. */
  readonly view: { kind: 'floor'; floorId: string } | null;
  readonly floorId: string | null;
  readonly label: string | null;
  readonly disabled: boolean;
}

export type FloorPickerMode = 'empty' | 'overview' | 'floor';

export interface FloorPickerState {
  readonly floors: readonly FloorEntry[];
  readonly mode: FloorPickerMode;
  /** True while the whole-building view is shown (also true for an empty model). */
  readonly overview: boolean;
  /** Active floor, or null in overview/empty. */
  readonly floorId: string | null;
  readonly floorIndex: number;
  readonly floorLabel: string | null;
  /** Room name when the view is a room with a known room on the active floor. */
  readonly roomLabel: string | null;
  /** Visible current context: "Whole building", the floor name, or "Floor · Room". */
  readonly contextLabel: string;
  /** Floor the overview toggle returns to; null only when the model has no valid floors. */
  readonly resumeFloorId: string | null;
  readonly resumeFloorLabel: string | null;
  readonly previous: FloorStep;
  readonly next: FloorStep;
}

export type FloorPickerAction =
  | { readonly type: 'floor'; readonly floorId: string }
  | { readonly type: 'previous' }
  | { readonly type: 'next' }
  | { readonly type: 'overview' };

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Valid, unique floors in model order. Invalid IDs are dropped, duplicate IDs keep the first entry. */
export function sanitizeFloors(model: BuildingModel | null | undefined): FloorEntry[] {
  const rawFloors: unknown = record(model)?.floors;
  if (!Array.isArray(rawFloors)) return [];
  const seen = new Set<string>();
  const floors: FloorEntry[] = [];
  for (const item of rawFloors) {
    const raw = record(item);
    if (!raw) continue;
    const id = text(raw.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    floors.push({ id, name: text(raw.name) ?? id, index: floors.length });
  }
  return floors;
}

function findRoomName(model: BuildingModel | null | undefined, floorId: string, roomId: string): string | null {
  const rawFloors: unknown = record(model)?.floors;
  if (!Array.isArray(rawFloors)) return null;
  for (const item of rawFloors) {
    const floor = record(item);
    if (!floor || text(floor.id) !== floorId) continue;
    if (!Array.isArray(floor.rooms)) return null;
    for (const roomItem of floor.rooms) {
      const room = record(roomItem);
      if (room && text(room.id) === roomId) return text(room.name);
    }
    return null;
  }
  return null;
}

type CurrentView = { kind: 'overview' } | { kind: 'floor'; index: number; roomName: string | null };

function normalizeView(
  model: BuildingModel | null | undefined,
  floors: readonly FloorEntry[],
  view: BuildingView | null | undefined,
): CurrentView {
  const raw = record(view);
  const kind = text(raw?.kind);
  if (kind !== 'floor' && kind !== 'room') return { kind: 'overview' };
  const floorId = text(raw?.floorId);
  const index = floorId ? floors.findIndex((floor) => floor.id === floorId) : -1;
  if (index < 0) return { kind: 'overview' };
  const roomId = kind === 'room' ? text(raw?.roomId) : null;
  const roomName = roomId ? findRoomName(model, floors[index].id, roomId) : null;
  return { kind: 'floor', index, roomName };
}

function step(floors: readonly FloorEntry[], index: number): FloorStep {
  const target = index >= 0 && index < floors.length ? floors[index] : null;
  if (!target) return { view: null, floorId: null, label: null, disabled: true };
  return { view: { kind: 'floor', floorId: target.id }, floorId: target.id, label: target.name, disabled: false };
}

/**
 * Derive the picker state from the model, the current view and the last valid floor the picker
 * remembers. Pure: same inputs always give the same state; never throws on malformed input.
 */
export function deriveFloorState(
  model: BuildingModel | null | undefined,
  view: BuildingView | null | undefined,
  lastFloorId: string | null = null,
): FloorPickerState {
  const floors = sanitizeFloors(model);
  const current = normalizeView(model, floors, view);
  if (current.kind === 'floor' && floors.length > 0) {
    const floor = floors[current.index];
    return {
      floors,
      mode: 'floor',
      overview: false,
      floorId: floor.id,
      floorIndex: floor.index,
      floorLabel: floor.name,
      roomLabel: current.roomName,
      contextLabel: current.roomName ? `${floor.name} · ${current.roomName}` : floor.name,
      resumeFloorId: floor.id,
      resumeFloorLabel: floor.name,
      previous: step(floors, floor.index - 1),
      next: step(floors, floor.index + 1),
    };
  }
  const remembered = lastFloorId ? floors.findIndex((floor) => floor.id === lastFloorId) : -1;
  const resume = floors.length > 0 ? floors[remembered >= 0 ? remembered : 0] : null;
  return {
    floors,
    mode: floors.length > 0 ? 'overview' : 'empty',
    overview: true,
    floorId: null,
    floorIndex: -1,
    floorLabel: null,
    roomLabel: null,
    contextLabel: 'Whole building',
    resumeFloorId: resume ? resume.id : null,
    resumeFloorLabel: resume ? resume.name : null,
    previous: step(floors, -1),
    next: step(floors, -1),
  };
}

/**
 * Resolve one picker action to the view to activate, or null when the action is disabled,
 * unknown or the model has no valid floors. Bounds are clamped: first/last floor steps and
 * steps from overview return null instead of an out-of-range floor.
 */
export function floorActionTarget(
  model: BuildingModel | null | undefined,
  view: BuildingView | null | undefined,
  lastFloorId: string | null,
  action: FloorPickerAction,
): BuildingView | null {
  const state = deriveFloorState(model, view, lastFloorId);
  if (state.mode === 'empty') return null;
  if (action.type === 'overview') {
    if (!state.overview) return { kind: 'building' };
    return state.resumeFloorId ? { kind: 'floor', floorId: state.resumeFloorId } : null;
  }
  if (action.type === 'previous') return state.previous.view;
  if (action.type === 'next') return state.next.view;
  return state.floors.some((floor) => floor.id === action.floorId) ? { kind: 'floor', floorId: action.floorId } : null;
}
