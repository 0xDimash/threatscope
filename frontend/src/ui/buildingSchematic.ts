/**
 * Accessible 2D schematic controller for the fictional Aster Tower / Meridian House demo.
 *
 * Pure DOM + SVG, no Three.js and no WebGL: the 2D floor plan is a static vector drawing backed
 * by native HTML buttons for floor, room and device selection. It exposes the same subset of the
 * building scene interface the shell already uses (`getModel`, `getView`, `setView`, `focusAsset`,
 * `getDemoEvents`, `showEvidence`, `start`, `stop`, `dispose`, `resize`) so discovery, the floor
 * picker, the evidence list and the selected-target readout stay in one shared page state.
 */
import './buildingSchematic.css';
import { subscribeLocale, t } from '../i18n';
import { viewKey, type BuildingPick, type BuildingView } from './buildingData';
import {
  continuationDescriptor,
  placeDeviceCallout,
  type ContinuationDescriptor,
  type DeviceLayout,
  type Point2,
} from './buildingSchematicLayout';
import {
  createSchematicSession,
  initialSchematicView,
  schematicProfile,
  type SchematicSnapshot,
  type SchematicVariant,
} from './buildingSchematicSession';
import type { BuildingEvidenceResult } from '../scene/buildingEvidence';
import { findFloor, type BuildingModel } from '../scene/buildingModel';
import { buildSyntheticFloorSvg, SYNTHETIC_FLOOR_FILE_NAME } from './syntheticFloorFigure';
import { buildingCount, buildingSeverityLabel, buildingT } from './buildingUiMessages';

export interface BuildingSchematicOptions {
  variant?: SchematicVariant;
  startFocusedFloor?: boolean;
  onViewChange?: (view: BuildingView) => void;
  onPick?: (pick: BuildingPick) => void;
}

export interface BuildingSchematicHandle {
  start(): void;
  stop(): void;
  dispose(): void;
  resize(): void;
  getModel(): unknown;
  getView(): BuildingView;
  setView(view: BuildingView): boolean;
  focusAsset(deviceId: string): boolean;
  getDemoEvents(): unknown;
  showEvidence(event: unknown): BuildingEvidenceResult;
  getSelected(): BuildingPick | null;
}

const SEVERITY_CLASSES = new Set(['critical', 'high', 'medium', 'low', 'info']);

let mountCounter = 0;

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function routePoint(points: readonly Point2[]): string {
  return points.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ');
}

function symbolMarkup(device: DeviceLayout): string {
  const r = device.markerRadius;
  switch (device.symbol) {
    case 'wireless':
      return `<circle class="bs-device-shape" r="${(r * 0.78).toFixed(2)}"/><circle class="bs-device-detail" r="${(r * 0.28).toFixed(2)}"/>`;
    case 'network':
      return `<path class="bs-device-shape" d="M0 ${(-r).toFixed(2)} L${r.toFixed(2)} 0 L0 ${r.toFixed(2)} L${(-r).toFixed(2)} 0 Z"/><path class="bs-device-detail" d="M${(-r * 0.42).toFixed(2)} 0 H${(r * 0.42).toFixed(2)}"/>`;
    case 'rack':
      return `<rect class="bs-device-shape" x="${(-r * 0.72).toFixed(2)}" y="${(-r * 0.86).toFixed(2)}" width="${(r * 1.44).toFixed(2)}" height="${(r * 1.72).toFixed(2)}" rx="1.6"/><path class="bs-device-detail" d="M${(-r * 0.36).toFixed(2)} ${(-r * 0.24).toFixed(2)} H${(r * 0.36).toFixed(2)} M${(-r * 0.36).toFixed(2)} ${(r * 0.2).toFixed(2)} H${(r * 0.36).toFixed(2)}"/>`;
    case 'printer':
      return `<rect class="bs-device-shape" x="${(-r * 0.86).toFixed(2)}" y="${(-r * 0.34).toFixed(2)}" width="${(r * 1.72).toFixed(2)}" height="${(r * 1.0).toFixed(2)}" rx="1.6"/><rect class="bs-device-detail" x="${(-r * 0.52).toFixed(2)}" y="${(-r * 0.8).toFixed(2)}" width="${(r * 1.04).toFixed(2)}" height="${(r * 0.46).toFixed(2)}"/>`;
    case 'controller':
      return `<rect class="bs-device-shape" x="${(-r * 0.66).toFixed(2)}" y="${(-r * 0.86).toFixed(2)}" width="${(r * 1.32).toFixed(2)}" height="${(r * 1.72).toFixed(2)}" rx="1.6"/><circle class="bs-device-detail" cy="${(-r * 0.22).toFixed(2)}" r="${(r * 0.22).toFixed(2)}"/>`;
    default:
      return `<rect class="bs-device-shape" x="${(-r * 0.9).toFixed(2)}" y="${(-r * 0.68).toFixed(2)}" width="${(r * 1.8).toFixed(2)}" height="${(r * 1.18).toFixed(2)}" rx="1.4"/><path class="bs-device-detail" d="M${(-r * 0.32).toFixed(2)} ${(r * 0.84).toFixed(2)} H${(r * 0.32).toFixed(2)}"/>`;
  }
}

