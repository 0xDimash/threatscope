import './workspace.css';
import { allSpaces, deleteSpace, type SpaceDef } from './spaces';
import { showNotice } from './notice';
import { connection } from './connection';
import { chipFor } from './connectionState';
import { appVersion } from './whatsNew';
import { brandMark, icon } from './icons';
import { NAV_ITEMS, type NavKey } from './shellRoutes';
import { mountProductGuide } from './productGuide';

export interface MenuCallbacks {
  onOpen(spaceId: string): void;
  onNewSpace(): void;
  onEditSpace(spaceId: string): void;
  onSettings(): void;
}

/** "Built-in · 8 devices" — one concise subline, without repeating "shared"/"local". */
function spaceMeta(space: SpaceDef): string {
  const meta = space.meta.replace(/\s*·\s*(shared|local)$/i, '');
  return space.badge ? `${space.badge} · ${meta}` : meta;
}

function navLink(key: NavKey, active: boolean): HTMLAnchorElement {
  const item = NAV_ITEMS.find((candidate) => candidate.key === key)!;
  const link = document.createElement('a');
  link.className = `wk-nav-item${active ? ' is-active' : ''}`;
  link.dataset.focusKey = `nav-${key}`;
  link.href = item.href;
  if (active) link.setAttribute('aria-current', 'page');
  link.title = item.description;
  link.innerHTML = `${icon(item.key, 18)}<span class="wk-nav-label"></span>${item.tag ? '<span class="wk-nav-tag"></span>' : ''}`;
  link.querySelector<HTMLElement>('.wk-nav-label')!.textContent = item.label;
  if (item.tag) link.querySelector<HTMLElement>('.wk-nav-tag')!.textContent = item.tag;
  return link;
}

function toolCard(key: NavKey): HTMLAnchorElement {
  const item = NAV_ITEMS.find((candidate) => candidate.key === key)!;
  const card = document.createElement('a');
  card.className = `wk-tool wk-tool-${item.key}`;
  card.href = item.href;
  card.innerHTML = `
    <span class="wk-tool-icon" aria-hidden="true">${icon(item.key, 20)}</span>
    <span class="wk-tool-body">
      <span class="wk-tool-head"><span class="wk-tool-title"></span></span>
      <span class="wk-tool-desc"></span>
    </span>
    <span class="wk-tool-arrow" aria-hidden="true">${icon('arrowRight', 16)}</span>
  `;
  card.querySelector<HTMLElement>('.wk-tool-title')!.textContent = item.label;
  card.querySelector<HTMLElement>('.wk-tool-desc')!.textContent = item.description;
  if (item.tag) {
    const tag = document.createElement('span');
    tag.className = 'wk-tag';
    tag.textContent = item.tag;
    card.querySelector<HTMLElement>('.wk-tool-head')!.append(tag);
  }
  return card;
}

