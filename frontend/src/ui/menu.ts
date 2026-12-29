import './workspace.css';
import { t, type MessageKey } from '../i18n';
import { allSpaces, deleteSpace, type SpaceDef } from './spaces';
import { showNotice } from './notice';
import { connection } from './connection';
import { chipFor } from './connectionState';
import { appVersion } from './whatsNew';
import { brandMark, icon } from './icons';
import { NAV_ITEMS, type NavKey } from './shellRoutes';
import { mountProductGuide } from './productGuide';
import { previewDeviceCount, renderBuildingThumb, renderCityThumb } from './workspacePreview';
import {
  connectionChipText,
  deviceCountLabel,
  localizedRoomPreview,
  roomAriaLabel,
  spaceCountLabel,
  spaceStateLabel,
  workspaceSummaryLabel,
  workspaceT,
  type WorkspaceKey,
} from './workspaceI18n';

export interface MenuCallbacks {
  onOpen(spaceId: string): void;
  onNewSpace(): void;
  onEditSpace(spaceId: string): void;
  onSettings(): void;
}

/** Short, honest labels for the three tool links; the full description stays in the title/aria. */
const TOOL_COPY: Partial<Record<NavKey, WorkspaceKey>> = {
  city: 'toolCityDesc',
  building: 'toolBuildingDesc',
  logs: 'toolLogsDesc',
  ai: 'toolAiDesc',
};

const NAV_LABELS: Record<NavKey, MessageKey> = {
  workspace: 'nav.workspace',
  city: 'nav.city',
  building: 'nav.building',
  logs: 'nav.logs',
  ai: 'nav.ai',
};

const NAV_DESCS: Record<NavKey, MessageKey> = {
  workspace: 'nav.workspaceDesc',
  city: 'nav.cityDesc',
  building: 'nav.buildingDesc',
  logs: 'nav.logsDesc',
  ai: 'nav.aiDesc',
};

function roomCountLabel(space: SpaceDef): string | null {
  const count = previewDeviceCount(space.components, space.meta);
  if (count === null) return null;
  return deviceCountLabel(count);
}

function roomState(space: SpaceDef): string {
  return spaceStateLabel(space);
}

function roomAria(space: SpaceDef): string {
  return roomAriaLabel(space);
}

function navLink(key: NavKey, active: boolean): HTMLAnchorElement {
  const item = NAV_ITEMS.find((candidate) => candidate.key === key)!;
  const link = document.createElement('a');
  link.className = `wk-nav-item wsh-nav-item${active ? ' is-active' : ''}`;
  link.dataset.focusKey = `nav-${key}`;
  link.href = item.href;
  if (active) link.setAttribute('aria-current', 'page');
  link.title = t(NAV_DESCS[key]);
  link.innerHTML = `${icon(item.key, 17)}<span class="wk-nav-label wsh-nav-label"></span>`;
  link.querySelector<HTMLElement>('.wsh-nav-label')!.textContent = t(NAV_LABELS[key]);
  return link;
}

