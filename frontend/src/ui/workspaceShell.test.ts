/**
 * Guards the workspace shell rail contract: desktop-only charcoal rail + inset rounded workspace,
 * dark preference keeps the same geometry, and compact phone/Room/City surfaces stay untouched.
 * Run from `frontend/`: npm test -- workspaceShell
 */
export {};

type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

const shell = read('src/styles/shell.css');
const rail = read('src/styles/workspaceShell.css');
const mobile = read('src/styles/mobile.css');

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
}

const desktopQuery = '@media (min-width: 900px) and (not ((max-height: 500px) and (max-width: 950px)))';
check('shell.css imports the dedicated workspace rail stylesheet', shell.includes("@import './workspaceShell.css';"));
check('rail rules live in the desktop non-compact query only', rail.includes(desktopQuery) && rail.includes("html[data-workspace-appearance='dark'] #menu .wsh .wsh-main") && !rail.includes('prefers-color-scheme'));
const railWidth = /grid-template-columns:\s*(\d+)px minmax\(0, 1fr\)/.exec(rail);
const width = railWidth ? Number(railWidth[1]) : 0;
check('desktop rail width stays within 80-92px', width >= 80 && width <= 92, String(width));
check('rail is charcoal and workspace is a rounded inset surface', /#menu\s*\{[^}]*background:\s*#18191b/.test(rail) && /\.wsh-main\s*\{[^}]*border-radius:\s*28px/.test(rail));
check('active nav item is an accessible naked icon pill with >= 44px target and tooltip', /\.wk-nav-item\.is-active\s*\{[^}]*background:\s*#f2f0e9/.test(rail) && /\.wk-nav-item\s*\{[^}]*min-height:\s*44px/.test(rail) && /\.wk-nav-item\s*\{[^}]*flex-direction:\s*column/.test(rail) && rail.includes('content: attr(aria-label);') && /\.wsh-nav-label\s*\{[^}]*display:\s*none/.test(rail));
check('settings control keeps a 44px touch target and truthful status stays in the rail', /\.wsh-settings\s*\{[^}]*min-height:\s*44px/.test(rail) && /\.menu-status\.hud-conn\s*\{/.test(rail) && /\.wsh-version\s*\{/.test(rail));
check('brand uses the requested cream 46px tile', /\.wsh-brand\s*\{[^}]*width:\s*46px/.test(rail) && /\.wsh-brand\s*\{[^}]*height:\s*46px/.test(rail) && /\.wsh-brand\s*\{[^}]*background:\s*#f2f0e9/.test(rail));
check('explicit dark appearance keeps the same geometry with dark surface tokens', /html\[data-workspace-appearance='dark'\] #menu \.wsh \.wsh-main\s*\{[^}]*background:\s*#1a1c1b/.test(rail) && /html\[data-workspace-appearance='dark'\] #menu \.wsh \.wsh-main\s*\{[\s\S]*?--text:\s*#f3f1e9/.test(rail));
check('rail css avoids gradients, glows and external assets', !/gradient|box-shadow|url\(/i.test(rail));
check('compact phone header/nav stays owned by mobile.css (no workspace rail override there)', !/wsh-side|wsh-main/.test(mobile));

if (failures > 0) throw new Error(`${failures} workspace shell check(s) failed`);
console.log('workspaceShell: ok');