function spaceRow(
  space: SpaceDef,
  onOpen: (id: string) => void,
  onEdit: (id: string) => void,
  onDelete: (id: string) => void,
): HTMLElement {
  const item = document.createElement('div');
  item.className = 'menu-item wk-room';

  const row = document.createElement('button');
  row.className = 'menu-row';
  row.type = 'button';
  row.dataset.focusKey = `room-${space.id}`;
  row.innerHTML = `
    <span class="wk-room-icon" aria-hidden="true">${icon('workspace', 18)}</span>
    <span class="menu-row-main">
      <span class="menu-row-name"></span>
      <span class="menu-row-meta"></span>
    </span>
    <span class="menu-row-arrow" aria-hidden="true">${icon('arrowRight', 16)}</span>
  `;
  const name = row.querySelector<HTMLElement>('.menu-row-name');
  const meta = row.querySelector<HTMLElement>('.menu-row-meta');
  if (name) name.textContent = space.title;
  if (meta) meta.textContent = spaceMeta(space);
  row.setAttribute('aria-label', `Open ${space.title}, ${spaceMeta(space)}`);
  row.addEventListener('click', () => onOpen(space.id));
  item.append(row);

  if (space.custom) {
    const actions = document.createElement('div');
    actions.className = 'wk-room-actions';

    const edit = document.createElement('button');
    edit.className = 'menu-row-edit wk-icon-btn';
    edit.type = 'button';
    edit.dataset.focusKey = `edit-${space.id}`;
    edit.innerHTML = icon('pencil', 16);
    edit.setAttribute('aria-label', `Edit ${space.title}`);
    edit.title = `Edit ${space.title}`;
    edit.addEventListener('click', () => onEdit(space.id));
    actions.append(edit);

    const remove = document.createElement('button');
    remove.className = 'menu-row-delete wk-icon-btn is-danger';
    remove.type = 'button';
    remove.dataset.focusKey = `delete-${space.id}`;
    remove.innerHTML = icon('trash', 16);
    remove.setAttribute('aria-label', `Delete ${space.title}`);
    remove.title = `Delete ${space.title}`;
    remove.addEventListener('click', () => {
      if (!window.confirm(`Delete “${space.title}”? This cannot be undone.`)) return;
      onDelete(space.id);
    });
    actions.append(remove);
    item.append(actions);
  }

  return item;
}

let stopMenuStatus: (() => void) | null = null;
let stopMenuGuide: (() => void) | null = null;

/** Tear down the optional guide's listeners before a re-render or when leaving the workspace. */
export function disposeMenuGuide(): void {
  stopMenuGuide?.();
  stopMenuGuide = null;
}

function mountGuide(head: HTMLElement, newButton: HTMLButtonElement): HTMLElement {
  const actions = document.createElement('div');
  actions.className = 'pg-head-actions';
  const triggerHost = document.createElement('div');
  triggerHost.className = 'pg-slot';
  const panelHost = document.createElement('div');
  panelHost.className = 'pg-panel-host';
  actions.append(triggerHost, newButton);
  head.append(actions);
  stopMenuGuide = mountProductGuide(triggerHost, panelHost);
  return panelHost;
}