function toolLink(key: NavKey): HTMLAnchorElement {
  const item = NAV_ITEMS.find((candidate) => candidate.key === key)!;
  const link = document.createElement('a');
  link.href = item.href;
  link.title = t(NAV_DESCS[key]);
  const toolDescription = TOOL_COPY[key];
  const description = toolDescription ? workspaceT(toolDescription) : t(NAV_DESCS[key]);

  if (key === 'city') {
    link.className = 'wsh-tool wsh-tool-building wsh-tool-city';
    link.innerHTML = `
      <span class="wsh-tool-body">
        <span class="wsh-tool-head">
          <span class="wsh-tool-title"></span>
          <span class="wsh-tool-note"></span>
        </span>
        <span class="wsh-tool-desc"></span>
      </span>
      <span class="wsh-building-frame wsh-city-frame" aria-hidden="true">${renderCityThumb()}</span>
      <span class="wsh-tool-arrow" aria-hidden="true">${icon('arrowRight', 16)}</span>
    `;
    link.querySelector<HTMLElement>('.wsh-tool-title')!.textContent = t(NAV_LABELS[key]);
    link.querySelector<HTMLElement>('.wsh-tool-note')!.textContent = t('context.kindSynthetic');
    link.querySelector<HTMLElement>('.wsh-tool-desc')!.textContent = description;
    return link;
  }

  if (key === 'building') {
    link.className = 'wsh-tool wsh-tool-building';
    link.innerHTML = `
      <span class="wsh-tool-body">
        <span class="wsh-tool-head">
          <span class="wsh-tool-title"></span>
          <span class="wsh-tool-note"></span>
        </span>
        <span class="wsh-tool-desc"></span>
      </span>
      <span class="wsh-building-frame" aria-hidden="true">${renderBuildingThumb()}</span>
      <span class="wsh-tool-arrow" aria-hidden="true">${icon('arrowRight', 16)}</span>
    `;
    link.querySelector<HTMLElement>('.wsh-tool-title')!.textContent = t(NAV_LABELS[key]);
    link.querySelector<HTMLElement>('.wsh-tool-note')!.textContent = t('context.kindSynthetic');
    link.querySelector<HTMLElement>('.wsh-tool-desc')!.textContent = description;
    return link;
  }

  link.className = `wsh-tool wsh-tool-row wsh-tool-${key}`;
  link.innerHTML = `
    <span class="wsh-tool-icon" aria-hidden="true">${icon(item.key, 18)}</span>
    <span class="wsh-tool-body">
      <span class="wsh-tool-title"></span>
      <span class="wsh-tool-desc"></span>
    </span>
    <span class="wsh-tool-arrow" aria-hidden="true">${icon('arrowRight', 16)}</span>
  `;
  link.querySelector<HTMLElement>('.wsh-tool-title')!.textContent = t(NAV_LABELS[key]);
  link.querySelector<HTMLElement>('.wsh-tool-desc')!.textContent = description;
  return link;
}

function buildToolsSection(): HTMLElement {
  const section = document.createElement('section');
  section.className = 'wsh-tools';
  section.setAttribute('aria-labelledby', 'wk-tools-heading');
  const head = document.createElement('div');
  head.className = 'wsh-sec-head';
  const title = document.createElement('h2');
  title.className = 'wsh-sec-title';
  title.id = 'wk-tools-heading';
  title.textContent = t('workspace.tools');
  head.append(title);
  const list = document.createElement('div');
  list.className = 'wsh-tool-list';
  list.append(toolLink('city'), toolLink('building'), toolLink('logs'), toolLink('ai'));
  section.append(head, list);
  return section;
}

function roomActions(
  space: SpaceDef,
  onEdit: (id: string) => void,
  onDelete: (id: string) => void,
): HTMLElement {
  const actions = document.createElement('div');
  actions.className = 'wsh-room-actions';

  const edit = document.createElement('button');
  edit.className = 'menu-row-edit wk-icon-btn wsh-icon-btn';
  edit.type = 'button';
  edit.dataset.focusKey = `edit-${space.id}`;
  edit.innerHTML = icon('pencil', 16);
  const editLabel = t('workspace.editSpaceAria', { name: space.title });
  edit.setAttribute('aria-label', editLabel);
  edit.title = editLabel;
  edit.addEventListener('click', () => onEdit(space.id));
  actions.append(edit);

  const remove = document.createElement('button');
  remove.className = 'menu-row-delete wk-icon-btn is-danger wsh-icon-btn';
  remove.type = 'button';
  remove.dataset.focusKey = `delete-${space.id}`;
  remove.innerHTML = icon('trash', 16);
  const deleteLabel = t('workspace.deleteSpaceAria', { name: space.title });
  remove.setAttribute('aria-label', deleteLabel);
  remove.title = deleteLabel;
  remove.addEventListener('click', () => {
    if (!window.confirm(t('workspace.deleteConfirm', { name: space.title }))) return;
    onDelete(space.id);
  });
  actions.append(remove);
  return actions;
}

