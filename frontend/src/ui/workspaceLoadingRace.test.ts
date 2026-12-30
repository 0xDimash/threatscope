/**
 * Contract guards for the Workspace initial-spaces load while the Guide, editor or a dialog owns
 * the screen. A late /api/spaces response must not replace the pending Workspace under them; it
 * waits for the current route sequence and refreshes once the blocking UI closes.
 * Run from `frontend/`: npm test -- workspaceLoadingRace
 */
export {};

type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

const main = read('src/main.ts');
const menu = read('src/ui/menu.ts');
const trigger = read('src/ui/guideTrigger.ts');
const editor = read('src/ui/newSpace.ts');

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}

const between = (text: string, start: string, end: string): string => {
  const from = text.indexOf(start);
  if (from === -1) return '';
  const to = text.indexOf(end, from + start.length);
  return to === -1 ? '' : text.slice(from, to);
};

const settle = between(main, 'function settleWorkspaceSpaces(', '\nfunction showMenu(');
const refresh = between(main, 'function refreshDeferredWorkspace(', '\nfunction showMenu(');
const blocked = between(main, 'function workspaceRefreshBlocked(', '\n/** Replace the pending Workspace');

check(
  'initial workspace load records settled spaces through the guarded refresh helper',
  main.includes('settleWorkspaceSpaces(seq);') &&
    /if \(!spacesSettled\) \{\s*void loadSpaces\(\)\.then\(\(\) => \{\s*spacesSettled = true;[\s\S]*?settleWorkspaceSpaces\(seq\);/.test(main),
);
check(
  'settled spaces wait while an open guide, unsaved editor or dialog owns the page',
  blocked.includes("document.querySelector('dialog[open], .modal-backdrop')") &&
    blocked.includes("menuRoot.querySelector('.pg-trigger[aria-expanded=\"true\"]')") &&
    settle.includes('if (workspaceRefreshBlocked())') &&
    settle.includes('pendingWorkspaceRefreshSeq = seq;') &&
    settle.includes('pendingWorkspaceRefreshSeq = null;') &&
    settle.includes('showMenu();'),
);
check(
  'deferred refresh is route-sequence guarded and only re-renders the current workspace',
  refresh.includes('const seq = pendingWorkspaceRefreshSeq;') &&
    refresh.includes('seq !== routeSeq || currentRoute?.name !== \'workspace\'') &&
    refresh.includes('pendingWorkspaceRefreshSeq = null;') &&
    refresh.includes('if (workspaceRefreshBlocked()) return;') &&
    refresh.includes('showMenu();'),
);
check(
  'leaving the route drops any deferred refresh so a quick return cannot remount stale state',
  /function disposePage\(\): void \{\s*pendingWorkspaceRefreshSeq = null;/.test(main),
);
check(
  'guide close reports only user/still-open closes, never disposal',
  trigger.includes('onClose?: () => void') &&
    /function requestClose\(focusTrigger: boolean\): void \{[\s\S]*?const wasOpen = open;[\s\S]*?if \(wasOpen\) onClose\?\.\(\);/.test(trigger) &&
    !between(trigger, 'return () => {', '}' ).includes('onClose?.()') &&
    menu.includes('onGuideClose?(): void;') &&
    menu.includes("guidePanelHost.className = 'pg-panel-host'") &&
    menu.includes('mountGuide(triggerHost, guidePanelHost, callbacks.onGuideClose)') &&
    menu.includes('main.append(head, guidePanelHost') &&
    main.includes('onGuideClose(): void {\n      refreshDeferredWorkspace();\n    },') &&
    menu.includes('mountGuideTrigger(triggerHost, panelHost, onClose)'),
);
check(
  'settings and editor closes both resume a deferred workspace refresh',
  /onClose\(\): void \{[\s\S]*?refreshDeferredWorkspace\(\);/.test(main) &&
    (main.match(/onClose\(\): void \{\s*refreshDeferredWorkspace\(\);\s*\},/g) ?? []).length === 2 &&
    editor.includes('onClose?(): void;') &&
    /function close|const close = \(fromRoute = false\): void => \{[\s\S]*?callbacks\.onClose\?\.\(\);/.test(editor),
);
check(
  'showMenu remembers and restores the compact menu scroll container as well as the columns',
  main.includes('savedMenuScroll = { main: 0, side: 0, menu: 0 }') &&
    main.includes('menu: menuRoot.scrollTop,') &&
    main.includes('menuRoot.scrollTop = savedMenuScroll.menu;'),
);
check(
  'workspace refresh adds no fetch, storage, timer, animation frame or observer',
  ![blocked, settle, refresh].some((part) =>
    /\bfetch\s*\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|setTimeout|setInterval|requestAnimationFrame|MutationObserver|ResizeObserver/.test(part),
  ) && !/setTimeout|setInterval|MutationObserver/.test(between(trigger, 'function requestClose(', '\n  trigger.addEventListener(')),
);

if (failures > 0) throw new Error(`${failures} workspace loading race check(s) failed`);
console.log('workspaceLoadingRace: ok');
