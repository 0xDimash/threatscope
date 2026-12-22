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

  const stick = (): void => void nav.classList.toggle('stuck', scrollY > 24);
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
  const items = document.querySelectorAll<HTMLElement>('.head, .preview-screen, .demo-head, .about-lead, .final h2');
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
  document.querySelectorAll('[data-art], [data-inview]').forEach((el) => observer.observe(el));
  const mark = (): void => void document.documentElement.classList.toggle('moving', isPlaying());
  onMotion(mark);
  mark();
}
