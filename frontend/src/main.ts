import './styles/scene.css';
import './styles/menu.css';
import { deviceForAsset, setRoomSpace } from './scene/roomMap';
import {
  ApiError,
  connectFeed,
  fetchAssetRisk,
  fetchEvents,
  fetchInventory,
  fetchState,
  fetchVulnerabilities,
  getSpaceRisk,
  type AggregateState,
  type Inventory,
  type SpaceRiskComponent,
} from './data';
import type { CityScene } from './scene/types';
import type { RoomComponent } from './scene/componentKinds';
import type { RiskState, SecurityEvent } from './types/contract';
import type { FeedStatus } from './data';
import type { HudApi } from './ui/hud';
import { createPointerGestureGuard } from './ui/pointerGesture';
import type { ReplayUi } from './ui/replay';
import { clearReplayQuery } from './ui/replayLink';
import type { TimelineApi } from './ui/timeline';
import { disposeMenuGuide, renderMenu } from './ui/menu';
import { repaintMenuLocale } from './ui/menu';
import { openSpaceEditor } from './ui/newSpace';
import { showNotice, showNoticeOnce } from './ui/notice';
import { disposeRouteDialogs } from './ui/dom';
import { collectOwnedPages, createRequestGeneration } from './ui/exportLifecycle';
import { connection, mountConnectionBanner } from './ui/connection';
import { describeStatus } from './ui/apiMessages';
import { findSpace, loadSpaces, type SpaceDef } from './ui/spaces';
import { openSettings, readSetting } from './ui/settings';
import type { FigureTools } from './ui/figures';
import { indexAssets, severityBucket } from './ui/assetInfo';
import { roomDirectoryEntries } from './ui/roomDirectory';
import type { RoomDirectoryHandle } from './ui/roomDirectoryPanel';
import type { ExposureIndex } from './ui/exposure';
import { mountUiMode, applyUiMode } from './ui/uiMode';
import { mountShellHeader } from './ui/shellHeader';
import { pageContext, parseRoute, routeTitle, type RouteContext, type ShellRoute } from './ui/shellRoutes';
import { deviceCountLabel, spaceStateLabel } from './ui/workspaceI18n';
import { previewDeviceCount } from './ui/workspacePreview';
import { initI18n, subscribeLocale, t } from './i18n';
import { initWorkspaceAppearance } from './ui/appearance';
import { initDesign, openDesignChoice } from './ui/designChoice';
import {
  mountAiPage,
  mountCityPage,
  mountLogsPage,
  mountNotFoundPage,
  mountRenderUnavailable,
  mountRoomGraphicsInterrupted,
  mountRoomGraphicsLost,
  mountRoomLoadError,
  mountRoomLoading,
} from './ui/modulePages';
import { classifySceneFailure, type SceneFailure } from './ui/routeRecovery';
import { mountBuildingPage } from './ui/buildingPage';
import type { Cleanup } from './ui/shellModules';
import './styles/shell.css';
import './styles/routeState.css';
import './ui/languageSwitcher.css';
import './styles/mobile.css'; // last on purpose: phone overrides must win over every other stylesheet
import './styles/designChoice.css';
import './styles/design-plain.css';
import './styles/design-field.css';
import './styles/design-desk.css';
import './styles/design-coherence.css';
import './styles/design-spatial.css';
import './styles/design-room.css';
import './styles/design-shell-polish.css';
import './styles/design-mobile-settings.css';
import './styles/design-tool-appearance.css';

// Explicit, guarded locale, workspace appearance and layout variant init before any route renders.
initI18n();
initWorkspaceAppearance();
initDesign();
const bootStatus = document.querySelector<HTMLElement>('#boot .boot-status');
if (bootStatus) bootStatus.textContent = t('boot.loading');

function requireElement<T extends HTMLElement>(selector: string, name: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`${name} missing`);
  }
  return element;
}

const canvas = requireElement<HTMLCanvasElement>('#scene', '#scene canvas');
const menuRoot = requireElement<HTMLElement>('#menu', '#menu');
const pageRoot = requireElement<HTMLElement>('#page', '#page');
const topbar = requireElement<HTMLElement>('#topbar', '#topbar');
const modalRoot = requireElement<HTMLElement>('#modal-root', '#modal-root');
const header = mountShellHeader(topbar, {
  onSettings: () => openSettingsModal(),
  onRoomDirectory: () => openRoomDirectoryModal(),
});
const { backBtn, mapBtn } = header;
/** Room canvas gesture guard: drags orbit, they must not also select a device on the trailing click. */
const roomGestures = createPointerGestureGuard();

type RoomSceneModule = typeof import('./scene/room');
type RoomWorkspaceModule = typeof import('./ui/roomWorkspace');

let roomWorkspacePromise: Promise<RoomWorkspaceModule> | null = null;
function loadRoomWorkspace(): Promise<RoomWorkspaceModule> {
  roomWorkspacePromise ??= import('./ui/roomWorkspace').catch((error) => {
    roomWorkspacePromise = null;
    throw error;
  });
  return roomWorkspacePromise;
}

let active: CityScene | null = null;
let activeHud: HudApi | null = null;
let activeSpaceId: string | null = null;
let activeSpace: SpaceDef | null = null;
let activeRoomComponents: readonly RoomComponent[] = [];
let activeRoomDirectory: RoomDirectoryHandle | null = null;
let activeRisk = new Map<string, SpaceRiskComponent>();
const inventoryRequests = createRequestGeneration();
const riskRequests = createRequestGeneration();
const stateRequests = createRequestGeneration();
let replayGeneration = 0;

interface RoomOwnership {
  routeSeq: number;
  roomToken: number;
  spaceId: string;
  hud: HudApi;
  timeline: TimelineApi | null;
}

