/** Native modal directory of the devices already placed in the current Room layout. */
import './roomDirectory.css';
import { subscribeLocale, t } from '../i18n';
import type { Asset } from '../types/contract';
import type { RoomComponent } from '../scene/componentKinds';
import { button, el, openDialog } from './dom';
import {
  ROOM_DIRECTORY_LIMIT,
  queryRoomDirectory,
  roomDirectoryEntries,
  type RoomDirectoryEntry,
} from './roomDirectory';
import { roomT } from './roomUiMessages';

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
  let stopLocale = (): void => {};
  const dialog = openDialog(root, 'modal room-directory', t('nav.devicesTitle'), () => {
    closed = true;
    stopLocale();
    options.onClose?.();
  });

  const title = el('h2');
  const count = el('span', 'room-dir-count');
  count.setAttribute('role', 'status');
  count.setAttribute('aria-live', 'polite');
  const close = button('modal-close', '×', () => dialog.close());
  const head = el('div', 'modal-head room-dir-head', el('div', 'room-dir-heading', title, count), close);

  const searchSeqNow = ++searchSeq;
  const search = el('input', 'room-dir-search-input');
  search.type = 'search';
  search.id = `room-dir-search-${searchSeqNow}`;
  search.autocomplete = 'off';
  search.spellcheck = false;
  search.autofocus = true;
  const clear = button('room-dir-clear', '', () => resetSearch());
  clear.disabled = true;
  const searchRow = el('div', 'room-dir-search', search, clear);

  const list = el('ul', 'room-dir-list');
  const empty = el('div', 'room-dir-empty');
  empty.hidden = true;
  const limitNote = el('p', 'room-dir-limit-note');
  limitNote.hidden = true;
  const scroll = el('div', 'room-dir-scroll', list, empty, limitNote);
  const noteEl = el('p', 'modal-note room-dir-note');

  dialog.append(head, noteEl, searchRow, scroll);

  function paintStatic(): void {
    dialog.setAttribute('aria-label', t('nav.devicesTitle'));
    title.textContent = t('nav.devicesTitle');
    close.setAttribute('aria-label', roomT('directory.close'));
    close.title = t('button.close');
    search.placeholder = roomT('directory.searchPlaceholder');
    search.setAttribute('aria-label', roomT('directory.searchAria'));
    clear.textContent = t('button.clear');
    clear.setAttribute('aria-label', roomT('directory.clearSearch'));
    list.setAttribute('aria-label', roomT('directory.listAria'));
    noteEl.textContent = roomT('directory.note');
  }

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

  function rowTexts(entry: RoomDirectoryEntry): { title: string; detail: string } {
    const ordinal = entry.duplicateCount > 1
      ? roomT('directory.ordinal', { ordinal: entry.ordinal, total: entry.duplicateCount })
      : '';
    const title = entry.name ?? (ordinal ? `${entry.kindLabel} ${ordinal}` : entry.kindLabel);
    const kindDetail = entry.name ? [entry.kindLabel, ordinal].filter(Boolean).join(' ') : '';
    const binding =
      entry.binding === 'unbound' ? roomT('directory.unbound')
      : entry.binding === 'unavailable' ? roomT('directory.bindingUnavailable')
      : entry.name ? roomT('directory.bound')
      : roomT('directory.boundNameUnavailable');
    return { title, detail: [kindDetail, binding].filter(Boolean).join(' · ') };
  }

  function rowFor(entry: RoomDirectoryEntry): HTMLLIElement {
    const row = el('button', 'room-dir-row');
    row.type = 'button';
    const text = el('span', 'room-dir-row-text');
    const copy = rowTexts(entry);
    text.append(el('span', 'room-dir-row-title', copy.title), el('span', 'room-dir-row-meta', copy.detail));
    const action = el('span', 'room-dir-row-action', roomT('directory.focus'));
    action.setAttribute('aria-hidden', 'true');
    row.append(text, action);
    row.addEventListener('click', () => choose(entry));
    return el('li', 'room-dir-item', row);
  }

  function paint(): void {
    if (closed) return;
    const entries = roomDirectoryEntries(options.getComponents(), options.getAssets());
    const result = queryRoomDirectory(entries, search.value, ROOM_DIRECTORY_LIMIT);
    count.textContent = result.hasQuery
      ? roomT('directory.matchCount', { matches: result.matches, count: result.total })
      : roomT('directory.count', { count: result.total });
    clear.disabled = search.value.length === 0;
    list.replaceChildren(...result.entries.map(rowFor));
    list.hidden = result.shown === 0;
    limitNote.hidden = !result.truncated;
    limitNote.textContent = result.truncated
      ? roomT('directory.limit', { shown: result.shown, matches: result.matches })
      : '';
    empty.replaceChildren();
    if (result.shown === 0) {
      if (result.total === 0) {
        empty.append(document.createTextNode(roomT('directory.emptyLayout')));
      } else if (result.hasQuery) {
        empty.append(
          document.createTextNode(roomT('directory.noMatch', { query: result.query })),
          button('room-dir-reset', roomT('directory.showAll'), resetSearch),
        );
      } else {
        empty.append(document.createTextNode(roomT('directory.none')));
      }
    }
    empty.hidden = result.shown > 0;
  }

  search.addEventListener('input', paint);
  stopLocale = subscribeLocale(() => {
    paintStatic();
    paint();
  });
  paintStatic();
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
