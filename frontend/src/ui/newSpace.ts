/**
 * Space editor dialog: name the room, then place components on a grid and bind them to
 * inventory assets. Used both to create a space and to edit one — same layout, prefilled from
 * the stored components. A component here is a 3D device the room scene renders.
 * Persistence (backend first, local cache second) lives in `spaces.ts`.
 */
import { subscribeLocale } from '../i18n';
import { fetchInventory } from '../data';
import { COMPONENT_KINDS, type ComponentKind, type RoomComponent } from '../scene/componentKinds';
import { focusOpener, restoreFocus, trapFocus } from './dom';
import {
  componentKindLabel,
  componentKindShortLabel,
  editorModelError,
  editorT,
} from './editorUiMessages';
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
  onClose?(): void;
}

const KINDS = Object.keys(COMPONENT_KINDS) as ComponentKind[];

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
  let undo: { state: EditorState; message: () => string } | null = null;
  let inventoryState: 'loading' | 'ready' | 'error' = 'loading';
  let inventoryAssets: Array<{ id: string; name: string }> = [];
  const inventoryNames = new Map<string, string>();

  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal wide room-builder-modal" role="dialog" aria-modal="true">
      <div class="room-builder-scroll">
        <div class="modal-head">
          <h2 class="room-builder-title"></h2>
          <button type="button" class="modal-close" aria-label="">×</button>
        </div>
        <p class="modal-note"></p>

        <label class="field room-name-field">
          <span class="field-label" id="room-name-label"></span>
          <input class="field-input" type="text" maxlength="${MAX_TITLE}" aria-labelledby="room-name-label" aria-describedby="room-name-feedback" aria-invalid="false" />
          <span class="room-name-feedback room-palette-hint" id="room-name-feedback" aria-live="polite" hidden></span>
        </label>

        <div class="room-builder">
          <aside class="room-side">
            <div class="room-block">
              <span class="field-label" id="room-palette-label"></span>
              <div class="room-palette" role="group" aria-labelledby="room-palette-label"></div>
              <p class="room-palette-hint"></p>
            </div>
            <div class="room-block">
              <div class="room-records-head">
                <span class="field-label" id="room-records-label"></span>
                <span class="room-records-count">0 / ${MAX_COMPONENTS}</span>
              </div>
              <div class="room-records" role="group" aria-labelledby="room-records-label"></div>
            </div>
            <button type="button" class="btn-ghost room-clear"></button>
          </aside>

          <section class="room-stage">
            <div class="room-grid-wrap">
              <div class="room-grid" role="group"></div>
              <p class="room-grid-guide"></p>
            </div>
            <div class="room-summary">
              <div class="room-count"></div>
            </div>
            <div class="room-undo-bar" hidden>
              <span class="room-undo-text"></span>
              <button type="button" class="btn-ghost room-undo-btn"></button>
            </div>
            <p class="room-status" role="status" aria-live="polite"></p>
            <div class="room-selection" aria-live="polite">
              <p class="room-selection-empty"></p>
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
              <span class="field-label"></span>
              <select class="field-input room-asset" disabled></select>
            </label>
            <p class="room-asset-status" aria-live="polite"></p>
            <div class="room-edit-actions">
              <button type="button" class="btn-ghost room-move" disabled></button>
              <button type="button" class="btn-ghost room-cancel-move" hidden></button>
              <button type="button" class="btn-ghost room-remove" disabled></button>
            </div>
          </section>
        </div>

        <div class="modal-error" role="alert" hidden></div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-ghost" data-action="cancel"></button>
        <button type="button" class="btn-solid" data-action="create" disabled></button>
      </div>
    </div>
  `;
  root.append(modal);

  const panel = modal.querySelector<HTMLElement>('.room-builder-modal')!;
  const titleEl = modal.querySelector<HTMLElement>('.room-builder-title')!;
  const noteEl = modal.querySelector<HTMLElement>('.modal-note')!;
  const nameLabel = modal.querySelector<HTMLElement>('.room-name-field .field-label')!;
  const input = modal.querySelector<HTMLInputElement>('.room-name-field .field-input')!;
  const nameFeedback = modal.querySelector<HTMLElement>('#room-name-feedback')!;
  const error = modal.querySelector<HTMLElement>('.modal-error')!;
  const closeBtn = modal.querySelector<HTMLButtonElement>('.modal-close')!;
  const cancelBtn = modal.querySelector<HTMLButtonElement>('[data-action="cancel"]')!;
  const createBtn = modal.querySelector<HTMLButtonElement>('[data-action="create"]')!;
  const sideEl = modal.querySelector<HTMLElement>('.room-side')!;
  const stageEl = modal.querySelector<HTMLElement>('.room-stage')!;
  const paletteLabel = modal.querySelector<HTMLElement>('#room-palette-label')!;
  const paletteHint = modal.querySelector<HTMLElement>('.room-palette-hint')!;
  const palette = modal.querySelector<HTMLElement>('.room-palette')!;
  const recordsLabel = modal.querySelector<HTMLElement>('#room-records-label')!;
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
  const assetLabel = modal.querySelector<HTMLElement>('.room-asset-field .field-label')!;
  const assetSelect = modal.querySelector<HTMLSelectElement>('.room-asset')!;
  const assetStatus = modal.querySelector<HTMLElement>('.room-asset-status')!;
  const moveBtn = modal.querySelector<HTMLButtonElement>('.room-move')!;
  const cancelMoveBtn = modal.querySelector<HTMLButtonElement>('.room-cancel-move')!;
  const removeBtn = modal.querySelector<HTMLButtonElement>('.room-remove')!;
  const clearBtn = modal.querySelector<HTMLButtonElement>('.room-clear')!;

  if (editing) {
    input.value = editing.title;
  }

  let closed = false;
  let routeClosed = false;
  let stopLocale = (): void => {};
  let statusMessage: (() => string) | null = null;
  let statusTone: 'info' | 'error' = 'info';
  let errorMessage: (() => string) | null = null;

  const renderStatus = (): void => {
    statusEl.textContent = statusMessage ? statusMessage() : '';
    statusEl.classList.toggle('is-error', statusTone === 'error');
  };
  const setStatus = (message: (() => string) | null, tone: 'info' | 'error' = 'info'): void => {
    statusMessage = message;
    statusTone = tone;
    renderStatus();
  };
  const setError = (message: (() => string) | null): void => {
    errorMessage = message;
    if (!message) {
      error.hidden = true;
      error.textContent = '';
      return;
    }
    error.textContent = message();
    error.hidden = false;
  };
  const renderError = (): void => {
    if (errorMessage && !error.hidden) error.textContent = errorMessage();
  };

  const close = (fromRoute = false): void => {
    if (closed) return;
    if (saving && !fromRoute) return;
    closed = true;
    routeClosed ||= fromRoute;
    stopLocale();
    stopTrap();
    modal.remove();
    if (!fromRoute) restoreFocus(opener);
    callbacks.onClose?.();
  };
  const stopTrap = trapFocus(panel, (reason) => close(reason === 'route'));

  const setInventoryStatus = (): void => {
    if (inventoryState === 'loading') {
      assetStatus.textContent = editorT('inventory.loading');
    } else if (inventoryState === 'error') {
      assetStatus.textContent = editorT('inventory.error');
    } else if (inventoryAssets.length === 0) {
      assetStatus.textContent = editorT('inventory.empty');
    } else {
      assetStatus.textContent = editorT('inventory.ready', { count: inventoryAssets.length });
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
    if (inventoryState === 'loading') return editorT('binding.missingLoading', { id });
    if (inventoryState === 'error') return editorT('binding.missingUnavailable', { id });
    return editorT('binding.missingNotInInventory', { id });
  };
  const bindingLabel = (assetId: string | null): string => {
    if (!assetId) return editorT('binding.unbound');
    const name = inventoryNames.get(assetId);
    return name ? editorT('binding.assetWithId', { name, id: assetId }) : missingBindingLabel(assetId);
  };

  const rebuildAssetOptions = (): void => {
    const previous = assetSelect.value;
    const options: HTMLOptionElement[] = [];
    const unbound = document.createElement('option');
    unbound.value = '';
    unbound.textContent = editorT('binding.unbound');
    options.push(unbound);
    for (const asset of inventoryAssets) {
      const option = document.createElement('option');
      option.value = asset.id;
      option.textContent = editorT('binding.assetWithId', { name: asset.name, id: asset.id });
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
    button.textContent = componentKindLabel(kind);
    button.addEventListener('click', () => {
      if (saving) return;
      brush = kind;
      syncPalette();
      setStatus(null);
      paint();
    });
    brushes.set(kind, button);
    palette.append(button);
  }
  syncPalette();

  const applyStaticCopy = (): void => {
    const dialogTitle = editorT(editing ? 'dialog.editTitle' : 'dialog.newTitle');
    panel.setAttribute('aria-label', dialogTitle);
    titleEl.textContent = dialogTitle;
    closeBtn.setAttribute('aria-label', editorT('dialog.closeAria'));
    noteEl.textContent = editorT(editing ? 'dialog.editNote' : 'dialog.newNote');
    nameLabel.textContent = editorT('field.name');
    input.placeholder = editorT('field.namePlaceholder');
    sideEl.setAttribute('aria-label', editorT('palette.toolsAria'));
    paletteLabel.textContent = editorT('palette.addLabel');
    paletteHint.textContent = editorT('palette.hint');
    recordsLabel.textContent = editorT('records.label');
    clearBtn.textContent = editorT('records.clear');
    stageEl.setAttribute('aria-label', editorT('stage.aria'));
    grid.setAttribute('aria-label', editorT('grid.aria', { cols: COLS, rows: ROWS }));
    selectionEmpty.textContent = editorT('selection.empty');
    assetLabel.textContent = editorT('field.assetBinding');
    moveBtn.textContent = editorT('actions.move');
    cancelMoveBtn.textContent = editorT('actions.cancelMove');
    removeBtn.textContent = editorT('actions.remove');
    cancelBtn.textContent = editorT('actions.cancel');
    createBtn.textContent = editorT(
      saving
        ? editing
          ? 'actions.savingEdit'
          : 'actions.savingNew'
        : editing
          ? 'actions.saveEdit'
          : 'actions.saveNew',
    );
    undoBtn.textContent = editorT('actions.undo');
  };

  const applyPaletteCopy = (): void => {
    for (const [kind, button] of brushes) button.textContent = componentKindLabel(kind);
  };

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
    const kind = brush;
    const result = addRecord(state, slot, kind, nextComponentId());
    if (!result.ok) {
      setStatus(() => editorModelError(result.error) ?? editorT('error.addFallback'), 'error');
      paint();
      return;
    }
    state = result.state;
    undo = null;
    rovingSlot = slot;
    const address = slotAddress(slot);
    setStatus(() =>
      editorT('status.added', { kind: componentKindLabel(kind), row: address.row, col: address.col }),
    );
    paint();
  };

  const moveAtSlot = (slot: number): void => {
    const item = recordById(state, state.selectedId);
    const result = moveSelectedTo(state, slot);
    if (!result.ok) {
      setStatus(() => editorModelError(result.error) ?? editorT('error.moveFallback'), 'error');
      paint();
      return;
    }
    const changed = result.state !== state && item && recordById(result.state, item.id);
    state = result.state;
    if (changed) undo = null;
    rovingSlot = slot;
    const address = slotAddress(slot);
    const moved = recordById(state, state.selectedId);
    if (changed && moved) {
      setStatus(() =>
        editorT('status.moved', { kind: componentKindLabel(moved.kind), row: address.row, col: address.col }),
      );
    } else {
      setStatus(() => editorT('status.moveCancelled'));
    }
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
      setStatus(null);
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
    selectionName.textContent = componentKindLabel(item.kind);
    selectionId.textContent = editorT('selection.id', { id: item.id });
    const coords = address
      ? editorT('selection.coordsOnGrid', { x: item.x, z: item.z, row: address.row, col: address.col })
      : editorT('selection.coordsOffGrid', { x: item.x, z: item.z });
    selectionCoords.textContent = `${coords}${center && !centered ? editorT('selection.exactSuffix') : ''}`;
    selectionBinding.textContent = editorT('selection.binding', { binding: bindingLabel(item.asset_id) });

    const notes: Array<{ text: string; warn?: boolean }> = [];
    if (slot === null) {
      notes.push({ text: editorT('selection.note.offGrid'), warn: true });
    } else if (!centered) {
      notes.push({ text: editorT('selection.note.exact') });
    }
    const sameSlot = slot === null ? 0 : slotOccupants(state, slot).length;
    if (sameSlot > 1) {
      notes.push({ text: editorT('selection.note.shared', { count: sameSlot - 1, total: sameSlot }) });
    }
    if (item.asset_id && inventoryState === 'ready' && !inventoryNames.has(item.asset_id)) {
      notes.push({ text: editorT('selection.note.stale', { id: item.asset_id }) });
    }
    if (state.moving) {
      notes.push({ text: editorT('selection.note.moving') });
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
      empty.textContent = editorT('records.empty');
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
      const flags: Array<{ text: string; warn?: boolean }> = [];
      if (occupants > 1) flags.push({ text: editorT('flags.shared') });
      if (slot === null) flags.push({ text: editorT('flags.offGrid'), warn: true });
      const addressLabel = address
        ? editorT('address.rowCol', { row: address.row, col: address.col })
        : editorT('address.offGrid');
      const binding = bindingLabel(record.asset_id);
      const meta = editorT('record.meta', {
        id: record.id,
        x: record.x,
        z: record.z,
        address: addressLabel,
        binding,
      });
      button.append(span('room-record-name', componentKindLabel(record.kind)), span('room-record-meta', meta));
      if (flags.length > 0) {
        const flagRow = document.createElement('span');
        flagRow.className = 'room-record-flags';
        for (const flag of flags) {
          flagRow.append(span(`room-flag${flag.warn ? ' warn' : ''}`, flag.text));
        }
        button.append(flagRow);
      }
      const flagText = flags.length > 0 ? `, ${flags.map((flag) => flag.text).join(', ')}` : '';
      button.setAttribute(
        'aria-label',
        editorT('record.aria', {
          kind: componentKindLabel(record.kind),
          id: record.id,
          x: record.x,
          z: record.z,
          address: addressLabel,
          binding,
          flags: flagText,
        }),
      );
      button.addEventListener('click', () => {
        if (saving) return;
        state = selectRecord(state, record.id);
        if (slot !== null) rovingSlot = slot;
        setStatus(null);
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

    const devices = editorT('deviceCount', { count: counts.total });
    let summary = editorT('summary.base', { devices, bound: counts.bound });
    if (counts.sharedSlots > 0) summary += editorT('summary.shared', { count: counts.sharedSlots });
    if (counts.offGrid > 0) summary += editorT('summary.offGrid', { count: counts.offGrid });
    count.textContent = summary;

    grid.classList.toggle('is-moving', state.moving);
    gridGuide.textContent = state.moving ? editorT('grid.guideMove') : editorT('grid.guideIdle');

    cells.forEach((cell, slot) => {
      const occupants = slotOccupants(state, slot);
      const selectedHere = Boolean(selected && selectedSlot === slot);
      const display = selectedHere && selected ? selected : occupants[0];
      const address = slotAddress(slot);
      cell.classList.toggle('filled', occupants.length > 0);
      cell.classList.toggle('selected', selectedHere);
      cell.replaceChildren();
      if (display) {
        cell.append(span('room-cell-label', componentKindShortLabel(display.kind)));
        if (occupants.length > 1) {
          cell.append(span('room-cell-badge', `×${occupants.length}`));
        }
      }
      const base = editorT('cell.base', { row: address.row, col: address.col });
      let label: string;
      if (occupants.length === 0) {
        const action = state.moving
          ? editorT('cell.moveHereAction')
          : editorT('cell.addAction', { kind: componentKindLabel(brush) });
        label = `${base}, ${editorT('cell.emptySlot')}, ${action}`;
      } else {
        const nameFor = (record: RoomComponent): string =>
          editorT('cell.item', { kind: componentKindLabel(record.kind), id: record.id });
        const names =
          occupants.length <= 3
            ? occupants.map(nameFor).join(', ')
            : `${occupants.slice(0, 3).map(nameFor).join(', ')}${editorT('cell.more', {
                count: occupants.length - 3,
              })}`;
        const occupancy = editorT('cell.occupancy', { count: occupants.length });
        const selectedSuffix = selectedHere ? editorT('cell.selectedSuffix') : '';
        const action = state.moving ? editorT('cell.moveOccupiedAction') : editorT('cell.selectAction');
        label = `${base}, ${occupancy}: ${names}${selectedSuffix}, ${action}`;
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
    const undoLabel = undo ? undo.message() : '';
    undoText.textContent = undoLabel;
    undoBtn.disabled = !undo || saving;
    undoBtn.setAttribute('aria-label', undo ? editorT('undo.aria', { message: undoLabel }) : editorT('actions.undo'));
  };

  const repaintLocale = (): void => {
    applyStaticCopy();
    applyPaletteCopy();
    setInventoryStatus();
    rebuildAssetOptions();
    renderStatus();
    renderError();
    renderNameValidation(nameTouched);
    paint();
  };

  const setBusy = (busy: boolean): void => {
    saving = busy;
    panel.setAttribute('aria-busy', String(busy));
    if (busy) {
      panel.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button, input, select').forEach((control) => {
        control.disabled = true;
      });
      createBtn.textContent = editorT(editing ? 'actions.savingEdit' : 'actions.savingNew');
      return;
    }
    input.disabled = false;
    closeBtn.disabled = false;
    cancelBtn.disabled = false;
    createBtn.textContent = editorT(editing ? 'actions.saveEdit' : 'actions.saveNew');
    for (const button of brushes.values()) button.disabled = false;
    paint();
    validate();
  };

  input.addEventListener('input', () => {
    nameTouched = true;
    setError(null);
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
    setStatus(() => editorT(value ? 'status.assetBound' : 'status.assetCleared'));
    paint();
  });

  undoBtn.addEventListener('click', () => {
    if (saving || !undo) return;
    const message = undo.message;
    state = undo.state;
    undo = null;
    setStatus(() => editorT('status.restored', { what: message().replace(/\.$/, '') }));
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
    const removed = result.removed;
    undo = {
      state: before,
      message: () => editorT('undo.removed', { kind: componentKindLabel(removed.kind), id: removed.id }),
    };
    state = result.state;
    setStatus(() => editorT('status.removed', { kind: componentKindLabel(removed.kind) }));
    paint();
    focusCell(rovingSlot);
  });

  clearBtn.addEventListener('click', () => {
    if (saving) return;
    const before = state;
    const removedCount = before.records.length;
    if (removedCount === 0) return;
    undo = {
      state: before,
      message: () => editorT('undo.cleared', { count: removedCount }),
    };
    state = clearRecords(before);
    setStatus(() => editorT('status.cleared', { count: removedCount }));
    paint();
    focusCell(rovingSlot);
  });

  moveBtn.addEventListener('click', () => {
    if (saving || !state.selectedId) return;
    const slot = state.placements.get(state.selectedId) ?? null;
    state = beginMove(state);
    setStatus(() => editorT('status.moveMode'));
    paint();
    focusCell(slot ?? rovingSlot);
  });

  cancelMoveBtn.addEventListener('click', () => {
    if (saving) return;
    state = cancelMove(state);
    setStatus(() => editorT('status.moveCancelled'));
    paint();
    moveBtn.focus({ preventScroll: true });
  });

  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !state.moving || saving) return;
    event.preventDefault();
    event.stopPropagation();
    state = cancelMove(state);
    setStatus(() => editorT('status.moveCancelled'));
    paint();
    moveBtn.focus({ preventScroll: true });
  });

  let nameTouched = false;

  const nameValidation = (): string | null => {
    const clean = input.value.trim();
    if (clean.length < 2) return editorT('space.titleShort');
    if (clean.length > MAX_TITLE) return editorT('space.titleLong', { max: MAX_TITLE });
    return null;
  };

  const renderNameValidation = (show: boolean): void => {
    const message = show ? nameValidation() : null;
    nameFeedback.textContent = message ?? '';
    nameFeedback.hidden = !message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  };

  const validate = (showFeedback = nameTouched): boolean => {
    const message = nameValidation();
    createBtn.disabled = saving || Boolean(message);
    renderNameValidation(showFeedback);
    return !message;
  };

  const submit = async (): Promise<void> => {
    if (saving) return;
    if (!validate(true)) {
      nameTouched = true;
      renderNameValidation(true);
      input.focus();
      return;
    }
    setBusy(true);
    setError(null);
    const components = serializeComponents(state);
    const result = editing
      ? await updateSpace(editing.id, { title: input.value, components })
      : await createSpace(input.value, 'room', components);
    if (routeClosed) return;
    if (!result.ok || !result.space) {
      setBusy(false);
      const message = result.error;
      setError(() => message ?? editorT(editing ? 'error.saveEdit' : 'error.saveNew'));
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

  applyStaticCopy();
  applyPaletteCopy();
  stopLocale = subscribeLocale(() => repaintLocale());
  setInventoryStatus();
  paint();
  validate();
  input.focus();
}