function currentRoomOwnership(): RoomOwnership | null {
  const hud = activeHud;
  const spaceId = activeSpaceId;
  if (!hud || !spaceId || currentRoute?.name !== 'space' || currentRoute.id !== spaceId) return null;
  return { routeSeq, roomToken: openSpaceSeq, spaceId, hud, timeline: activeTimeline };
}

function ownsRoom(owner: RoomOwnership): boolean {
  return routeSeq === owner.routeSeq &&
    openSpaceSeq === owner.roomToken &&
    activeSpaceId === owner.spaceId &&
    activeHud === owner.hud &&
    activeTimeline === owner.timeline &&
    currentRoute?.name === 'space' && currentRoute.id === owner.spaceId;
}

/** One component's entry from `/api/spaces/{id}/risk` as the detail card's RiskState. */
function riskStateFor(entry: SpaceRiskComponent | undefined): RiskState | null {
  if (!entry || entry.risk === null || entry.state === null || entry.events_24h === null) return null;
  return {
    asset_id: entry.asset_id ?? '',
    risk: entry.risk,
    state: entry.state,
    events_24h: entry.events_24h,
    last_event_ts: null,
    top_types: [],
  };
}

/** The backend is the only source of risk; no locally invented numbers. */
async function refreshActiveRisk(): Promise<boolean> {
  const owner = currentRoomOwnership();
  if (!owner) return false;
  const request = riskRequests.next();
  try {
    const response = await getSpaceRisk(owner.spaceId);
    if (!riskRequests.isCurrent(request) || !ownsRoom(owner)) return false;
    activeRisk = new Map(response.components.map((component) => [component.id, component]));
    return true;
  } catch (error) {
    if (!riskRequests.isCurrent(request) || !ownsRoom(owner)) return false;
    if (error instanceof ApiError && error.status === 404) {
      showNotice(t('workspace.roomMissing'));
    } else if (error instanceof ApiError) {
      // The server answered with an error: the numbers on screen may be stale. No answer at all is the banner's job.
      showNoticeOnce('risk', t('room.riskStale', {
        status: describeStatus(error.status, error.message, 'load risk scores'),
      }));
    }
    return false;
  }
}

// Inventory and CVE status, shared by the HUD, the network map and the device form.
let inventory: Inventory = { assets: [], links: [] };
let exposure: ExposureIndex = new Map();
/** Events of the replay on screen, or null while live. */
let replayEvents: readonly SecurityEvent[] | null = null;

/** Works offline too: the mock inventory names a few devices, and events simply get no CVE label. */
async function refreshInventory(): Promise<void> {
  const owner = currentRoomOwnership();
  if (!owner) return;
  const request = inventoryRequests.next();
  const [assets, vulnerabilities] = await Promise.allSettled([fetchInventory(), fetchVulnerabilities()]);
  if (!inventoryRequests.isCurrent(request) || !ownsRoom(owner)) return;
  if (assets.status === 'fulfilled') {
    inventory = assets.value;
    owner.hud.setInventory(inventory.assets);
    owner.timeline?.setInventory(inventory.assets);
    activeRoomDirectory?.refresh();
  }
  if (vulnerabilities.status === 'fulfilled') {
    exposure = new Map(vulnerabilities.value.map((device) => [device.asset_id, device]));
    owner.hud.setExposure(exposure);
  }
}

function refreshRoomState(hud: HudApi): void {
  const owner = currentRoomOwnership();
  if (!owner || owner.hud !== hud) return;
  const request = stateRequests.next();
  fetchState()
    .then((state) => {
      if (!stateRequests.isCurrent(request) || !ownsRoom(owner)) return;
      if (activeReplay?.isLive() !== false) hud.setState(state);
    })
    .catch(() => {});
}

function openDevice(assetId: string, onChanged?: () => void, ws?: RoomWorkspaceModule): void {
  const asset = inventory.assets.find((candidate) => candidate.id === assetId);
  if (!asset) return;
  const show = (mod: RoomWorkspaceModule): void => {
    mod.openDeviceDetails(modalRoot, asset, async () => {
      await refreshInventory();
      onChanged?.();
    });
  };
  if (ws) {
    show(ws);
    return;
  }
  const seq = routeSeq;
  const spaceId = activeSpaceId;
  void loadRoomWorkspace().then(
    (mod) => {
      if (seq !== routeSeq || currentRoute?.name !== 'space' || currentRoute.id !== spaceId) return;
      show(mod);
    },
    () => {
      if (seq !== routeSeq || currentRoute?.name !== 'space' || currentRoute.id !== spaceId) return;
      showNotice(t('workspace.deviceDetailsError'));
    },
  );
}

function openMap(options: { event?: SecurityEvent; assetId?: string } = {}, ws?: RoomWorkspaceModule): void {
  const show = (mod: RoomWorkspaceModule): void => {
    if (options.event) activeReplay?.pause(); // hold the replay where the question came up
    mod.openNetworkMap(modalRoot, {
      ...options,
      inventory: () => inventory,
      exposure: () => exposure,
      openDevice: (assetId, onChanged) => openDevice(assetId, onChanged, mod),
      refresh: refreshInventory,
    });
  };
  if (ws) {
    show(ws);
    return;
  }
  const seq = routeSeq;
  void loadRoomWorkspace().then(
    (mod) => {
      if (seq !== routeSeq || currentRoute?.name !== 'space') return;
      show(mod);
    },
    () => showNotice(t('workspace.mapError')),
  );
}

function closeRoomDirectory(): void {
  const directory = activeRoomDirectory;
  activeRoomDirectory = null;
  directory?.close();
}

