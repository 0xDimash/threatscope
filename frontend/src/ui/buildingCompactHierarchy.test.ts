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

check('compact Building styles exist and are scoped under #page .bld', compact.length > 0 && compact.includes('#page .bld .bld-heading'));
check(
  'compact hides duplicate sidebar heading and model line',
  /#page \.bld \.bld-heading,\s*#page \.bld \.bld-model\s*\{\s*display:\s*none;/.test(compact),
);
check(
  'compact keeps the trust callout visible',
  compact.includes('#page .bld .bld-callout') && !/#page \.bld \.bld-callout\s*\{[^}]*display:\s*none/.test(compact),
);
check(
  'markup still renders one persistent synthetic/not-live callout with a concise caveat',
  page.includes("t('building.fixtureCallout')") &&
    page.includes("buildingT('page.calloutCaveat')") &&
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
  'compact status stays a live region and routine messages stay visually compact',
  page.includes('id="bld-status" role="status" aria-live="polite"') &&
    page.includes("statusEl.classList.toggle('is-compact-visible', compactVisible)") &&
    /#page \.bld \.bld-status\s*\{[\s\S]*?clip-path:\s*inset\(50%\)/.test(compact) &&
    /#page \.bld \.bld-status\.is-compact-visible\s*\{[\s\S]*?position:\s*static;[\s\S]*?clip:\s*auto;[\s\S]*?clip-path:\s*none;/.test(compact),
);
const announceCalls = [...page.matchAll(/(?<!function )announce\(([\s\S]*?)\);/g)].map((match) => match[1].trim());
check(
  'every announce call passes an explicit compact-visible boolean flag',
  announceCalls.length > 25 && announceCalls.every((args) => /,\s*(?:true|false),?$/.test(args)),
);
for (const [label, key, expected] of [
  ['evidence unavailable', "announce(buildingT('page.evidenceUnavailable'), true)", true],
  ['evidence show failure', "announce(buildingT('page.evidenceShowFailed'), true)", true],
  ['evidence could not show', "buildingT('page.evidenceCouldNotShow', { label: summary.label }), true)", true],
  ['evidence showing provenance', "buildingT('page.evidenceShowing', { label: summary.label }), true)", true],
  ['evidence cleared', "announce(buildingT('page.evidenceCleared'), true)", true],
  ['selected device', "announce(buildingT('page.selectedDevice', { title: desc.title, context: desc.context }), true)", true],
  ['selected target', "announce(selectedAnnouncement(desc), true)", true],
  ['view failure', "announce(buildingT('page.viewFailed', { view: buildingViewCopy(view, model) }), true)", true],
  ['view unavailable', "announce(buildingT('page.viewUnavailable'), true)", true],
  ['context interrupted', "announce(buildingT('page.contextInterruptedLive'), true)", true],
  ['context terminal', "announce(buildingT('page.contextTerminalLive'), true)", true],
  ['context restored', "announce(buildingT('page.contextRestoredLive'), true)", true],
  ['floor plan failure keep', "announce(buildingT('page.floorPlanFailedKeep'), true)", true],
  ['floor plan failure back to 3D', "announce(buildingT('page.floorPlanFailedBack3d'), true)", true],
  ['3D failed fallback', "announce(buildingT('page.mode3dFailed2d'), true)", true],
  ['notice fallback', "announce(`${noticeCopy(notice.kind).title}.`, true)", true],
  ['routine ready', "false,\n    );\n  }\n\n  function announceFloorPlan", false],
  ['routine view navigation', "announce(buildingT('page.viewAnnounce', { view: buildingViewCopy(currentView, model) }), false)", false],
  ['routine 3D view', "announce(buildingT('page.mode3dView', { name: VARIANT_COPY[variant].name }), false)", false],
  ['routine loading', "announce(buildingT('page.loading2d'), false)", false],
  ['routine loading short', "announce(buildingT('page.loading2dShort'), false)", false],
  ['routine loading model', "announce(buildingT('page.loadingModel2d', { name: VARIANT_COPY[value].name }), false)", false],
] as const) {
  check(`${expected ? 'important' : 'routine'} compact status: ${label}`, page.includes(key));
}
check(
  'model controls remain and the repeated synthetic stage tag is removed',
  !page.includes('bld-stage-tag') &&
    page.includes('id="bld-model-select"') &&
    page.includes("t('building.syntheticModel')") &&
    !page.includes('bld-eyebrow') &&
    !page.includes('bld-variant-badge'),
);
check(
  'event rows use a severity marker plus localized meta and stripped fixture prefix',
  page.includes('bld-event-mark') &&
    page.includes('button.dataset.severity = eventSeverityClass(desc)') &&
    page.includes('buildingEventDisplayLabel(') &&
    /data-severity='critical'\] \.bld-event-mark/.test(css) &&
    /data-severity='high'\] \.bld-event-mark/.test(css) &&
    /data-severity='medium'\] \.bld-event-mark/.test(css) &&
    /data-severity='low'\] \.bld-event-mark/.test(css),
);
check(
  'desktop sidebar title aligns with the display brand scale',
  /#page \.bld \.bld-heading\s*\{[\s\S]*?font-size:\s*26px;[\s\S]*?font-weight:\s*700;[\s\S]*?letter-spacing:\s*-0\.03em;/.test(css),
);
const pickerCss = read('src/ui/buildingFloorPicker.css');
const discoveryCss = read('src/ui/buildingDiscovery.css');
check(
  'short landscape keeps the full-width two-row model/floor rail',
  !pickerCss.includes('flex: 0 1 248px') &&
    !/bld-stage-rail\s*\{[^}]*flex-direction:\s*row/.test(pickerCss.slice(pickerCss.lastIndexOf('@media (max-height: 500px)'))),
);
check(
  'short landscape sidebar widens without starving the canvas',
  /@media \(max-height: 500px\) and \(max-width: 950px\) \{[\s\S]*?#page \.bld \.bld-side\s*\{[\s\S]*?width:\s*clamp\(236px, 42vw, 280px\);/.test(css),
);
check(
  'short landscape discovery filters stack and placeholder fits',
  /@media \(max-height: 500px\) and \(max-width: 950px\) and \(orientation: landscape\) \{\s*\.bd-filters\s*\{\s*grid-template-columns:\s*minmax\(0, 1fr\);\s*\}\s*\.bd-input::placeholder\s*\{\s*font-size:\s*14px;/.test(discoveryCss),
);
check(
  'synthetic callout and fallback notice rely on icon/text, not a colored left rule',
  /#page \.bld \.bld-callout\s*\{[^}]*border-left:\s*0/.test(css) &&
    page.includes('class="bld-callout" role="note">${icon(\'info\', 14)}') &&
    !/\.bld-mode-notice\s*\{[^}]*border-left:/.test(css),
);

if (failures > 0) throw new Error(`${failures} compact Building hierarchy check(s) failed`);
console.log('buildingCompactHierarchy: ok');
