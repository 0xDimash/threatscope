/**
 * Space editor dialog: name the room, then place components on a grid and bind them to
 * inventory assets. Used both to create a space and to edit one — same layout, prefilled from
 * the stored components. A component here is a 3D device the room scene renders.
 * Persistence (backend first, local cache second) lives in `spaces.ts`.
 */
import { fetchInventory } from '../data';
import { COMPONENT_KINDS, type ComponentKind, type RoomComponent } from '../scene/componentKinds';
import { focusOpener, restoreFocus, trapFocus } from './dom';
import { showNotice } from './notice';
import {
  COLS,
  GRID_SIZE,
  MAX_COMPONENTS,
  ROWS,
  addRecord,
  beginMove,
  cancelMove,
  clearRecords,
  createEditorState,
  editorCounts,
  moveSelectedTo,
  recordById,
  removeSelected,
  selectRecord,
  selectSlot,
  serializeComponents,
  setBinding,
  slotAddress,
  slotOccupants,
  slotPosition,
  type EditorState,
} from './roomEditorModel';
import { MAX_TITLE, createSpace, updateSpace, type SpaceDef } from './spaces';
import './roomBuilder.css';

export interface SpaceEditorCallbacks {
  /** Present when editing an existing space. */
  space?: SpaceDef;
  onSaved(spaceId: string): void;
}

const KINDS = Object.keys(COMPONENT_KINDS) as ComponentKind[];
const KIND_SHORT: Record<ComponentKind, string> = {
  rack: 'Rack',
  switch: 'Switch',
  pc: 'PC',
  monitor: 'Monitor',
  nas: 'NAS',
  cam: 'Cam',
  iot: 'IoT',
};

const START: Array<[number, ComponentKind]> = [
  [11, 'rack'],
  [12, 'pc'],
  [19, 'pc'],
  [20, 'nas'],
];

let sequence = 0;
function nextComponentId(): string {
  sequence += 1;
  return `comp-${Date.now().toString(36)}-${sequence}`;
}

function span(className: string, text: string): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}

