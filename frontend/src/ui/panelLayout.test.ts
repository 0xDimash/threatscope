/**
 * Tests for the Events panel layout rules. Plain script that throws on failure. Run from `frontend/`:
 *   node_modules/.bin/esbuild src/ui/panelLayout.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import {
  COLLAPSED_INSET,
  DEFAULT_EVENTS_WIDTH,
  MAX_EVENTS_WIDTH,
  MIN_EVENTS_WIDTH,
  clampWidth,
  insetFor,
  parseLayout,
  serializeLayout,
  widthFromPointer,
} from './panelLayout';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

check('width below the minimum is raised', clampWidth(100, 1440) === MIN_EVENTS_WIDTH);
check('width above the maximum is lowered', clampWidth(900, 2560) === MAX_EVENTS_WIDTH);
check('in-range width is kept', clampWidth(400, 1440) === 400);
check('the scene keeps most of a narrow window', clampWidth(560, 900) === 405);
check('a tiny window never goes below the minimum', clampWidth(560, 300) === MIN_EVENTS_WIDTH);
check('NaN gives the default', clampWidth(Number.NaN, 1440) === DEFAULT_EVENTS_WIDTH);

check('open inset matches the old fixed 350 px', insetFor({ width: 320, collapsed: false }) === 350);
check('inset follows the width', insetFor({ width: 420, collapsed: false }) === 450);
check('collapsed inset is the plain margin', insetFor({ width: 420, collapsed: true }) === COLLAPSED_INSET);

check('no saved layout gives defaults', parseLayout(null).width === DEFAULT_EVENTS_WIDTH && !parseLayout(undefined).collapsed);
check('saved layout round-trips', JSON.stringify(parseLayout(serializeLayout({ width: 380, collapsed: true }))) === '{"width":380,"collapsed":true}');
check('garbage gives defaults', parseLayout('{not json').width === DEFAULT_EVENTS_WIDTH);
check('wrong shapes give defaults', parseLayout('"x"').width === DEFAULT_EVENTS_WIDTH && parseLayout('null').width === DEFAULT_EVENTS_WIDTH);
check('bad field types give defaults', parseLayout('{"width":"wide","collapsed":"yes"}').collapsed === false);

check('pointer at the old edge gives the default width', widthFromPointer(1440 - 18 - 320, 1440) === 320);
check('dragging left widens the panel', widthFromPointer(900, 1440) > 320);
check('dragging far left stops at the cap', widthFromPointer(0, 1440) === MAX_EVENTS_WIDTH);
check('dragging right narrows to the minimum', widthFromPointer(1400, 1440) === MIN_EVENTS_WIDTH);

if (failures > 0) throw new Error(`${failures} check(s) failed`);
console.log('all panel layout checks passed');
