export {};

/**
 * Guards the compact Building first fold: duplicate sidebar title/chrome is hidden on compact
 * only, the explicit synthetic/not-cause trust note stays visible, and selection/search stay
 * ahead of the longer event and view lists. Run from `frontend/`: npm test -- buildingCompact
 */
type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
};
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

const page = read('src/ui/buildingPage.ts');
const css = read('src/ui/buildingModeSwitch.css');

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

const compactStart = css.indexOf('@media (max-width: 899px), (max-height: 500px) and (max-width: 950px) {\n  #page .bld .bld-side');
const compactEnd = css.indexOf('@media (prefers-reduced-motion: reduce)', compactStart);
const compact = compactStart >= 0 && compactEnd > compactStart ? css.slice(compactStart, compactEnd) : '';

check('compact Building styles exist and are scoped under #page .bld', compact.length > 0 && compact.includes('#page .bld .bld-eyebrow'));
check(
  'compact hides duplicate sidebar eyebrow, heading and model line',
  /#page \.bld \.bld-eyebrow,\s*#page \.bld \.bld-heading,\s*#page \.bld \.bld-model\s*\{\s*display:\s*none;/.test(compact),
);
check(
  'compact keeps the trust callout visible',
  compact.includes('#page .bld .bld-callout') && !/#page \.bld \.bld-callout\s*\{[^}]*display:\s*none/.test(compact),
);
check(
  'markup still renders fictional/not-live/not-cause trust copy',
  page.includes("t('building.fixtureCallout')") &&
    page.includes("t('building.fixtureCalloutBody')") &&
    page.includes('class="bld-callout" role="note"'),
);
check(
  'compact keeps selected target and search ahead of events/view',
  page.indexOf('id="bld-pick-section"') < page.indexOf('id="bld-discovery"') &&
    page.indexOf('id="bld-discovery"') < page.indexOf('bld-section--events'),
);
check(
  'empty selected-target section is hidden on compact until a pick exists',
  page.includes('pickSection.classList.toggle(\'has-value\', Boolean(desc))') &&
    compact.includes('#page .bld #bld-pick-section:not(.has-value) {\n    display: none;'),
);
check(
  'compact status remains a live region without taking visual fold space',
  page.includes('id="bld-status" role="status" aria-live="polite"') &&
    /#page \.bld \.bld-status\s*\{[\s\S]*?clip-path:\s*inset\(50%\)/.test(compact),
);
check(
  'topbar/stage provenance and model controls remain in the page markup',
  page.includes('bld-stage-tag') &&
    page.includes('id="bld-model-select"') &&
    page.includes("t('building.syntheticModel')") &&
    page.includes("t('building.fictional')"),
);

if (failures > 0) throw new Error(`${failures} compact Building hierarchy check(s) failed`);
console.log('buildingCompactHierarchy: ok');
