/**
 * Persistent workspace header for every non-home route (room, building, logs, AI, not found).
 * Owns the static topbar chrome, the active section link and the provenance/status chip:
 *   connection  backend feed state (Connected / Reconnecting / Offline · mock); subscribes only
 *               while a route that actually runs the live feed is on screen
 *   synthetic   fixed "Synthetic · not live telemetry" tag for the office demonstration
 *   local       local-only tool page (logs, AI); never shows feed status or reconnecting
 *   none        no status (not-found page)
 *
 * Locale changes repaint the chrome, nav labels and provenance/status chip in place. Main.ts
 * refreshes the route context for shell pages through setRoute without re-mounting the page.
 */
import { t, subscribeLocale, type MessageKey } from '../i18n';
import { connection } from './connection';
import { chipFor, type Link } from './connectionState';
import { icon } from './icons';
import { activeNav, NAV_ITEMS, type NavKey, type RouteContext, type ShellRoute } from './shellRoutes';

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

interface NavLinkRef {
  key: NavKey;
  el: HTMLAnchorElement;
  label: HTMLElement;
}

function connectionCopy(link: Link, connectedBefore: boolean): { label: string; hint: string } {
  if (link === 'live') return { label: t('status.connected'), hint: t('status.connectedHint') };
  if (link === 'offline') return { label: t('status.offlineMock'), hint: t('status.offlineHint') };
  return connectedBefore
    ? { label: t('status.reconnecting'), hint: t('status.reconnectingHint') }
    : { label: t('status.connecting'), hint: t('status.reconnectingHint') };
}

