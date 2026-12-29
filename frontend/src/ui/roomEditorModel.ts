/**
 * Pure state model for the room layout editor. Keeps the stored records (stable ids, kinds,
 * exact x/z and asset bindings) separate from their nearest grid slot, so a grid view or an
 * unrelated edit never rewrites, drops or merges saved components.
 */
import type { ComponentKind, RoomComponent } from '../scene/componentKinds';

export const COLS = 8;
export const ROWS = 6;
export const ROOM_W = 12;
export const ROOM_D = 10;
export const GRID_SIZE = COLS * ROWS;
export const MAX_COMPONENTS = 64;

export interface EditorState {
  /** Stored records in their original order; unmodified records keep exact values. */
  readonly records: readonly RoomComponent[];
  /** Grid slot per record id; null when the stored position is outside the room. */
  readonly placements: ReadonlyMap<string, number | null>;
  readonly selectedId: string | null;
  /** True while the selected record is waiting for an empty destination slot. */
  readonly moving: boolean;
}

export interface EditResult {
  state: EditorState;
  ok: boolean;
  error?: string;
}

export interface SlotAddress {
  /** 1-based row and column for people. */
  row: number;
  col: number;
}

/** Grid slot → room coordinates, so the scene and the editor agree. */
export function slotPosition(index: number): { x: number; z: number } {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  const cellW = ROOM_W / COLS;
  const cellD = ROOM_D / ROWS;
  return {
    x: Number((-ROOM_W / 2 + cellW * (col + 0.5)).toFixed(2)),
    z: Number((-ROOM_D / 2 + cellD * (row + 0.5)).toFixed(2)),
  };
}

export function slotAddress(slot: number): SlotAddress {
  return { row: Math.floor(slot / COLS) + 1, col: (slot % COLS) + 1 };
}

/**
 * Nearest grid slot for stored coordinates. Legal boundary coordinates (+6, +5) belong to the
 * edge slot instead of rounding out of range; only points outside the room have no slot.
 */
export function slotForPosition(x: number, z: number): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  if (x < -ROOM_W / 2 || x > ROOM_W / 2 || z < -ROOM_D / 2 || z > ROOM_D / 2) return null;
  const col = Math.min(COLS - 1, Math.max(0, Math.round((x + ROOM_W / 2) / (ROOM_W / COLS) - 0.5)));
  const row = Math.min(ROWS - 1, Math.max(0, Math.round((z + ROOM_D / 2) / (ROOM_D / ROWS) - 0.5)));
  return row * COLS + col;
}

export function createEditorState(components: readonly RoomComponent[] = []): EditorState {
  const records = components.map((component) => ({ ...component }));
  const placements = new Map<string, number | null>();
  for (const record of records) placements.set(record.id, slotForPosition(record.x, record.z));
  return { records, placements, selectedId: null, moving: false };
}

export function recordById(state: EditorState, id: string | null): RoomComponent | undefined {
  if (id === null) return undefined;
  return state.records.find((record) => record.id === id);
}

export function slotOccupants(state: EditorState, slot: number): RoomComponent[] {
  return state.records.filter((record) => state.placements.get(record.id) === slot);
}

export function selectRecord(state: EditorState, id: string): EditorState {
  if (!recordById(state, id)) return state;
  if (state.selectedId === id && !state.moving) return state;
  return { ...state, selectedId: id, moving: false };
}

/** Clicking an occupied slot selects one of its records; co-located records stay in the picker. */
export function selectSlot(state: EditorState, slot: number): EditorState {
  const occupants = slotOccupants(state, slot);
  if (occupants.length === 0) return state;
  const current = occupants.find((record) => record.id === state.selectedId);
  return { ...state, selectedId: (current ?? occupants[0]).id, moving: false };
}

export function beginMove(state: EditorState): EditorState {
  if (!state.selectedId || !recordById(state, state.selectedId)) return state;
  return state.moving ? state : { ...state, moving: true };
}

export function cancelMove(state: EditorState): EditorState {
  return state.moving ? { ...state, moving: false } : state;
}

export function setBinding(state: EditorState, id: string, assetId: string | null): EditorState {
  const value = assetId || null;
  const index = state.records.findIndex((record) => record.id === id);
  if (index === -1 || state.records[index].asset_id === value) return state;
  const records = [...state.records];
  records[index] = { ...records[index], asset_id: value };
  return { ...state, records };
}