export function openSpaceEditor(root: HTMLElement, callbacks: SpaceEditorCallbacks): void {
  const opener = focusOpener();
  const editing = callbacks.space;
  const initialRecords: RoomComponent[] = editing
    ? (editing.components ?? [])
    : START.map(([slot, kind]) => {
        const point = slotPosition(slot);
        return { id: nextComponentId(), kind, x: point.x, z: point.z, asset_id: null };
      });
  let state: EditorState = createEditorState(initialRecords);
  let brush: ComponentKind = 'pc';
  let rovingSlot = 0;
  let saving = false;
  let undo: { state: EditorState; message: string } | null = null;
  let inventoryState: 'loading' | 'ready' | 'error' = 'loading';
  let inventoryAssets: Array<{ id: string; name: string }> = [];
  const inventoryNames = new Map<string, string>();

  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal wide room-builder-modal" role="dialog" aria-modal="true" aria-label="${editing ? 'Edit space' : 'New space'}">
      <div class="modal-head">
        <h2>${editing ? 'Edit space' : 'New space'}</h2>
        <button type="button" class="modal-close" aria-label="Close">×</button>
      </div>
      <p class="modal-note">${
        editing
          ? 'Rename the room, bind devices, or explicitly move them. Untouched devices keep their exact saved positions.'
          : 'Pick a component type, choose an empty grid slot, then bind it to an asset.'
      }</p>

      <label class="field room-name-field">
        <span class="field-label">Name</span>
        <input class="field-input" type="text" maxlength="${MAX_TITLE}" placeholder="e.g. HQ · floor 3" />
      </label>

      <div class="room-builder">
        <aside class="room-side" aria-label="Component tools">
          <div class="room-block">
            <span class="field-label" id="room-palette-label">Add component</span>
            <div class="room-palette" role="group" aria-labelledby="room-palette-label"></div>
            <p class="room-palette-hint">Pick a type, then choose an empty grid slot.</p>
          </div>
          <div class="room-block">
            <div class="room-records-head">
              <span class="field-label" id="room-records-label">Devices</span>
              <span class="room-records-count">0 / ${MAX_COMPONENTS}</span>
            </div>
            <div class="room-records" role="group" aria-labelledby="room-records-label"></div>
          </div>
          <button type="button" class="btn-ghost room-clear">Clear all devices</button>
        </aside>

        <section class="room-stage" aria-label="Room grid and selected device">
          <div class="room-grid-wrap">
            <div class="room-grid" role="group" aria-label="Room grid, ${COLS} columns by ${ROWS} rows"></div>
            <p class="room-grid-guide"></p>
          </div>
          <div class="room-summary">
            <div class="room-count">0 devices · 0 bound</div>
          </div>
          <div class="room-undo-bar" hidden>
            <span class="room-undo-text"></span>
            <button type="button" class="btn-ghost room-undo-btn">Undo</button>
          </div>
          <p class="room-status" role="status" aria-live="polite"></p>
          <div class="room-selection" aria-live="polite">
            <p class="room-selection-empty">No device selected. Choose one on the grid or in the devices list.</p>
            <div class="room-selection-body" hidden>
              <div class="room-selection-head">
                <strong class="room-selection-name"></strong>
                <span class="room-selection-id"></span>
              </div>
              <p class="room-selection-line room-selection-coords"></p>
              <p class="room-selection-line room-selection-binding"></p>
              <div class="room-selection-notes"></div>
            </div>
          </div>
          <label class="field room-asset-field">
            <span class="field-label">Asset binding</span>
            <select class="field-input room-asset" disabled></select>
          </label>
          <p class="room-asset-status" aria-live="polite">Loading inventory…</p>
          <div class="room-edit-actions">
            <button type="button" class="btn-ghost room-move" disabled>Move selected</button>
            <button type="button" class="btn-ghost room-cancel-move" hidden>Cancel move</button>
            <button type="button" class="btn-ghost room-remove" disabled>Remove selected</button>
          </div>
        </section>
      </div>

      <div class="modal-error" role="alert" hidden></div>
      <div class="modal-actions">
        <button type="button" class="btn-ghost" data-action="cancel">Cancel</button>
        <button type="button" class="btn-solid" data-action="create" disabled>${
          editing ? 'Save changes' : 'Create space'
        }</button>
      </div>
    </div>
  `;
  root.append(modal);

  const panel = modal.querySelector<HTMLElement>('.room-builder-modal')!;
  const input = modal.querySelector<HTMLInputElement>('.room-name-field .field-input')!;
  const error = modal.querySelector<HTMLElement>('.modal-error')!;
  const closeBtn = modal.querySelector<HTMLButtonElement>('.modal-close')!;
  const cancelBtn = modal.querySelector<HTMLButtonElement>('[data-action="cancel"]')!;
  const createBtn = modal.querySelector<HTMLButtonElement>('[data-action="create"]')!;
  const palette = modal.querySelector<HTMLElement>('.room-palette')!;
  const grid = modal.querySelector<HTMLElement>('.room-grid')!;
  const gridGuide = modal.querySelector<HTMLElement>('.room-grid-guide')!;
  const recordsEl = modal.querySelector<HTMLElement>('.room-records')!;
  const recordsCount = modal.querySelector<HTMLElement>('.room-records-count')!;
  const count = modal.querySelector<HTMLElement>('.room-count')!;
  const statusEl = modal.querySelector<HTMLElement>('.room-status')!;
  const undoBar = modal.querySelector<HTMLElement>('.room-undo-bar')!;
  const undoText = modal.querySelector<HTMLElement>('.room-undo-text')!;
  const undoBtn = modal.querySelector<HTMLButtonElement>('.room-undo-btn')!;
  const selectionEmpty = modal.querySelector<HTMLElement>('.room-selection-empty')!;
  const selectionBody = modal.querySelector<HTMLElement>('.room-selection-body')!;
  const selectionName = modal.querySelector<HTMLElement>('.room-selection-name')!;
  const selectionId = modal.querySelector<HTMLElement>('.room-selection-id')!;
  const selectionCoords = modal.querySelector<HTMLElement>('.room-selection-coords')!;
  const selectionBinding = modal.querySelector<HTMLElement>('.room-selection-binding')!;
  const selectionNotes = modal.querySelector<HTMLElement>('.room-selection-notes')!;
  const assetSelect = modal.querySelector<HTMLSelectElement>('.room-asset')!;
  const assetStatus = modal.querySelector<HTMLElement>('.room-asset-status')!;
  const moveBtn = modal.querySelector<HTMLButtonElement>('.room-move')!;
  const cancelMoveBtn = modal.querySelector<HTMLButtonElement>('.room-cancel-move')!;
  const removeBtn = modal.querySelector<HTMLButtonElement>('.room-remove')!;
  const clearBtn = modal.querySelector<HTMLButtonElement>('.room-clear')!;
  const saveLabel = editing ? 'Save changes' : 'Create space';

  if (editing) {
    input.value = editing.title;
  }

  let closed = false;
  let routeClosed = false;
  const close = (fromRoute = false): void => {
    if (closed) return;
    if (saving && !fromRoute) return;
    closed = true;
    routeClosed ||= fromRoute;
    stopTrap();
    modal.remove();
    if (!fromRoute) restoreFocus(opener);
  };
  const stopTrap = trapFocus(panel, (reason) => close(reason === 'route'));

  const setStatus = (message: string, tone: 'info' | 'error' = 'info'): void => {
    statusEl.textContent = message;
    statusEl.classList.toggle('is-error', tone === 'error');
  };

  const setInventoryStatus = (): void => {
    if (inventoryState === 'loading') {
      assetStatus.textContent = 'Loading inventory…';
    } else if (inventoryState === 'error') {
      assetStatus.textContent = 'Inventory unavailable. Saved bindings stay visible and unchanged; you can still edit or save.';
    } else if (inventoryAssets.length === 0) {
      assetStatus.textContent = 'Inventory is empty. Devices can stay unbound; saved bindings remain visible.';
    } else {
      assetStatus.textContent = `${inventoryAssets.length} inventory assets available. Saved bindings not in inventory stay visible.`;
    }
  };

  const hasAssetOption = (id: string): boolean =>
    [...assetSelect.options].some((option) => option.value === id);
  const addAssetOption = (id: string, label: string): void => {
    if (hasAssetOption(id)) return;
    const option = document.createElement('option');
    option.value = id;
    option.textContent = label;
    assetSelect.append(option);
  };
  const missingBindingLabel = (id: string): string => {
    if (inventoryState === 'loading') return `${id} (loading inventory…)`;
    if (inventoryState === 'error') return `${id} (inventory unavailable)`;
    return `${id} (not in inventory)`;
  };
  const bindingLabel = (assetId: string | null): string => {
    if (!assetId) return 'Not bound to an asset';
    const name = inventoryNames.get(assetId);
    return name ? `${name} · ${assetId}` : missingBindingLabel(assetId);
  };

  const rebuildAssetOptions = (): void => {
    const previous = assetSelect.value;
    const options: HTMLOptionElement[] = [];
    const unbound = document.createElement('option');
    unbound.value = '';
    unbound.textContent = 'Not bound to an asset';
    options.push(unbound);
    for (const asset of inventoryAssets) {
      const option = document.createElement('option');
      option.value = asset.id;
      option.textContent = `${asset.name} · ${asset.id}`;
      options.push(option);
    }
    const unknown = new Set<string>();
    for (const record of state.records) {
      if (record.asset_id && !inventoryNames.has(record.asset_id)) unknown.add(record.asset_id);
    }
    for (const id of [...unknown].sort((a, b) => a.localeCompare(b))) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = missingBindingLabel(id);
      options.push(option);
    }
    assetSelect.replaceChildren(...options);
    assetSelect.value = previous;
  };

  const syncPalette = (): void => {
    for (const [kind, button] of brushes) {
      button.classList.toggle('active', kind === brush);
      button.setAttribute('aria-pressed', String(kind === brush));
    }
  };

  // palette
  const brushes = new Map<ComponentKind, HTMLButtonElement>();
  for (const kind of KINDS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'room-palette-btn';
    button.dataset.kind = kind;
    button.textContent = COMPONENT_KINDS[kind].label;
    button.addEventListener('click', () => {
      if (saving) return;
      brush = kind;
      syncPalette();
      setStatus('');
      paint();
    });
    brushes.set(kind, button);
    palette.append(button);
  }
  syncPalette();

  void fetchInventory()
    .then((inventory) => {
      if (!panel.isConnected) return;
      inventoryState = 'ready';
      inventoryAssets = [...inventory.assets]
        .map((asset) => ({ id: asset.id, name: asset.name }))
        .sort((a, b) => a.name.localeCompare(b.name));
      inventoryNames.clear();
      for (const asset of inventoryAssets) inventoryNames.set(asset.id, asset.name);
      rebuildAssetOptions();
      setInventoryStatus();
      paint();
    })
    .catch(() => {
      if (!panel.isConnected) return;
      inventoryState = 'error';
      rebuildAssetOptions();
      setInventoryStatus();
      paint();
    });

  // grid cells (roving tabindex, reusable nodes so focus survives repaints)
  const cells: HTMLButtonElement[] = [];
  let syncingRoving = false;
  const setRoving = (slot: number): void => {
    rovingSlot = Math.min(GRID_SIZE - 1, Math.max(0, slot));
    cells.forEach((cell, index) => {
      cell.tabIndex = index === rovingSlot ? 0 : -1;
    });
  };
  const focusCell = (slot: number): void => {
    setRoving(slot);
    cells[rovingSlot]?.focus({ preventScroll: true });
  };

  const addAtSlot = (slot: number): void => {
    const result = addRecord(state, slot, brush, nextComponentId());
    if (!result.ok) {
      setStatus(result.error ?? 'Could not add the device.', 'error');
      paint();
      return;
    }
    state = result.state;
    undo = null;
    rovingSlot = slot;
    const address = slotAddress(slot);
    setStatus(`Added ${COMPONENT_KINDS[brush].label} at row ${address.row}, column ${address.col}.`);
    paint();
  };

  const moveAtSlot = (slot: number): void => {
    const item = recordById(state, state.selectedId);
    const result = moveSelectedTo(state, slot);
    if (!result.ok) {
      setStatus(result.error ?? 'Choose an empty slot.', 'error');
      paint();
      return;
    }
    const changed = result.state !== state && item && recordById(result.state, item.id);
    state = result.state;
    if (changed) undo = null;
    rovingSlot = slot;
    const address = slotAddress(slot);
    const moved = recordById(state, state.selectedId);
    setStatus(
      changed && moved
        ? `Moved ${COMPONENT_KINDS[moved.kind].label} to row ${address.row}, column ${address.col}. Its ID and binding are unchanged.`
        : 'Move cancelled. The device stays at its original position.',
    );
    paint();
  };

  const handleCell = (slot: number): void => {
    if (saving) return;
    rovingSlot = slot;
    const occupants = slotOccupants(state, slot);
    if (state.moving) {
      moveAtSlot(slot);
      return;
    }
    if (occupants.length > 0) {
      state = selectSlot(state, slot);
      setStatus('');
      paint();
    } else {
      addAtSlot(slot);
    }
  };

  for (let slot = 0; slot < GRID_SIZE; slot += 1) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'room-cell';
    cell.dataset.slot = String(slot);
    cell.addEventListener('click', () => handleCell(slot));
    cell.addEventListener('focus', () => {
      if (!syncingRoving) setRoving(slot);
    });
    cells.push(cell);
    grid.append(cell);
  }
  setRoving(rovingSlot);

  grid.addEventListener('keydown', (event) => {
    const target = event.target instanceof HTMLElement ? event.target.closest<HTMLButtonElement>('.room-cell') : null;
    if (!target) return;
    const index = Number(target.dataset.slot);
    const row = Math.floor(index / COLS);
    const col = index % COLS;
    let next: number | null = null;
    if ((event.key === 'Home' || event.key === 'End') && (event.ctrlKey || event.metaKey)) {
      next = event.key === 'Home' ? 0 : GRID_SIZE - 1;
    } else if (event.key === 'ArrowLeft') next = row * COLS + Math.max(0, col - 1);
    else if (event.key === 'ArrowRight') next = row * COLS + Math.min(COLS - 1, col + 1);
    else if (event.key === 'ArrowUp') next = Math.max(0, row - 1) * COLS + col;
    else if (event.key === 'ArrowDown') next = Math.min(ROWS - 1, row + 1) * COLS + col;
    else if (event.key === 'Home') next = row * COLS;
    else if (event.key === 'End') next = row * COLS + COLS - 1;
    if (next === null) return;
    event.preventDefault();
    syncingRoving = true;
    focusCell(next);
    syncingRoving = false;
  });

  const syncBinding = (): void => {
    const item = recordById(state, state.selectedId);
    assetSelect.disabled = !item || saving;
    if (!item) {
      assetSelect.value = '';
      return;
    }
    if (item.asset_id && !hasAssetOption(item.asset_id)) {
      addAssetOption(item.asset_id, missingBindingLabel(item.asset_id));
    }
    assetSelect.value = item.asset_id ?? '';
  };

  const renderSelection = (): void => {
    const item = recordById(state, state.selectedId);
    selectionEmpty.hidden = Boolean(item);
    selectionBody.hidden = !item;
    selectionNotes.replaceChildren();
    if (!item) return;
    const slot = state.placements.get(item.id) ?? null;
    const address = slot === null ? null : slotAddress(slot);
    const center = slot === null ? null : slotPosition(slot);
    const centered = Boolean(center && item.x === center.x && item.z === center.z);
    selectionName.textContent = COMPONENT_KINDS[item.kind].label;
    selectionId.textContent = `ID ${item.id}`;
    selectionCoords.textContent = `x ${item.x}, z ${item.z} · ${
      address ? `row ${address.row}, column ${address.col}` : 'off-grid'
    }${center && !centered ? ' · exact saved position' : ''}`;
    selectionBinding.textContent = `Binding: ${bindingLabel(item.asset_id)}`;

    const notes: Array<{ text: string; warn?: boolean }> = [];
    if (slot === null) {
      notes.push({
        text: 'Off-grid: kept at its exact saved position and never dropped. Use Move selected to place it on the grid.',
        warn: true,
      });
    } else if (!centered) {
      notes.push({ text: 'Exact position kept (not a grid centre). Viewing or binding does not snap it; moving snaps to the chosen slot centre.' });
    }
    const sameSlot = slot === null ? 0 : slotOccupants(state, slot).length;
    if (sameSlot > 1) {
      notes.push({
        text: `Shares this slot with ${sameSlot - 1} other device${sameSlot - 1 === 1 ? '' : 's'}; all ${sameSlot} records are kept separately in the devices list.`,
      });
    }
    if (item.asset_id && inventoryState === 'ready' && !inventoryNames.has(item.asset_id)) {
      notes.push({ text: `Saved binding ${item.asset_id} is not in the current inventory and stays visible.` });
    }
    if (state.moving) {
      notes.push({ text: 'Move mode: choose an empty slot in the grid. Occupied slots are refused; Cancel move keeps the original position.' });
    }
    for (const note of notes) {
      const element = document.createElement('p');
      element.className = `room-selection-note${note.warn ? ' warn' : ''}`;
      element.textContent = note.text;
      selectionNotes.append(element);
    }
  };

  const renderRecords = (): void => {
    const active = document.activeElement instanceof HTMLElement && recordsEl.contains(document.activeElement)
      ? document.activeElement.dataset.recordId ?? null
      : null;
    recordsEl.replaceChildren();
    recordsCount.textContent = `${state.records.length} / ${MAX_COMPONENTS}`;
    if (state.records.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'room-records-empty';
      empty.textContent = 'No devices yet. Pick a type and click an empty grid slot.';
      recordsEl.append(empty);
      return;
    }
    for (const record of state.records) {
      const slot = state.placements.get(record.id) ?? null;
      const address = slot === null ? null : slotAddress(slot);
      const occupants = slot === null ? 0 : slotOccupants(state, slot).length;
      const isSelected = record.id === state.selectedId;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `room-record${isSelected ? ' selected' : ''}`;
      button.dataset.recordId = record.id;
      button.setAttribute('aria-pressed', String(isSelected));
      const flags: string[] = [];
      if (occupants > 1) flags.push('shared slot');
      if (slot === null) flags.push('off-grid');
      const meta = `${record.id} · x ${record.x}, z ${record.z} · ${
        address ? `row ${address.row}, column ${address.col}` : 'off-grid'
      } · ${bindingLabel(record.asset_id)}`;
      button.append(span('room-record-name', COMPONENT_KINDS[record.kind].label), span('room-record-meta', meta));
      if (flags.length > 0) {
        const flagRow = document.createElement('span');
        flagRow.className = 'room-record-flags';
        for (const flag of flags) {
          flagRow.append(span(`room-flag${flag === 'off-grid' ? ' warn' : ''}`, flag));
        }
        button.append(flagRow);
      }
      const flagText = flags.length > 0 ? `, ${flags.join(', ')}` : '';
      button.setAttribute(
        'aria-label',
        `${COMPONENT_KINDS[record.kind].label}, ${record.id}, x ${record.x}, z ${record.z}, ${
          address ? `row ${address.row}, column ${address.col}` : 'off grid'
        }, ${bindingLabel(record.asset_id)}${flagText}, select device`,
      );
      button.addEventListener('click', () => {
        if (saving) return;
        state = selectRecord(state, record.id);
        if (slot !== null) rovingSlot = slot;
        setStatus('');
        paint();
      });
      recordsEl.append(button);
    }
    if (active) {
      const next = [...recordsEl.querySelectorAll<HTMLButtonElement>('.room-record')].find(
        (button) => button.dataset.recordId === active,
      );
      next?.focus({ preventScroll: true });
    }
  };

  const paint = (): void => {
    const counts = editorCounts(state);
    const selected = recordById(state, state.selectedId);
    const selectedSlot = selected ? state.placements.get(selected.id) ?? null : null;

    let summary = `${counts.total} device${counts.total === 1 ? '' : 's'} · ${counts.bound} bound`;
    if (counts.sharedSlots > 0) summary += ` · ${counts.sharedSlots} shared slot${counts.sharedSlots === 1 ? '' : 's'}`;
    if (counts.offGrid > 0) summary += ` · ${counts.offGrid} off-grid`;
    count.textContent = summary;

    grid.classList.toggle('is-moving', state.moving);
    gridGuide.textContent = state.moving
      ? 'Move mode: choose an empty slot as the new position. Occupied slots are refused; Cancel move or Escape keeps the original position unchanged.'
      : 'Click an empty slot to add the selected component type, or a filled slot to select its device. Arrow keys move between slots; Home/End go to row ends, Ctrl+Home/End to grid ends.';

    cells.forEach((cell, slot) => {
      const occupants = slotOccupants(state, slot);
      const selectedHere = Boolean(selected && selectedSlot === slot);
      const display = selectedHere && selected ? selected : occupants[0];
      const address = slotAddress(slot);
      cell.classList.toggle('filled', occupants.length > 0);
      cell.classList.toggle('selected', selectedHere);
      cell.replaceChildren();
      if (display) {
        cell.append(span('room-cell-label', KIND_SHORT[display.kind]));
        if (occupants.length > 1) {
          cell.append(span('room-cell-badge', `×${occupants.length}`));
        }
      }
      const base = `Row ${address.row}, column ${address.col}`;
      let label: string;
      if (occupants.length === 0) {
        label = `${base}, empty slot, ${state.moving ? 'move selected device here' : `add ${COMPONENT_KINDS[brush].label}`}`;
      } else {
        const names =
          occupants.length <= 3
            ? occupants.map((record) => `${COMPONENT_KINDS[record.kind].label} (${record.id})`).join(', ')
            : `${occupants
                .slice(0, 3)
                .map((record) => `${COMPONENT_KINDS[record.kind].label} (${record.id})`)
                .join(', ')}, and ${occupants.length - 3} more`;
        label = `${base}, ${occupants.length === 1 ? 'device' : `${occupants.length} devices`}: ${names}${
          selectedHere ? ', selected' : ''
        }, ${state.moving ? 'occupied; choose an empty slot' : 'select device'}`;
      }
      cell.setAttribute('aria-label', label);
      if (occupants.length === 0) cell.removeAttribute('aria-pressed');
      else cell.setAttribute('aria-pressed', String(selectedHere));
      cell.tabIndex = slot === rovingSlot ? 0 : -1;
      cell.disabled = saving;
    });

    renderRecords();
    renderSelection();
    syncBinding();

    moveBtn.disabled = !selected || saving;
    moveBtn.hidden = state.moving;
    cancelMoveBtn.hidden = !state.moving;
    cancelMoveBtn.disabled = saving;
    removeBtn.disabled = !selected || saving;
    clearBtn.disabled = state.records.length === 0 || saving;
    assetSelect.disabled = !selected || saving;

    undoBar.hidden = !undo;
    undoText.textContent = undo?.message ?? '';
    undoBtn.disabled = !undo || saving;
    undoBtn.setAttribute('aria-label', undo ? `Undo: ${undo.message}` : 'Undo');
  };

  const setBusy = (busy: boolean): void => {
    saving = busy;
    panel.setAttribute('aria-busy', String(busy));
    if (busy) {
      panel.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button, input, select').forEach((control) => {
        control.disabled = true;
      });
      createBtn.textContent = editing ? 'Saving changes…' : 'Creating space…';
      return;
    }
    input.disabled = false;
    closeBtn.disabled = false;
    cancelBtn.disabled = false;
    createBtn.textContent = saveLabel;
    for (const button of brushes.values()) button.disabled = false;
    paint();
    validate();
  };

  input.addEventListener('input', () => {
    error.hidden = true;
    validate();
  });

  assetSelect.addEventListener('change', () => {
    if (saving) return;
    const item = recordById(state, state.selectedId);
    if (!item) return;
    const value = assetSelect.value || null;
    if (value === item.asset_id) return;
    state = setBinding(state, item.id, value);
    undo = null;
    setStatus(value ? 'Asset binding updated.' : 'Asset binding cleared.');
    paint();
  });

  undoBtn.addEventListener('click', () => {
    if (saving || !undo) return;
    const message = undo.message;
    state = undo.state;
    undo = null;
    setStatus(`Restored: ${message.replace(/\.$/, '')}.`);
    paint();
    if (state.selectedId) {
      const selectedRecord = [...recordsEl.querySelectorAll<HTMLButtonElement>('.room-record')].find(
        (button) => button.dataset.recordId === state.selectedId,
      );
      selectedRecord?.focus({ preventScroll: true });
    } else {
      focusCell(rovingSlot);
    }
  });

  removeBtn.addEventListener('click', () => {
    if (saving) return;
    const before = state;
    const result = removeSelected(state);
    if (!result.removed) return;
    undo = {
      state: before,
      message: `Removed ${COMPONENT_KINDS[result.removed.kind].label} (${result.removed.id}).`,
    };
    state = result.state;
    setStatus(`Removed ${COMPONENT_KINDS[result.removed.kind].label}. Use Undo to restore it at its exact position.`);
    paint();
    focusCell(rovingSlot);
  });

  clearBtn.addEventListener('click', () => {
    if (saving) return;
    const before = state;
    const removedCount = before.records.length;
    if (removedCount === 0) return;
    undo = { state: before, message: `Cleared ${removedCount} device${removedCount === 1 ? '' : 's'}.` };
    state = clearRecords(before);
    setStatus(`Cleared ${removedCount} device${removedCount === 1 ? '' : 's'}. Use Undo to restore the layout.`);
    paint();
    focusCell(rovingSlot);
  });

  moveBtn.addEventListener('click', () => {
    if (saving || !state.selectedId) return;
    const slot = state.placements.get(state.selectedId) ?? null;
    state = beginMove(state);
    setStatus('Move mode: choose an empty grid slot. Cancel move or Escape keeps the original position.');
    paint();
    focusCell(slot ?? rovingSlot);
  });

  cancelMoveBtn.addEventListener('click', () => {
    if (saving) return;
    state = cancelMove(state);
    setStatus('Move cancelled. The device stays at its original position.');
    paint();
    moveBtn.focus({ preventScroll: true });
  });

  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !state.moving || saving) return;
    event.preventDefault();
    event.stopPropagation();
    state = cancelMove(state);
    setStatus('Move cancelled. The device stays at its original position.');
    paint();
    moveBtn.focus({ preventScroll: true });
  });

  const validate = (): boolean => {
    const ok = input.value.trim().length >= 2;
    createBtn.disabled = saving || !ok;
    return ok;
  };

  const submit = async (): Promise<void> => {
    if (saving || !validate()) return;
    setBusy(true);
    error.hidden = true;
    const components = serializeComponents(state);
    const result = editing
      ? await updateSpace(editing.id, { title: input.value, components })
      : await createSpace(input.value, 'room', components);
    if (routeClosed) return;
    if (!result.ok || !result.space) {
      setBusy(false);
      error.textContent = result.error ?? (editing ? 'Could not save the space.' : 'Could not create the space.');
      error.hidden = false;
      return;
    }
    saving = false;
    panel.removeAttribute('aria-busy');
    if (result.notice) showNotice(result.notice);
    close();
    callbacks.onSaved(result.space.id);
  };

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void submit();
    }
  });
  createBtn.addEventListener('click', () => void submit());
  cancelBtn.addEventListener('click', () => close());
  closeBtn.addEventListener('click', () => close());
  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });

  setInventoryStatus();
  paint();
  validate();
  input.focus();
}