function svgMarkup(snapshot: SchematicSnapshot): string {
  const layout = snapshot.floor;
  if (!layout) return '';
  const selected = snapshot.selected;
  const selectedDeviceId = selected?.kind === 'device' ? selected.deviceId : null;
  const highlightRoomId =
    snapshot.roomId ??
    (selected && selected.kind !== 'floor' && selected.floorId === layout.floorId ? selected.roomId : null);
  const hopIds = new Set(snapshot.evidence?.hopIds ?? []);
  const pieces = snapshot.evidence?.pieces ?? [];
  const severity = snapshot.evidence && SEVERITY_CLASSES.has(snapshot.evidence.severity) ? snapshot.evidence.severity : 'info';
  const transform = layout.transform;
  const planLabel = buildingT('schematics.planAria', {
    model: snapshot.modelName,
    floor: layout.name,
    rooms: buildingCount('room', layout.rooms.length),
    devices: buildingCount('device', layout.devices.length),
  });

  const parts: string[] = [];
  parts.push(
    `<svg class="bs-plan" viewBox="0 0 ${transform.width} ${transform.height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(planLabel)}" focusable="false">`,
  );
  parts.push(`<rect class="bs-floor" x="${layout.floorRect.x}" y="${layout.floorRect.y}" width="${layout.floorRect.width}" height="${layout.floorRect.height}"/>`);

  // Room fills (pointer-selectable; keyboard/AT equivalent lives in the HTML room buttons).
  for (const room of layout.rooms) {
    const selectedClass = room.roomId === highlightRoomId ? ' is-current' : '';
    parts.push(
      `<rect class="bs-room bs-room--${room.kind}${selectedClass}" data-bs-kind="svg-room" data-bs-key="svg-room:${esc(room.roomId)}" data-room-id="${esc(room.roomId)}" x="${room.rect.x}" y="${room.rect.y}" width="${room.rect.width}" height="${room.rect.height}"><title>${esc(room.name)}</title></rect>`,
    );
  }

  // Walls, with real gaps at each door opening (no invented door swings or extra walls).
  for (const room of layout.rooms) {
    if (!room.walls.length) continue;
    const d = room.walls
      .map((wall) => `M${wall.x1} ${wall.y1} L${wall.x2} ${wall.y2}`)
      .join(' ');
    parts.push(`<path class="bs-walls" d="${d}" pointer-events="none"/>`);
  }
  for (const room of layout.rooms) {
    if (room.roomId !== highlightRoomId) continue;
    parts.push(
      `<rect class="bs-room-outline" x="${room.rect.x}" y="${room.rect.y}" width="${room.rect.width}" height="${room.rect.height}" pointer-events="none"/>`,
    );
  }

  // Validated illustrative route projection for this floor only.
  if (pieces.length) {
    for (const piece of pieces) {
      parts.push(`<polyline class="bs-route-casing" points="${routePoint(piece)}" pointer-events="none"/>`);
      parts.push(
        `<polyline class="bs-route bs-route--${severity}" data-route-id="${esc(snapshot.evidence?.routeId ?? '')}" points="${routePoint(piece)}" pointer-events="none"/>`,
      );
    }
  }

  // Room labels (hidden on narrow phones in favour of the native HTML room list).
  for (const room of layout.rooms) {
    if (!room.label) continue;
    const spans = room.label.lines
      .map((line, index) => `<tspan x="${room.label!.x}" dy="${index === 0 ? 0 : room.label!.lineHeight}">${esc(line)}</tspan>`)
      .join('');
    parts.push(
      `<text class="bs-room-label" x="${room.label.x}" y="${room.label.firstBaseline}" font-size="${room.label.fontSize}" pointer-events="none">${spans}</text>`,
    );
  }

  // Device symbols, hop rings and selection rings.
  for (const device of layout.devices) {
    const classes = ['bs-device', `bs-device--${device.kind}`];
    if (hopIds.has(device.deviceId)) classes.push('is-hop');
    if (device.deviceId === selectedDeviceId) classes.push('is-selected');
    const rings: string[] = [];
    if (hopIds.has(device.deviceId)) rings.push(`<circle class="bs-hop-ring" r="${(device.markerRadius + 4).toFixed(2)}"/>`);
    if (device.deviceId === selectedDeviceId) rings.push(`<circle class="bs-select-ring" r="${(device.markerRadius + 5.5).toFixed(2)}"/>`);
    parts.push(
      `<g class="${classes.join(' ')}" data-bs-kind="svg-device" data-bs-key="svg-device:${esc(device.deviceId)}" data-device-id="${esc(device.deviceId)}" transform="translate(${device.center.x} ${device.center.y})"><title>${esc(device.name)}</title><circle class="bs-hit" r="26"/>${rings.join('')}<g class="bs-symbol">${symbolMarkup(device)}</g></g>`,
    );
  }

  // Compact numbered room markers, drawn above symbols so tiny riser closets stay legible on
  // narrow phones. CSS shows them only at ≤599 px; desktop keeps full room labels.
  for (const room of layout.rooms) {
    const marker = room.marker;
    parts.push(
      `<g class="bs-room-marker" data-room-number="${marker.number}" data-room-id="${esc(room.roomId)}" pointer-events="none"><circle cx="${marker.x}" cy="${marker.y}" r="${marker.radius}"/><text x="${marker.x}" y="${marker.y}" font-size="${marker.fontSize}" dy="0.35em" text-anchor="middle">${marker.number}</text></g>`,
    );
  }

  // Selected device callout, clamped inside the viewBox.
  if (selectedDeviceId) {
    const device = layout.devices.find((item) => item.deviceId === selectedDeviceId);
    if (device) {
      const callout = placeDeviceCallout(transform.width, transform.height, device.center, device.name);
      parts.push(
        `<g class="bs-callout" pointer-events="none"><rect x="${callout.rect.x}" y="${callout.rect.y}" width="${callout.rect.width}" height="${callout.rect.height}" rx="2.5"/><text x="${callout.x}" y="${callout.y}" text-anchor="${callout.anchor}">${esc(callout.text)}</text></g>`,
      );
    }
  }
  parts.push('</svg>');
  return parts.join('');
}

