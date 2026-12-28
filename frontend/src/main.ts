import './styles/scene.css';
import './styles/menu.css';
import { createRoomScene, type RoomComponent } from './scene/room';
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
import type { RiskState, SecurityEvent } from './types/contract';
import type { FeedStatus } from './data';
import { createHud, type HudApi } from './ui/hud';
import { mountFeedControl } from './ui/feedControl';
import { mountReplay, type ReplayUi } from './ui/replay';
import { mountTimeline, type TimelineApi } from './ui/timeline';
import { clearRoomArcs } from './viz/roomArcs';
import { renderMenu } from './ui/menu';
import { openSpaceEditor } from './ui/newSpace';
import { showNotice, showNoticeOnce } from './ui/notice';
import { connection, mountConnectionBanner } from './ui/connection';
import { describeStatus } from './ui/apiMessages';
import { findSpace, loadSpaces, type SpaceDef, type SpaceTemplate } from './ui/spaces';
import { openSettings, readSetting } from './ui/settings';
import { createFigureTools, downloadBlob, figureFileName } from './ui/figures';
import { indexAssets, severityBucket } from './ui/assetInfo';
import { openDeviceDetails } from './ui/deviceDetails';
import { eventsToCsv } from './ui/eventExport';
import type { ExposureIndex } from './ui/exposure';
import { openNetworkMap } from './ui/networkMap';
import { collectPages } from './ui/replayMath';
import { mountUiMode, applyUiMode } from './ui/uiMode';
import { mountDockSync } from './ui/dock';
import './styles/mobile.css'; // last on purpose: phone overrides must win over every other stylesheet

function requireElement<T extends HTMLElement>(selector: string, name: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`${name} missing`);
  }
  return element;
}

const canvas = requireElement<HTMLCanvasElement>('#scene', '#scene canvas');
const menuRoot = requireElement<HTMLElement>('#menu', '#menu');
const topbar = requireElement<HTMLElement>('#topbar', '#topbar');
const spaceTitle = requireElement<HTMLElement>('#space-title', '#space-title');
const backBtn = requireElement<HTMLButtonElement>('#back-btn', '#back-btn');
const mapBtn = requireElement<HTMLButtonElement>('#map-btn', '#map-btn');
const settingsBtn = requireElement<HTMLButtonElement>('#settings-btn', '#settings-btn');
const modalRoot = requireElement<HTMLElement>('#modal-root', '#modal-root');

type SceneFactory = (
  canvas: HTMLCanvasElement,
  options: { bloom: boolean; labels: boolean; layout?: RoomComponent[] },
) => CityScene;

const FACTORIES: Record<SpaceTemplate, SceneFactory> = {
  room: (target, options) => createRoomScene(target, options),
};

let active: CityScene | null = null;
let activeHud: HudApi | null = null;
let activeSpaceId: string | null = null;
let activeSpace: SpaceDef | null = null;
let activeRisk = new Map<string, SpaceRiskComponent>();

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
async function refreshActiveRisk(): Promise<void> {
  const spaceId = activeSpaceId;
  if (!spaceId) return;
  try {
    const response = await getSpaceRisk(spaceId);
    if (activeSpaceId !== spaceId) return;
    activeRisk = new Map(response.components.map((component) => [component.id, component]));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      showNotice('This space no longer exists on the server. It may have been deleted elsewhere.');
    } else if (error instanceof ApiError) {
      // The server answered with an error: the numbers on screen may be stale. No answer at all is the banner's job.
      showNoticeOnce('risk', `${describeStatus(error.status, error.message, 'load risk scores')} Risk numbers may be out of date.`);
    }
  }
}

// Inventory and CVE status, shared by the HUD, the network map and the device form.
let inventory: Inventory = { assets: [], links: [] };
let exposure: ExposureIndex = new Map();
/** Events of the replay on screen, or null while live. */
let replayEvents: readonly SecurityEvent[] | null = null;

/** Works offline too: the mock inventory names a few devices, and events simply get no CVE label. */
async function refreshInventory(): Promise<void> {
  const [assets, vulnerabilities] = await Promise.allSettled([fetchInventory(), fetchVulnerabilities()]);
  if (assets.status === 'fulfilled') {
    inventory = assets.value;
    activeHud?.setInventory(inventory.assets);
    activeTimeline?.setInventory(inventory.assets);
  }
  if (vulnerabilities.status === 'fulfilled') {
    exposure = new Map(vulnerabilities.value.map((device) => [device.asset_id, device]));
    activeHud?.setExposure(exposure);
  }
}

function openDevice(assetId: string, onChanged?: () => void): void {
  const asset = inventory.assets.find((candidate) => candidate.id === assetId);
  if (!asset) return;
  openDeviceDetails(modalRoot, asset, async () => {
    await refreshInventory();
    onChanged?.();
  });
}

function openMap(options: { event?: SecurityEvent; assetId?: string } = {}): void {
  if (options.event) activeReplay?.pause(); // hold the replay where the question came up
  openNetworkMap(modalRoot, {
    ...options, inventory: () => inventory, exposure: () => exposure, openDevice, refresh: refreshInventory,
  });
}

