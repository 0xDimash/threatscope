/**
 * Shell-owned page views: loading state, mounts for the optional Logs and AI modules, their
 * honest fallback when the module is not in this build, and the not-found page.
 */
import type { Asset } from '../types/contract';
import { icon } from './icons';
import { NAV_ITEMS } from './shellRoutes';
import {
  asCleanup,
  guardAiWorkspace,
  guardLogImport,
  moduleErrorText,
  type Cleanup,
  type ModuleLoad,
} from './shellModules';
import { loadAiWorkspace, loadLogImport } from './shellLoader';

function loadingState(label: string): HTMLElement {
  const box = document.createElement('div');
  box.className = 'page-state';
  box.setAttribute('role', 'status');
  box.innerHTML = `<p class="page-state-text"></p>`;
  box.querySelector<HTMLElement>('.page-state-text')!.textContent = label;
  return box;
}

interface FallbackCopy {
  eyebrow: string;
  title: string;
  body: string;
  note: string;
  source: string;
}

function moduleFallback(copy: FallbackCopy, state: string, detail?: string): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'page-state';
  wrap.dataset.moduleState = state;
  wrap.innerHTML = `
    <div class="page-state-card">
      <span class="page-state-icon" aria-hidden="true">${icon('info', 22)}</span>
      <p class="page-state-eyebrow"></p>
      <h2 class="page-state-title"></h2>
      <p class="page-state-body"></p>
      <p class="page-state-detail" hidden></p>
      <p class="page-state-note"></p>
      <p class="page-state-source"></p>
      <div class="page-state-actions">
        <a class="btn-solid" href="#/">Back to workspace</a>
      </div>
    </div>
  `;
  wrap.querySelector<HTMLElement>('.page-state-eyebrow')!.textContent = copy.eyebrow;
  wrap.querySelector<HTMLElement>('.page-state-title')!.textContent = copy.title;
  wrap.querySelector<HTMLElement>('.page-state-body')!.textContent = copy.body;
  const detailEl = wrap.querySelector<HTMLElement>('.page-state-detail')!;
  if (detail) {
    detailEl.textContent = detail;
    detailEl.hidden = false;
  }
  wrap.querySelector<HTMLElement>('.page-state-note')!.textContent = copy.note;
  wrap.querySelector<HTMLElement>('.page-state-source')!.textContent = copy.source;
  return wrap;
}

function mountOptionalModule(
  page: HTMLElement,
  load: () => Promise<ModuleLoad>,
  guard: (module: unknown) => ((host: HTMLElement) => unknown) | null,
  copy: FallbackCopy,
  pageClass: string,
  missingState: string,
  label: string,
): Cleanup {
  let disposed = false;
  let unmount: Cleanup = () => {};
  page.className = `page ${pageClass}`;
  page.replaceChildren(loadingState(label));

  void (async () => {
    const result = await load();
    if (disposed) return;
    if (result.status === 'missing') {
      page.replaceChildren(moduleFallback(copy, missingState));
      return;
    }
    if (result.status === 'error') {
      page.replaceChildren(moduleFallback(copy, `${missingState}-error`, moduleErrorText(result.error)));
      return;
    }
    const mount = guard(result.module);
    if (!mount) {
      page.replaceChildren(moduleFallback(copy, `${missingState}-invalid`));
      return;
    }
    const host = document.createElement('div');
    host.className = 'module-host';
    page.replaceChildren(host);
    try {
      unmount = asCleanup(mount(host));
    } catch (error) {
      host.remove();
      page.replaceChildren(moduleFallback(copy, `${missingState}-error`, moduleErrorText(error)));
    }
  })();

  return () => {
    disposed = true;
    try {
      unmount();
    } catch {
      /* a failing worker cleanup must not block leaving the route */
    }
  };
}

const LOGS_COPY: FallbackCopy = {
  eyebrow: 'Logs',
  title: 'Log import module not available in this build',
  body: 'The shell route #/logs is ready, but frontend/src/import/index.ts is not part of this build yet. This page made no backend requests and nothing was read, uploaded or changed.',
  note: 'Asset matching uses the inventory already loaded in this session; open a Room first to load it. When the log import module is merged, it mounts here with the shell navigation kept outside.',
  source: 'Shell-owned fallback · no backend requests',
};

const AI_COPY: FallbackCopy = {
  eyebrow: 'AI workspace',
  title: 'AI workspace module not available in this build',
  body: 'The shell route #/ai is ready, but frontend/src/ui/aiWorkspace.ts is not part of this build yet. No provider, analysis or MCP call is made from the shell.',
  note: 'When the AI workspace module is merged, it mounts inside this page with its own pane navigation and the shell navigation kept outside.',
  source: 'Shell-owned fallback · no AI calls made',
};

