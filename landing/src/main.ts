import { initStory } from './story';
import { initWinterSnow } from './winter';

initStory();
initWinterSnow();

// The language menu closes like any other menu.
const menu = document.querySelector<HTMLDetailsElement>('.lang');
document.addEventListener('click', (e) => {
  if (menu && !menu.contains(e.target as Node)) menu.open = false;
});
menu?.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !menu.open) return;
  menu.open = false;
  menu.querySelector('summary')?.focus();
});