function fillRoomMeta(target: HTMLElement, space: SpaceDef): void {
  const countLabel = roomCountLabel(space);
  if (countLabel) {
    const count = document.createElement('strong');
    count.className = 'wsh-count-value';
    count.textContent = countLabel;
    target.append(count);
    const sep = document.createElement('span');
    sep.className = 'wsh-sep';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '·';
    target.append(sep);
  }
  const state = document.createElement('span');
  state.className = 'wsh-room-state';
  state.textContent = roomState(space);
  target.append(state);
}

function featuredRoom(
  space: SpaceDef,
  index: number,
  onOpen: (id: string) => void,
  onEdit: (id: string) => void,
  onDelete: (id: string) => void,
): HTMLElement {
  const item = document.createElement('article');
  item.className = `menu-item wsh-room wsh-room-feature${space.custom ? ' is-custom' : ''}`;
  item.dataset.spaceId = space.id;

  const open = document.createElement('button');
  open.className = 'menu-row wsh-room-open';
  open.type = 'button';
  open.dataset.focusKey = `room-${space.id}`;
  open.setAttribute('aria-label', roomAria(space));
  open.innerHTML = `
    <span class="wsh-preview wsh-preview-feature">
      ${localizedRoomPreview(space.components)}
      <span class="wsh-plate" aria-hidden="true"><span class="wsh-plate-no">${String(index + 1).padStart(2, '0')}</span></span>
    </span>
    <span class="wsh-room-info">
      <span class="wsh-room-top">
        <span class="menu-row-name wsh-room-name"></span>
        <span class="wsh-open-cue" aria-hidden="true"><span class="wsh-open-cue-label"></span>${icon('arrowRight', 15)}</span>
      </span>
      <span class="menu-row-meta wsh-room-meta"></span>
    </span>
  `;
  open.querySelector<HTMLElement>('.wsh-room-name')!.textContent = space.title;
  open.querySelector<HTMLElement>('.wsh-open-cue-label')!.textContent = workspaceT('openRoomCue');
  fillRoomMeta(open.querySelector<HTMLElement>('.wsh-room-meta')!, space);
  open.addEventListener('click', () => onOpen(space.id));
  item.append(open);

  if (space.custom) item.append(roomActions(space, onEdit, onDelete));
  return item;
}