/** Opens the placed-device directory for the live scene only; no fetch is made here. */
function openRoomDirectoryModal(): void {
  if (!active || !activeHud || document.body.dataset.route !== 'room' || document.body.classList.contains('figure-mode')) return;
  const owner = currentRoomOwnership();
  if (!owner) return;
  const show = (mod: RoomWorkspaceModule): void => {
    if (!ownsRoom(owner) || !active || !activeHud || document.body.dataset.route !== 'room' || document.body.classList.contains('figure-mode')) return;
    closeRoomDirectory();
    let handle: RoomDirectoryHandle | null = null;
    handle = mod.openRoomDirectory(modalRoot, {
      getComponents: () => activeRoomComponents,
      getAssets: () => inventory.assets,
      onSelect: (componentId) => {
        if (!ownsRoom(owner)) return false;
        const selected = selectPlacedComponent(componentId, false);
        if (selected) document.querySelector<HTMLCanvasElement>('#scene')?.focus({ preventScroll: true });
        return selected;
      },
      onClose: () => {
        if (activeRoomDirectory === handle) activeRoomDirectory = null;
      },
    });
    activeRoomDirectory = handle;
  };
  const seq = routeSeq;
  void loadRoomWorkspace().then(
    (mod) => {
      if (seq !== routeSeq || !ownsRoom(owner)) return;
      show(mod);
    },
    () => {
      if (seq === routeSeq && ownsRoom(owner)) showNotice(t('workspace.roomDevicesError'));
    },
  );
}

/** Shared selection path for canvas pointer picks and the Room device directory. */
function selectPlacedComponent(componentId: string, refreshRisk: boolean): boolean {
  const owner = currentRoomOwnership();
  const scene = active;
  if (!owner || !scene) return false;
  const component = activeRoomComponents.find((candidate) => candidate.id === componentId);
  if (!component) return false;
  const heading = roomDirectoryEntries(activeRoomComponents, inventory.assets)
    .find((entry) => entry.componentId === componentId)?.label;
  scene.focusAsset(componentId);
  if (component.asset_id === null || component.asset_id.trim() === '') {
    owner.hud.selectAsset(componentId, null, false, heading ?? null);
    return true;
  }
  const assetId = component.asset_id;
  owner.timeline?.setAssetFilter(assetId);
  const show = (): void => {
    if (!ownsRoom(owner)) return;
    owner.hud.selectAsset(assetId, riskStateFor(activeRisk.get(component.id)), true, heading ?? null);
  };
  show();
  if (refreshRisk) {
    void refreshActiveRisk().then((applied) => {
      if (applied) show();
    });
  }
  return true;
}

const EXPORT_LIMIT = 10_000;

interface ExportOwnership extends RoomOwnership {
  replay: ReplayUi | null;
  replayToken: number;
  live: boolean;
  replayEvents: readonly SecurityEvent[] | null;
}

function captureExportOwnership(): ExportOwnership | null {
  const room = currentRoomOwnership();
  if (!room) return null;
  return {
    ...room,
    replay: activeReplay,
    replayToken: replayGeneration,
    live: replayEvents === null,
    replayEvents,
  };
}

function ownsExport(owner: ExportOwnership): boolean {
  return ownsRoom(owner) &&
    activeReplay === owner.replay &&
    replayGeneration === owner.replayToken &&
    (replayEvents === null) === owner.live &&
    replayEvents === owner.replayEvents;
}

/** Live: every stored event. Replay: the loaded recording. Both keep the severity filter. */
async function exportEvents(format: 'csv' | 'json'): Promise<void> {
  const owner = captureExportOwnership();
  if (!owner) return;
  const { events: onScreen, severities } = owner.hud.shown();
  const ws = await loadRoomWorkspace();
  if (!ownsExport(owner)) return;
  let events: readonly SecurityEvent[] = owner.replayEvents ?? [];
  let note = '';
  if (owner.live) {
    try {
      const stored = await collectOwnedPages(
        (cursor) => fetchEvents({ limit: 500, cursor }),
        EXPORT_LIMIT,
        () => ownsExport(owner),
      );
      if (!stored || !ownsExport(owner)) return;
      events = stored.events;
      if (stored.truncated) note = t('room.exportTruncated', { count: events.length });
    } catch {
      if (!ownsExport(owner)) return;
      events = onScreen;
      note = t('room.exportOfflineNote');
    }
  }
  if (!ownsExport(owner)) return;
  const chosen = events.filter((event) => severities.has(severityBucket(event.severity)));
  if (chosen.length === 0) {
    if (!ownsExport(owner)) return;
    const empty = t('room.exportEmpty');
    showNotice(note ? `${empty} ${note}` : empty);
    return;
  }
  const body = format === 'csv'
    ? ws.eventsToCsv(chosen, indexAssets(inventory.assets), exposure)
    : `${JSON.stringify(chosen, null, 2)}\n`;
  const fileName = ws.figureFileName(owner.spaceId, 'events', format);
  if (!ownsExport(owner)) return;
  ws.downloadBlob(new Blob([body], { type: format === 'csv' ? 'text/csv' : 'application/json' }), fileName);
  if (!ownsExport(owner)) return;
  const saved = t('room.exportSaved', { count: chosen.length, filename: fileName });
  showNotice(note ? `${saved} ${note}` : saved);
}

let activeReplay: ReplayUi | null = null;
let activeTimeline: TimelineApi | null = null;
let stopConnectionView: (() => void) | null = null;

// Thesis figure export. Figure mode belongs to the room view; tools load with the room UI cluster.
let figures: FigureTools | null = null;

function settingsOptions(): { bloom: boolean; labels: boolean } {
  const bloom = readSetting('bloom', true) && !/[?&]nobloom/.test(window.location.search);
  return { bloom, labels: readSetting('labels', true) };
}

/** True when this browser can create any WebGL context; used only to label a startup failure. */
function browserCanCreateWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
  } catch {
    return false;
  }
}