function downloadLocalSvg(svg: string, fileName: string): boolean {
  let url: string | null = null;
  let link: HTMLAnchorElement | null = null;
  try {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    url = URL.createObjectURL(blob);
    link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    link.hidden = true;
    document.body.append(link);
    link.click();
    return true;
  } catch {
    return false;
  } finally {
    link?.remove();
    if (url) {
      const objectUrl = url;
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    }
  }
}

function overviewMarkup(snapshot: SchematicSnapshot): string {
  const floors = snapshot.overview ?? [];
  const routeFloors = new Set(snapshot.evidence?.routeFloorIds ?? []);
  const list = floors.length
    ? `<ul class="bs-floor-list">${floors
        .map((floor) => {
          const onRoute = routeFloors.has(floor.floorId);
          return `<li><button type="button" class="bs-floor-btn${onRoute ? ' has-route' : ''}" data-bs-kind="floor" data-bs-key="floor:${esc(floor.floorId)}" data-floor-id="${esc(floor.floorId)}"><span class="bs-floor-code">${esc(floor.shortName)}</span><span class="bs-floor-body"><span class="bs-floor-name">${esc(floor.name)}</span><span class="bs-floor-meta">${esc(buildingCount('room', floor.roomCount))} · ${esc(buildingCount('device', floor.deviceCount))}</span></span>${onRoute ? `<span class="bs-floor-route">${esc(buildingT('schematics.onRoute'))}</span>` : ''}</button></li>`;
        })
        .join('')}</ul>`
    : `<p class="bs-empty">${esc(buildingT('schematics.noFloors'))}</p>`;
  return `
    <section class="bs-overview" aria-label="${esc(buildingT('schematics.directoryAria'))}">
      <p class="bs-eyebrow">${esc(buildingT('schematics.overviewEyebrow'))}</p>
      <h3 class="bs-title">${esc(snapshot.modelName)}</h3>
      <p class="bs-lead">${esc(buildingT('schematics.overviewLead'))}</p>
      ${list}
    </section>`;
}