export function renderMenu(root: HTMLElement, callbacks: MenuCallbacks, options: { pending?: boolean } = {}): void {
  stopMenuStatus?.();
  stopMenuStatus = null;
  disposeMenuGuide();
  const previouslyFocused = document.activeElement instanceof HTMLElement && root.contains(document.activeElement)
    ? document.activeElement.dataset.focusKey ?? null
    : null;
  root.innerHTML = '';

  const layout = document.createElement('div');
  layout.className = 'menu-layout wk';

  // ----- sidebar: brand, primary navigation, environment footer -----
  const side = document.createElement('aside');
  side.className = 'menu-side wk-side';
  side.setAttribute('aria-label', 'Workspace navigation');

  const brand = document.createElement('a');
  brand.className = 'wk-brand';
  brand.href = '#/';
  brand.setAttribute('aria-label', 'ThreatScope 3D Security workbench, workspace home');
  brand.innerHTML = `
    <span class="wk-logo" aria-hidden="true">${brandMark(28)}</span>
    <span class="wk-brandtext">
      <span class="menu-wordmark wk-wordmark">ThreatScope 3D</span>
      <span class="wk-tagline">Security workbench</span>
    </span>
  `;

  const nav = document.createElement('nav');
  nav.className = 'wk-nav';
  nav.setAttribute('aria-label', 'Primary');
  nav.append(navLink('workspace', true), navLink('building', false), navLink('logs', false), navLink('ai', false));

  const foot = document.createElement('div');
  foot.className = 'wk-side-foot';

  const status = document.createElement('div');
  status.className = 'menu-status wk-status hud-conn hud-conn-reconnecting';
  status.setAttribute('role', 'status');
  foot.append(status);
  startConnectionStatus(status);

  const provenance = document.createElement('p');
  provenance.className = 'menu-provenance wk-provenance';
  provenance.textContent = 'Demo inventory and scenarios are simulated. CVE records come from NVD.';
  foot.append(provenance);

  const footRow = document.createElement('div');
  footRow.className = 'wk-foot-row';
  const version = document.createElement('span');
  version.className = 'menu-version wk-version';
  version.textContent = appVersion();
  const settingsButton = document.createElement('button');
  settingsButton.className = 'menu-settings-bottom wk-settings';
  settingsButton.type = 'button';
  settingsButton.dataset.focusKey = 'settings';
  settingsButton.innerHTML = `${icon('settings', 16)}<span>Settings</span>`;
  settingsButton.addEventListener('click', callbacks.onSettings);
  footRow.append(version, settingsButton);
  foot.append(footRow);

  side.append(brand, nav, foot);

  // ----- main: saved rooms + tool entry points -----
  const main = document.createElement('main');
  main.className = 'wk-main';
  main.id = 'workspace-main';

  const head = document.createElement('header');
  head.className = 'wk-head';
  const heading = document.createElement('div');
  heading.className = 'wk-head-text';
  const title = document.createElement('h1');
  title.className = 'wk-title';
  title.textContent = 'Workspace';
  const sub = document.createElement('p');
  sub.className = 'wk-sub';
  sub.textContent = 'Open a room layout for the 3D scene or create a new one.';
  heading.append(title, sub);

  const newButton = document.createElement('button');
  newButton.className = 'menu-new wk-new';
  newButton.type = 'button';
  newButton.dataset.focusKey = 'new-space';
  newButton.innerHTML = `${icon('plus', 16)}<span>New space</span>`;
  newButton.addEventListener('click', callbacks.onNewSpace);
  head.append(heading);
  const guidePanelHost = mountGuide(head, newButton);

  const roomsSection = document.createElement('section');
  roomsSection.className = 'wk-section';
  roomsSection.setAttribute('aria-labelledby', 'wk-rooms-heading');
  const roomsHead = document.createElement('div');
  roomsHead.className = 'wk-section-head';
  const roomsTitle = document.createElement('h2');
  roomsTitle.className = 'wk-section-title';
  roomsTitle.id = 'wk-rooms-heading';
  roomsTitle.textContent = 'Spaces';
  const roomsCount = document.createElement('span');
  roomsCount.className = 'menu-side-count wk-count';
  roomsHead.append(roomsTitle, roomsCount);

  const list = document.createElement('div');
  list.className = 'menu-list wk-room-list';
  if (options.pending) {
    roomsCount.textContent = 'Loading…';
    const loading = document.createElement('p');
    loading.className = 'wk-empty wk-loading';
    loading.textContent = 'Loading saved spaces…';
    list.append(loading);
    roomsSection.append(roomsHead, list);
    const toolsPending = document.createElement('section');
    toolsPending.className = 'wk-section';
    toolsPending.setAttribute('aria-labelledby', 'wk-tools-heading');
    const toolsHeadPending = document.createElement('div');
    toolsHeadPending.className = 'wk-section-head';
    const toolsTitlePending = document.createElement('h2');
    toolsTitlePending.className = 'wk-section-title';
    toolsTitlePending.id = 'wk-tools-heading';
    toolsTitlePending.textContent = 'Tools';
    toolsHeadPending.append(toolsTitlePending);
    const toolsPendingGrid = document.createElement('div');
    toolsPendingGrid.className = 'wk-tools';
    toolsPendingGrid.append(toolCard('building'), toolCard('logs'), toolCard('ai'));
    toolsPending.append(toolsHeadPending, toolsPendingGrid);
    main.append(head, guidePanelHost, roomsSection, toolsPending);
    layout.append(side, main);
    root.append(layout);
    restoreMenuFocus(root, previouslyFocused);
    return;
  }
  const spaces = allSpaces().filter((space) => space.available);
  roomsCount.textContent = `${spaces.length} ${spaces.length === 1 ? 'space' : 'spaces'}`;
  for (const space of spaces) {
    list.append(
      spaceRow(
        space,
        callbacks.onOpen,
        callbacks.onEditSpace,
        (id) => {
          void deleteSpace(id).then((result) => {
            if (!result.ok) showNotice(result.error ?? 'Could not delete the space.');
            else if (result.notice) showNotice(result.notice);
            // re-render so the list and the numbering stay honest
            renderMenu(root, callbacks);
            root.querySelector<HTMLElement>('.menu-row')?.focus({ preventScroll: true });
          });
        },
      ),
    );
  }
  if (spaces.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'wk-empty';
    empty.textContent = 'No saved spaces yet. Create one to start a room layout.';
    list.append(empty);
  }
  roomsSection.append(roomsHead, list);

  const toolsSection = document.createElement('section');
  toolsSection.className = 'wk-section';
  toolsSection.setAttribute('aria-labelledby', 'wk-tools-heading');
  const toolsHead = document.createElement('div');
  toolsHead.className = 'wk-section-head';
  const toolsTitle = document.createElement('h2');
  toolsTitle.className = 'wk-section-title';
  toolsTitle.id = 'wk-tools-heading';
  toolsTitle.textContent = 'Tools';
  toolsHead.append(toolsTitle);
  const tools = document.createElement('div');
  tools.className = 'wk-tools';
  tools.append(toolCard('building'), toolCard('logs'), toolCard('ai'));
  toolsSection.append(toolsHead, tools);

  const provenanceSection = document.createElement('section');
  provenanceSection.className = 'wk-section';
  provenanceSection.setAttribute('aria-labelledby', 'wk-provenance-heading');
  provenanceSection.innerHTML = `
    <div class="wk-section-head">
      <h2 class="wk-section-title" id="wk-provenance-heading">Data provenance</h2>
    </div>
    <ul class="wk-notes">
      <li><strong>Rooms</strong><span>Backend state, events and risk scores. When the backend is unreachable the offline mock is marked and no risk scores are invented.</span></li>
      <li><strong>Building</strong><span>Synthetic office demonstration with fixture events. Not live telemetry, and never mixed with room data.</span></li>
      <li><strong>Logs &amp; AI</strong><span>Logs previews local files and redacted counts in this browser; contents are not sent. AI guides external skills and MCP setup; it does not run AI in the browser.</span></li>
    </ul>
  `;

  main.append(head, guidePanelHost, roomsSection, toolsSection, provenanceSection);
  layout.append(side, main);
  root.append(layout);

  restoreMenuFocus(root, previouslyFocused);
}

/** Preserve keyboard position across a late re-render (e.g. backend list arriving). */
function restoreMenuFocus(root: HTMLElement, label: string | null): void {
  if (!label) return;
  const match = [...root.querySelectorAll<HTMLElement>('[data-focus-key]')].find(
    (element) => element.dataset.focusKey === label,
  );
  match?.focus({ preventScroll: true });
}

/** Backend status line, driven by the app-wide connection monitor (no polling or fetch of its own). */
function startConnectionStatus(root: HTMLElement): void {
  stopMenuStatus = connection.subscribe(({ link, connectedBefore }) => {
    const view = chipFor(link, connectedBefore);
    // Keep the shared connection-chip classes so the header and the home page read alike.
    root.className = `menu-status wk-status hud-conn hud-conn-${link}`;
    root.setAttribute('aria-label', `${view.label}. ${view.hint}`);
    root.innerHTML = '<span class="hud-conn-glyph" aria-hidden="true"></span><span class="hud-conn-label"></span>';
    root.querySelector<HTMLElement>('.hud-conn-glyph')!.textContent = view.glyph;
    root.querySelector<HTMLElement>('.hud-conn-label')!.textContent = view.label;
  });
}