let stopDockSync: (() => void) | null = null;
let hudEvents: AbortController | null = null;
let stopGraphicsWatch: (() => void) | null = null;
/** How long a lost room context may stay down before the recovery view becomes terminal. */
const GRAPHICS_RESTORE_TIMEOUT_MS = 8_000;

function disposeActive(): void {
  closeRoomDirectory();
  header.roomDirBtn.hidden = true;
  stopGraphicsWatch?.();
  stopGraphicsWatch = null;
  hudEvents?.abort();
  hudEvents = null;
  stopDockSync?.();
  stopDockSync = null;
  if (active && (active as any).__hudTimer) window.clearInterval((active as any).__hudTimer);
  if (active && (active as any).__stopFeed) (active as any).__stopFeed();
  stopConnectionView?.();
  stopConnectionView = null;
  activeReplay?.dispose();
  activeReplay = null;
  activeTimeline?.dispose();
  activeTimeline = null;
  if (active) {
    const previous = active;
    active = null;
    try {
      previous.stop();
      previous.dispose();
    } catch {
      /* a partially built scene must not block leaving the room */
    }
  }
  delete (window as Window & { __threatscope?: CityScene }).__threatscope;
  activeHud?.dispose();
  activeHud = null;
  roomGestures.reset();
  // The HUD host survives space rebuilds; clear any leftover controls so nothing sits behind Home.
  document.querySelector('#hud')?.replaceChildren();
  replayEvents = null;
  activeSpaceId = null;
  activeSpace = null;
  activeRoomComponents = [];
  activeRisk = new Map();
}

/** Shell page lifecycle (building, logs, AI, not found). */
let stopPage: Cleanup = () => {};
let currentRoute: ShellRoute | null = null;
let routeSeq = 0;
let openSpaceSeq = 0;
let spacesSettled = false;
/** Route seq whose settled space list is waiting for the open guide/dialog to close. */
let pendingWorkspaceRefreshSeq: number | null = null;

function disposePage(): void {
  pendingWorkspaceRefreshSeq = null;
  disposeMenuGuide();
  try {
    stopPage();
  } catch {
    /* a failing worker cleanup must not block navigation */
  }
  stopPage = () => {};
  pageRoot.replaceChildren();
  pageRoot.className = '';
  pageRoot.hidden = true;
}

/** Localized room device count for the header meta; the room title itself stays raw. */
function headerMetaFor(space: SpaceDef): string | undefined {
  const count = previewDeviceCount(space.components, space.meta);
  return count === null ? undefined : deviceCountLabel(count);
}

/** Keep the workspace scroll positions when the menu is re-rendered or the hidden menu returns. */
let savedMenuScroll = { main: 0, side: 0, menu: 0 };

function rememberMenuScroll(): void {
  if (menuRoot.hidden) return;
  savedMenuScroll = {
    main: menuRoot.querySelector<HTMLElement>('.wk-main')?.scrollTop ?? 0,
    side: menuRoot.querySelector<HTMLElement>('.wk-side')?.scrollTop ?? 0,
    menu: menuRoot.scrollTop,
  };
}

function restoreMenuScroll(): void {
  const main = menuRoot.querySelector<HTMLElement>('.wk-main');
  const side = menuRoot.querySelector<HTMLElement>('.wk-side');
  menuRoot.scrollTop = savedMenuScroll.menu;
  if (main) main.scrollTop = savedMenuScroll.main;
  if (side) side.scrollTop = savedMenuScroll.side;
}

/** True while a full Workspace replacement would drop an open guide, editor or dialog. */
function workspaceRefreshBlocked(): boolean {
  return Boolean(
    document.querySelector('dialog[open], .modal-backdrop') ||
    menuRoot.querySelector('.pg-trigger[aria-expanded="true"]'),
  );
}

/** Replace the pending Workspace once the settled list arrives unless something owns the DOM. */
function settleWorkspaceSpaces(seq: number): void {
  if (seq !== routeSeq || currentRoute?.name !== 'workspace') return;
  if (workspaceRefreshBlocked()) {
    pendingWorkspaceRefreshSeq = seq;
    return;
  }
  pendingWorkspaceRefreshSeq = null;
  showMenu();
}

/** Refresh once the guide/dialog that deferred the settled list has closed. */
function refreshDeferredWorkspace(): void {
  const seq = pendingWorkspaceRefreshSeq;
  if (seq === null) return;
  if (seq !== routeSeq || currentRoute?.name !== 'workspace') {
    pendingWorkspaceRefreshSeq = null;
    return;
  }
  if (workspaceRefreshBlocked()) return;
  pendingWorkspaceRefreshSeq = null;
  showMenu();
}

function showMenu(options: { pending?: boolean } = {}): void {
  rememberMenuScroll();
  const focusKey = document.activeElement instanceof HTMLElement && menuRoot.contains(document.activeElement)
    ? document.activeElement.dataset.focusKey ?? null
    : null;
  disposeActive();
  disposePage();
  figures?.setFigureMode(false);
  document.body.dataset.route = 'workspace';
  menuRoot.hidden = false;
  topbar.hidden = true;
  pageRoot.hidden = true;
  document.title = routeTitle({ name: 'workspace' });
  const callbacks = {
    onOpen(spaceId: string): void {
      window.location.hash = `#/space/${spaceId}`;
    },
    onNewSpace(): void {
      openSpaceEditor(modalRoot, {
        onClose(): void {
          refreshDeferredWorkspace();
        },
        onSaved(spaceId: string): void {
          if (currentRoute?.name !== 'workspace') return;
          window.location.hash = `#/space/${spaceId}`;
        },
      });
    },
    onEditSpace(spaceId: string): void {
      const space = findSpace(spaceId);
      if (!space) return;
      openSpaceEditor(modalRoot, {
        space,
        onClose(): void {
          refreshDeferredWorkspace();
        },
        onSaved(): void {
          if (currentRoute?.name !== 'workspace') return;
          // stay on the landing; re-render so the new name and device count show
          showMenu();
        },
      });
    },
    onSettings(): void {
      openSettingsModal();
    },
    onGuideClose(): void {
      refreshDeferredWorkspace();
    },
  };
  renderMenu(menuRoot, callbacks, { ...options, focusKey });
  restoreMenuScroll();
}

