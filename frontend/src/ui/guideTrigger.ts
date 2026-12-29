/**
 * Tiny eager Workspace Guide trigger. Keeps the localized button, accessibility attributes,
 * loading/error/retry placeholder and cancellation state in the cold entry; the full Guide panel,
 * its prose dictionaries and guided demo are lazy-imported only when the user explicitly opens it.
 */
import './guideTrigger.css';
import { getLocale, subscribeLocale, type Locale } from '../i18n';
import { guideChromeText } from './guideChrome';

interface PanelModule {
  mountProductGuide: (
    panelHost: HTMLElement,
    options: {
      panelId: string;
      trigger: HTMLButtonElement;
      onRequestClose(): void;
    },
  ) => { open(focusPanel?: boolean): void; close(): void; dispose(): void };
}

let triggerCount = 0;
let panelPromise: Promise<PanelModule> | null = null;

function loadPanelModule(): Promise<PanelModule> {
  panelPromise ??= import('./productGuide').catch((error: unknown) => {
    panelPromise = null;
    throw error;
  });
  return panelPromise;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

export function mountGuideTrigger(triggerHost: HTMLElement, panelHost: HTMLElement, onClose?: () => void): () => void {
  triggerCount += 1;
  const panelId = `pg-${triggerCount}-panel`;
  const controller = new AbortController();
  const { signal } = controller;

  let disposed = false;
  let open = false;
  let locale: Locale = getLocale();
  let requestToken = 0;
  let panel: ReturnType<PanelModule['mountProductGuide']> | null = null;

  let statusEl: HTMLElement | null = null;
  let statusText: HTMLParagraphElement | null = null;
  let statusRetry: HTMLButtonElement | null = null;
  let statusMode: 'loading' | 'error' | null = null;

  const root = el('div', 'pg');
  const trigger = el('button', 'pg-trigger');
  trigger.type = 'button';
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', panelId);
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.dataset.focusKey = 'guide';

  function syncTrigger(): void {
    trigger.textContent = guideChromeText('pg.trigger', locale);
    trigger.setAttribute('aria-label', guideChromeText(open ? 'pg.triggerCloseAria' : 'pg.triggerOpenAria', locale));
    trigger.setAttribute('aria-expanded', String(open));
  }

  function syncStatus(): void {
    if (!statusEl || !statusText || !statusRetry || !statusMode) return;
    statusEl.setAttribute('aria-label', guideChromeText('pg.title', locale));
    if (statusMode === 'loading') statusEl.setAttribute('aria-busy', 'true');
    else statusEl.removeAttribute('aria-busy');
    statusText.textContent = guideChromeText(statusMode === 'loading' ? 'pg.guideLoading' : 'pg.guideLoadError', locale);
    statusRetry.hidden = statusMode !== 'error';
    statusRetry.textContent = guideChromeText('pg.guideRetry', locale);
  }

  function showStatus(mode: 'loading' | 'error', focus: boolean): void {
    if (!statusEl) {
      statusEl = el('section', 'pg-panel pg-panel-status');
      statusEl.id = panelId;
      statusEl.tabIndex = -1;
      statusEl.setAttribute('role', 'dialog');
      statusEl.setAttribute('aria-modal', 'false');
      statusText = el('p', 'pg-status-text');
      statusRetry = el('button', 'pg-retry');
      statusRetry.type = 'button';
      statusRetry.addEventListener('click', () => {
        if (disposed || !open || panel) return;
        beginLoad();
      });
      statusEl.append(statusText, statusRetry);
      panelHost.append(statusEl);
    }
    statusMode = mode;
    syncStatus();
    if (focus) statusEl.focus();
  }

  function removeStatus(): void {
    statusEl?.remove();
    statusEl = null;
    statusText = null;
    statusRetry = null;
    statusMode = null;
  }

  function beginLoad(): void {
    const token = ++requestToken;
    showStatus('loading', true);
    void loadPanelModule().then(
      (module) => {
        if (disposed || !open || token !== requestToken || panel) return;
        let mounted: ReturnType<PanelModule['mountProductGuide']>;
        try {
          mounted = module.mountProductGuide(panelHost, {
            panelId,
            trigger,
            onRequestClose: () => requestClose(true),
          });
        } catch {
          if (!disposed && open && token === requestToken) showStatus('error', true);
          return;
        }
        if (disposed || !open || token !== requestToken) {
          mounted.dispose();
          return;
        }
        panel = mounted;
        removeStatus();
        try {
          panel.open(true);
        } catch {
          panel.dispose();
          panel = null;
          if (!disposed && open && token === requestToken) showStatus('error', true);
        }
      },
      () => {
        if (disposed || !open || token !== requestToken) return;
        showStatus('error', true);
      },
    );
  }

  function requestOpen(): void {
    if (disposed || open) return;
    open = true;
    syncTrigger();
    if (panel) {
      panel.open(true);
      return;
    }
    beginLoad();
  }

  function requestClose(focusTrigger: boolean): void {
    if (disposed) return;
    const wasOpen = open;
    open = false;
    requestToken += 1;
    syncTrigger();
    if (focusTrigger) trigger.focus({ preventScroll: true });
    if (wasOpen) onClose?.();
    panel?.close();
    removeStatus();
  }

  trigger.addEventListener(
    'click',
    () => {
      if (open) requestClose(true);
      else requestOpen();
    },
    { signal },
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (!open || panel || event.key !== 'Escape') return;
      const active = document.activeElement;
      if (active !== trigger && !(statusEl && statusEl.contains(active))) return;
      event.preventDefault();
      requestClose(true);
    },
    { signal },
  );

  const stopLocale = subscribeLocale((next) => {
    if (disposed) return;
    locale = next;
    syncTrigger();
    syncStatus();
  });

  syncTrigger();
  root.append(trigger);
  triggerHost.append(root);

  return () => {
    if (disposed) return;
    disposed = true;
    open = false;
    requestToken += 1;
    stopLocale();
    controller.abort();
    panel?.dispose();
    panel = null;
    removeStatus();
    root.remove();
  };
}