function floorMarkup(snapshot: SchematicSnapshot): string {
  const layout = snapshot.floor;
  if (!layout) return '';
  const room = snapshot.roomId ? layout.rooms.find((item) => item.roomId === snapshot.roomId) ?? null : null;
  const selected = snapshot.selected;
  const selectedDeviceId = selected?.kind === 'device' ? selected.deviceId : null;
  const highlightRoomId =
    snapshot.roomId ??
    (selected && selected.kind !== 'floor' && selected.floorId === layout.floorId ? selected.roomId : null);
  const devicesInRoom = room ? layout.devices.filter((device) => device.roomId === room.roomId) : [];

  const roomButtons = layout.rooms
    .map((item) => {
      const count = layout.devices.filter((device) => device.roomId === item.roomId).length;
      const pressed = snapshot.roomId === item.roomId || (selected?.kind === 'room' && selected.roomId === item.roomId);
      return `<button type="button" class="bs-chip${item.roomId === highlightRoomId ? ' is-current' : ''}" data-bs-kind="room" data-bs-key="room:${esc(item.roomId)}" data-room-id="${esc(item.roomId)}" aria-pressed="${pressed}"><span class="bs-chip-num" aria-hidden="true">${item.number}</span><span class="bs-chip-name">${esc(item.name)}</span><span class="bs-chip-meta">${count}</span></button>`;
    })
    .join('');

  let deviceBody: string;
  if (!room) {
    deviceBody = `<p class="bs-empty">${esc(buildingT('schematics.chooseRoom'))}</p>`;
  } else if (!devicesInRoom.length) {
    deviceBody = `<p class="bs-empty">${esc(buildingT('schematics.roomEmpty'))}</p>`;
  } else {
    deviceBody = `<div class="bs-chips">${devicesInRoom
      .map(
        (device) =>
          `<button type="button" class="bs-chip bs-chip--device${device.deviceId === selectedDeviceId ? ' is-current' : ''}" data-bs-kind="device" data-bs-key="device:${esc(device.deviceId)}" data-device-id="${esc(device.deviceId)}" aria-pressed="${device.deviceId === selectedDeviceId}"><span class="bs-chip-name">${esc(device.name)}</span><span class="bs-chip-meta">${esc(device.kind)}</span></button>`,
      )
      .join('')}</div>`;
  }

  return `
    <section class="bs-plan-section" aria-label="${esc(buildingT('schematics.planSectionAria'))}">
      <div class="bs-plan-head">
        <p class="bs-eyebrow">${esc(buildingT('schematics.planEyebrow'))}</p>
        <h3 class="bs-title">${esc(snapshot.modelName)} · ${esc(layout.name)}</h3>
        <p class="bs-lead">${esc(buildingT('schematics.planLead'))}</p>
        <div class="bs-export-bar">
          <button type="button" class="bs-export-btn" data-bs-kind="export" data-bs-key="export">${esc(t('building.exportFloorSvg'))}</button>
          <span class="bs-export-hint">${esc(buildingT('schematics.exportHint'))}</span>
        </div>
        <p class="bs-export-status" role="status" aria-live="polite" aria-atomic="true" data-bs-role="export-status"></p>
        ${room ? `<p class="bs-room-context"><span class="bs-room-context-label">${esc(t('building.kindRoom'))}</span> ${esc(room.name)}</p>` : ''}
      </div>
      <div class="bs-plan-frame">${svgMarkup(snapshot)}</div>
      <section class="bs-picker" aria-label="${esc(buildingT('schematics.pickerAria'))}">
        <div class="bs-picker-group">
          <h4 class="bs-picker-title">${esc(buildingT('schematics.roomsOn', { floor: layout.shortName }))} <span class="bs-picker-count">${layout.rooms.length}</span></h4>
          <div class="bs-chips">${roomButtons}</div>
        </div>
        <div class="bs-picker-group">
          <h4 class="bs-picker-title">${esc(room ? buildingT('schematics.devicesIn', { room: room.name }) : buildingT('schematics.devicesOn', { floor: layout.shortName }))}${room ? ` <span class="bs-picker-count">${devicesInRoom.length}</span>` : ''}</h4>
          ${deviceBody}
        </div>
      </section>
    </section>`;
}

