/**
 * Model-agnostic checks for the bounded City map camera helper.
 * Run from frontend/: npm test -- cityCamera
 */
import {
  CITY_CAMERA_MAX_ZOOM,
  cityCameraPointsBox,
  cityCameraViewBox,
  isCityCameraFit,
  panCityCamera,
  revealCityCamera,
  sameCityCamera,
  sanitizeCityCamera,
  zoomCityCamera,
  type CityCameraBox,
  type CityCameraState,
} from './cityCamera';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) console.log(`ok   ${name}`);
  else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `\n     ${detail}` : ''}`);
  }
}
const near = (a: number, b: number, epsilon = 1e-6): boolean => Math.abs(a - b) <= epsilon;
const within = (view: CityCameraBox, base: CityCameraBox): boolean =>
  view.x >= base.x - 1e-6 &&
  view.y >= base.y - 1e-6 &&
  view.x + view.width <= base.x + base.width + 1e-6 &&
  view.y + view.height <= base.y + base.height + 1e-6;

const base: CityCameraBox = { x: 0, y: 0, width: 1000, height: 580 };
const compact: CityCameraBox = { x: 205, y: 30, width: 680, height: 500 };

check('null camera fits the base box exactly', JSON.stringify(cityCameraViewBox(base, null)) === JSON.stringify(base) && JSON.stringify(cityCameraViewBox(compact, null)) === JSON.stringify(compact));
check('fit detection treats null and zoom 1 as fit', isCityCameraFit(null) && isCityCameraFit(undefined) && isCityCameraFit({ zoom: 1, centerX: 500, centerY: 290 }) && !isCityCameraFit({ zoom: 1.5, centerX: 500, centerY: 290 }));

const zoomed = zoomCityCamera(base, null, 2, { x: 600, y: 200 });
check('zoom creates a bounded camera', zoomed !== null && zoomed.zoom === 2);
const zView = cityCameraViewBox(base, zoomed);
check('zoom viewBox has half the base extent at 2x', near(zView.width, 500) && near(zView.height, 290));
check('zoom keeps the anchor at the same relative screen point', zoomed !== null && near((600 - zView.x) / zView.width, 0.6) && near((200 - zView.y) / zView.height, 200 / 580));

const maxZoom = zoomCityCamera(compact, null, 99, { x: 700, y: 250 });
check('zoom clamps above the fixed maximum', maxZoom !== null && maxZoom.zoom === CITY_CAMERA_MAX_ZOOM);
check('zoomed viewBox stays inside the base box', within(cityCameraViewBox(compact, maxZoom), compact));
check('zoom out to 1 returns fit null', zoomCityCamera(base, zoomed, 1) === null && zoomCityCamera(base, zoomed, -4) === null);

const panned = panCityCamera(base, zoomed, 0.2, -0.1);
const pannedView = cityCameraViewBox(base, panned);
check('pan moves by a fraction of the visible viewport', panned !== null && near(pannedView.x, zView.x + zView.width * 0.2) && near(pannedView.y, zView.y - zView.height * 0.1));
check('pan is a no-op at fit', panCityCamera(base, null, 0.2, 0.2) === null);
const hardRight = panCityCamera(base, zoomed, 50, 50);
const hardLeft = panCityCamera(base, zoomed, -50, -50);
check('pan clamps to the base box on every edge', within(cityCameraViewBox(base, hardRight), base) && within(cityCameraViewBox(base, hardLeft), base) && near(cityCameraViewBox(base, hardRight).x + cityCameraViewBox(base, hardRight).width, 1000) && near(cityCameraViewBox(base, hardLeft).x, 0));

const visibleTarget: CityCameraBox = { x: zView.x + 20, y: zView.y + 20, width: 80, height: 60 };
const revealedVisible = revealCityCamera(base, zoomed, visibleTarget, 12);
check('reveal leaves an already visible target unchanged', sameCityCamera(zoomed, revealedVisible));
const offscreenTarget: CityCameraBox = { x: 880, y: 40, width: 80, height: 60 };
const revealedOffscreen = revealCityCamera(base, zoomed, offscreenTarget, 12);
const revealView = cityCameraViewBox(base, revealedOffscreen);
check('reveal pans just enough to bring an offscreen target inside the view', revealedOffscreen !== null && revealedOffscreen.zoom === zoomed!.zoom && offscreenTarget.x >= revealView.x + 12 - 1e-6 && offscreenTarget.x + offscreenTarget.width <= revealView.x + revealView.width - 12 + 1e-6 && within(revealView, base));
check('reveal is a no-op at fit', revealCityCamera(base, null, offscreenTarget) === null);

const span = cityCameraPointsBox([{ x: 600, y: 80 }, { x: 760, y: 200 }], 40);
check('points box spans both endpoints with padding', JSON.stringify(span) === JSON.stringify({ x: 560, y: 40, width: 240, height: 200 }));

check('camera sanitising keeps valid bounded values', JSON.stringify(sanitizeCityCamera({ zoom: 2, centerX: 600, centerY: 220 }, base)) === JSON.stringify({ zoom: 2, centerX: 600, centerY: 220 }));
check('camera sanitising rejects bad shapes and fit values', [null, undefined, 'bad', [], { zoom: 1, centerX: 500, centerY: 290 }, { zoom: 2, centerX: 'x', centerY: 200 }, { zoom: Number.NaN, centerX: 500, centerY: 290 }].every((raw) => sanitizeCityCamera(raw, base) === null));
const clamped: CityCameraState | null = sanitizeCityCamera({ zoom: 99, centerX: 9999, centerY: -50 }, base);
check('camera sanitising clamps zoom and center into the base', clamped !== null && clamped.zoom === CITY_CAMERA_MAX_ZOOM && clamped.centerX === 800 && clamped.centerY === 116);
check('sameCityCamera treats all fit forms as equal and detects changes', sameCityCamera(null, null) && sameCityCamera(null, { zoom: 1, centerX: 1, centerY: 1 }) && !sameCityCamera(null, zoomed) && sameCityCamera(zoomed, { ...zoomed! }) && !sameCityCamera(zoomed, panCityCamera(base, zoomed, 0.1, 0)));

if (failures > 0) throw new Error(`${failures} city camera check(s) failed`);
console.log('cityCamera: ok');