function rowRoom(
  space: SpaceDef,
  onOpen: (id: string) => void,
  onEdit: (id: string) => void,
  onDelete: (id: string) => void,
): HTMLElement {
  const item = document.createElement('article');
  item.className = `menu-item wsh-room wsh-room-row${space.custom ? ' is-custom' : ''}`;
  item.dataset.spaceId = space.id;

  const open = document.createElement('button');
  open.className = 'menu-row wsh-room-open';
  open.type = 'button';
  open.dataset.focusKey = `room-${space.id}`;
  open.setAttribute('aria-label', roomAria(space));
  open.innerHTML = `
    <span class="wsh-preview wsh-preview-thumb">${localizedRoomPreview(space.components)}</span>
    <span class="wsh-room-info">
      <span class="menu-row-name wsh-room-name"></span>
      <span class="menu-row-meta wsh-room-meta"></span>
    </span>
    <span class="wsh-room-arrow" aria-hidden="true">${icon('arrowRight', 16)}</span>
  `;
  open.querySelector<HTMLElement>('.wsh-room-name')!.textContent = space.title;
  fillRoomMeta(open.querySelector<HTMLElement>('.wsh-room-meta')!, space);
  open.addEventListener('click', () => onOpen(space.id));
  item.append(open);

  if (space.custom) item.append(roomActions(space, onEdit, onDelete));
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
  layout.className = 'menu-layout wsh';

  // ----- sidebar: brand, primary navigation, environment footer -----
  const side = document.createElement('aside');
  side.className = 'menu-side wk-side wsh-side';
  side.setAttribute('aria-label', workspaceT('sideAria'));

  const brand = document.createElement('a');
  brand.className = 'wsh-brand';
  brand.href = '#/';
  brand.setAttribute('aria-label', workspaceT('brandAria'));
  brand.innerHTML = `
    <span class="wsh-logo" aria-hidden="true">${brandMark(28)}</span>
    <span class="wsh-brandtext">
      <span class="wsh-wordmark"></span>
      <span class="wsh-tagline"></span>
    </span>
  `;
  brand.querySelector<HTMLElement>('.wsh-wordmark')!.textContent = t('app.name');
  brand.querySelector<HTMLElement>('.wsh-tagline')!.textContent = t('app.tagline');

  const nav = document.createElement('nav');
  nav.className = 'wsh-nav';
  nav.setAttribute('aria-label', t('nav.label'));
  nav.append(
    navLink('workspace', true),
    navLink('city', false),
    navLink('building', false),
    navLink('logs', false),
    navLink('ai', false),
  );

  const foot = document.createElement('div');
  foot.className = 'wsh-side-foot';

  const status = document.createElement('div');
  status.className = 'menu-status hud-conn hud-conn-reconnecting';
  status.setAttribute('role', 'status');
  foot.append(status);
  startConnectionStatus(status);

  const footRow = document.createElement('div');
  footRow.className = 'wsh-foot-row';
  const version = document.createElement('span');
  version.className = 'menu-version wsh-version';
  version.textContent = appVersion();
  const settingsButton = document.createElement('button');
  settingsButton.className = 'menu-settings-bottom wsh-settings';
  settingsButton.type = 'button';
  settingsButton.dataset.focusKey = 'settings';
  settingsButton.innerHTML = `${icon('settings', 16)}<span></span>`;
  settingsButton.querySelector<HTMLElement>('span')!.textContent = t('nav.settings');
  settingsButton.addEventListener('click', callbacks.onSettings);
  footRow.append(version, settingsButton);
  foot.append(footRow);

  side.append(brand, nav, foot);

  // ----- main: editorial room plates + concise tool index -----
  const main = document.createElement('main');
  main.className = 'wk-main wsh-main';
  main.id = 'workspace-main';

  const head = document.createElement('header');
  head.className = 'wsh-head';
  const heading = document.createElement('div');
  heading.className = 'wsh-head-text';
  const title = document.createElement('h1');
  title.className = 'wsh-title';
  title.textContent = t('workspace.title');
  const sub = document.createElement('p');
  sub.className = 'wsh-sub';
  sub.textContent = options.pending
    ? t('workspace.loading')
    : workspaceSummaryLabel(allSpaces().filter((space) => space.available));
  heading.append(title, sub);
  head.append(heading);

  const newButton = document.createElement('button');
  newButton.className = 'menu-new wk-new wsh-new';
  newButton.type = 'button';
  newButton.dataset.focusKey = 'new-space';
  newButton.innerHTML = `${icon('plus', 16)}<span></span>`;
  newButton.querySelector<HTMLElement>('span')!.textContent = t('workspace.newSpace');
  newButton.addEventListener('click', callbacks.onNewSpace);
  const guidePanelHost = mountGuide(head, newButton);

  const roomsSection = document.createElement('section');
  roomsSection.className = 'wsh-rooms';
  roomsSection.setAttribute('aria-labelledby', 'wk-rooms-heading');
  const roomsHead = document.createElement('div');
  roomsHead.className = 'wsh-sec-head';
  const roomsTitle = document.createElement('h2');
  roomsTitle.className = 'wsh-sec-title';
  roomsTitle.id = 'wk-rooms-heading';
  roomsTitle.textContent = t('provenance.rooms');
  const roomsCount = document.createElement('span');
  roomsCount.className = 'menu-side-count wsh-count';
  roomsHead.append(roomsTitle, roomsCount);

  const list = document.createElement('div');
  list.className = 'menu-list wsh-room-list';
  const removeSpace = (id: string): void => {
    void deleteSpace(id).then((result) => {
      if (!result.ok) showNotice(result.error ?? t('workspace.deleteFailed'));
      else if (result.notice) showNotice(result.notice);
      // re-render so the plates and the counts stay honest
      renderMenu(root, callbacks);
      root.querySelector<HTMLElement>('.menu-row')?.focus({ preventScroll: true });
    });
  };

  if (options.pending) {
    roomsCount.textContent = t('workspace.loading');
    const loading = document.createElement('div');
    loading.className = 'wsh-loading';
    loading.innerHTML = `<span class="wsh-preview wsh-preview-feature">${localizedRoomPreview(undefined)}</span>`;
    const loadingText = document.createElement('p');
    loadingText.className = 'wsh-empty-text';
    loadingText.textContent = t('workspace.loadingSpaces');
    loading.append(loadingText);
    list.append(loading);
    roomsSection.append(roomsHead, list);
    const toolsPending = buildToolsSection();
    main.append(head, guidePanelHost, roomsSection, toolsPending);
    layout.append(side, main);
    root.append(layout);
    restoreMenuFocus(root, previouslyFocused);
    return;
  }

  const spaces = allSpaces().filter((space) => space.available);
  roomsCount.textContent = spaceCountLabel(spaces.length);
  if (spaces.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'wsh-empty';
    empty.innerHTML = `<span class="wsh-preview wsh-preview-feature">${localizedRoomPreview(undefined)}</span>`;
    const emptyText = document.createElement('p');
    emptyText.className = 'wsh-empty-text';
    emptyText.textContent = t('workspace.empty');
    empty.append(emptyText);
    list.append(empty);
  } else {
    list.append(
      featuredRoom(spaces[0], 0, callbacks.onOpen, callbacks.onEditSpace, removeSpace),
    );
    if (spaces.length > 1) {
      const more = document.createElement('div');
      more.className = 'wsh-more';
      more.setAttribute('role', 'group');
      more.setAttribute('aria-label', workspaceT('moreRoomsAria'));
      spaces.slice(1).forEach((space) => {
        more.append(rowRoom(space, callbacks.onOpen, callbacks.onEditSpace, removeSpace));
      });
      list.append(more);
    }
  }
  roomsSection.append(roomsHead, list);

  const toolsSection = buildToolsSection();

  const provenanceSection = document.createElement('section');
  provenanceSection.className = 'wsh-prov';
  provenanceSection.setAttribute('aria-labelledby', 'wk-provenance-heading');
  const provenanceTitle = document.createElement('h2');
  provenanceTitle.className = 'wsh-prov-title';
  provenanceTitle.id = 'wk-provenance-heading';
  provenanceTitle.textContent = t('provenance.dataTitle');
  const provenanceDemo = document.createElement('p');
  provenanceDemo.className = 'wsh-prov-text';
  provenanceDemo.textContent = t('provenance.demoInventory');
  const provenanceSummary = document.createElement('p');
  provenanceSummary.className = 'wsh-prov-text';
  provenanceSummary.textContent = workspaceT('provenanceSummary');
  provenanceSection.append(provenanceTitle, provenanceDemo, provenanceSummary);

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
    const copy = connectionChipText(link, connectedBefore);
    // Keep the shared connection-chip classes so the header and the home page read alike.
    root.className = `menu-status wk-status hud-conn hud-conn-${link}`;
    root.setAttribute('aria-label', `${copy.label}. ${copy.hint}`);
    root.innerHTML = '<span class="hud-conn-glyph" aria-hidden="true"></span><span class="hud-conn-label"></span>';
    root.querySelector<HTMLElement>('.hud-conn-glyph')!.textContent = view.glyph;
    root.querySelector<HTMLElement>('.hud-conn-label')!.textContent = copy.label;
  });
}
