/**
 * Optional first-run investigation guide. Mounts a native "Guide" button into the workspace
 * header and a non-modal inline panel below it, closed until the user opens it.
 *
 * The open panel leads with short illustrative micro-demos that are lazy-imported only when the
 * Guide is explicitly opened; closing, Escape, navigation or a re-render disposes the mounted
 * demo, its playback timer and any pending import. The detailed guide stays in native closed
 * sections with the real route links and provenance/recovery notes. The guide makes no network,
 * storage, telemetry or AI calls, saves nothing, and its copy never treats synthetic fixtures or
 * local previews as real evidence.
 */
import '../styles/productGuide.css';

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

interface LinkRow {
  href: string;
  label: string;
  snippet: string;
}

function linkRow(row: LinkRow, signal: AbortSignal, onNavigate: () => void): HTMLElement {
  const wrap = el('div', 'pg-actions');
  const link = el('a', 'pg-link', row.label);
  link.href = row.href;
  link.addEventListener('click', onNavigate, { signal });
  const snippet = el('code', 'pg-snippet', row.snippet);
  wrap.append(link, snippet);
  return wrap;
}

function paragraph(className: string, text: string): HTMLParagraphElement {
  return el('p', className, text);
}

function section(title: string): { details: HTMLDetailsElement; body: HTMLDivElement } {
  const details = el('details', 'pg-section');
  const summary = el('summary');
  summary.append(el('span', 'pg-section-title', title));
  const body = el('div', 'pg-section-body');
  details.append(summary, body);
  return { details, body };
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
  let activeDemoStop: (() => void) | null = null;
  let demoToken = 0;
  let demoModule: { mountGuidedDemo: (demoHost: HTMLElement) => () => void } | null = null;
  let demoLoading: Promise<{ mountGuidedDemo: (demoHost: HTMLElement) => () => void }> | null = null;

  const root = el('div', 'pg');

  const trigger = el('button', 'pg-trigger', 'Guide');
  trigger.type = 'button';
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', panelId);
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-label', 'Open investigation guide');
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
  const eyebrow = el('p', 'pg-eyebrow', 'Optional help · first run');
  const title = el('h2', 'pg-title', 'Guided investigation');
  title.id = titleId;
  headBody.append(eyebrow, title);
  const closeBtn = el('button', 'pg-close', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Close investigation guide');
  head.append(headBody, closeBtn);

  const body = el('div', 'pg-body');
  const lead = el(
    'p',
    'pg-note',
    'Illustrative steps first; expand Full guide for details, caveats and links. Nothing runs until you click — nothing is saved, sent or AI-generated.',
  );
  lead.id = leadId;

  const demo = el('div', 'pg-demo');
  const demoHost = el('div', 'pg-demo-host');
  const demoStatus = el('p', 'pg-demo-status', '');
  demoStatus.hidden = true;
  demo.append(demoHost, demoStatus);
  const detailsTitle = el('h3', 'pg-details-title', 'Full guide — expand for details and links');
  body.append(lead, demo, detailsTitle);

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
    demoStatus.hidden = true;
    demoStatus.textContent = '';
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
    demoStatus.textContent = 'Loading visual steps…';
    demoStatus.hidden = false;
    void loadGuidedDemo().then(
      (loaded) => {
        if (disposed || !open || token !== demoToken) return;
        demoStatus.hidden = true;
        demoStatus.textContent = '';
        demoHost.replaceChildren();
        try {
          activeDemoStop = loaded.mountGuidedDemo(demoHost);
        } catch {
          activeDemoStop = null;
          demoStatus.textContent = 'Visual steps could not start — the full guide below still works.';
          demoStatus.hidden = false;
        }
      },
      () => {
        if (disposed || !open || token !== demoToken) return;
        demoStatus.textContent = 'Visual steps could not load — the full guide below still works.';
        demoStatus.hidden = false;
      },
    );
  }

  function setOpen(next: boolean, focus: 'panel' | 'trigger' | 'none'): void {
    if (disposed) return;
    const wasOpen = open;
    open = next;
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    trigger.setAttribute('aria-label', open ? 'Close investigation guide' : 'Open investigation guide');
    if (open) {
      if (!wasOpen) startDemo();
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
  const office = section('Synthetic office');
  office.body.append(
    paragraph(
      'pg-text',
      'Open the office and choose a model: Aster Tower (10 floors, default) or Meridian House (3 floors). Use the elevator-style floor bar beside the scene (Overview, previous/next, direct floor) or the View tree, then click a floor, room or device. Selected target names what you picked.',
    ),
    paragraph(
      'pg-text',
      'Use the 3D / Floor plan switch. If WebGL is unavailable or 3D fails, the floor plan opens without WebGL and keeps the same fictional model, selection and synthetic event fixture. It is not a real facility layout; cross-floor continuation is text only and no causal route is inferred.',
    ),
    paragraph(
      'pg-fine',
      'Synthetic fixtures only — not live telemetry, backend data or real facility evidence.',
    ),
    linkRow({ href: '#/building', label: 'Open synthetic office', snippet: '#/building' }, signal, closeForNavigation),
    paragraph(
      'pg-text',
      'Synthetic events: select one explicit event to highlight its illustrative modeled path. Paths are illustrative, not actual evidence or observed traffic; Clear evidence removes the highlight.',
    ),
  );

  // 2. Room Network Map search: loaded names/types, active layer, no extra requests.
  const mapSearch = section('Room network map search');
  mapSearch.body.append(
    paragraph(
      'pg-text',
      'In a Room, open Map and use Search devices on already-loaded device names and types only — not raw IDs, IP addresses or tags. Selecting a result reveals it on the active Physical or Logical layer; Clear removes the query without changing your selection. Search makes no additional requests.',
    ),
  );

  // 3. Recorded Demo replay: relative deep link, transport, and History-only time windows.
  const replay = section('Recorded Demo replay');
  replay.body.append(
    paragraph(
      'pg-text',
      'Open the built-in room in recorded Demo replay. Use play/pause, speed and scrub, plus the Events severity filters. Add &at=32 for a relative paused deep link: ?replay=demo&at=32#/space/room opens paused at 32 s.',
    ),
    paragraph(
      'pg-fine',
      'Demo plays the bundled 39-event fixture offline — not live traffic, and replay events are not stored. Time windows (5m, 15m, 1h or 24h) belong to History and query the backend, not Demo.',
    ),
    linkRow(
      { href: '?replay=demo#/space/room', label: 'Open recorded room replay', snippet: '?replay=demo#/space/room' },
      signal,
      closeForNavigation,
    ),
    linkRow(
      { href: '?replay=demo&at=32#/space/room', label: 'Open paused at 32 s', snippet: '?replay=demo&at=32#/space/room' },
      signal,
      closeForNavigation,
    ),
  );

  // 4. Local log preview: supported formats, local-only boundary, redacted summary caveat.
  const logs = section('Local log preview');
  logs.body.append(
    paragraph(
      'pg-text',
      'In Logs, choose Load synthetic sample (demo), or pick a local log file: Normalized contract JSON, Suricata eve.json, Zeek notice.log TSV or Syslog RFC 5424.',
    ),
    paragraph(
      'pg-fine',
      'Previewed in browser memory only: nothing is sent or uploaded, records are not saved, and the scene and risk scores stay unchanged. Asset matching uses only the inventory already loaded in this session (open a Room first); opening Logs makes no backend request. Preview records are not live risk or confirmed detections.',
    ),
    paragraph(
      'pg-fine',
      'Filter by the visible normalized event type, severity, format or match, and use Previous/Next above or below the records. Download redacted summary (JSON) saves fixed counts-only aggregates for all unique records to threatscope-log-summary.json, regardless of filters or page — no raw records, hosts, filenames or times — but counts may still be sensitive; decide before sharing.',
    ),
    linkRow({ href: '#/logs', label: 'Open local log preview', snippet: '#/logs' }, signal, closeForNavigation),
    el('code', 'pg-snippet', 'normalized JSON · suricata eve.json · zeek notice.log · syslog RFC 5424'),
  );

  // 5. AI / MCP: external read-only setup, no calls from this guide.
  const ai = section('External AI & MCP');
  ai.body.append(
    paragraph(
      'pg-text',
      'Open the AI workspace for read-only setup guidance. It cannot start the local MCP server or call AI. Use an external client on this computer with the loopback API and changes off.',
    ),
    paragraph(
      'pg-fine',
      'Keep write tools disabled. An external AI client may have independent pricing and data policies regardless of optional backend analysis, and data it reads can leave this computer. Optional backend analysis only controls calls made by the local backend. Recorded replay events are not stored, so MCP lookups cannot find them.',
    ),
    linkRow({ href: '#/ai', label: 'Open AI & MCP guide', snippet: '#/ai' }, signal, closeForNavigation),
    el('code', 'pg-snippet', 'THREATSCOPE_ALLOW_CHANGES=false'),
  );

  // 6. Figures: safe synthetic vector from bundled Demo only; current-room exports are not redacted.
  const figures = section('Figures & exports');
  figures.body.append(
    paragraph(
      'pg-text',
      'For a synthetic office figure, open Building → Floor plan, choose a floor or room and press Download floor SVG. The local white vector uses fictional model geometry, generic device symbols and only a validated illustrative fixture projection, not real plans or telemetry.',
    ),
    paragraph(
      'pg-text',
      'Safe diploma vector: open bundled Demo, pause at the moment you want, then Settings → Figures → Synthetic timeline SVG. It appears only while the exact bundled Demo is loaded and saves threatscope-synthetic-timeline.svg: a standalone white vector with full 39-event fixture data, relative times only, and timeline filters not applied.',
    ),
    paragraph(
      'pg-fine',
      'Other current-room exports (Scene PNG, Scene + HUD PNG, State JSON, and on-screen Timeline SVG only if shown) are not redacted and may contain room identifiers, device names, backend state and visible events — take care. State JSON asks for confirmation first and may call read-only /api/state (plus selected asset risk); Cancel makes no request. Only Synthetic timeline SVG is standalone Demo fixture data.',
    ),
  );

  // 7. Provenance, empty states, graphics and offline recovery.
  const recovery = section('Provenance, empty & offline recovery');
  const keys = el('dl', 'pg-kv');
  const rows: ReadonlyArray<readonly [string, string]> = [
    [
      'Provenance',
      'Office = synthetic fixtures. Room Demo = recorded replay. Logs = local browser preview. AI page = local guide, no connection. None is live evidence.',
    ],
    [
      'Empty lists',
      'History window empty: choose a longer window or Demo. Events filtered out: turn a severity back on or use Show all severities. Log filters hide rows: Clear filters. Empty office: the building module did not provide floors or events in this build.',
    ],
    [
      '3D recovery',
      'If 3D graphics are interrupted, Room and Building pause and wait to restore. Room pauses any replay and resumes the same scene; Building preserves the same floor, camera and selected evidence and offers Open floor plan. If graphics do not return (about 8 s), use the floor plan (no WebGL), Reload or Back to workspace.',
    ],
    [
      'Offline',
      'Office, Logs, the AI guide and recorded Demo still play offline; Live and History need the backend. If History errors, stay on Demo or restore the local backend and retry.',
    ],
    [
      'Rule of thumb',
      'Read provenance before acting: synthetic or previewed records are never confirmed evidence.',
    ],
  ];
  for (const [term, definition] of rows) {
    const row = el('div', 'pg-kv-row');
    row.append(el('dt', '', term), el('dd', '', definition));
    keys.append(row);
  }
  recovery.body.append(keys);

  body.append(office.details, mapSearch.details, replay.details, logs.details, ai.details, figures.details, recovery.details);
  panel.append(head, body);
  root.append(trigger);
  panelHost.append(panel);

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
    controller.abort();
    root.remove();
    panel.remove();
  };
}