function continuationCopy(descriptor: ContinuationDescriptor | null): string | null {
  if (!descriptor) return null;
  if (descriptor.kind === 'from-to') {
    return buildingT('schematics.continuationFromTo', { from: descriptor.from, to: descriptor.to });
  }
  if (descriptor.kind === 'arrives') {
    return buildingT('schematics.continuationArrives', { floor: descriptor.floor });
  }
  const key =
    descriptor.kind === 'up'
      ? 'schematics.continuationUp'
      : descriptor.kind === 'down'
        ? 'schematics.continuationDown'
        : 'schematics.continuationTo';
  return buildingT(key, { floor: descriptor.floor });
}

function evidenceMarkup(snapshot: SchematicSnapshot, model: BuildingModel): string {
  const evidence = snapshot.evidence;
  if (!evidence) return '';
  const layout = snapshot.floor;
  const severity = SEVERITY_CLASSES.has(evidence.severity) ? evidence.severity : 'info';
  const scope = layout
    ? buildingT('schematics.routeScopeFloor', { floor: layout.shortName })
    : buildingT('schematics.routeScopeDirectory');
  const lines: string[] = [];
  if (!layout) {
    lines.push(`<p class="bs-continuation">${esc(buildingT('schematics.selectFloorCable'))}</p>`);
  } else {
    const floor = findFloor(model, layout.floorId);
    const continuation = floor && evidence.continuation
      ? continuationCopy(continuationDescriptor(model, evidence.hopIds, floor))
      : null;
    if (continuation) lines.push(`<p class="bs-continuation">${esc(continuation)}. ${esc(buildingT('schematics.continuationSuffix'))}</p>`);
    if (!evidence.onFloor) {
      lines.push(`<p class="bs-route-empty">${esc(buildingT('schematics.routeNoDevice', { floor: layout.shortName }))}</p>`);
    } else if (!evidence.hasSegment) {
      lines.push(`<p class="bs-route-empty">${esc(buildingT('schematics.routeNoSegment', { floor: layout.shortName }))}</p>`);
    }
  }
  const hops = evidence.logicalHops
    .map(
      (hop) =>
        `<li><span class="bs-hop-floor">${esc(hop.floorShortName)}</span><span class="bs-hop-name">${esc(hop.name)}</span><span class="bs-hop-room">${esc(hop.roomName)}</span></li>`,
    )
    .join('');
  return `
    <section class="bs-route-panel" aria-label="${esc(buildingT('schematics.routePanelAria'))}">
      <p class="bs-route-head"><span class="bs-swatch bs-swatch--${severity}" aria-hidden="true"></span><strong>${esc(buildingT('schematics.illustrativeCable', { scope }))}</strong><span class="bs-sev bs-sev--${severity}">${esc(buildingSeverityLabel(evidence.severity))}</span></p>
      <p class="bs-route-note">${esc(buildingT('schematics.routeNote'))}</p>
      ${lines.join('')}
      <h4 class="bs-hops-title">${esc(buildingT('schematics.hopsTitle'))} <span class="bs-hops-sub">${esc(buildingT('schematics.hopsSub'))}</span></h4>
      <ol class="bs-hops">${hops}</ol>
    </section>`;
}

