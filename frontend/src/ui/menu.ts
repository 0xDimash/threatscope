import './workspace.css';
import { t, type MessageKey } from '../i18n';
import { allSpaces, deleteSpace, roomsSourceKind, type SpaceDef } from './spaces';
import { showNotice } from './notice';
import { connection, type ConnectionSnapshot } from './connection';
import { chipFor } from './connectionState';
import { appVersion } from './whatsNew';
import { brandMark, icon } from './icons';
import { NAV_ITEMS, type NavKey } from './shellRoutes';
import { mountGuideTrigger } from './guideTrigger';
import { previewDeviceCount, renderBuildingThumb, renderCityThumb, workspaceDeviceSummary } from './workspacePreview';
import {
  connectionChipText,
  deviceCountLabel,
  localizedRoomPreview,
  roomAriaLabel,
  spaceCountLabel,
  spaceStateLabel,
  workspaceProvenanceText,
  workspaceStatValue,
  workspaceSummaryLabel,
  workspaceT,
  type WorkspaceKey,
} from './workspaceI18n';

export interface MenuCallbacks {
  onOpen(spaceId: string): void;
  onNewSpace(): void;
  onEditSpace(spaceId: string): void;
  onSettings(): void;
  onGuideClose?(): void;
}

/** Short, honest labels for the three tool links; the full description stays in the title/aria. */
const TOOL_COPY: Partial<Record<NavKey, WorkspaceKey>> = {
  city: 'toolCityDesc',
  building: 'toolBuildingDesc',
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

type LocaleJob = () => void;

/** In-place copy repaints for an open Workspace (keeps the Guide, demo timer and focus intact). */
let menuLocaleJobs: LocaleJob[] = [];

export function repaintMenuLocale(): void {
  for (const job of menuLocaleJobs) {
    try {
      job();
    } catch {
      /* one failing label must not stop the rest of the menu from updating */
    }
  }
}

function trackLocale(jobs: LocaleJob[], node: Element, attr: string | null, read: () => string): void {
  jobs.push(() => {
    if (attr) node.setAttribute(attr, read());
    else node.textContent = read();
  });
}

function navLink(key: NavKey, active: boolean, jobs: LocaleJob[]): HTMLAnchorElement {
  const item = NAV_ITEMS.find((candidate) => candidate.key === key)!;
  const link = document.createElement('a');
  link.className = `wk-nav-item wsh-nav-item${active ? ' is-active' : ''}`;
  link.dataset.focusKey = `nav-${key}`;
  link.href = item.href;
  if (active) link.setAttribute('aria-current', 'page');
  const fullLabel = (): string => t(NAV_LABELS[key]);
  const shortLabel = (): string => (key === 'workspace' ? t('nav.workspaceShort') : t(NAV_LABELS[key]));
  link.setAttribute('aria-label', fullLabel());
  link.title = fullLabel();
  link.innerHTML = `${icon(item.key, 17)}<span class="wk-nav-label wsh-nav-label"><span class="wsh-nav-label-full"></span><span class="wsh-nav-label-short" aria-hidden="true"></span></span>`;
  const full = link.querySelector<HTMLElement>('.wsh-nav-label-full')!;
  const short = link.querySelector<HTMLElement>('.wsh-nav-label-short')!;
  full.textContent = fullLabel();
  short.textContent = shortLabel();
  trackLocale(jobs, link, 'aria-label', fullLabel);
  trackLocale(jobs, link, 'title', fullLabel);
  trackLocale(jobs, full, null, fullLabel);
  trackLocale(jobs, short, null, shortLabel);
  return link;
}

function toolLink(key: NavKey, jobs: LocaleJob[]): HTMLAnchorElement {
  const item = NAV_ITEMS.find((candidate) => candidate.key === key)!;
  const link = document.createElement('a');
  link.href = item.href;
  link.title = t(NAV_DESCS[key]);
  const toolDescription = TOOL_COPY[key];
  const description = (): string => (toolDescription ? workspaceT(toolDescription) : t(NAV_DESCS[key]));
  const iconOnly = key === 'logs' || key === 'ai';
  const glyph = key === 'city' ? renderCityThumb() : key === 'building' ? renderBuildingThumb() : icon(key, 22);

  link.className = `wsh-tool wsh-tool-${key}`;
  link.innerHTML = `
    <span class="wsh-building-frame${iconOnly ? ' is-icon' : ''}" aria-hidden="true">${glyph}</span>
    <span class="wsh-tool-body">
      <span class="wsh-tool-head">
        <span class="wsh-tool-title"></span>
        <span class="wsh-tool-arrow" aria-hidden="true">${icon('arrowRight', 16)}</span>
      </span>
      <span class="wsh-tool-desc"></span>
    </span>
  `;
  const title = link.querySelector<HTMLElement>('.wsh-tool-title')!;
  const desc = link.querySelector<HTMLElement>('.wsh-tool-desc')!;
  title.textContent = t(NAV_LABELS[key]);
  desc.textContent = description();
  trackLocale(jobs, link, 'title', () => t(NAV_DESCS[key]));
  trackLocale(jobs, title, null, () => t(NAV_LABELS[key]));
  trackLocale(jobs, desc, null, description);
  return link;
}

function buildToolsSection(jobs: LocaleJob[]): HTMLElement {
  const section = document.createElement('section');
  section.className = 'wsh-tools';
  section.setAttribute('aria-labelledby', 'wk-tools-heading');
  const head = document.createElement('div');
  head.className = 'wsh-sec-head';
  const title = document.createElement('h2');
  title.className = 'wsh-sec-title';
  title.id = 'wk-tools-heading';
  title.textContent = t('workspace.tools');
  trackLocale(jobs, title, null, () => t('workspace.tools'));
  head.append(title);
  const list = document.createElement('div');
  list.className = 'wsh-tool-list';
  list.append(
    toolLink('city', jobs),
    toolLink('building', jobs),
    toolLink('logs', jobs),
    toolLink('ai', jobs),
  );
  section.append(head, list);
  return section;
}

function roomActions(
  space: SpaceDef,
  onEdit: (id: string) => void,
  onDelete: (id: string) => void,
  jobs: LocaleJob[],
): HTMLElement {
  const actions = document.createElement('div');
  actions.className = 'wsh-room-actions';

  const edit = document.createElement('button');
  edit.className = 'menu-row-edit wk-icon-btn wsh-icon-btn';
  edit.type = 'button';
  edit.dataset.focusKey = `edit-${space.id}`;
  edit.innerHTML = icon('pencil', 16);
  const editLabel = (): string => t('workspace.editSpaceAria', { name: space.title });
  edit.setAttribute('aria-label', editLabel());
  edit.title = editLabel();
  edit.addEventListener('click', () => onEdit(space.id));
  trackLocale(jobs, edit, 'aria-label', editLabel);
  trackLocale(jobs, edit, 'title', editLabel);
  actions.append(edit);

  const remove = document.createElement('button');
  remove.className = 'menu-row-delete wk-icon-btn is-danger wsh-icon-btn';
  remove.type = 'button';
  remove.dataset.focusKey = `delete-${space.id}`;
  remove.innerHTML = icon('trash', 16);
  const deleteLabel = (): string => t('workspace.deleteSpaceAria', { name: space.title });
  remove.setAttribute('aria-label', deleteLabel());
  remove.title = deleteLabel();
  trackLocale(jobs, remove, 'aria-label', deleteLabel);
  trackLocale(jobs, remove, 'title', deleteLabel);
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

function featuredTile(space: SpaceDef, onOpen: (id: string) => void, jobs: LocaleJob[]): HTMLButtonElement {
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'wsh-blue';
  open.dataset.focusKey = `room-tile-${space.id}`;
  open.setAttribute('aria-label', roomAria(space));
  open.innerHTML = `
    <span class="wsh-blue-head">
      <span class="wsh-blue-name"></span>
      <span class="wsh-blue-meta"></span>
    </span>
    <span class="wsh-blue-stage" aria-hidden="true">${localizedRoomPreview(space.components)}</span>
    <span class="wsh-blue-cue"><span class="wsh-open-cue-label"></span>${icon('arrowRight', 15)}</span>
  `;
  const meta = open.querySelector<HTMLElement>('.wsh-blue-meta')!;
  const cue = open.querySelector<HTMLElement>('.wsh-open-cue-label')!;
  open.querySelector<HTMLElement>('.wsh-blue-name')!.textContent = space.title;
  fillRoomMeta(meta, space);
  cue.textContent = workspaceT('openRoomCue');
  trackLocale(jobs, open, 'aria-label', () => roomAria(space));
  trackLocale(jobs, cue, null, () => workspaceT('openRoomCue'));
  jobs.push(() => {
    meta.replaceChildren();
    fillRoomMeta(meta, space);
  });
  open.addEventListener('click', () => onOpen(space.id));
  return open;
}

function roomRow(
  space: SpaceDef,
  onOpen: (id: string) => void,
  onEdit: (id: string) => void,
  onDelete: (id: string) => void,
  jobs: LocaleJob[],
): HTMLTableRowElement {
  const item = document.createElement('tr');
  item.className = `wsh-row${space.custom ? ' is-custom' : ''}`;
  item.dataset.spaceId = space.id;

  const roomCell = document.createElement('th');
  roomCell.scope = 'row';
  roomCell.className = 'wsh-cell-room';
  roomCell.innerHTML = `
    <span class="wsh-room-cell">
      <span class="wsh-preview wsh-preview-thumb" aria-hidden="true">${localizedRoomPreview(space.components)}</span>
      <span class="wsh-room-name"></span>
    </span>
  `;
  roomCell.querySelector<HTMLElement>('.wsh-room-name')!.textContent = space.title;
  const nameEl = roomCell.querySelector<HTMLElement>('.wsh-room-name')!;
  nameEl.title = space.title;

  const devicesCell = document.createElement('td');
  devicesCell.className = 'wsh-cell-devices';
  const count = previewDeviceCount(space.components, space.meta);
  const deviceText = (): string => (count === null ? '—' : deviceCountLabel(count));
  devicesCell.textContent = deviceText();
  trackLocale(jobs, devicesCell, null, deviceText);

  const stateCell = document.createElement('td');
  stateCell.className = 'wsh-cell-state';
  const stateText = (): string => spaceStateLabel(space);
  stateCell.textContent = stateText();
  trackLocale(jobs, stateCell, null, stateText);

  const actionsCell = document.createElement('td');
  actionsCell.className = 'wsh-cell-actions';
  const actions = document.createElement('div');
  actions.className = 'wsh-row-actions';

  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'menu-row-open wsh-row-open wsh-action-open';
  open.dataset.focusKey = `room-${space.id}`;
  open.setAttribute('aria-label', roomAria(space));
  open.innerHTML = `<span class="wsh-action-label"></span>${icon('arrowRight', 15)}`;
  const openLabel = open.querySelector<HTMLElement>('.wsh-action-label')!;
  openLabel.textContent = workspaceT('openAction');
  trackLocale(jobs, open, 'aria-label', () => roomAria(space));
  trackLocale(jobs, openLabel, null, () => workspaceT('openAction'));
  open.addEventListener('click', () => onOpen(space.id));
  actions.append(open);
  if (space.custom) actions.append(roomActions(space, onEdit, onDelete, jobs));
  actionsCell.append(actions);

  item.append(roomCell, devicesCell, stateCell, actionsCell);
  return item;
}

const ROOM_COLUMNS: ReadonlyArray<{ className: string; key: WorkspaceKey }> = [
  { className: 'wsh-col-room', key: 'colRoom' },
  { className: 'wsh-col-devices', key: 'colDevices' },
  { className: 'wsh-col-state', key: 'colState' },
  { className: 'wsh-col-actions', key: 'colActions' },
];

function buildRoomsTable(
  spaces: readonly SpaceDef[],
  onOpen: (id: string) => void,
  onEdit: (id: string) => void,
  onDelete: (id: string) => void,
  jobs: LocaleJob[],
): HTMLTableElement {
  const table = document.createElement('table');
  table.className = 'wsh-table';
  table.setAttribute('aria-labelledby', 'wk-rooms-heading');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const column of ROOM_COLUMNS) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.className = column.className;
    const text = (): string => workspaceT(column.key);
    cell.textContent = text();
    trackLocale(jobs, cell, null, text);
    headRow.append(cell);
  }
  thead.append(headRow);
  const tbody = document.createElement('tbody');
  for (const space of spaces) {
    tbody.append(roomRow(space, onOpen, onEdit, onDelete, jobs));
  }
  table.append(thead, tbody);
  return table;
}