async function openSpace(spaceId: string): Promise<void> {
  const space = findSpace(spaceId);
  if (!space || !space.available || space.template !== 'room') {
    showNotice(t('workspace.spaceUnavailable'));
    if (window.location.hash !== '#/') window.location.hash = '#/';
    else showMenu();
    return;
  }
  const seq = routeSeq;
  const token = ++openSpaceSeq;
  disposeActive();
  disposePage();
  rememberMenuScroll();
  document.body.dataset.route = 'room-loading';
  menuRoot.hidden = true;
  topbar.hidden = false;
  header.setRoute({ name: 'space', id: spaceId }, headerContextFor({ name: 'space', id: spaceId }));
  document.title = routeTitle({ name: 'space', id: spaceId }, space.title);
  pageRoot.hidden = false;
  pageRoot.scrollTop = 0;
  stopPage = mountRoomLoading(pageRoot, space.title);

  let room: RoomSceneModule;
  let ws: RoomWorkspaceModule;
  try {
    [room, ws] = await Promise.all([import('./scene/room'), loadRoomWorkspace()]);
  } catch {
    if (token !== openSpaceSeq || seq !== routeSeq || currentRoute?.name !== 'space' || currentRoute.id !== spaceId) return;
    showRoomFailure(spaceId, space, 'load-error');
    return;
  }
  if (token !== openSpaceSeq || seq !== routeSeq || currentRoute?.name !== 'space' || currentRoute.id !== spaceId) return;

  // The canvas can only be measured once the room layout is active; the loading page still covers it.
  document.body.dataset.route = 'room';
  activeSpace = space;
  activeSpaceId = spaceId;
  // Bindings drive both the arcs and the HUD focus; set them before the scene is built.
  setRoomSpace(space);
  const roomLayout = space.components ?? room.DEFAULT_ROOM_COMPONENTS;
  let scene: CityScene | null = null;
  let sceneError: unknown = null;
  try {
    // Preserve the scene's existing undefined-layout fallback; the directory uses roomLayout.
    scene = room.createRoomScene(canvas, { ...settingsOptions(), layout: space.components });
    scene.start();
  } catch (error) {
    sceneError = error;
    // Clean up a partially created scene/renderer before showing the recovery view.
    try {
      scene?.stop?.();
      scene?.dispose?.();
    } catch {
      /* ignore partial cleanup failure */
    }
    scene = null;
  }
  if (!scene) {
    showRoomFailure(spaceId, space, classifySceneFailure(sceneError, browserCanCreateWebGL()));
    return;
  }
  disposePage();
  active = scene;
  activeRoomComponents = roomLayout;
  const figureTools = figures ?? (figures = ws.createFigureTools({
    getScene: () => document.body.dataset.route === 'room' ? active : null,
    getSpaceId: () => activeSpaceId,
    getHudHost: () => document.querySelector<HTMLElement>('#hud'),
    getSelectedAssetId: () => activeHud?.selectedId() ?? null,
    getSyntheticTimelineFigure: () => document.body.dataset.route === 'room' ? activeTimeline?.getSyntheticTimelineFigure() ?? null : null,
  }));
  figureTools.setFigureMode(figureTools.isFigureMode());
  (window as Window & { __threatscope?: CityScene }).__threatscope = scene;

  if (space.template === 'room') {
    const hudHost = document.querySelector<HTMLElement>('#hud');
    if (hudHost) {
      const hud = ws.createHud(hudHost, {
        investigate: (event) => openMap({ event }, ws),
        openDevice: (assetId) => openDevice(assetId, undefined, ws),
        showOnMap: (assetId) => openMap({ assetId }, ws),
        exportEvents,
      });
      activeHud = hud;
      stopDockSync = ws.mountDockSync(hudHost);
      ws.mountFeedControl(hudHost);
      const deviceCounts = new Map<string, number>();
      // The replay is created below; the timeline's callbacks reach it through this holder.
      const replayRef: { current: ReplayUi | null } = { current: null };
      const timeline = ws.mountTimeline(hudHost, {
        seek: (positionMs) => replayRef.current?.seek(positionMs),
        hold: (on) => replayRef.current?.hold(on),
        toggle: () => replayRef.current?.toggle(),
        pause: () => replayRef.current?.pause(),
        select(event): void {
          // Highlight the device the event hit and draw its arc again; null clears.
          scene.highlight?.(event ? deviceForAsset(event.dst.asset_id) : null);
          if (event) scene.spawnArc?.(event);
        },
      });
      activeTimeline = timeline;

      // Initial state from the backend.
      // A replay opened from the URL can win the race; its own counters must not be overwritten.
      refreshRoomState(hud);
      void refreshActiveRisk();
      // Names for the detail card and event rows; the HUD works without it (offline / mock).
      void refreshInventory();

      // One render path for every event, live or replayed. `animate` is false only for the HUD
      // rows rebuilt after a scrub, which must not draw arcs.
      const showEvent = (ev: SecurityEvent, animate: boolean): void => {
        const target = ev.dst.asset_id;
        if (target) {
          deviceCounts.set(target, (deviceCounts.get(target) ?? 0) + 1);
          if (animate) scene.spawnArc?.(ev);
        }
        hud.addEvent(ev);
      };

      // Replay / time controls. While a replay is on, the live feed is ignored.
      const replayUi = ws.mountReplay(hudHost, {
        applyEvent: showEvent,
        applyState: (state) => hud.setState(state),
        clear(): void {
          room.clearRoomArcs();
          hud.reset();
        },
        setClock: (clock) => hud.setClock(clock),
        restoreLive(): void {
          refreshRoomState(hud);
        },
        onMode(): void {
          replayGeneration += 1;
        },
        onLoad(loaded): void {
          replayEvents = loaded?.events ?? null;
          replayGeneration += 1;
          timeline.setEvents(loaded);
        },
        onProgress: (progress) => timeline.setProgress(progress),
        onHint: (hint) => hud.setEmptyHint(hint),
      });
      activeReplay = replayUi;
      replayRef.current = replayUi;

      // Status chip, empty-list text and the replay's Live badge follow the connection.
      stopConnectionView = connection.subscribe(({ link, connectedBefore }) => {
        hud.setConnection(link, connectedBefore);
        replayUi.setLink(link);
      });

      // Live feed via the real WebSocket client. It is stopped while the graphics context is
      // interrupted and reopened on recovery; never leave a second socket behind.
      let stopFeed: (() => void) | null = null;
      const startRoomFeed = (): void => {
        stopFeed?.();
        stopFeed = connectFeed({
          onFrame(frame) {
            if (!replayUi.isLive()) return;
            if (frame.kind === 'event') {
              showEvent(frame.data, true);
            } else if (frame.kind === 'state') {
              hud.setState(frame.data);
            } else if (frame.kind === 'risk') {
              hud.updateRisk(frame.data.asset_id, frame.data);
            }
          },
        });
        (scene as any).__stopFeed = stopFeed;
      };
      startRoomFeed();

      // The #hud host survives space rebuilds, so its listeners are aborted in disposeActive().
      hudEvents = new AbortController();
      const signal = hudEvents.signal;
      // Bound devices read risk from `/api/spaces/{id}/risk`; unbound ones say so.
      hudHost.addEventListener('hud:select', (e: any) => {
        const assetId = e.detail as string;
        const owner = currentRoomOwnership();
        if (!owner) return;
        const component = activeSpace?.components?.find((candidate) => candidate.asset_id === assetId);
        timeline.setAssetFilter(assetId);
        scene.focusAsset(deviceForAsset(assetId) ?? assetId);
        if (component) {
          hud.selectAsset(assetId, riskStateFor(activeRisk.get(component.id)), true);
          void refreshActiveRisk().then((applied) => {
            if (applied && ownsRoom(owner)) {
              hud.selectAsset(assetId, riskStateFor(activeRisk.get(component.id)), true);
            }
          });
          return;
        }
        fetchAssetRisk(assetId)
          .then((risk) => {
            if (ownsRoom(owner)) hud.selectAsset(assetId, risk, true);
          })
          .catch((error) => {
            if (!ownsRoom(owner)) return;
            if (error instanceof ApiError) {
              showNoticeOnce('asset-risk', describeStatus(error.status, error.message, 'load this asset’s risk'), 10_000);
            }
            hud.selectAsset(assetId, null, true);
          });
      }, { signal });
      hudHost.addEventListener('hud:hover', (e: any) => {
        scene.highlight?.(deviceForAsset(e.detail) ?? e.detail);
      }, { signal });

      // A context lost after startup pauses room work and shows an honest recovery state. Three
      // keeps this renderer and restores it without a duplicate context, so we resume the same
      // scene on webglcontextrestored. If it never returns, dispose and show Reload/Back.
      let graphicsInterrupted = false;
      let restoreTimer = 0;
      const clearRestoreTimer = (): void => {
        if (!restoreTimer) return;
        window.clearTimeout(restoreTimer);
        restoreTimer = 0;
      };
      const onContextLost = (event: Event): void => {
        event.preventDefault();
        if (graphicsInterrupted || active !== scene || currentRoute?.name !== 'space' || currentRoute.id !== spaceId) return;
        graphicsInterrupted = true;
        // A replay playing behind the interruption would keep advancing invisibly; pause it
        // before stopping the renderer and let the user resume explicitly after restore.
        if (activeReplay && !activeReplay.isLive()) activeReplay.pause();
        closeRoomDirectory();
        header.roomDirBtn.hidden = true;
        scene.stop();
        stopFeed?.();
        stopFeed = null;
        (scene as any).__stopFeed = null;
        suspendGlobalFeed();
        disposePage();
        document.body.dataset.route = 'room-interrupted';
        menuRoot.hidden = true;
        topbar.hidden = false;
        pageRoot.hidden = false;
        pageRoot.scrollTop = 0;
        stopPage = mountRoomGraphicsInterrupted(pageRoot);
        clearRestoreTimer();
        restoreTimer = window.setTimeout(() => {
          if (!graphicsInterrupted || active !== scene || currentRoute?.name !== 'space' || currentRoute.id !== spaceId) return;
          graphicsInterrupted = false;
          showRoomFailure(spaceId, space, 'graphics-lost');
        }, GRAPHICS_RESTORE_TIMEOUT_MS);
      };
      const onContextRestored = (): void => {
        if (!graphicsInterrupted || active !== scene || currentRoute?.name !== 'space' || currentRoute.id !== spaceId) return;
        clearRestoreTimer();
        graphicsInterrupted = false;
        disposePage();
        document.body.dataset.route = 'room';
        pageRoot.hidden = true;
        pageRoot.className = '';
        scene.start();
        if (currentRoute) syncConnectionScope(currentRoute);
        startRoomFeed();
        header.roomDirBtn.hidden = document.body.classList.contains('figure-mode');
        showNotice(t('room.viewRestored'));
      };
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);
      stopGraphicsWatch = () => {
        clearRestoreTimer();
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);
      };
      header.roomDirBtn.hidden = document.body.classList.contains('figure-mode');
    }
  }
}

