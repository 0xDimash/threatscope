import { initMenu, initReveal, initInView } from './page';
import { initRoom } from './room';
import { initRisk } from './risk';
import { initMitre } from './mitre';
import { initFlow } from './flow';
import { initTech } from './tech';
import { initChallenge } from './challenge';
import { initPreview } from './preview';
import { initLanes } from './lanes';
import { initAnalysis } from './analysis';

document.querySelector('[data-year]')!.textContent = String(new Date().getFullYear());
initMenu();
initRoom();
initRisk();
initMitre();
initFlow();
initTech();
initChallenge();
initPreview();
initLanes();
initAnalysis();
initReveal();
initInView();

/** The 3D hero waits until the page itself is done, so it never delays reading. */
const startHero = (): void => {
  const run = (): void => void import('./hero').then((m) => m.initHero());
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 1500 });
  else setTimeout(run, 300);
};
if (document.readyState === 'complete') startHero();
else addEventListener('load', startHero, { once: true });
