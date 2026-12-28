/** Decorative landing-page snow, automatically restricted to the new-year season. */
export function isWinterCelebration(date: Date): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 11 && day >= 20) || (month === 0 && day <= 7);
}

const NS = 'http://www.w3.org/2000/svg';
// A small, symmetric six-armed crystal, independent of installed emoji fonts.
const crystal = 'M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M8.8 4.8 12 8l3.2-3.2M8.8 19.2 12 16l3.2 3.2M4.2 11.1l4.4-.9-.9-4.4M19.8 12.9l-4.4.9.9 4.4M4.2 12.9l4.4.9-.9 4.4M19.8 11.1l-4.4-.9.9-4.4';

export function initWinterSnow(): void {
  const stage = document.querySelector<HTMLElement>('.stage');
  const scrim = stage?.querySelector('.scrim');
  if (!stage || !scrim || stage.querySelector('.winter-snow') || !isWinterCelebration(new Date())) return;

  const layer = document.createElement('div');
  layer.className = 'winter-snow';
  layer.setAttribute('aria-hidden', 'true');

  for (let index = 0; index < 19; index++) {
    const flake = document.createElement('span');
    flake.className = 'winter-flake';
    const duration = 17 + (index * 7 % 12);
    flake.style.setProperty('--x', `${3 + (index * 53 % 94)}%`);
    flake.style.setProperty('--size', `${11 + (index * 11 % 13)}px`);
    flake.style.setProperty('--duration', `${duration}s`);
    flake.style.setProperty('--delay', `-${((index * 13 % 19) + 0.5) / 19 * duration}s`);
    flake.style.setProperty('--sway', `${(index % 2 ? -1 : 1) * (12 + index * 3 % 38)}px`);
    flake.style.setProperty('--rotation', `${index * 23 % 60}deg`);
    flake.style.setProperty('--alpha', String(0.34 + (index * 7 % 8) * 0.041));
    flake.style.setProperty('--static-y', `${13 + (index * 19 % 72)}%`);

    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', crystal);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.45');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    flake.append(svg);
    layer.append(flake);
  }

  // Paint below the existing scrim, labels, timeline, and scrolling story captions.
  stage.insertBefore(layer, scrim);
  let onScreen = true;
  const pauseWhenHidden = (): void => {
    layer.classList.toggle('paused', document.hidden || !onScreen);
  };
  document.addEventListener('visibilitychange', pauseWhenHidden);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      pauseWhenHidden();
    }).observe(stage);
  }
  pauseWhenHidden();
}
