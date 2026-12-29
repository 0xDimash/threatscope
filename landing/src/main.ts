import { initStory } from './story';
import { initWinterSnow } from './winter';

initStory();
initWinterSnow();

// Header disclosures (language and mobile navigation) close on outside click, link choice and Escape.
const menus = [...document.querySelectorAll<HTMLDetailsElement>('header details')];
document.addEventListener('click', (e) => {
  const target = e.target as Element;
  for (const menu of menus) {
    if (!menu.contains(target) || (menu.classList.contains('menu') && target.closest('a'))) menu.open = false;
  }
});
for (const menu of menus) {
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary')?.focus();
  });
  menu.addEventListener('toggle', () => {
    if (!menu.open) return;
    for (const other of menus) if (other !== menu) other.open = false;
  });
}
