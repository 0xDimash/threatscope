export {};

/**
 * Guards the log-review accessibility contract: focusable desktop scroll region, stacked
 * compact cards, 44 px compact controls and the AI example disclosure target.
 * Run from `frontend/`: npm test
 */
type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
};
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

const logTs = read('src/import/logImport.ts');
const logCss = read('src/import/logImport.css');
const aiCss = read('src/styles/aiWorkspace.css');
const compactQuery = '@media (max-width: 899px), (max-height: 500px) and (max-width: 950px)';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

check('log table wrap is a labelled region', logTs.includes("tableWrap.setAttribute('role', 'region')") && logTs.includes("tableWrap.setAttribute('aria-label'"));
check('log pager has named top/bottom groups with unique control labels', logTs.includes("createPager('Pagination top', 'top', true)") && logTs.includes("createPager('Pagination bottom', 'bottom', false)") && logTs.includes('`Previous page (${side})`') && logTs.includes('`Next page (${side})`') && logTs.includes("wrap.setAttribute('role', 'group')"));
check('only top pager note is a live status', logTs.includes("if (live) {") && logTs.includes("note.setAttribute('role', 'status')") && logTs.includes("note.setAttribute('aria-live', 'polite')"));
check('log event type filter uses normalized allowlisted labels', logTs.includes("makeFilter('Event type')") && logTs.includes('EVENT_TYPES.filter') && logTs.includes('eventTypeLabel(type)'));
check('table wrap is tabbable on desktop via compact query', logTs.includes("from '../ui/compact'") && logTs.includes('compactQuery.matches ? -1 : 0'));
check('log CSS uses the shell compact query', logCss.includes(compactQuery) && aiCss.includes(compactQuery));
const logCompact = logCss.slice(logCss.indexOf(compactQuery));
check('compact log layout stacks the record table', logCompact.includes('.ts-import-table {') && logCompact.includes('display: block;'));
check('compact log controls are 44 px', /min-height: 44px;/.test(logCompact) && /\.ts-import-guide summary \{[\s\S]*?min-height: 48px;/.test(logCompact));
const aiCompact = aiCss.slice(aiCss.indexOf(compactQuery));
check('AI example disclosure is 44 px on compact', /\.ai-ws-more > summary \{[\s\S]*?min-height: 44px;/.test(aiCompact));
check('both surfaces use shell color tokens', logCss.includes('var(--surface-1') && aiCss.includes('var(--surface-1') && logCss.includes('var(--accent') && aiCss.includes('var(--accent'));

if (failures > 0) throw new Error(`${failures} log/import accessibility check(s) failed`);
console.log('logImportA11y: ok');