export function addRecord(state: EditorState, slot: number, kind: ComponentKind, id: string): EditResult {
  if (!Number.isInteger(slot) || slot < 0 || slot >= GRID_SIZE) {
    return { state, ok: false, error: 'Choose a grid slot.' };
  }
  if (state.records.length >= MAX_COMPONENTS) {
    return { state, ok: false, error: `A space can hold at most ${MAX_COMPONENTS} devices. Remove one before adding another.` };
  }
  if (!id || recordById(state, id)) {
    return { state, ok: false, error: 'Could not create a unique component id. Try again.' };
  }
  const occupants = slotOccupants(state, slot);
  if (occupants.length > 0) {
    return { state, ok: false, error: 'That slot already holds a device.' };
  }
  const point = slotPosition(slot);
  const placements = new Map(state.placements);
  placements.set(id, slot);
  return {
    state: {
      records: [...state.records, { id, kind, x: point.x, z: point.z, asset_id: null }],
      placements,
      selectedId: id,
      moving: false,
    },
    ok: true,
  };
}

/**
 * Explicit move of the selected record to an empty slot. Only this record gets snapped new
 * coordinates; its id, kind, binding and list position (and every other record) stay intact.
 */
export function moveSelectedTo(state: EditorState, slot: number): EditResult {
  if (!state.moving || !state.selectedId) {
    return { state, ok: false, error: 'Choose Move selected first.' };
  }
  if (!Number.isInteger(slot) || slot < 0 || slot >= GRID_SIZE) {
    return { state, ok: false, error: 'Choose a grid slot.' };
  }
  const selected = recordById(state, state.selectedId);
  if (!selected) return { state, ok: false, error: 'The selected device is no longer here.' };

  const currentSlot = state.placements.get(selected.id) ?? null;
  if (slot === currentSlot) {
    return { state: { ...state, moving: false }, ok: true };
  }
  const occupant = slotOccupants(state, slot).find((record) => record.id !== selected.id);
  if (occupant) {
    const address = slotAddress(slot);
    return {
      state,
      ok: false,
      error: `Row ${address.row}, column ${address.col} is occupied by ${occupant.kind} (${occupant.id}). Choose an empty slot or cancel the move.`,
    };
  }
  const point = slotPosition(slot);
  const index = state.records.findIndex((record) => record.id === selected.id);
  const records = [...state.records];
  records[index] = { ...selected, x: point.x, z: point.z };
  const placements = new Map(state.placements);
  placements.set(selected.id, slot);
  return { state: { records, placements, selectedId: selected.id, moving: false }, ok: true };
}

export function removeSelected(state: EditorState): { state: EditorState; removed?: RoomComponent } {
  const selected = recordById(state, state.selectedId);
  if (!selected) return { state };
  const placements = new Map(state.placements);
  placements.delete(selected.id);
  return {
    state: {
      records: state.records.filter((record) => record.id !== selected.id),
      placements,
      selectedId: null,
      moving: false,
    },
    removed: selected,
  };
}

export function clearRecords(state: EditorState): EditorState {
  if (state.records.length === 0) return state;
  return { records: [], placements: new Map(), selectedId: null, moving: false };
}

/** Ordered payload for create/update: untouched records keep their exact stored values. */
export function serializeComponents(state: EditorState): RoomComponent[] {
  return state.records.map((record) => ({
    id: record.id,
    kind: record.kind,
    x: record.x,
    z: record.z,
    asset_id: record.asset_id,
  }));
}

export function editorCounts(state: EditorState): {
  total: number;
  bound: number;
  usedSlots: number;
  sharedSlots: number;
  offGrid: number;
} {
  const perSlot = new Map<number, number>();
  let offGrid = 0;
  let bound = 0;
  for (const record of state.records) {
    if (record.asset_id) bound += 1;
    const slot = state.placements.get(record.id) ?? null;
    if (slot === null) offGrid += 1;
    else perSlot.set(slot, (perSlot.get(slot) ?? 0) + 1);
  }
  const sharedSlots = [...perSlot.values()].filter((count) => count > 1).length;
  return { total: state.records.length, bound, usedSlots: perSlot.size, sharedSlots, offGrid };
}