function buildStats(
  summary: { rooms: number | null; devices: number | null; types: number | null },
  jobs: LocaleJob[],
): HTMLElement {
  const stats = document.createElement('div');
  stats.className = 'wsh-stats';
  const tiles: Array<{ modifier: string; labelKey: WorkspaceKey; value: number | null }> = [
    { modifier: 'wsh-stat-lav', labelKey: 'statRooms', value: summary.rooms },
    { modifier: 'wsh-stat-mint', labelKey: 'statDevices', value: summary.devices },
    { modifier: 'wsh-stat-cream', labelKey: 'statTypes', value: summary.types },
  ];
  for (const tile of tiles) {
    const node = document.createElement('div');
    node.className = `wsh-stat ${tile.modifier}`;
    const valueEl = document.createElement('span');
    valueEl.className = 'wsh-stat-value';
    valueEl.textContent = workspaceStatValue(tile.value);
    trackLocale(jobs, valueEl, null, () => workspaceStatValue(tile.value));
    const labelEl = document.createElement('span');
    labelEl.className = 'wsh-stat-label';
    const label = (): string => workspaceT(tile.labelKey);
    labelEl.textContent = label();
    trackLocale(jobs, labelEl, null, label);
    node.append(valueEl, labelEl);
    stats.append(node);
  }
  return stats;
}