export function mountLogsPage(page: HTMLElement, _getAssets: () => readonly Asset[]): Cleanup {
  // getAssets is accepted by the module contract; the shell only passes the read-only inventory.
  const load = loadLogImport;
  let disposed = false;
  let unmount: Cleanup = () => {};
  page.className = 'page page-module';
  page.replaceChildren(loadingState('Loading log import…'));

  void (async () => {
    const result = await load();
    if (disposed) return;
    if (result.status === 'missing') {
      page.replaceChildren(moduleFallback(LOGS_COPY, 'logs-missing'));
      return;
    }
    if (result.status === 'error') {
      page.replaceChildren(moduleFallback(LOGS_COPY, 'logs-error', moduleErrorText(result.error)));
      return;
    }
    const mount = guardLogImport(result.module);
    if (!mount) {
      page.replaceChildren(moduleFallback(LOGS_COPY, 'logs-invalid'));
      return;
    }
    const host = document.createElement('div');
    host.className = 'module-host';
    page.replaceChildren(host);
    try {
      unmount = asCleanup(mount(host, { getAssets: _getAssets }));
    } catch (error) {
      host.remove();
      page.replaceChildren(moduleFallback(LOGS_COPY, 'logs-error', moduleErrorText(error)));
    }
  })();

  return () => {
    disposed = true;
    try {
      unmount();
    } catch {
      /* ignore worker cleanup failures */
    }
  };
}

export function mountAiPage(page: HTMLElement): Cleanup {
  return mountOptionalModule(page, loadAiWorkspace, guardAiWorkspace, AI_COPY, 'page-module', 'ai-missing', 'Loading AI workspace…');
}

/**
 * Recovery view for a room whose WebGL scene could not be created or started. It never claims a
 * module is missing: the room exists, only 3D rendering is unavailable in this browser.
 */
export function mountRenderUnavailable(page: HTMLElement, detail?: string): Cleanup {
  page.className = 'page page-state-page';
  const wrap = document.createElement('div');
  wrap.className = 'page-state';
  wrap.dataset.moduleState = 'webgl-unavailable';
  wrap.innerHTML = `
    <div class="page-state-card">
      <span class="page-state-icon" aria-hidden="true">${icon('info', 22)}</span>
      <p class="page-state-eyebrow">Room · 3D rendering</p>
      <h2 class="page-state-title">3D rendering unavailable</h2>
      <p class="page-state-body">This browser could not start WebGL, so the 3D room view cannot be shown. The workspace, log import and AI tools still work.</p>
      <p class="page-state-detail" hidden></p>
      <p class="page-state-note">Enable WebGL or hardware acceleration in this browser, then reload to try the room again.</p>
      <nav class="page-state-links" aria-label="Available destinations">
        <a class="page-state-link" href="#/">${icon('workspace', 16)}<span>Workspace</span><span class="page-state-link-desc">Rooms and saved layouts</span></a>
        <a class="page-state-link" href="#/logs">${icon('logs', 16)}<span>Logs</span><span class="page-state-link-desc">Import local log files</span></a>
        <a class="page-state-link" href="#/ai">${icon('ai', 16)}<span>AI</span><span class="page-state-link-desc">AI analysis, skills and MCP</span></a>
      </nav>
    </div>
  `;
  const detailEl = wrap.querySelector<HTMLElement>('.page-state-detail')!;
  if (detail) {
    detailEl.textContent = detail;
    detailEl.hidden = false;
  }
  page.replaceChildren(wrap);
  return () => {};
}

export function mountNotFoundPage(page: HTMLElement, path: string): Cleanup {
  page.className = 'page page-state-page';
  const wrap = document.createElement('div');
  wrap.className = 'page-state';
  wrap.dataset.moduleState = 'not-found';
  wrap.innerHTML = `
    <div class="page-state-card">
      <span class="page-state-icon" aria-hidden="true">${icon('info', 22)}</span>
      <p class="page-state-eyebrow">404 · Unknown route</p>
      <h2 class="page-state-title">Page not found</h2>
      <p class="page-state-body"></p>
      <p class="page-state-note">Use the workspace navigation or one of these destinations.</p>
      <nav class="page-state-links" aria-label="Workspace destinations"></nav>
    </div>
  `;
  const body = wrap.querySelector<HTMLElement>('.page-state-body')!;
  body.textContent = path ? `No workspace page matches “#${path}”.` : 'No workspace page matches this address.';
  const links = wrap.querySelector<HTMLElement>('.page-state-links')!;
  for (const item of NAV_ITEMS) {
    const link = document.createElement('a');
    link.className = 'page-state-link';
    link.href = item.href;
    link.innerHTML = `${icon(item.key, 16)}<span></span><span class="page-state-link-desc"></span>`;
    link.querySelector<HTMLElement>('span')!.textContent = item.label;
    link.querySelector<HTMLElement>('.page-state-link-desc')!.textContent = item.description;
    links.append(link);
  }
  page.replaceChildren(wrap);
  return () => {};
}
