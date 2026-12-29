/**
 * Persistent workspace header for every non-home route (room, building, logs, AI, not found).
 * Owns the static topbar chrome, the active section link and the provenance/status chip:
 *   connection  backend feed state (Connected / Reconnecting / Offline · mock); subscribes only
 *               while a route that actually runs the live feed is on screen
 *   synthetic   fixed "Synthetic · not live telemetry" tag for the office demonstration
 *   local       local-only tool page (logs, AI); never shows feed status or reconnecting
 *   none        no status (not-found page)
 */
import { connection } from './connection';
import { chipFor, type Link } from './connectionState';
import { icon } from './icons';
import { activeNav, NAV_ITEMS, type RouteContext, type ShellRoute } from './shellRoutes';

export interface ShellHeaderCallbacks {
  onSettings(): void;
  onRoomDirectory(): void;
}

export interface ShellHeader {
  backBtn: HTMLAnchorElement;
  mapBtn: HTMLButtonElement;
  roomDirBtn: HTMLButtonElement;
  settingsBtn: HTMLButtonElement;
  spaceTitle: HTMLElement;
  setRoute(route: ShellRoute, context: RouteContext): void;
  dispose(): void;
}

export function mountShellHeader(topbar: HTMLElement, callbacks: ShellHeaderCallbacks): ShellHeader {
  topbar.innerHTML = `
    <a id="back-btn" class="topbar-back" href="#/" aria-label="Back to workspace">
      ${icon('arrowLeft', 18)}
      <span class="topbar-back-label">Workspace</span>
    </a>
    <div class="topbar-context">
      <span id="workspace-kind" class="topbar-kind"></span>
      <h1 id="space-title" class="topbar-title" tabindex="-1"></h1>
      <span id="workspace-meta" class="topbar-meta"></span>
    </div>
    <div class="topbar-right">
      <div id="workspace-status" class="topbar-status"></div>
      <nav class="topbar-nav" aria-label="Sections">
        ${NAV_ITEMS.filter((item) => item.key !== 'workspace')
          .map(
            (item) =>
              `<a class="topbar-navitem" data-nav="${item.key}" href="${item.href}" title="${item.description}">${icon(item.key, 15)}<span>${item.label}</span></a>`,
          )
          .join('')}
      </nav>
      <div class="topbar-actions">
        <button id="room-dir-btn" class="topbar-btn topbar-devices" type="button" aria-label="Browse devices placed in this room" title="Room devices" hidden>
          ${icon('devices', 16)}<span class="topbar-btn-label">Devices</span>
        </button>
        <button id="map-btn" class="topbar-btn topbar-map" type="button" aria-label="Open network map" title="Network map">
          ${icon('map', 16)}<span class="topbar-btn-label">Map</span>
        </button>
        <button id="settings-btn" class="topbar-btn topbar-settings" type="button" aria-label="Settings" title="Settings">
          ${icon('settings', 16)}<span class="topbar-btn-label">Settings</span>
        </button>
      </div>
    </div>
  `;

  const backBtn = topbar.querySelector<HTMLAnchorElement>('#back-btn')!;
  const mapBtn = topbar.querySelector<HTMLButtonElement>('#map-btn')!;
  const roomDirBtn = topbar.querySelector<HTMLButtonElement>('#room-dir-btn')!;
  const settingsBtn = topbar.querySelector<HTMLButtonElement>('#settings-btn')!;
  const spaceTitle = topbar.querySelector<HTMLElement>('#space-title')!;
  const kindEl = topbar.querySelector<HTMLElement>('#workspace-kind')!;
  const metaEl = topbar.querySelector<HTMLElement>('#workspace-meta')!;
  const statusEl = topbar.querySelector<HTMLElement>('#workspace-status')!;
  const navLinks = [...topbar.querySelectorAll<HTMLAnchorElement>('.topbar-navitem')];

  settingsBtn.addEventListener('click', callbacks.onSettings);
  roomDirBtn.addEventListener('click', callbacks.onRoomDirectory);

  let provenance: RouteContext['provenance'] = 'none';
  let currentLink: Link = connection.snapshot().link;
  let connectedBefore = connection.snapshot().connectedBefore;

  function paintConnection(): void {
    if (provenance !== 'connection') return;
    const view = chipFor(currentLink, connectedBefore);
    statusEl.replaceChildren();
    const chip = document.createElement('span');
    chip.className = `hud-conn hud-conn-${currentLink}`;
    chip.setAttribute('role', 'status');
    chip.setAttribute('aria-label', `${view.label}. ${view.hint}`);
    const glyph = document.createElement('span');
    glyph.className = 'hud-conn-glyph';
    glyph.setAttribute('aria-hidden', 'true');
    glyph.textContent = view.glyph;
    const label = document.createElement('span');
    label.className = 'hud-conn-label';
    label.textContent = view.label;
    chip.append(glyph, label);
    statusEl.append(chip);
  }

  function paintSynthetic(): void {
    statusEl.replaceChildren();
    const chip = document.createElement('span');
    chip.className = 'ws-prov is-synthetic';
    chip.setAttribute('role', 'note');
    chip.setAttribute('aria-label', 'Synthetic demonstration. Not live telemetry.');
    chip.innerHTML = `${icon('info', 14)}<span class="ws-prov-long">Synthetic · not live telemetry</span><span class="ws-prov-short" aria-hidden="true">Synthetic</span>`;
    statusEl.append(chip);
  }

  function paintLocal(): void {
    statusEl.replaceChildren();
    const chip = document.createElement('span');
    chip.className = 'ws-prov is-local';
    chip.setAttribute('role', 'note');
    chip.setAttribute('aria-label', 'Local tool page. No live feed connected.');
    chip.innerHTML = `${icon('info', 14)}<span class="ws-prov-long">Local tool · no live feed</span><span class="ws-prov-short" aria-hidden="true">Local</span>`;
    statusEl.append(chip);
  }

  let stopConnection: (() => void) | null = null;
  function watchConnection(): void {
    if (stopConnection) return;
    stopConnection = connection.subscribe(({ link, connectedBefore: before }) => {
      currentLink = link;
      connectedBefore = before;
      paintConnection();
    });
  }
  function unwatchConnection(): void {
    stopConnection?.();
    stopConnection = null;
  }

  return {
    backBtn,
    mapBtn,
    roomDirBtn,
    settingsBtn,
    spaceTitle,
    setRoute(route: ShellRoute, context: RouteContext): void {
      kindEl.textContent = context.kind;
      spaceTitle.textContent = context.title;
      spaceTitle.title = context.title;
      metaEl.textContent = context.meta ?? '';
      metaEl.hidden = !context.meta;
      mapBtn.hidden = route.name !== 'space';
      // Visible only after main confirms a working 3D room scene on this route.
      if (route.name !== 'space') roomDirBtn.hidden = true;
      const current = activeNav(route);
      for (const link of navLinks) {
        const active = link.dataset.nav === current;
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
      provenance = context.provenance;
      if (provenance === 'connection') {
        watchConnection();
        paintConnection();
      } else {
        unwatchConnection();
        if (provenance === 'synthetic') paintSynthetic();
        else if (provenance === 'local') paintLocal();
        else statusEl.replaceChildren();
      }
    },
    dispose(): void {
      unwatchConnection();
    },
  };
}
