/**
 * Optional first-run investigation guide. Mounts a native localized "Guide" button into the
 * workspace header and a non-modal inline panel below it, closed until the user opens it.
 *
 * The open panel leads with short illustrative micro-demos that are lazy-imported only when the
 * Guide is explicitly opened; closing, Escape, navigation or a re-render disposes the mounted
 * demo, its playback timer and any pending import. The detailed guide stays in native closed
 * sections with the real route links and provenance/recovery notes. The guide makes no network,
 * storage, telemetry or AI calls, saves nothing, and its copy never treats synthetic fixtures or
 * local previews as real evidence.
 *
 * Copy comes from the isolated EN/RU/KK `guideMessages` dictionaries and follows the shell's
 * active locale via `getLocale()` / `subscribeLocale()`. A locale change updates text in place
 * (never remounts the panel or disposes an active demo/timer), and opening re-reads the locale.
 */
import '../styles/productGuide.css';
import { getLocale, subscribeLocale, type Locale } from '../i18n';
import { guideText, type GuideMessageKey, type GuideParams } from './guideMessages';

let mountCount = 0;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Exact code/route snippets stay literal and are never translated or rebuilt per locale.
const LOG_FORMATS_SNIPPET = 'normalized JSON · suricata eve.json · zeek notice.log · syslog RFC 5424';
const ALLOW_CHANGES_SNIPPET = 'THREATSCOPE_ALLOW_CHANGES=false';
const AT_PARAM = '&at=32';
const PAUSED_DEEP_LINK = '?replay=demo&at=32#/space/room';
const LOG_SUMMARY_FILE = 'threatscope-log-summary.json';
const TIMELINE_FILE = 'threatscope-synthetic-timeline.svg';
const API_STATE_PATH = '/api/state';

const REPLAY_PARAMS: GuideParams = { at: AT_PARAM, deepLink: PAUSED_DEEP_LINK };
const LOG_EXPORT_PARAMS: GuideParams = { filename: LOG_SUMMARY_FILE };
const TIMELINE_PARAMS: GuideParams = { filename: TIMELINE_FILE };
const FIGURES_NOTE_PARAMS: GuideParams = { api: API_STATE_PATH };

interface LinkRow {
  href: string;
  labelKey: GuideMessageKey;
  snippet: string;
}

