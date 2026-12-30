export {};

/**
 * Guards the explicit-success move to the results heading: focusable heading, reduced-motion
 * aware scroll, local-only trigger and cancellation on error/discard/route cleanup.
 * Run from `frontend/`: npm test -- logImportReveal
 */
type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
};
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

const ts = read('src/import/logImport.ts');
const css = read('src/import/logImport.css');

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

function block(startMarker: string, endMarker: string): string {
  const start = ts.indexOf(startMarker);
  const end = ts.indexOf(endMarker, start + startMarker.length);
  return start >= 0 && end > start ? ts.slice(start, end) : '';
}

const cancel = block('function cancelPendingReveal()', 'function revealResults()');
const reveal = block('function revealResults()', 'function exportProvenance()');
const renderTable = block('function renderRecordTable()', 'function movePage(');
const renderSuccess = block('function renderSuccess(', 'function renderResults()');
const applyBytes = block('function applyBytes(', 'function startBusy(');

check('results heading is programmatically focusable', ts.includes("const resultTitle = el('h2', 'ts-import-result-title');\n  resultTitle.tabIndex = -1;"));
check('pending reveal has a cancellable token/frame', cancel.includes('revealToken += 1') && cancel.includes('cancelAnimationFrame(revealFrame)'));
check(
  'reveal waits a frame and guards stale/error/discard/route state',
  reveal.includes('requestAnimationFrame') &&
    reveal.includes('token !== revealToken') &&
    reveal.includes('state.disposed') &&
    reveal.includes('state.failure !== null') &&
    reveal.includes('state.result === null') &&
    reveal.includes('resultsEl.hidden'),
);
check(
  'reveal focuses the results heading without native scroll and scrolls to it',
  reveal.includes("resultTitle.focus({ preventScroll: true })") &&
    reveal.includes("resultTitle.scrollIntoView({") &&
    reveal.includes('block: \'start\''),
);
check(
  'reveal respects prefers-reduced-motion',
  reveal.includes("matchMedia('(prefers-reduced-motion: reduce)')") &&
    reveal.includes("behavior: reduceMotion ? 'auto' : 'smooth'"),
);
check(
  'only explicit successful sample/upload schedules the reveal',
  applyBytes.includes("if (result.ok) revealResults();") &&
    !renderSuccess.includes('revealResults') &&
    !renderTable.includes('revealResults') &&
    !renderTable.includes('scrollIntoView') &&
    !renderTable.includes('.focus('),
);
check(
  'filters, locale repaint and status-only updates never call revealResults',
  !block('function applyLocale()', 'fileInput.addEventListener').includes('revealResults') &&
    !block('function renderStatus()', 'function downloadRedactedSummary').includes('revealResults') &&
    (['severityFilter', 'typeFilter', 'formatFilter', 'matchFilter'] as const).every((name) =>
      new RegExp(`${name}\\.addEventListener\\('change'[\\s\\S]*?renderRecordTable\\(\\);`).test(ts),
    ),
);
check(
  'reveal is cancelled on error, busy retry, discard and dispose',
  block('function finishFailure(', 'function applyBytes(').includes('cancelPendingReveal()') &&
    block('function startBusy(', 'async function loadFile(').includes('cancelPendingReveal()') &&
    block('function discard()', 'function applyLocale()').includes('cancelPendingReveal()') &&
    block('return () => {', '};\n}').includes('cancelPendingReveal()') &&
    block('function clearSuccessDom()', 'function renderRecordTable()').includes('cancelPendingReveal()') &&
    applyBytes.includes('cancelPendingReveal();\n      state.result = null;'),
);
check(
  'result heading scroll offset clears the fixed topbar and keeps the keyboard focus indicator',
  /\.ts-import-result-title\s*\{[^}]*scroll-margin-top:\s*calc\(var\(--topbar-h, 52px\) \+ 10px\)/.test(css) &&
    /\.ts-import-result-title:focus\s*\{[^}]*outline:\s*2px solid/.test(css) &&
    /\.ts-import-result-title:focus:not\(:focus-visible\)\s*\{[^}]*outline:\s*none/.test(css),
);
check(
  'short landscape compacts source spacing so status stays on the first fold',
  /@media \(max-height: 500px\) and \(max-width: 950px\) and \(orientation: landscape\)/.test(css) &&
    css.includes('body .ts-import {\n    padding-top: 8px;') &&
    css.includes('.ts-import-status {\n    margin-top: 6px;\n    padding: 0;'),
);
check(
  'log status is plain semantic text without a bordered status panel',
  !/\.ts-import-status \{[\s\S]*?border-left:/.test(css.slice(css.indexOf('.ts-import-status {'), css.indexOf('/* ---------- guide ---------- */'))) &&
    /body \.ts-import \.ts-import-card \.ts-import-status \{[\s\S]*?border: 0;[\s\S]*?background: transparent;/.test(css) &&
    /\.ts-import-status\[data-state='failure'\]\s*\{[^}]*color:\s*var\(--tsi-danger\)/.test(css),
);
check(
  'module still adds no network or storage calls',
  !/\bfetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB/.test(ts),
);

if (failures > 0) throw new Error(`${failures} log reveal check(s) failed`);
console.log('logImportReveal: ok');