function buildOverview(
  spaces: readonly SpaceDef[],
  onOpen: (id: string) => void,
  jobs: LocaleJob[],
): HTMLElement {
  const section = document.createElement('section');
  section.className = 'wsh-dash';
  const aria = (): string => workspaceT('overviewAria');
  section.setAttribute('aria-label', aria());
  trackLocale(jobs, section, 'aria-label', aria);
  if (spaces.length > 0) {
    section.append(featuredTile(spaces[0], onOpen, jobs));
  } else {
    const empty = document.createElement('div');
    empty.className = 'wsh-empty wsh-empty-panel';
    const text = document.createElement('p');
    text.className = 'wsh-empty-text';
    const label = (): string => t('workspace.empty');
    text.textContent = label();
    trackLocale(jobs, text, null, label);
    empty.append(text);
    section.append(empty);
  }
  section.append(buildStats(workspaceDeviceSummary(spaces), jobs));
  return section;
}

function buildCallout(triggerHost: HTMLElement, jobs: LocaleJob[]): HTMLElement {
  const aside = document.createElement('aside');
  aside.className = 'wsh-callout';
  aside.setAttribute('aria-labelledby', 'wk-guide-title');
  const title = document.createElement('h2');
  title.className = 'wsh-callout-title';
  title.id = 'wk-guide-title';
  const titleText = (): string => workspaceT('guideDemoTitle');
  title.textContent = titleText();
  trackLocale(jobs, title, null, titleText);
  const body = document.createElement('p');
  body.className = 'wsh-callout-text';
  const bodyText = (): string => workspaceT('guideDemoBody');
  body.textContent = bodyText();
  trackLocale(jobs, body, null, bodyText);
  aside.append(title, body, triggerHost);
  return aside;
}