export function createBuildingSchematic(host: HTMLElement, options: BuildingSchematicOptions = {}): BuildingSchematicHandle {
  const uid = ++mountCounter;
  const profile = schematicProfile(options.variant);
  const initialView = initialSchematicView(profile, options.startFocusedFloor === true);
  const session = createSchematicSession(profile, initialView);
  const abort = new AbortController();
  const { signal } = abort;
  let disposed = false;

  const root = document.createElement('div');
  root.className = 'bs';
  root.dataset.variant = profile.variant;
  root.dataset.bsId = String(uid);
  host.append(root);

  const previousHost = {
    tabindex: host.getAttribute('tabindex'),
    role: host.getAttribute('role'),
    ariaLabel: host.getAttribute('aria-label'),
  };
  let appliedHostLabel: string | null = null;
  host.tabIndex = 0;
  host.setAttribute('role', 'region');

  function viewChanged(before: BuildingView, after: BuildingView): boolean {
    return viewKey(before) !== viewKey(after);
  }

  function render(): void {
    if (disposed) return;
    const snapshot = session.getSnapshot();
    if (!snapshot) return;
    const active = document.activeElement;
    const activeElement = active instanceof Element ? active : null;
    const focusKey = activeElement && root.contains(activeElement)
      ? activeElement.closest('[data-bs-key]')?.getAttribute('data-bs-key') ?? null
      : null;

    root.dataset.viewKind = snapshot.view.kind;
    const context =
      snapshot.view.kind === 'building'
        ? buildingT('schematics.contextDirectory')
        : snapshot.view.kind === 'floor'
          ? snapshot.floor?.name ?? snapshot.view.floorId
          : `${snapshot.floor?.name ?? snapshot.view.floorId} · ${snapshot.roomId ?? ''}`;
    appliedHostLabel = buildingT('schematics.hostAria', { model: snapshot.modelName, context });
    host.setAttribute('aria-label', appliedHostLabel);

    const body: string[] = [];
    if (snapshot.view.kind === 'building' || !snapshot.floor) body.push(overviewMarkup(snapshot));
    else body.push(floorMarkup(snapshot));
    body.push(evidenceMarkup(snapshot, session.getModel()));
    root.innerHTML = body.join('');
    if (snapshot.evidence) root.dataset.evidence = snapshot.evidence.severity;
    else delete root.dataset.evidence;

    if (focusKey) {
      const candidates = root.querySelectorAll<HTMLElement>('[data-bs-key]');
      for (const candidate of candidates) {
        if (candidate.getAttribute('data-bs-key') === focusKey) {
          candidate.focus({ preventScroll: true });
          break;
        }
      }
    }
  }

  function setExportStatus(message: string, state: 'ok' | 'error'): void {
    const statusEl = root.querySelector<HTMLElement>('[data-bs-role="export-status"]');
    if (!statusEl) return;
    statusEl.dataset.state = state;
    statusEl.textContent = message;
  }

  function exportFloorFigure(): void {
    if (disposed || session.isDisposed() || !root.isConnected || !host.contains(root)) return;
    const snapshot = session.getSnapshot();
    const floor = snapshot?.floor ?? null;
    if (
      !snapshot ||
      !floor ||
      (snapshot.view.kind !== 'floor' && snapshot.view.kind !== 'room') ||
      snapshot.view.floorId !== floor.floorId
    ) {
      setExportStatus(buildingT('schematics.exportNoFloor'), 'error');
      return;
    }
    const selected = snapshot.selected;
    const roomId =
      snapshot.roomId ??
      (selected && selected.kind !== 'floor' && selected.floorId === floor.floorId ? selected.roomId : null);
    const deviceId =
      selected && selected.kind === 'device' && selected.floorId === floor.floorId ? selected.deviceId : null;
    const routeId = snapshot.evidence?.routeId ?? null;
    let svg: string;
    try {
      svg = buildSyntheticFloorSvg({ variant: profile.variant, floorId: floor.floorId, roomId, deviceId, routeId });
    } catch {
      setExportStatus(t('building.exportFailed'), 'error');
      return;
    }
    const stateKey = (value: SchematicSnapshot): string =>
      JSON.stringify([value.view, value.selected, value.evidence?.routeId ?? null, value.floor?.floorId ?? null]);
    const before = stateKey(snapshot);
    const current = session.getSnapshot();
    if (
      disposed ||
      session.isDisposed() ||
      !root.isConnected ||
      !host.contains(root) ||
      !current ||
      (current.view.kind !== 'floor' && current.view.kind !== 'room') ||
      !current.floor ||
      stateKey(current) !== before
    ) {
      setExportStatus(buildingT('schematics.exportChanged'), 'error');
      return;
    }
    if (!downloadLocalSvg(svg, SYNTHETIC_FLOOR_FILE_NAME)) {
      setExportStatus(buildingT('schematics.exportSaveFailed'), 'error');
      return;
    }
    setExportStatus(t('building.exportSaved', { filename: SYNTHETIC_FLOOR_FILE_NAME }), 'ok');
  }

  function emitPick(pick: BuildingPick | null, beforeView: BuildingView): void {
    if (!pick) return;
    const afterView = session.getView();
    if (viewChanged(beforeView, afterView)) options.onViewChange?.({ ...afterView });
    options.onPick?.({ ...pick });
  }

  function onClick(event: MouseEvent): void {
    if (disposed) return;
    const target = event.target instanceof Element ? event.target : null;
    const control = target?.closest<HTMLElement>('[data-bs-kind]');
    if (!control || !root.contains(control)) return;
    const kind = control.dataset.bsKind;
    if (kind === 'export') {
      exportFloorFigure();
      return;
    }
    const beforeView = session.getView();
    if (kind === 'floor') {
      const floorId = control.dataset.floorId ?? '';
      const before = beforeView;
      const pick = session.pickFloor(floorId);
      if (!pick) return;
      render();
      emitPick(pick, before);
      return;
    }
    if (kind === 'room') {
      const roomId = control.dataset.roomId ?? '';
      const floorId = beforeView.kind === 'building' ? '' : beforeView.floorId;
      const before = beforeView;
      const pick = session.pickRoom(floorId, roomId);
      if (!pick) return;
      render();
      emitPick(pick, before);
      return;
    }
    if (kind === 'device') {
      const deviceId = control.dataset.deviceId ?? '';
      const before = beforeView;
      const pick = session.pickDevice(deviceId);
      if (!pick) return;
      render();
      emitPick(pick, before);
    }
  }

  root.addEventListener('click', onClick, { signal });
  render();
  const stopLocale = subscribeLocale(() => {
    if (!disposed) render();
  });

  function refresh(): void {
    if (!disposed) render();
  }

  return {
    start(): void {
      if (disposed) return;
      refresh();
    },
    stop(): void {
      // Static SVG: there is no animation or render loop to pause.
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      stopLocale();
      abort.abort();
      session.dispose();
      root.remove();
      if (host.getAttribute('tabindex') === '0') host.removeAttribute('tabindex');
      if (host.getAttribute('role') === 'region') host.removeAttribute('role');
      if (appliedHostLabel !== null && host.getAttribute('aria-label') === appliedHostLabel) {
        host.removeAttribute('aria-label');
      }
      if (previousHost.tabindex !== null) host.setAttribute('tabindex', previousHost.tabindex);
      if (previousHost.role !== null) host.setAttribute('role', previousHost.role);
      if (previousHost.ariaLabel !== null) host.setAttribute('aria-label', previousHost.ariaLabel);
    },
    resize(): void {
      // Layout is CSS-driven; the SVG keeps its model viewBox and scales responsively.
    },
    getModel(): unknown {
      return session.getModel();
    },
    getView(): BuildingView {
      return session.getView();
    },
    setView(view: BuildingView): boolean {
      if (disposed) return false;
      const before = session.getView();
      const ok = session.setView(view);
      if (ok && viewChanged(before, session.getView())) refresh();
      return ok;
    },
    focusAsset(deviceId: string): boolean {
      if (disposed) return false;
      const ok = session.focusAsset(deviceId);
      if (ok) refresh();
      return ok;
    },
    getDemoEvents(): unknown {
      return session.getDemoEvents();
    },
    showEvidence(event: unknown): BuildingEvidenceResult {
      if (disposed) return session.showEvidence(event);
      const result = session.showEvidence(event);
      refresh();
      return result;
    },
    getSelected(): BuildingPick | null {
      return session.getSelected();
    },
  };
}