/**
 * A room whose page could not download or whose 3D scene could not start gets an honest recovery
 * view instead of a blank page. The room route and header stay real; no raw error details leak.
 */
function showRoomFailure(spaceId: string, space: SpaceDef, kind: 'load-error' | SceneFailure | 'graphics-lost'): void {
  disposeActive();
  disposePage();
  figures?.setFigureMode(false);
  document.body.dataset.route = 'room-unavailable';
  menuRoot.hidden = true;
  topbar.hidden = false;
  pageRoot.hidden = false;
  pageRoot.scrollTop = 0;
  header.setRoute({ name: 'space', id: spaceId }, headerContextFor({ name: 'space', id: spaceId }));
  document.title = routeTitle({ name: 'space', id: spaceId }, space.title);
  stopPage = kind === 'load-error'
    ? mountRoomLoadError(pageRoot)
    : kind === 'graphics-lost'
      ? mountRoomGraphicsLost(pageRoot)
      : mountRenderUnavailable(pageRoot, kind);
}

function showPage(route: ShellRoute): void {
  disposeActive();
  disposePage();
  rememberMenuScroll();
  figures?.setFigureMode(false);
  document.body.dataset.route = route.name;
  menuRoot.hidden = true;
  topbar.hidden = false;
  pageRoot.hidden = false;
  header.setRoute(route, headerContextFor(route));
  document.title = routeTitle(route);
  pageRoot.scrollTop = 0;
  pageRoot.className = '';
  pageRoot.replaceChildren();
  if (route.name === 'city') {
    stopPage = mountCityPage(pageRoot);
  } else if (route.name === 'building') {
    stopPage = mountBuildingPage(pageRoot, {
      getSettings: settingsOptions,
      initialFloor: route.initialFloor,
    });
  } else if (route.name === 'logs') {
    // Privacy gate: no backend request here. Asset matching reads only the inventory already
    // cached by an opened Room (possibly empty until then); nothing is uploaded by the shell.
    stopPage = mountLogsPage(pageRoot, () => inventory.assets);
  } else if (route.name === 'ai') {
    stopPage = mountAiPage(pageRoot);
  } else {
    stopPage = mountNotFoundPage(pageRoot, route.name === 'unknown' ? route.path : '');
  }
}