const EXPORT_LIMIT = 10_000;

/** Live: every stored event. Replay: the loaded recording. Both keep the severity filter. */
async function exportEvents(format: 'csv' | 'json'): Promise<void> {
  if (!activeHud) return;
  const { events: onScreen, severities } = activeHud.shown();
  let events: readonly SecurityEvent[] = replayEvents ?? [];
  let note = '';
  if (!replayEvents) {
    try {
      const stored = await collectPages((cursor) => fetchEvents({ limit: 500, cursor }), EXPORT_LIMIT);
      events = stored.events;
      if (stored.truncated) note = ` Only the newest ${events.length} events were read.`;
    } catch {
      events = onScreen;
      note = ' The server could not be reached, so these are only the events on screen.';
    }
  }
  const chosen = events.filter((event) => severities.has(severityBucket(event.severity)));
  if (chosen.length === 0) {
    showNotice(`No events to export.${note}`);
    return;
  }
  const body = format === 'csv'
    ? eventsToCsv(chosen, indexAssets(inventory.assets), exposure)
    : `${JSON.stringify(chosen, null, 2)}\n`;
  const fileName = figureFileName(activeSpaceId ?? 'space', 'events', format);
  downloadBlob(new Blob([body], { type: format === 'csv' ? 'text/csv' : 'application/json' }), fileName);
  showNotice(`Saved ${chosen.length} events to ${fileName}.${note}`);
}

let activeReplay: ReplayUi | null = null;
let activeTimeline: TimelineApi | null = null;
let stopConnectionView: (() => void) | null = null;

// Thesis figure export. Figure mode belongs to the room view and is re-applied whenever a scene is built.
const figures = createFigureTools({
  getScene: () => active,
  getSpaceId: () => activeSpaceId,
  getHudHost: () => document.querySelector<HTMLElement>('#hud'),
  getSelectedAssetId: () => activeHud?.selectedId() ?? null,
});

function settingsOptions(): { bloom: boolean; labels: boolean } {
  const bloom = readSetting('bloom', true) && !/[?&]nobloom/.test(window.location.search);
  return { bloom, labels: readSetting('labels', true) };
}

let stopDockSync: (() => void) | null = null;
let hudEvents: AbortController | null = null;

function disposeActive(): void {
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
  active?.dispose();
  active = null;
  activeHud?.dispose();
  activeHud = null;
  document.querySelector('#hud .dock-bar')?.remove();
  replayEvents = null;
  activeSpaceId = null;
  activeSpace = null;
  activeRisk = new Map();
}

function showMenu(): void {
  disposeActive();
  figures.setFigureMode(false);
  menuRoot.hidden = false;
  topbar.hidden = true;
  renderMenu(menuRoot, {
    onOpen(spaceId: string): void {
      window.location.hash = `#/space/${spaceId}`;
    },
    onNewSpace(): void {
      openSpaceEditor(modalRoot, {
        onSaved(spaceId: string): void {
          window.location.hash = `#/space/${spaceId}`;
        },
      });
    },
    onEditSpace(spaceId: string): void {
      const space = findSpace(spaceId);
      if (!space) return;
      openSpaceEditor(modalRoot, {
        space,
        onSaved(): void {
          // stay on the landing; re-render so the new name and device count show
          showMenu();
        },
      });
    },
    onSettings(): void {
      openSettingsModal();
    },
  });
}

