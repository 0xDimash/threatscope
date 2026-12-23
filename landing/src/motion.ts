/** One switch for every looping animation on the page: pause button plus prefers-reduced-motion. */
type Listener = (playing: boolean) => void;

const query = matchMedia('(prefers-reduced-motion: reduce)');
const listeners = new Set<Listener>();
let playing = !query.matches;

function apply(): void {
  document.documentElement.classList.toggle('still', !playing);
  listeners.forEach((fn) => fn(playing));
}

export const isPlaying = (): boolean => playing;
export function setPlaying(next: boolean): void {
  playing = next;
  apply();
}
export function onMotion(fn: Listener): void {
  listeners.add(fn);
}

query.addEventListener('change', () => setPlaying(!query.matches));
apply();