function openSettingsModal(): void {
  openSettings(
    modalRoot,
    {
      onChange(): void {
        applyUiMode();
        // Rebuild the live space so the new look applies immediately.
        if (activeSpaceId) {
          void openSpace(activeSpaceId);
        } else if (currentRoute?.name === 'building') {
          showPage(currentRoute);
        }
      },
      onClose(): void {
        // A locale switch on the workspace re-renders the menu behind the modal; the old
        // settings opener is gone, so hand focus to the rebuilt settings control.
        if (currentRoute?.name === 'workspace') {
          const activeElement = document.activeElement;
          const connected = activeElement instanceof HTMLElement && activeElement !== document.body && activeElement.isConnected;
          if (!connected) menuRoot.querySelector<HTMLElement>('[data-focus-key="settings"]')?.focus({ preventScroll: true });
        }
        refreshDeferredWorkspace();
      },
    },
    // Figures only make sense with a room on screen, not from the landing page.
    active && document.body.dataset.route === 'room' ? figures ?? undefined : undefined,
  );
}

/** Fresh localized header context; room titles/badges come from spaces data unchanged. */
function headerContextFor(route: ShellRoute): RouteContext {
  if (route.name === 'space') {
    const space = activeSpace?.id === route.id ? activeSpace : findSpace(route.id);
    return {
      kind: space?.badge ? spaceStateLabel(space) : t('status.roomKind'),
      title: space?.title || route.id,
      meta: space ? headerMetaFor(space) : undefined,
      provenance: 'connection',
    };
  }
  return pageContext(route);
}

function currentRouteTitle(): string {
  if (currentRoute?.name === 'space') {
    const space = activeSpace?.id === currentRoute.id ? activeSpace : findSpace(currentRoute.id);
    return routeTitle(currentRoute, space?.title ?? activeSpace?.title);
  }
  return routeTitle(currentRoute ?? { name: 'workspace' });
}

/**
 * Workspace can re-render immediately without network or state loss, except while an unsaved
 * editor/dialog or the open investigation guide is on screen (leave those untouched).
 */
function canRerenderWorkspaceForLocale(): boolean {
  if (currentRoute?.name !== 'workspace') return false;
  if (document.querySelector('dialog[open]')) return false;
  if (document.querySelector('.modal-backdrop:not([data-settings-modal])')) return false;
  if (menuRoot.querySelector('.pg-panel:not([hidden])')) return false;
  return true;
}

subscribeLocale(() => {
  if (currentRoute) {
    document.title = currentRouteTitle();
    header.setRoute(currentRoute, headerContextFor(currentRoute));
  } else {
    document.title = routeTitle({ name: 'workspace' });
  }
  // Active Room/log import/Building/AI state is never reset or remounted here.
  if (currentRoute?.name === 'workspace') {
    if (canRerenderWorkspaceForLocale()) showMenu(spacesSettled ? {} : { pending: true });
    else repaintMenuLocale();
  }
});

function removeBoot(): void {
  document.getElementById('boot')?.remove();
}

function routeKey(route: ShellRoute | null): string {
  if (!route) return '';
  if (route.name === 'space') return `space:${route.id}`;
  if (route.name === 'building' && route.initialFloor) {
    return `building:${route.initialFloor.variant}:${route.initialFloor.level}`;
  }
  if (route.name === 'unknown') return `unknown:${route.path}`;
  return route.name;
}

