/** Native modal directory of the devices already placed in the current Room layout. */
import './roomDirectory.css';
import type { Asset } from '../types/contract';
import type { RoomComponent } from '../scene/componentKinds';
import { button, el, openDialog } from './dom';
import {
  ROOM_DIRECTORY_LIMIT,
  queryRoomDirectory,
  roomDirectoryEntries,
  type RoomDirectoryEntry,
} from './roomDirectory';

export interface RoomDirectoryOptions {
  /** Components loaded for the current room layout; re-read on refresh. */
  getComponents(): readonly RoomComponent[];
  /** Currently cached inventory; no new fetch is made here. */
  getAssets(): readonly Asset[];
  /** Called after the dialog closes normally. Return true only when 3D focus was applied. */
  onSelect(componentId: string): boolean;
  onClose?(): void;
}

export interface RoomDirectoryHandle {
  refresh(): void;
  close(): void;
}

let searchSeq = 0;

export function openRoomDirectory(root: HTMLElement, options: RoomDirectoryOptions): RoomDirectoryHandle {
  let closed = false;
  const dialog = openDialog(root, 'modal room-directory', 'Room devices', () => {
    closed = true;
    options.onClose?.();
  });

  const title = el('h2', '', 'Room devices');
  const count = el('span', 'room-dir-count');
  count.setAttribute('role', 'status');
  count.setAttribute('aria-live', 'polite');
  const close = button('modal-close', '×', () => dialog.close());
  close.setAttribute('aria-label', 'Close room devices');
  close.title = 'Close';
  const head = el('div', 'modal-head room-dir-head', el('div', 'room-dir-heading', title, count), close);

  const searchSeqNow = ++searchSeq;
  const search = el('input', 'room-dir-search-input');
  search.type = 'search';
  search.id = `room-dir-search-${searchSeqNow}`;
  search.placeholder = 'Search by kind or name';
  search.autocomplete = 'off';
  search.spellcheck = false;
  search.setAttribute('aria-label', 'Search room devices by kind or name');
  search.autofocus = true;
  const clear = button('room-dir-clear', 'Clear', () => resetSearch());
  clear.setAttribute('aria-label', 'Clear device search');
  clear.disabled = true;
  const searchRow = el('div', 'room-dir-search', search, clear);

  const list = el('ul', 'room-dir-list');
  list.setAttribute('aria-label', 'Devices placed in this room');
  const empty = el('div', 'room-dir-empty');
  empty.hidden = true;
  const limitNote = el('p', 'room-dir-limit-note');
  limitNote.hidden = true;
  const scroll = el('div', 'room-dir-scroll', list, empty, limitNote);

  dialog.append(head, el('p', 'modal-note room-dir-note', 'Placed devices in this room layout.'), searchRow, scroll);

  function resetSearch(): void {
    search.value = '';
    paint();
    search.focus({ preventScroll: true });
  }

  function choose(entry: RoomDirectoryEntry): void {
    if (closed) return;
    // A rebuild or interruption may have changed the layout already; never pick a stale id.
    if (!options.getComponents().some((candidate) => candidate.id === entry.componentId)) {
      paint();
      return;
    }
    dialog.close();
    options.onSelect(entry.componentId);
  }

  function rowFor(entry: RoomDirectoryEntry): HTMLLIElement {
    const row = el('button', 'room-dir-row');
    row.type = 'button';
    const text = el('span', 'room-dir-row-text');
    text.append(el('span', 'room-dir-row-title', entry.label), el('span', 'room-dir-row-meta', entry.detail));
    const action = el('span', 'room-dir-row-action', 'Focus');
    action.setAttribute('aria-hidden', 'true');
    row.append(text, action);
    row.addEventListener('click', () => choose(entry));
    return el('li', 'room-dir-item', row);
  }

  function paint(): void {
    if (closed) return;
    const entries = roomDirectoryEntries(options.getComponents(), options.getAssets());
    const result = queryRoomDirectory(entries, search.value, ROOM_DIRECTORY_LIMIT);
    const noun = result.total === 1 ? 'device' : 'devices';
    count.textContent = result.hasQuery
      ? `${result.matches} of ${result.total} ${noun}`
      : `${result.total} ${noun}`;
    clear.disabled = search.value.length === 0;
    list.replaceChildren(...result.entries.map(rowFor));
    list.hidden = result.shown === 0;
    limitNote.hidden = !result.truncated;
    limitNote.textContent = result.truncated
      ? `Showing the first ${result.shown} of ${result.matches} matching devices. Search to narrow the list.`
      : '';
    empty.replaceChildren();
    if (result.shown === 0) {
      if (result.total === 0) {
        empty.append(document.createTextNode('No devices are placed in this room layout.'));
      } else if (result.hasQuery) {
        empty.append(
          document.createTextNode(`No devices match “${result.query}”.`),
          button('room-dir-reset', 'Show all devices', resetSearch),
        );
      } else {
        empty.append(document.createTextNode('No devices to show.'));
      }
    }
    empty.hidden = result.shown > 0;
  }

  search.addEventListener('input', paint);
  paint();
  search.focus({ preventScroll: true });

  return {
    refresh(): void {
      if (closed) return;
      paint();
    },
    close(): void {
      if (closed) return;
      if (dialog.open) dialog.close();
      else dialog.remove();
    },
  };
}