export function mountProductGuide(host: HTMLElement, panelHost: HTMLElement = host): () => void {
  mountCount += 1;
  const uid = `pg-${mountCount}`;
  const titleId = `${uid}-title`;
  const leadId = `${uid}-lead`;
  const panelId = `${uid}-panel`;

  const controller = new AbortController();
  const { signal } = controller;
  let disposed = false;
  let open = false;
  let locale: Locale = getLocale();
  let activeDemoStop: (() => void) | null = null;
  let demoToken = 0;
  let demoModule: { mountGuidedDemo: (demoHost: HTMLElement) => () => void } | null = null;
  let demoLoading: Promise<{ mountGuidedDemo: (demoHost: HTMLElement) => () => void }> | null = null;
  let demoStatusKey: GuideMessageKey | null = null;

  const tr = (key: GuideMessageKey, params?: GuideParams): string => guideText(key, locale, params);
  const textBindings: Array<{ node: Element; key: GuideMessageKey; params?: GuideParams }> = [];

  function bindText<T extends Element>(node: T, key: GuideMessageKey, params?: GuideParams): T {
    textBindings.push({ node, key, params });
    node.textContent = guideText(key, locale, params);
    return node;
  }

  function paragraph(className: string, key: GuideMessageKey, params?: GuideParams): HTMLParagraphElement {
    return bindText(el('p', className), key, params);
  }

  function section(titleKey: GuideMessageKey): { details: HTMLDetailsElement; body: HTMLDivElement } {
    const details = el('details', 'pg-section');
    const summary = el('summary');
    summary.append(bindText(el('span', 'pg-section-title'), titleKey));
    const body = el('div', 'pg-section-body');
    details.append(summary, body);
    return { details, body };
  }

  function linkRow(row: LinkRow, onNavigate: () => void): HTMLElement {
    const wrap = el('div', 'pg-actions');
    const link = bindText(el('a', 'pg-link'), row.labelKey);
    link.href = row.href;
    link.addEventListener('click', onNavigate, { signal });
    const snippet = el('code', 'pg-snippet', row.snippet);
    wrap.append(link, snippet);
    return wrap;
  }

  const root = el('div', 'pg');

  const trigger = el('button', 'pg-trigger');
  bindText(trigger, 'pg.trigger');
  trigger.type = 'button';
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', panelId);
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.dataset.focusKey = 'guide';

  const panel = el('section', 'pg-panel');
  panel.id = panelId;
  panel.hidden = true;
  panel.tabIndex = -1;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.setAttribute('aria-labelledby', titleId);
  panel.setAttribute('aria-describedby', leadId);

  const head = el('header', 'pg-head');
  const headBody = el('div', 'pg-head-body');
  const eyebrow = bindText(el('p', 'pg-eyebrow'), 'pg.eyebrow');
  const title = bindText(el('h2', 'pg-title'), 'pg.title');
  title.id = titleId;
  headBody.append(eyebrow, title);
  const closeBtn = el('button', 'pg-close', '×');
  closeBtn.type = 'button';
  head.append(headBody, closeBtn);

  const body = el('div', 'pg-body');
  const lead = bindText(el('p', 'pg-note'), 'pg.lead');
  lead.id = leadId;

  const demo = el('div', 'pg-demo');
  const demoHost = el('div', 'pg-demo-host');
  const demoStatus = el('p', 'pg-demo-status', '');
  demoStatus.hidden = true;
  demo.append(demoHost, demoStatus);
  const detailsTitle = bindText(el('h3', 'pg-details-title'), 'pg.detailsTitle');
  body.append(lead, demo, detailsTitle);

  function syncTriggerLabels(): void {
    trigger.setAttribute('aria-label', tr(open ? 'pg.triggerCloseAria' : 'pg.triggerOpenAria'));
    closeBtn.setAttribute('aria-label', tr('pg.closeAria'));
  }

  function setDemoStatus(key: GuideMessageKey | null): void {
    demoStatusKey = key;
    demoStatus.hidden = key === null;
    demoStatus.textContent = key === null ? '' : tr(key);
  }

  /** Update localized text in place; never remounts the panel or disposes an active demo. */
  function applyLocale(next: Locale): void {
    locale = next;
    for (const binding of textBindings) {
      binding.node.textContent = guideText(binding.key, locale, binding.params);
    }
    syncTriggerLabels();
    if (demoStatusKey) demoStatus.textContent = tr(demoStatusKey);
  }

  function disposeDemo(): void {
    if (activeDemoStop) {
      const stop = activeDemoStop;
      activeDemoStop = null;
      try {
        stop();
      } catch {
        /* a failing demo cleanup must not keep the panel from closing */
      }
    }
    demoHost.replaceChildren();
    setDemoStatus(null);
  }

  function loadGuidedDemo(): Promise<{ mountGuidedDemo: (demoHost: HTMLElement) => () => void }> {
    if (demoModule) return Promise.resolve(demoModule);
    demoLoading ??= import('./guidedDemo')
      .then((loaded) => {
        demoModule = { mountGuidedDemo: loaded.mountGuidedDemo };
        return demoModule;
      })
      .catch((error: unknown) => {
        demoLoading = null;
        throw error;
      });
    return demoLoading;
  }

  function startDemo(): void {
    const token = ++demoToken;
    disposeDemo();
    setDemoStatus('pg.demoLoading');
    void loadGuidedDemo().then(
      (loaded) => {
        if (disposed || !open || token !== demoToken) return;
        setDemoStatus(null);
        demoHost.replaceChildren();
        try {
          activeDemoStop = loaded.mountGuidedDemo(demoHost);
        } catch {
          activeDemoStop = null;
          setDemoStatus('pg.demoStartError');
        }
      },
      () => {
        if (disposed || !open || token !== demoToken) return;
        setDemoStatus('pg.demoLoadError');
      },
    );
  }

  function setOpen(next: boolean, focus: 'panel' | 'trigger' | 'none'): void {
    if (disposed) return;
    const wasOpen = open;
    open = next;
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    syncTriggerLabels();
    if (open) {
      if (!wasOpen) {
        applyLocale(getLocale());
        startDemo();
      }
      if (focus === 'panel') panel.focus();
    } else {
      demoToken += 1;
      disposeDemo();
      if (focus === 'trigger') trigger.focus();
    }
  }

  function closeForNavigation(): void {
    setOpen(false, 'trigger');
  }

  // 1. Synthetic office: model choice, 3D/floor plan, elevator floor toolbar, explicit demo event.
  const office = section('pg.office.title');
  office.body.append(
    paragraph('pg-text', 'pg.office.model'),
    paragraph('pg-text', 'pg.office.fallback'),
    paragraph('pg-fine', 'pg.office.fixture'),
    linkRow({ href: '#/building', labelKey: 'pg.office.link', snippet: '#/building' }, closeForNavigation),
    paragraph('pg-text', 'pg.office.events'),
  );

  // 2. Room Network Map search: loaded names/types, active layer, no extra requests.
  const mapSearch = section('pg.map.title');
  mapSearch.body.append(paragraph('pg-text', 'pg.map.body'));

  // 3. Recorded Demo replay: relative deep link, transport, and History-only time windows.
  const replay = section('pg.replay.title');
  replay.body.append(
    paragraph('pg-text', 'pg.replay.body', REPLAY_PARAMS),
    paragraph('pg-fine', 'pg.replay.note'),
    linkRow(
      { href: '?replay=demo#/space/room', labelKey: 'pg.replay.linkRecorded', snippet: '?replay=demo#/space/room' },
      closeForNavigation,
    ),
    linkRow(
      { href: '?replay=demo&at=32#/space/room', labelKey: 'pg.replay.linkPaused', snippet: '?replay=demo&at=32#/space/room' },
      closeForNavigation,
    ),
  );

  // 4. Local log preview: supported formats, local-only boundary, redacted summary caveat.
  const logs = section('pg.logs.title');
  logs.body.append(
    paragraph('pg-text', 'pg.logs.body'),
    paragraph('pg-fine', 'pg.logs.note'),
    paragraph('pg-fine', 'pg.logs.export', LOG_EXPORT_PARAMS),
    linkRow({ href: '#/logs', labelKey: 'pg.logs.link', snippet: '#/logs' }, closeForNavigation),
    el('code', 'pg-snippet', LOG_FORMATS_SNIPPET),
  );

  // 5. AI / MCP: external read-only setup, no calls from this guide.
  const ai = section('pg.ai.title');
  ai.body.append(
    paragraph('pg-text', 'pg.ai.body'),
    paragraph('pg-fine', 'pg.ai.note'),
    linkRow({ href: '#/ai', labelKey: 'pg.ai.link', snippet: '#/ai' }, closeForNavigation),
    el('code', 'pg-snippet', ALLOW_CHANGES_SNIPPET),
  );

  // 6. Figures: safe synthetic vector from bundled Demo only; current-room exports are not redacted.
  const figures = section('pg.figures.title');
  figures.body.append(
    paragraph('pg-text', 'pg.figures.floor'),
    paragraph('pg-text', 'pg.figures.timeline', TIMELINE_PARAMS),
    paragraph('pg-fine', 'pg.figures.note', FIGURES_NOTE_PARAMS),
  );

  // 7. Provenance, empty states, graphics and offline recovery.
  const recovery = section('pg.recovery.title');
  const keys = el('dl', 'pg-kv');
  const rows: ReadonlyArray<readonly [GuideMessageKey, GuideMessageKey]> = [
    ['pg.recovery.provenance.term', 'pg.recovery.provenance.def'],
    ['pg.recovery.empty.term', 'pg.recovery.empty.def'],
    ['pg.recovery.graphics.term', 'pg.recovery.graphics.def'],
    ['pg.recovery.offline.term', 'pg.recovery.offline.def'],
    ['pg.recovery.rule.term', 'pg.recovery.rule.def'],
  ];
  for (const [termKey, defKey] of rows) {
    const row = el('div', 'pg-kv-row');
    row.append(bindText(el('dt'), termKey), bindText(el('dd'), defKey));
    keys.append(row);
  }
  recovery.body.append(keys);

  body.append(office.details, mapSearch.details, replay.details, logs.details, ai.details, figures.details, recovery.details);
  panel.append(head, body);
  root.append(trigger);
  panelHost.append(panel);

  applyLocale(locale);

  const stopLocale = subscribeLocale((next) => {
    if (disposed) return;
    applyLocale(next);
  });

  trigger.addEventListener(
    'click',
    () => {
      setOpen(!open, open ? 'trigger' : 'panel');
    },
    { signal },
  );
  closeBtn.addEventListener('click', () => setOpen(false, 'trigger'), { signal });

  document.addEventListener(
    'keydown',
    (event) => {
      if (!open || event.key !== 'Escape') return;
      const active = document.activeElement;
      if (!root.contains(active) && !panel.contains(active)) return;
      event.preventDefault();
      setOpen(false, 'trigger');
    },
    { signal },
  );

  host.append(root);

  return () => {
    if (disposed) return;
    disposed = true;
    open = false;
    demoToken += 1;
    disposeDemo();
    stopLocale();
    controller.abort();
    root.remove();
    panel.remove();
  };
}