async function route(): Promise<void> {
  const seq = ++routeSeq;
  const next = parseRoute(window.location.hash);
  const previous = currentRoute;
  if (routeKey(previous) !== routeKey(next)) disposeRouteDialogs();
  const cameFrom = previous?.name ?? null;
  currentRoute = next;
  // Every route starts at the top of its page scroll container (Logs -> AI after deep scrolling).
  pageRoot.scrollTop = 0;
  syncConnectionScope(next);

  if (next.name === 'workspace') {
    // Home is not a replay page: keep the address bar clean after a defence deep link.
    clearReplayQuery();
    removeBoot();
    showMenu(spacesSettled ? {} : { pending: true });
    if (cameFrom && cameFrom !== 'workspace') {
      (menuRoot.querySelector<HTMLElement>('.menu-row') ?? menuRoot.querySelector<HTMLElement>('.wk-nav-item'))?.focus({ preventScroll: true });
    }
    if (!spacesSettled) {
      void loadSpaces().then(() => {
        spacesSettled = true;
        // Replace the pending view once the backend (or offline cache) has answered.
        settleWorkspaceSpaces(seq);
      });
    }
    return;
  }

  if (next.name === 'space') {
    await loadSpaces();
    spacesSettled = true;
    if (seq !== routeSeq) return;
    removeBoot();
    await openSpace(next.id);
    return;
  }

  // city / building / logs / ai / unknown render immediately; they never wait for the backend list.
  clearReplayQuery();
  removeBoot();
  showPage(next);
  // Moving from the home screen (or a first load) into a page: put focus on its heading.
  if (cameFrom === 'workspace' || cameFrom === null) header.spaceTitle.focus({ preventScroll: true });
}

// Keep the workspace link/keyboard shortcut state honest on every hash change.
backBtn.addEventListener('click', () => {
  window.location.hash = '#/';
});
canvas.addEventListener('pointerdown', (event) => roomGestures.pointerDown(event));
canvas.addEventListener('pointerup', (event) => roomGestures.pointerUp(event));
canvas.addEventListener('pointercancel', () => roomGestures.pointerCancel());
canvas.addEventListener('click', (event: MouseEvent) => {
  if (!active) return;
  if (!roomGestures.shouldPick()) return;
  const id = active.pick(event.clientX, event.clientY);
  if (!id) return;
  const owner = currentRoomOwnership();
  if (!owner) return;
  // Keep the old fallback for a pick that somehow has no matching placed component.
  if (!selectPlacedComponent(id, true)) {
    active.focusAsset(id);
    owner.hud.selectAsset(id, null, null);
  }
});
mountUiMode();
mapBtn.addEventListener('click', () => openMap());

// Fragments fire hashchange; a history entry whose query and hash both changed (for example a
// ?replay=demo deep link back from Home) fires only popstate. Listen to both and route each URL once.
let routedHref: string | null = null;
function scheduleRoute(): void {
  const href = window.location.href;
  if (href === routedHref) return;
  routedHref = href;
  void route();
}
window.addEventListener('hashchange', scheduleRoute);
window.addEventListener('popstate', scheduleRoute);

/** Live snapshot exposed as `window.__threatscopeLive` for manual verification. */
const live = {
  feed: 'connecting' as FeedStatus,
  events: 0,
  state: null as AggregateState | null,
  lastEvent: null as SecurityEvent | null,
};

declare global {
  interface Window {
    __threatscopeLive?: typeof live;
  }
}

window.__threatscopeLive = live;

let stopGlobalFeed: (() => void) | null = null;
let stopGlobalBanner: (() => void) | null = null;

/**
 * The app-wide feed is only opened on the workspace and room routes. Local-only pages (building,
 * logs, AI, not-found) close it, pause connection probing and remove the offline banner.
 */
function openGlobalFeed(): void {
  if (stopGlobalFeed) return;
  stopGlobalFeed = connectFeed({
    onStatus(status: FeedStatus, detail?: string): void {
      live.feed = status;
      connection.reportFeed(status);
      console.info(`[threatscope] live feed ${status}${detail ? ` (${detail})` : ''}`);
    },
    onFrame(frame): void {
      if (activeReplay && !activeReplay.isLive()) return;
      if (frame.kind === 'event') {
        live.events += 1;
        live.lastEvent = frame.data;
        // A room draws its own arcs from the feed opened in openSpace(); spawning here too drew
        // every arc twice. Other templates have no feed of their own, so they still draw here.
        if (activeSpace?.template !== 'room') active?.spawnArc?.(frame.data);
      } else if (frame.kind === 'state') {
        live.state = frame.data;
      }
    },
  });
}

function suspendGlobalFeed(): void {
  if (stopGlobalFeed) {
    stopGlobalFeed();
    stopGlobalFeed = null;
  }
  live.feed = 'closed';
  if (stopGlobalBanner) {
    stopGlobalBanner();
    stopGlobalBanner = null;
  }
  connection.setSuspended(true);
}

function syncConnectionScope(next: ShellRoute): void {
  const wantsFeed = next.name === 'workspace' || next.name === 'space';
  if (wantsFeed) {
    connection.setSuspended(false);
    openGlobalFeed();
    if (!stopGlobalBanner) stopGlobalBanner = mountConnectionBanner();
    return;
  }
  suspendGlobalFeed();
}

window.addEventListener('beforeunload', () => {
  stopGlobalFeed?.();
  stopGlobalFeed = null;
}, { once: true });

// When the feed comes back after an outage, refetch what the frozen screen missed.
connection.onRecovered(() => {
  const hud = activeHud;
  if (!hud) return;
  if (activeReplay?.isLive() !== false) refreshRoomState(hud);
  void refreshActiveRisk();
  void refreshInventory();
});

scheduleRoute();
// Offer the one-time native chooser after initial routing so a direct link stays intact.
openDesignChoice(modalRoot);
