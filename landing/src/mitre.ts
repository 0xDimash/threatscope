/** The ATT&CK techniques in the recording. Picking one shows its name and what it hit. */
import { EVENTS, assetName } from './data';
import { button, el } from './dom';

export function initMitre(): void {
  const root = document.querySelector<HTMLElement>('[data-mitre]')!;
  const readout = el('p', 'mitre-out');
  readout.setAttribute('aria-live', 'polite');
  const grid = el('div', 'mitre-grid');
  const ids = [...new Set(EVENTS.flatMap((e) => (e.technique ? [e.technique] : [])))];

  const tiles = ids.map((id) => {
    const events = EVENTS.filter((e) => e.technique === id);
    const tile = button('', () => pick(tile));
    const pips = el('i');
    pips.append(...events.map((e) => {
      const pip = el('u');
      pip.dataset.severity = e.severity;
      return pip;
    }));
    tile.append(id, pips);
    tile.setAttribute('aria-label', `${id}, ${events[0].techniqueName}`);
    return tile;
  });

  function pick(tile: HTMLButtonElement): void {
    const id = ids[tiles.indexOf(tile)];
    const events = EVENTS.filter((e) => e.technique === id);
    const hit = [...new Set(events.map((e) => assetName(e.dstAsset)))];
    tiles.forEach((t) => t.setAttribute('aria-pressed', String(t === tile)));
    readout.replaceChildren(el('strong', '', events[0].techniqueName ?? id), `Hit ${hit.join(', ')}`);
  }

  grid.append(...tiles);
  root.append(grid, readout);
  pick(tiles[ids.indexOf('T1566')] ?? tiles[0]);
}