function openSpace(spaceId: string): void {
  const space = findSpace(spaceId);
  const factory = space ? FACTORIES[space.template] : null;
  if (!factory || !space || !space.available) {
    showNotice('That space is not available. Back to the menu.');
    window.location.hash = '#/';
    return;
  }
  disposeActive();
  menuRoot.hidden = true;
  topbar.hidden = false;
  spaceTitle.textContent = space.title;
  spaceTitle.title = space.title;
  document.title = `${space.title} · ThreatScope 3D`;
  activeSpace = space;
  activeSpaceId = spaceId;
  // Bindings drive both the arcs and the HUD focus; set them before the scene is built.
  setRoomSpace(space);
  const scene = factory(canvas, { ...settingsOptions(), layout: space.components });
  scene.start();
  active = scene;
  figures.setFigureMode(figures.isFigureMode());
  (window as Window & { __threatscope?: CityScene }).__threatscope = scene;

  if (space.template === 'room') {
    const hudHost = document.querySelector<HTMLElement>('#hud');
    if (hudHost) {
      const hud = createHud(hudHost, {
        investigate: (event) => openMap({ event }),
        openDevice: (assetId) => openDevice(assetId),
        showOnMap: (assetId) => openMap({ assetId }),
        exportEvents,
      });
      activeHud = hud;
      stopDockSync = mountDockSync(hudHost);
      mountFeedControl(hudHost);
      const deviceCounts = new Map<string, number>();
      // The replay is created below; the timeline's callbacks reach it through this holder.
      const replayRef: { current: ReplayUi | null } = { current: null };
      const timeline = mountTimeline(hudHost, {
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
      fetchState()
        .then((st) => {
          if (activeReplay?.isLive() !== false) hud.setState(st);
        })
        .catch(() => {});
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
      const replayUi = mountReplay(hudHost, {
        applyEvent: showEvent,
        applyState: (state) => hud.setState(state),
        clear(): void {
          clearRoomArcs();
          hud.reset();
        },
        setClock: (clock) => hud.setClock(clock),
        restoreLive(): void {
          fetchState().then((st) => hud.setState(st)).catch(() => {});
        },
        onLoad(loaded): void {
          replayEvents = loaded?.events ?? null;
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

      // Live feed via the real WebSocket client.
      const stopFeed = connectFeed({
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
      (active as any).__stopFeed = stopFeed;

      // The #hud host survives space rebuilds, so its listeners are aborted in disposeActive().
      hudEvents = new AbortController();
      const signal = hudEvents.signal;
      // Bound devices read risk from `/api/spaces/{id}/risk`; unbound ones say so.
      hudHost.addEventListener('hud:select', (e: any) => {
        const assetId = e.detail as string;
        const component = activeSpace?.components?.find((candidate) => candidate.asset_id === assetId);
        timeline.setAssetFilter(assetId);
        scene.focusAsset(deviceForAsset(assetId) ?? assetId);
        if (component) {
          hud.selectAsset(assetId, riskStateFor(activeRisk.get(component.id)), true);
          void refreshActiveRisk().then(() =>
            hud.selectAsset(assetId, riskStateFor(activeRisk.get(component.id)), true),
          );
          return;
        }
        fetchAssetRisk(assetId)
          .then((risk) => hud.selectAsset(assetId, risk, true))
          .catch((error) => {
            if (error instanceof ApiError) {
              showNoticeOnce('asset-risk', describeStatus(error.status, error.message, 'load this asset’s risk'), 10_000);
            }
            hud.selectAsset(assetId, null, true);
          });
      }, { signal });
      hudHost.addEventListener('hud:hover', (e: any) => {
        scene.highlight?.(deviceForAsset(e.detail) ?? e.detail);
      }, { signal });
    }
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
          openSpace(activeSpaceId);
        }
      },
      onClose(): void {
        /* nothing — modal is removed by itself */
      },
    },
    // Figures only make sense with a room on screen, not from the landing page.
    active ? figures : undefined,
  );
}

async function route(): Promise<void> {
  const cameFromMenu = !menuRoot.hidden;
  const cameFromSpace = !topbar.hidden;
  // The backend list decides what exists; await it so a space from another browser opens.
  await loadSpaces();
  document.getElementById('boot')?.remove();
  const match = /^#\/space\/([\w-]+)$/.exec(window.location.hash);
  if (match) {
    openSpace(match[1]);
    if (cameFromMenu) backBtn.focus({ preventScroll: true });
  } else {
    showMenu();
    document.title = 'ThreatScope 3D';
    if (cameFromSpace) menuRoot.querySelector<HTMLElement>('.menu-row')?.focus({ preventScroll: true });
  }
}

backBtn.addEventListener('click', () => {
  window.location.hash = '#/';
});
canvas.addEventListener('click', (event: MouseEvent) => {
  if (!active) return;
  const id = active.pick(event.clientX, event.clientY);
  if (!id) return;
  const spaceId = activeSpaceId;
  const component = activeSpace?.components?.find((candidate) => candidate.id === id);
  active.focusAsset(id);
  if (!component) {
    activeHud?.selectAsset(id, null, null);
    return;
  }
  if (component.asset_id === null) {
    activeHud?.selectAsset(id, null, false);
    return;
  }
  const assetId = component.asset_id;
  activeTimeline?.setAssetFilter(assetId);
  const show = (): void => {
    if (activeSpaceId !== spaceId) return;
    activeHud?.selectAsset(assetId, riskStateFor(activeRisk.get(component.id)), true);
  };
  show();
  void refreshActiveRisk().then(show);
});
mountUiMode();
settingsBtn.addEventListener('click', openSettingsModal);
mapBtn.addEventListener('click', () => openMap());
window.addEventListener('hashchange', () => void route());
void route();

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

const stopFeed = connectFeed({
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
      // A room draws its own arcs from the feed opened in openSpace(); spawning here too drew every
      // arc twice. Other templates have no feed of their own, so they still draw from this one.
      if (activeSpace?.template !== 'room') active?.spawnArc?.(frame.data);
    } else if (frame.kind === 'state') {
      live.state = frame.data;
    }
  },
});

window.addEventListener('beforeunload', stopFeed, { once: true });

// Offline banner (API unreachable) lives for the whole session; the chip lives in each room's HUD.
mountConnectionBanner();

// When the feed comes back after an outage, refetch what the frozen screen missed.
connection.onRecovered(() => {
  if (!activeHud) return;
  if (activeReplay?.isLive() !== false) {
    fetchState()
      .then((state) => activeHud?.setState(state))
      .catch(() => {});
  }
  void refreshActiveRisk();
  void refreshInventory();
});
