/** Tool tiles: the chosen one shows its job beside the heading. */
export function initTech(): void {
  const note = document.querySelector<HTMLElement>('.tech-note')!;
  const tiles = [...document.querySelectorAll<HTMLButtonElement>('[data-note]')];
  const pick = (tile: HTMLButtonElement): void => {
    tiles.forEach((t) => t.setAttribute('aria-pressed', String(t === tile)));
    const name = document.createElement('strong');
    name.textContent = tile.textContent;
    note.replaceChildren(name, tile.dataset.note!);
  };
  for (const tile of tiles) {
    tile.setAttribute('aria-pressed', 'false');
    tile.addEventListener('click', () => pick(tile));
    tile.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') pick(tile);
    });
  }
}
