/**
 * Optional first-run investigation guide. Mounts a native "Guide" button into the workspace
 * header and a non-modal inline panel below it, closed until the user opens it.
 *
 * The guide only links to existing routes and explains their provenance and recovery paths.
 * It makes no network, storage, telemetry or AI calls, starts no timers, and saves nothing.
 * Copy the guide text never treats synthetic fixtures or local previews as real evidence.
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

function section(title: string, open = false): { details: HTMLDetailsElement; body: HTMLDivElement } {
  const details = el('details', 'pg-section');
  if (open) details.open = true;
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
    'A compact tour of the synthetic workflow. Nothing runs automatically, nothing is saved, and this panel makes no network or AI calls.',
  );
  lead.id = leadId;
  body.append(lead);

  function setOpen(next: boolean, focus: 'panel' | 'trigger' | 'none'): void {
    if (disposed) return;
    open = next;
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    trigger.setAttribute('aria-label', open ? 'Close investigation guide' : 'Open investigation guide');
    if (open && focus === 'panel') panel.focus();
    if (!open && focus === 'trigger') trigger.focus();
  }

  function closeForNavigation(): void {
    setOpen(false, 'trigger');
  }

  // 1. Synthetic office: choose a floor / room / device, then an explicit demo event.
  const office = section('Synthetic office', true);
  office.body.append(
    paragraph(
      'pg-text',
      'Open the office and choose a target: use View to pick a floor, then a room, or click a floor, room or device in the scene. Selected target names what you picked.',
    ),
    paragraph(
      'pg-fine',
      'Synthetic fixtures only — not live telemetry, not backend data, and not real facility evidence.',
    ),
    linkRow({ href: '#/building', label: 'Open synthetic office', snippet: '#/building' }, signal, closeForNavigation),
    paragraph(
      'pg-text',
      'Demo event: under Synthetic events, select one explicit event yourself. Any path shown is illustrative, not actual evidence or observed traffic. Clear evidence removes the highlight.',
    ),
  );

  // 2. Recorded room replay: exact deep link, time windows and severity filters.
  const replay = section('Recorded room replay');
  replay.body.append(
    paragraph(
      'pg-text',
      'Open the built-in room directly in recorded Demo replay. Use Demo, a time window (5m, 15m, 1h or 24h), play/pause or scrub, and the Events severity filters.',
    ),
    paragraph(
      'pg-fine',
      'Recorded scenario replay only — not live traffic, and replay events are not stored evidence.',
    ),
    linkRow(
      { href: '?replay=demo#/space/room', label: 'Open recorded room replay', snippet: '?replay=demo#/space/room' },
      signal,
      closeForNavigation,
    ),
  );

  // 3. Local log preview: supported formats, local-only boundary, no live risk.
  const logs = section('Local log preview');
  logs.body.append(
    paragraph(
      'pg-text',
      'In Logs, choose Load synthetic sample (demo), or pick a local log file in a supported format: Normalized contract JSON, Suricata eve.json, Zeek notice.log TSV or Syslog RFC 5424.',
    ),
    paragraph(
      'pg-fine',
      'Previewed in browser memory only: nothing is sent or uploaded, records are not saved, and the scene and risk scores stay unchanged. Asset matching uses only the inventory already loaded in this session (open a Room first to load it); opening Logs makes no backend request. Preview records are not live risk or confirmed detections.',
    ),
    linkRow({ href: '#/logs', label: 'Open local log preview', snippet: '#/logs' }, signal, closeForNavigation),
    el('code', 'pg-snippet', 'normalized JSON · suricata eve.json · zeek notice.log · syslog RFC 5424'),
  );

  // 4. AI / MCP: external read-only setup, no calls from this guide.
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

  // 5. Provenance, empty states and offline recovery.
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
      'Offline',
      'Office, Logs and the AI guide need no backend. Recorded Demo replay still plays offline; Live and History need the backend. If History errors, stay on Demo or restore the local backend and retry.',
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

  body.append(office.details, replay.details, logs.details, ai.details, recovery.details);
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
    controller.abort();
    root.remove();
    panel.remove();
  };
}