let stopMenuStatus: (() => void) | null = null;
let stopMenuGuide: (() => void) | null = null;

/** Tear down the optional guide's listeners before a re-render or when leaving the workspace. */
export function disposeMenuGuide(): void {
  stopMenuGuide?.();
  stopMenuGuide = null;
}

function mountGuide(triggerHost: HTMLElement, panelHost: HTMLElement, onClose?: () => void): void {
  stopMenuGuide = mountGuideTrigger(triggerHost, panelHost, onClose);
}

export function renderMenu(
  root: HTMLElement,
  callbacks: MenuCallbacks,
  options: { pending?: boolean; focusKey?: string | null } = {},
): void {
  stopMenuStatus?.();
  stopMenuStatus = null;
  disposeMenuGuide();
  const previouslyFocused = options.focusKey !== undefined
    ? options.focusKey
    : document.activeElement instanceof HTMLElement && root.contains(document.activeElement)
      ? document.activeElement.dataset.focusKey ?? null
      : null;
  const jobs: LocaleJob[] = [];
  menuLocaleJobs = jobs;
  root.innerHTML = '';

  const layout = document.createElement('div');
  layout.className = 'menu-layout wsh';

  // ----- sidebar: brand, primary navigation, environment footer -----
  const side = document.createElement('aside');
  side.className = 'menu-side wk-side wsh-side';
  side.setAttribute('aria-label', workspaceT('sideAria'));
  trackLocale(jobs, side, 'aria-label', () => workspaceT('sideAria'));

  const brand = document.createElement('a');
  brand.className = 'wsh-brand';
  brand.href = '#/';
  brand.setAttribute('aria-label', workspaceT('brandAria'));
  trackLocale(jobs, brand, 'aria-label', () => workspaceT('brandAria'));
  brand.innerHTML = `
    <span class="wsh-logo" aria-hidden="true">${brandMark(28)}</span>
    <span class="wsh-brandtext">
      <span class="wsh-wordmark"></span>
      <span class="wsh-tagline"></span>
    </span>
  `;
  const wordmark = brand.querySelector<HTMLElement>('.wsh-wordmark')!;
  const tagline = brand.querySelector<HTMLElement>('.wsh-tagline')!;
  wordmark.textContent = t('app.name');
  tagline.textContent = t('app.tagline');
  trackLocale(jobs, wordmark, null, () => t('app.name'));
  trackLocale(jobs, tagline, null, () => t('app.tagline'));

  const nav = document.createElement('nav');
  nav.className = 'wsh-nav';
  nav.setAttribute('aria-label', t('nav.label'));
  trackLocale(jobs, nav, 'aria-label', () => t('nav.label'));
  nav.append(navLink('workspace', true, jobs), navLink('city', false, jobs), navLink('building', false, jobs), navLink('logs', false, jobs), navLink('ai', false, jobs));

  const foot = document.createElement('div');
  foot.className = 'wsh-side-foot';

  const status = document.createElement('div');
  status.className = 'menu-status hud-conn hud-conn-reconnecting';
  status.setAttribute('role', 'status');
  foot.append(status);
  const repaintStatus = startConnectionStatus(status);
  jobs.push(repaintStatus);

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
  const settingsLabel = settingsButton.querySelector<HTMLElement>('span')!;
  settingsLabel.textContent = t('nav.settings');
  trackLocale(jobs, settingsLabel, null, () => t('nav.settings'));
  settingsButton.addEventListener('click', callbacks.onSettings);
  footRow.append(version, settingsButton);
  foot.append(footRow);

  side.append(brand, nav, foot);

  // ----- main: workspace dashboard built from loaded spaces -----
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
  trackLocale(jobs, title, null, () => t('workspace.title'));
  const sub = document.createElement('p');
  sub.className = 'wsh-sub';
  sub.textContent = options.pending
    ? t('workspace.loading')
    : workspaceSummaryLabel(allSpaces().filter((space) => space.available));
  const provenanceBrief = document.createElement('p');
  provenanceBrief.className = 'wsh-prov-brief';
  const provenanceLabel = (): string => workspaceProvenanceText(roomsSourceKind());
  provenanceBrief.textContent = provenanceLabel();
  trackLocale(jobs, provenanceBrief, null, provenanceLabel);
  heading.append(title, sub, provenanceBrief);

  const newButton = document.createElement('button');
  newButton.className = 'menu-new wk-new wsh-new';
  newButton.type = 'button';
  newButton.dataset.focusKey = 'new-space';
  newButton.innerHTML = `${icon('plus', 16)}<span></span>`;
  const newLabel = newButton.querySelector<HTMLElement>('span')!;
  newLabel.textContent = t('workspace.newSpace');
  trackLocale(jobs, newLabel, null, () => t('workspace.newSpace'));
  newButton.addEventListener('click', callbacks.onNewSpace);

  const headActions = document.createElement('div');
  headActions.className = 'wsh-head-actions';
  headActions.append(newButton);
  head.append(heading, headActions);

  const guidePanelHost = document.createElement('div');
  guidePanelHost.className = 'pg-panel-host';
  const triggerHost = document.createElement('div');
  triggerHost.className = 'pg-slot wsh-callout-action';
  mountGuide(triggerHost, guidePanelHost, callbacks.onGuideClose);

  const roomsSection = document.createElement('section');
  roomsSection.className = 'wsh-rooms';
  roomsSection.setAttribute('aria-labelledby', 'wk-rooms-heading');
  const roomsHead = document.createElement('div');
  roomsHead.className = 'wsh-sec-head';
  const roomsTitle = document.createElement('h2');
  roomsTitle.className = 'wsh-sec-title';
  roomsTitle.id = 'wk-rooms-heading';
  roomsTitle.textContent = t('provenance.rooms');
  trackLocale(jobs, roomsTitle, null, () => t('provenance.rooms'));
  const roomsCount = document.createElement('span');
  roomsCount.className = 'menu-side-count wsh-count';
  roomsHead.append(roomsTitle, roomsCount);

  const removeSpace = (id: string): void => {
    void deleteSpace(id).then((result) => {
      if (!result.ok) showNotice(result.error ?? t('workspace.deleteFailed'));
      else if (result.notice) showNotice(result.notice);
      // re-render so the preview, table and counts stay honest
      renderMenu(root, callbacks);
      const first =
        root.querySelector<HTMLElement>('.wsh-row-open') ??
        root.querySelector<HTMLElement>('.wsh-blue') ??
        root.querySelector<HTMLElement>('.wsh-new');
      first?.focus({ preventScroll: true });
    });
  };

  const toolsSection = buildToolsSection(jobs);
  const callout = buildCallout(triggerHost, jobs);
  const bottomRow = document.createElement('div');
  bottomRow.className = 'wsh-bottom';
  bottomRow.append(toolsSection, callout);

  const provenanceSection = document.createElement('section');
  provenanceSection.className = 'wsh-prov';
  provenanceSection.setAttribute('aria-label', t('provenance.dataTitle'));
  trackLocale(jobs, provenanceSection, 'aria-label', () => t('provenance.dataTitle'));
  const provenanceDetails = document.createElement('details');
  provenanceDetails.className = 'wsh-prov-details';
  const provenanceSummary = document.createElement('summary');
  provenanceSummary.className = 'wsh-prov-summary';
  provenanceSummary.textContent = t('provenance.dataTitle');
  trackLocale(jobs, provenanceSummary, null, () => t('provenance.dataTitle'));
  const provenanceDemo = document.createElement('p');
  provenanceDemo.className = 'wsh-prov-text';
  provenanceDemo.textContent = t('provenance.demoInventory');
  trackLocale(jobs, provenanceDemo, null, () => t('provenance.demoInventory'));
  const provenanceRooms = document.createElement('p');
  provenanceRooms.className = 'wsh-prov-text';
  provenanceRooms.textContent = workspaceT('provenanceSummary');
  trackLocale(jobs, provenanceRooms, null, () => workspaceT('provenanceSummary'));
  provenanceDetails.append(provenanceSummary, provenanceDemo, provenanceRooms);
  provenanceSection.append(provenanceDetails);

  if (options.pending) {
    roomsCount.textContent = t('workspace.loading');
    trackLocale(jobs, roomsCount, null, () => t('workspace.loading'));
    trackLocale(jobs, sub, null, () => t('workspace.loading'));
    const loadingSection = document.createElement('section');
    loadingSection.className = 'wsh-dash';
    loadingSection.setAttribute('aria-busy', 'true');
    const loading = document.createElement('div');
    loading.className = 'wsh-loading wsh-loading-card';
    loading.setAttribute('role', 'status');
    const loadingText = document.createElement('p');
    loadingText.className = 'wsh-empty-text';
    loadingText.textContent = t('workspace.loadingSpaces');
    trackLocale(jobs, loadingText, null, () => t('workspace.loadingSpaces'));
    loading.append(loadingText);
    loadingSection.append(loading, buildStats({ rooms: null, devices: null, types: null }, jobs));
    roomsSection.append(roomsHead);
    main.append(head, guidePanelHost, loadingSection, roomsSection, bottomRow, provenanceSection);
    layout.append(side, main);
    root.append(layout);
    restoreMenuFocus(root, previouslyFocused);
    return;
  }

  const spaces = allSpaces().filter((space) => space.available);
  roomsCount.textContent = spaceCountLabel(spaces.length);
  trackLocale(jobs, roomsCount, null, () => spaceCountLabel(spaces.length));
  trackLocale(jobs, sub, null, () => workspaceSummaryLabel(spaces));

  const overview = buildOverview(spaces, callbacks.onOpen, jobs);
  if (spaces.length > 0) {
    roomsSection.append(
      roomsHead,
      buildRoomsTable(spaces, callbacks.onOpen, callbacks.onEditSpace, removeSpace, jobs),
    );
  } else {
    roomsSection.append(roomsHead);
  }

  main.append(head, guidePanelHost, overview, roomsSection, bottomRow, provenanceSection);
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
function startConnectionStatus(root: HTMLElement): () => void {
  const paint = ({ link, connectedBefore }: ConnectionSnapshot): void => {
    const view = chipFor(link, connectedBefore);
    const copy = connectionChipText(link, connectedBefore);
    // Keep the shared connection-chip classes so the header and the home page read alike.
    root.className = `menu-status wk-status hud-conn hud-conn-${link}`;
    root.setAttribute('aria-label', `${copy.label}. ${copy.hint}`);
    root.innerHTML = '<span class="hud-conn-glyph" aria-hidden="true"></span><span class="hud-conn-label"></span>';
    root.querySelector<HTMLElement>('.hud-conn-glyph')!.textContent = view.glyph;
    root.querySelector<HTMLElement>('.hud-conn-label')!.textContent = copy.label;
  };
  stopMenuStatus = connection.subscribe(paint);
  return () => paint(connection.snapshot());
}