export function mountShellHeader(topbar: HTMLElement, callbacks: ShellHeaderCallbacks): ShellHeader {
  topbar.innerHTML = `
    <a id="back-btn" class="topbar-back" href="#/">
      ${icon('arrowLeft', 18)}
      <span class="topbar-back-label"></span>
    </a>
    <div class="topbar-context">
      <span id="workspace-kind" class="topbar-kind"></span>
      <h1 id="space-title" class="topbar-title" tabindex="-1"></h1>
      <span id="workspace-meta" class="topbar-meta"></span>
    </div>
    <div class="topbar-right">
      <div id="workspace-status" class="topbar-status"></div>
      <nav class="topbar-nav">
        ${NAV_ITEMS.filter((item) => item.key !== 'workspace')
          .map(
            (item) =>
              `<a class="topbar-navitem" data-nav="${item.key}" href="${item.href}">${icon(item.key, 15)}<span></span></a>`,
          )
          .join('')}
      </nav>
      <div class="topbar-actions">
        <button id="room-dir-btn" class="topbar-btn topbar-devices" type="button" hidden>
          ${icon('devices', 16)}<span class="topbar-btn-label"></span>
        </button>
        <button id="map-btn" class="topbar-btn topbar-map" type="button">
          ${icon('map', 16)}<span class="topbar-btn-label"></span>
        </button>
        <button id="settings-btn" class="topbar-btn topbar-settings" type="button">
          ${icon('settings', 16)}<span class="topbar-btn-label"></span>
        </button>
      </div>
    </div>
  `;

  const backBtn = topbar.querySelector<HTMLAnchorElement>('#back-btn')!;
  const backLabel = topbar.querySelector<HTMLElement>('.topbar-back-label')!;
  const mapBtn = topbar.querySelector<HTMLButtonElement>('#map-btn')!;
  const mapLabel = mapBtn.querySelector<HTMLElement>('.topbar-btn-label')!;
  const roomDirBtn = topbar.querySelector<HTMLButtonElement>('#room-dir-btn')!;
  const roomDirLabel = roomDirBtn.querySelector<HTMLElement>('.topbar-btn-label')!;
  const settingsBtn = topbar.querySelector<HTMLButtonElement>('#settings-btn')!;
  const settingsLabel = settingsBtn.querySelector<HTMLElement>('.topbar-btn-label')!;
  const spaceTitle = topbar.querySelector<HTMLElement>('#space-title')!;
  const kindEl = topbar.querySelector<HTMLElement>('#workspace-kind')!;
  const metaEl = topbar.querySelector<HTMLElement>('#workspace-meta')!;
  const statusEl = topbar.querySelector<HTMLElement>('#workspace-status')!;
  const navEl = topbar.querySelector<HTMLElement>('.topbar-nav')!;
  const navLinks: NavLinkRef[] = [...topbar.querySelectorAll<HTMLAnchorElement>('.topbar-navitem')].flatMap(
    (el) => {
      const key = el.dataset.nav;
      const label = el.querySelector<HTMLElement>('span');
      if (!key || !label) return [];
      return [{ key: key as NavKey, el, label }];
    },
  );

  settingsBtn.addEventListener('click', callbacks.onSettings);
  roomDirBtn.addEventListener('click', callbacks.onRoomDirectory);

  let currentRoute: ShellRoute | null = null;
  let currentContext: RouteContext | null = null;
  let provenance: RouteContext['provenance'] = 'none';
  let currentLink: Link = connection.snapshot().link;
  let connectedBefore = connection.snapshot().connectedBefore;

  function paintStatic(): void {
    backBtn.setAttribute('aria-label', t('button.backToWorkspace'));
    backLabel.textContent = t('nav.workspace');
    navEl.setAttribute('aria-label', t('nav.sections'));
    for (const link of navLinks) {
      const item = NAV_ITEMS.find((candidate) => candidate.key === link.key);
      if (!item) continue;
      link.el.title = item.description;
      link.label.textContent = item.label;
    }
    roomDirBtn.setAttribute('aria-label', t('nav.devicesAria'));
    roomDirBtn.title = t('nav.devicesTitle');
    roomDirLabel.textContent = t('nav.devices');
    mapBtn.setAttribute('aria-label', t('nav.mapAria'));
    mapBtn.title = t('nav.mapTitle');
    mapLabel.textContent = t('nav.map');
    settingsBtn.setAttribute('aria-label', t('nav.settings'));
    settingsBtn.title = t('nav.settings');
    settingsLabel.textContent = t('nav.settings');
  }

  function paintConnection(): void {
    if (provenance !== 'connection') return;
    const view = chipFor(currentLink, connectedBefore);
    const copy = connectionCopy(currentLink, connectedBefore);
    statusEl.replaceChildren();
    const chip = document.createElement('span');
    chip.className = `hud-conn hud-conn-${currentLink}`;
    chip.setAttribute('role', 'status');
    chip.setAttribute('aria-label', `${copy.label}. ${copy.hint}`);
    const glyph = document.createElement('span');
    glyph.className = 'hud-conn-glyph';
    glyph.setAttribute('aria-hidden', 'true');
    glyph.textContent = view.glyph;
    const label = document.createElement('span');
    label.className = 'hud-conn-label';
    label.textContent = copy.label;
    chip.append(glyph, label);
    statusEl.append(chip);
  }

  function paintProvenanceChip(
    className: string,
    ariaKey: MessageKey,
    longKey: MessageKey,
    shortKey: MessageKey,
  ): void {
    statusEl.replaceChildren();
    const chip = document.createElement('span');
    chip.className = className;
    chip.setAttribute('role', 'note');
    chip.setAttribute('aria-label', t(ariaKey));
    chip.innerHTML = icon('info', 14);
    const long = document.createElement('span');
    long.className = 'ws-prov-long';
    long.textContent = t(longKey);
    const short = document.createElement('span');
    short.className = 'ws-prov-short';
    short.setAttribute('aria-hidden', 'true');
    short.textContent = t(shortKey);
    chip.append(long, short);
    statusEl.append(chip);
  }

  function paintSynthetic(): void {
    paintProvenanceChip(
      'ws-prov is-synthetic',
      'provenance.syntheticAria',
      'provenance.synthetic',
      'provenance.syntheticTag',
    );
  }

  function paintLocal(): void {
    paintProvenanceChip(
      'ws-prov is-local',
      'provenance.localAria',
      'provenance.local',
      'provenance.localTag',
    );
  }

  function paintStatus(): void {
    if (provenance === 'connection') {
      paintConnection();
    } else if (provenance === 'synthetic') {
      paintSynthetic();
    } else if (provenance === 'local') {
      paintLocal();
    } else {
      statusEl.replaceChildren();
    }
  }

  function paintRoute(): void {
    if (!currentRoute || !currentContext) return;
    kindEl.textContent = currentContext.kind;
    kindEl.hidden = !currentContext.kind;
    spaceTitle.textContent = currentContext.title;
    spaceTitle.title = currentContext.title;
    metaEl.textContent = currentContext.meta ?? '';
    metaEl.hidden = !currentContext.meta;
    mapBtn.hidden = currentRoute.name !== 'space';
    // Visible only after main confirms a working 3D room scene on this route.
    if (currentRoute.name !== 'space') roomDirBtn.hidden = true;
    const current = activeNav(currentRoute);
    for (const link of navLinks) {
      const active = link.key === current;
      link.el.classList.toggle('is-active', active);
      if (active) link.el.setAttribute('aria-current', 'page');
      else link.el.removeAttribute('aria-current');
    }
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

  paintStatic();
  const stopLocale = subscribeLocale(() => {
    paintStatic();
    paintRoute();
    paintStatus();
  });

  return {
    backBtn,
    mapBtn,
    roomDirBtn,
    settingsBtn,
    spaceTitle,
    setRoute(route: ShellRoute, context: RouteContext): void {
      currentRoute = route;
      currentContext = context;
      paintRoute();
      provenance = context.provenance;
      if (provenance === 'connection') {
        watchConnection();
        paintConnection();
      } else {
        unwatchConnection();
        paintStatus();
      }
    },
    dispose(): void {
      stopLocale();
      unwatchConnection();
    },
  };
}
