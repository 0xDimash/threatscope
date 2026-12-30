/**
 * Guards the shell localization wiring boundaries:
 * - main initializes i18n and updates only shell/title/workspace on locale change;
 * - a locale switch never re-mounts an active Room, Building, Logs, AI, guide or unsaved dialog;
 * - Settings owns the accessible language selector and updates copy in place;
 * - header/routes/recovery copy use the dictionaries.
 * Run from `frontend/`: npm test -- shellLocalization
 */
export {};

type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}

const main = read('src/main.ts');
const routes = read('src/ui/shellRoutes.ts');
const header = read('src/ui/shellHeader.ts');
const settings = read('src/ui/settings.ts');
const modulePages = read('src/ui/modulePages.ts');
const recovery = read('src/ui/routeRecovery.ts');

// main.ts explicit init + CSS + shell-only locale updates
check('main initializes i18n explicitly before rendering', /initI18n\(\);/.test(main));
check('main imports languageSwitcher CSS before mobile overrides', main.indexOf("import './ui/languageSwitcher.css';") > -1 && main.indexOf("import './ui/languageSwitcher.css';") < main.indexOf("import './styles/mobile.css';"));
const subStart = main.indexOf('subscribeLocale(() => {');
const subEnd = subStart > -1 ? main.indexOf('\n});', subStart) : -1;
const localeBlock = subStart > -1 && subEnd > subStart ? main.slice(subStart, subEnd) : '';
check('locale subscription updates document title and header', localeBlock.includes('currentRouteTitle()') && localeBlock.includes('header.setRoute(currentRoute, headerContextFor(currentRoute))'));
check('locale subscription re-renders workspace menu only', localeBlock.includes("currentRoute?.name === 'workspace'") && localeBlock.includes('showMenu('));
check(
  'locale subscription repaints workspace labels in place while the guide is open',
  localeBlock.includes('repaintMenuLocale()') && read('src/ui/menu.ts').includes('export function repaintMenuLocale'),
);
check(
  'locale subscription never remounts room/building/logs/AI pages',
  localeBlock.length > 0 && !/openSpace\(|showPage\(|mountBuildingPage\(|mountLogsPage\(|mountAiPage\(|mountRoomLoading\(|mountRoomRecovery\(/.test(localeBlock),
);
check(
  'workspace locale re-render is skipped for open dialogs/unsaved editors/guide',
  main.includes('canRerenderWorkspaceForLocale') &&
    main.includes(".modal-backdrop:not([data-settings-modal])") &&
    main.includes("menuRoot.querySelector('.pg-panel:not([hidden])')"),
);
check('main handles focus after settings modal closes over a re-rendered menu', main.includes('[data-focus-key="settings"]'));

// Settings: language selector in-place updates, cleanup, no appearance rebuild on locale switch
check('settings mounts the native language switcher with hidden row label', settings.includes('mountLanguageSwitcher(languageHost, { hideLabel: true })'));
check('settings subscribes to locale and disposes both subscription and switcher', settings.includes('subscribeLocale(applyLocale)') && settings.includes('languageSwitcher.dispose()') && settings.includes('stopLocale()'));
check('settings marks its modal for safe workspace re-render', settings.includes("modal.dataset.settingsModal = 'true'"));
check('settings localizes title, close, note, footer, rows and language row', ['settings.title', 'settings.close', 'settings.note', 'settings.footer', 'settings.language', 'settings.languageKeepNote'].every((key) => settings.includes(`'${key}'`)));
check('settings localizes figure export labels and notices', ['settings.figures', 'settings.figureMode', 'settings.figureNotice', 'settings.syntheticTimelineNote', 'settings.stateConfirmBody'].every((key) => settings.includes(`'${key}'`)));
check('settings no longer imports untranslated figure notice constants', !settings.includes('FIGURE_EXPORT_NOTICE') && !settings.includes('SYNTHETIC_TIMELINE_EXPORT_NOTE'));
check('settings keeps checkbox state mutation as the only onChange caller', (settings.match(/callbacks\.onChange\(\)/g) ?? []).length === 1);
check('settings language row is not a wrapping label', settings.includes("languageRow.className = 'modal-row modal-row-language'") && settings.includes("document.createElement('div')"));

// Header and routes read translations at access/repaint time
check('shellRoutes uses t() and no hardcoded English nav/title copy', routes.includes("import { t } from '../i18n'") && !routes.includes('Rooms and saved layouts') && !routes.includes('Workspace · ThreatScope 3D') && !routes.includes('Page not found · ThreatScope 3D'));
check('nav items resolve label/description/tag through getters', routes.includes('get label(): string') && routes.includes('get description(): string') && routes.includes('get tag(): string | undefined'));
check('shell header subscribes to locale and repaints chrome/route/status', header.includes('subscribeLocale(') && header.includes('paintStatic()') && header.includes('paintRoute()') && header.includes('paintStatus()'));
check('shell header uses localized status/nav keys and no old English aria copy', header.includes("t('status.connected')") && header.includes("t('nav.settings')") && !header.includes('Browse devices placed in this room') && !header.includes('Synthetic demonstration. Not live telemetry.'));
check('shell header cleans up locale and connection subscriptions on dispose', header.includes('const stopLocale = subscribeLocale') && header.includes('stopLocale();') && header.includes('unwatchConnection();'));
check('room header context localizes known badge and device count while keeping raw title', main.includes("spaceStateLabel(space)") && main.includes("deviceCountLabel(count)") && main.includes("title: space?.title || route.id"));

// Recovery copy and shell state views update in place without remounting modules
check('routeRecovery resolves copy through t()', recovery.includes("import { t } from '../i18n'") && recovery.includes("t('status.roomLoadingEyebrow')") && recovery.includes("t('status.moduleMissingLogsEyebrow')"));
check('recovery has no hardcoded old English copy', !recovery.includes("Room · Loading") && !recovery.includes("Check your connection to this app, then reload to try again."));
check('modulePages subscribes shell state/not-found views to locale', (modulePages.match(/subscribeLocale\(paint\)/g) ?? []).length >= 2);
check('modulePages keeps mounted modules untouched on locale switch', modulePages.includes('Once the module mounts it owns its content and state') && modulePages.includes('disposeActiveState()'));
check('modulePages uses localized action/destination keys', modulePages.includes("t('button.reloadPage')") && modulePages.includes("t('button.backToWorkspace')") && modulePages.includes("'nav.otherDestinations'") && modulePages.includes("'nav.workspaceDestinations'"));

// City route: native #/city, lazy module guard, stable host for WeakMap restore, synthetic shell only.
const loader = read('src/ui/shellLoader.ts');
const modules = read('src/ui/shellModules.ts');
const routesModule = read('src/ui/shellRoutes.ts');
const cssWorkspace = read('src/ui/workspace.css');
const guidedModel = read('src/ui/guidedDemoModel.ts');
check('shell route parses native #/city and exposes five nav items', routesModule.includes("raw === '/city'") && routesModule.includes("href: '#/city'") && routesModule.includes("key: 'city'") && routesModule.includes("case 'city':"));
check('City loader is lazy and guarded independently of Logs/AI/Building', loader.includes("import.meta.glob('./cityWorkspace.ts')") && loader.includes('export function loadCityWorkspace') && modules.includes('export function guardCityWorkspace') && modules.includes("fnOf(module, 'mountCityWorkspace')"));
check('modulePages mounts City through a persistent host for module-memory restore', modulePages.includes('export function mountCityPage') && modulePages.includes('persistentCityHost') && modulePages.includes("mountModulePage(page, 'city', loadCityWorkspace, guardCityWorkspace") && modulePages.includes('subscribeLocale(paint)'));
check('main routes City and keeps feed scope restricted to workspace/space', main.includes("route.name === 'city'") && main.includes('mountCityPage(pageRoot)') && main.includes("const wantsFeed = next.name === 'workspace' || next.name === 'space';"));
check(
  'City route uses synthetic header context without kind/meta eyebrows',
  routesModule.includes("case 'city':\n      return { kind: '', title: t('context.cityTitle'), provenance: 'synthetic' };") &&
    routesModule.includes("case 'building':\n      return { kind: '', title: t('nav.building'), provenance: 'synthetic' };"),
);
check(
  'workspace keeps five compact single-line nav items and direct city entry',
  cssWorkspace.includes('flex: 0 0 auto;') &&
    cssWorkspace.includes('min-width: var(--wsh-tap);') &&
    cssWorkspace.includes('white-space: nowrap;') &&
    cssWorkspace.includes('@media (max-width: 399px)') &&
    read('src/ui/menu.ts').includes("navLink('city', false, jobs)"),
);
check(
  'compact workspace nav shows localized short label with full aria name and no hidden scroll',
  cssWorkspace.includes('overflow: visible;') &&
    !cssWorkspace.includes('scrollbar-width: none;') &&
    cssWorkspace.includes('.wsh-nav-label-short') &&
    cssWorkspace.includes('justify-content: space-between;') &&
    read('src/ui/menu.ts').includes("t('nav.workspaceShort')") &&
    read('src/ui/menu.ts').includes("setAttribute('aria-label', fullLabel())") &&
    read('src/i18n/en.ts').includes("'nav.workspaceShort': 'Workspace'") &&
    read('src/i18n/ru.ts').includes("'nav.workspaceShort': 'Обзор'") &&
    read('src/i18n/kk.ts').includes("'nav.workspaceShort': 'Шолу'"),
);
const shellCss = read('src/styles/shell.css');
check(
  'City desktop rail lets meta shrink and hides the kind label while narrow so RU/KK title stays readable',
  shellCss.includes("body[data-route='city'] .topbar-title {\n    flex-shrink: 0;") &&
    shellCss.includes("body[data-route='city'] .topbar-meta {\n    flex-shrink: 999;") &&
    shellCss.includes("body[data-route='city'] .topbar-kind {\n    display: none;"),
);
check('Guide City topic links to the real route with illustrative badge', guidedModel.includes("href: '#/city'") && /city: \{[\s\S]*?badgeKey: 'gd\.badge\.illustrative'/.test(guidedModel));

if (failures > 0) throw new Error(`${failures} shell localization check(s) failed`);
console.log('shellLocalization: ok');
