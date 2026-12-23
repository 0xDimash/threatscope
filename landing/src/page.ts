import { onMotion, isPlaying } from './motion';

export function initMenu(): void {
  const nav = document.querySelector<HTMLElement>('.nav')!;
  const button = nav.querySelector<HTMLButtonElement>('.menu-btn')!;
  const menu = nav.querySelector<HTMLElement>('.nav-links')!;
  const set = (open: boolean): void => {
    nav.classList.toggle('open', open);
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  button.addEventListener('click', () => set(!nav.classList.contains('open')));
  menu.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) set(false);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      set(false);
      button.focus();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!nav.contains(e.target as Node)) set(false);
  });
  nav.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !nav.contains(e.relatedTarget as Node)) set(false);
  });
  matchMedia('(min-width: 901px)').addEventListener('change', () => set(false));

  const journey = document.querySelector<HTMLElement>('.journey')!;
  const hero = document.querySelector<HTMLElement>('.hero')!;
  const stick = (): void => {
    const travel = journey.offsetHeight - hero.offsetHeight;
    const progress = travel > 0 ? Math.min(1, Math.max(0, scrollY / travel)) : 1;
    if (hero.style.getPropertyValue('--orbit') !== String(progress)) hero.style.setProperty('--orbit', String(progress));
    hero.classList.toggle('exploring', progress >= 0.68);
    nav.classList.toggle('stuck', scrollY > 24 || !travel);
  };
  addEventListener('resize', stick);
  new ResizeObserver(stick).observe(journey);
  addEventListener('scroll', stick, { passive: true });
  stick();

  const links = new Map([...menu.querySelectorAll('a')].map((a) => [a.hash.slice(1), a]));
  const spy = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const link = links.get(target.id);
        if (isIntersecting) link?.setAttribute('aria-current', 'true');
        else link?.removeAttribute('aria-current');
      }
    },
    { rootMargin: '-45% 0px -54% 0px' },
  );
  links.forEach((_, id) => spy.observe(document.getElementById(id)!));
}

export function initReveal(): void {
  const items = document.querySelectorAll<HTMLElement>(
    '.section > .wrap > *, .demo > .wrap > *, .appendix, .final > .wrap, .foot-row',
  );
  const observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('seen');
        observer.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  for (const el of items) {
    if (el.getBoundingClientRect().top < innerHeight) continue; // never hide what is already on screen
    el.classList.add('reveal');
    observer.observe(el);
  }
}

/** Marks blocks that are on screen so their CSS loops may run. */
export function initInView(): void {
  const observer = new IntersectionObserver((entries) => {
    for (const e of entries) e.target.classList.toggle('inview', e.isIntersecting);
  });
  document.querySelectorAll('[data-inview]').forEach((el) => observer.observe(el));
  const mark = (): void => void document.documentElement.classList.toggle('moving', isPlaying());
  onMotion(mark);
  mark();
}

// Keep direct links to the expandable sections usable.
function revealSection(): void {
  const section = document.getElementById(location.hash.slice(1));
  const panel = section?.closest('details');
  if (panel && !panel.open) {
    panel.open = true;
    section?.scrollIntoView();
  }
}
window.addEventListener('hashchange', revealSection);
revealSection();
