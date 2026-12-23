/** Homepage recording: plays only when visible, never for reduced motion or data saver. */
const film = document.querySelector('#film');
const toggle = document.querySelector('#film-toggle');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData === true;
let wanted = !calm;

const sync = () => {
  toggle.textContent = film.paused ? 'Play recording' : 'Pause recording';
};
const play = () => film.play().catch(() => sync()); // autoplay refused: the button still works

toggle.hidden = false;
sync();
film.addEventListener('play', sync);
film.addEventListener('pause', sync);
toggle.addEventListener('click', () => {
  wanted = film.paused;
  if (wanted) play();
  else film.pause();
});
new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting && wanted) play();
  else film.pause();
}).observe(film);
