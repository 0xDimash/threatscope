/**
 * Standalone print-friendly SVG of one fictional floor plan (Aster Tower / Meridian House).
 *
 * Built only from the canonical bundled model and evidence catalog: the caller supplies a model
 * variant, an exact floor ID and optional exact room/device/route IDs. Everything else (geometry,
 * room names, route projection, continuation wording, severity) is rebuilt from the static model
 * and `layoutFloor` / `resolveEvidence` / `routeViewForFloor`. No DOM, live data, caller snapshot,
 * raw record, identifier, timestamp or external reference reaches the output.
 */
import {
  resolveEvidence,
  type BuildingEvidenceEvent,
  type ResolvedEvidence,
} from '../scene/buildingEvidence';
import {
  BUILDING_MODEL,
  findDevice,
  findFloor,
  findRoom,
  type BuildingDeviceKind,
  type BuildingFloor,
  type BuildingModel,
  type BuildingRoom,
} from '../scene/buildingModel';
import { TOWER_MODEL } from '../scene/towerModel';
import {
  isTrustedRoute,
  layoutFloor,
  routeViewForFloor,
  symbolForDeviceKind,
  wrapLabel,
  type DeviceLayout,
  type DeviceSymbol,
} from './buildingSchematicLayout';
import { schematicProfile, type SchematicProfile } from './buildingSchematicSession';

/** Fixed file name: independent of the model, floor, selection, user and export time. */
export const SYNTHETIC_FLOOR_FILE_NAME = 'threatscope-synthetic-floor.svg';
export const SYNTHETIC_FLOOR_DISCLAIMER =
  'Fictional synthetic model · not observed telemetry · not a real facility plan';
export const SYNTHETIC_FLOOR_ROUTE_NOTE = 'illustrative modeled links, not proof of causation';

export interface SyntheticFloorFigureRequest {
  readonly variant: 'meridian' | 'tower';
  readonly floorId: string;
  readonly roomId?: string | null;
  readonly deviceId?: string | null;
  readonly routeId?: string | null;
}

const FIGURE_WIDTH = 1000;
const MARGIN = 40;
const CONTENT_WIDTH = FIGURE_WIDTH - MARGIN * 2;
const FONT = 'Helvetica, Arial, sans-serif';
const PAPER = '#ffffff';
const INK = '#111111';
const INK_2 = '#333333';
const MUTED = '#45514c';
const RULE = '#c9c7c0';
const FLOOR_FILL = '#fbfbf8';
const ROOM_FILL = '#faf9f5';
const ROOM_ALT = '#f3f2ec';
const ROOM_CORRIDOR = '#f0efe9';
const ROOM_RISER = '#eceae3';
const SELECT_FILL = '#e2f1ea';
const SELECT_STROKE = '#0f5c46';

const KIND_LABEL: Record<BuildingDeviceKind, string> = {
  workstation: 'Workstation',
  display: 'Display',
  ap: 'Wireless access point',
  switch: 'Network switch',
  router: 'Router',
  server: 'Server',
  nas: 'Storage appliance (NAS)',
  printer: 'Printer',
  'access-controller': 'Access controller',
  ups: 'UPS',
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function num(value: number, digits = 3): string {
  if (!Number.isFinite(value)) throw new Error('Non-finite synthetic floor figure geometry.');
  const fixed = value.toFixed(digits);
  const trimmed = fixed.replace(/\.?0+$/, '');
  return trimmed === '-0' ? '0' : trimmed;
}

function textLine(
  x: number,
  y: number,
  value: string,
  options: { size?: number; weight?: number; fill?: string; anchor?: 'start' | 'middle' | 'end' } = {},
): string {
  const size = options.size ?? 12;
  const weight = options.weight ?? 400;
  const fill = options.fill ?? INK;
  const anchor = options.anchor ?? 'start';
  return `<text x="${num(x)}" y="${num(y)}" font-family="${FONT}" font-size="${num(size, 2)}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${escapeXml(value)}</text>`;
}

function roomFill(room: BuildingRoom): string {
  switch (room.kind) {
    case 'corridor':
      return ROOM_CORRIDOR;
    case 'riser':
      return ROOM_RISER;
    case 'equipment':
    case 'storage':
      return ROOM_ALT;
    default:
      return ROOM_FILL;
  }
}

function strictProfile(rawVariant: unknown): SchematicProfile {
  if (rawVariant !== 'tower' && rawVariant !== 'meridian') {
    throw new Error('Only the bundled synthetic building models can be exported.');
  }
  const profile = schematicProfile(rawVariant);
  if (profile.variant !== rawVariant) throw new Error('Synthetic building model profile mismatch.');
  const expectedModel = rawVariant === 'tower' ? TOWER_MODEL : BUILDING_MODEL;
  if (profile.model !== expectedModel) throw new Error('Synthetic building model profile is not canonical.');
  return profile;
}

function optionalId(request: Record<string, unknown>, key: string): string | null {
  const value = request[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length === 0 || value.length > 256) {
    throw new Error(`Invalid synthetic floor figure ${key}.`);
  }
  return value;
}

function resolveRoute(profile: SchematicProfile, routeId: string): ResolvedEvidence {
  const matches = profile.catalog.filter((event) => event.route?.routeId === routeId);
  if (matches.length !== 1) throw new Error('Unknown synthetic floor figure route.');
  const catalogEvent = matches[0] as BuildingEvidenceEvent;
  const resolved = resolveEvidence(catalogEvent, profile.model, profile.catalog);
  if (!isTrustedRoute(resolved) || resolved.routeId !== routeId || resolved.event?.id !== catalogEvent.id) {
    throw new Error('Synthetic floor figure route failed validation.');
  }
  return resolved;
}

interface ValidatedRequest {
  readonly model: BuildingModel;
  readonly floor: BuildingFloor;
  readonly room: BuildingRoom | null;
  readonly selectedDevice: DeviceLayout | null;
  readonly resolvedRoute: ResolvedEvidence | null;
}

function validateRequest(raw: unknown): ValidatedRequest {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('Synthetic floor figure request must be an object.');
  }
  const request = raw as Record<string, unknown>;
  const profile = strictProfile(request.variant);
  const model = profile.model;
  const floorId = request.floorId;
  if (typeof floorId !== 'string' || floorId.length === 0 || floorId.length > 256) {
    throw new Error('A canonical synthetic floor is required.');
  }
  const floor = findFloor(model, floorId);
  if (!floor) throw new Error('Unknown synthetic floor.');

  const roomId = optionalId(request, 'roomId');
  let room: BuildingRoom | null = null;
  if (roomId !== null) {
    room = findRoom(model, floor.id, roomId);
    if (!room) throw new Error('Selected room is not on the exported synthetic floor.');
  }

  const deviceId = optionalId(request, 'deviceId');
  let selectedDevice: DeviceLayout | null = null;
  if (deviceId !== null) {
    const entry = findDevice(model, deviceId);
    if (!entry || entry.floor.id !== floor.id) {
      throw new Error('Selected device is not on the exported synthetic floor.');
    }
    if (room && entry.room.id !== room.id) {
      throw new Error('Selected device does not belong to the selected room.');
    }
    const layout = layoutFloor(model, floor.id);
    selectedDevice = layout.devices.find((device) => device.deviceId === deviceId) ?? null;
    if (!selectedDevice) throw new Error('Selected device is missing from the canonical floor layout.');
  }

  const routeId = optionalId(request, 'routeId');
  const resolvedRoute = routeId !== null ? resolveRoute(profile, routeId) : null;

  return { model, floor, room, selectedDevice, resolvedRoute };
}

function deviceSymbolMarkup(symbol: DeviceSymbol, r: number): string {
  const shape = `fill="#ffffff" stroke="${INK}" stroke-width="1.3"`;
  const detail = `fill="none" stroke="${INK}" stroke-width="1.1" stroke-linecap="round"`;
  switch (symbol) {
    case 'wireless':
      return `<circle cx="0" cy="0" r="${num(r * 0.78)}" ${shape}/><circle cx="0" cy="0" r="${num(r * 0.28)}" fill="${INK}" stroke="none"/>`;
    case 'network':
      return `<path d="M0 ${num(-r)} L${num(r)} 0 L0 ${num(r)} L${num(-r)} 0 Z" fill="#eef4f0" stroke="${INK}" stroke-width="1.3"/><path d="M${num(-r * 0.42)} 0 H${num(r * 0.42)}" ${detail}/>`;
    case 'rack':
      return `<rect x="${num(-r * 0.72)}" y="${num(-r * 0.86)}" width="${num(r * 1.44)}" height="${num(r * 1.72)}" rx="1.6" ${shape}/><path d="M${num(-r * 0.36)} ${num(-r * 0.24)} H${num(r * 0.36)} M${num(-r * 0.36)} ${num(r * 0.2)} H${num(r * 0.36)}" ${detail}/>`;
    case 'printer':
      return `<rect x="${num(-r * 0.86)}" y="${num(-r * 0.34)}" width="${num(r * 1.72)}" height="${num(r * 1)}" rx="1.6" ${shape}/><rect x="${num(-r * 0.52)}" y="${num(-r * 0.8)}" width="${num(r * 1.04)}" height="${num(r * 0.46)}" rx="1" fill="#ffffff" stroke="${INK}" stroke-width="1.1"/>`;
    case 'controller':
      return `<rect x="${num(-r * 0.66)}" y="${num(-r * 0.86)}" width="${num(r * 1.32)}" height="${num(r * 1.72)}" rx="1.6" ${shape}/><circle cx="0" cy="${num(-r * 0.22)}" r="${num(r * 0.22)}" fill="none" stroke="${INK}" stroke-width="1.1"/>`;
    default:
      return `<rect x="${num(-r * 0.9)}" y="${num(-r * 0.68)}" width="${num(r * 1.8)}" height="${num(r * 1.18)}" rx="1.4" ${shape}/><path d="M${num(-r * 0.32)} ${num(r * 0.84)} H${num(r * 0.32)}" ${detail}/>`;
  }
}

function roomLabelMarkup(label: NonNullable<ReturnType<typeof layoutFloor>['rooms'][number]['label']>): string {
  const lines = label.lines
    .map(
      (line, index) =>
        `<tspan x="${num(label.x)}" dy="${index === 0 ? '0' : num(label.lineHeight)}">${escapeXml(line)}</tspan>`,
    )
    .join('');
  return `<text x="${num(label.x)}" y="${num(label.firstBaseline)}" font-family="${FONT}" font-size="${num(label.fontSize)}" font-weight="600" fill="${INK}">${lines}</text>`;
}

function routeLegendText(
  onFloor: boolean,
  pieceCount: number,
  severity: string,
  floorShortName: string,
): string {
  if (!onFloor) return `Synthetic route fixture active — it does not touch ${floorShortName} (no cable drawn).`;
  if (pieceCount === 0) return `Synthetic route fixture active — no depicted floor-level cable segment on ${floorShortName} (text-only continuation).`;
  return `Synthetic route on this floor — ${pieceCount} depicted floor-level cable ${pieceCount === 1 ? 'segment' : 'segments'} (severity: ${severity}).`;
}

function routeNoteText(
  onFloor: boolean,
  pieceCount: number,
  continuation: string | null,
  floorShortName: string,
): string {
  if (!onFloor) return `No depicted device or cable from this synthetic route is on ${floorShortName}.`;
  if (pieceCount === 0) {
    return continuation
      ? `${continuation}. No floor-level cable segment is depicted on ${floorShortName}.`
      : `No floor-level cable segment is depicted on ${floorShortName}.`;
  }
  if (continuation) {
    return `${continuation}. Only the validated floor-level cable segment is drawn; cross-floor continuation is text only.`;
  }
  return 'Only the validated floor-level cable segment is drawn.';
}

/** Build the deterministic SVG bytes for one validated synthetic floor figure request. */
export function buildSyntheticFloorSvg(rawRequest: unknown): string {
  const { model, floor, room, selectedDevice, resolvedRoute } = validateRequest(rawRequest);
  const layout = layoutFloor(model, floor.id);
  const relativeIndex = model.floors.findIndex((candidate) => candidate.id === floor.id) + 1;
  const totalFloors = model.floors.length;
  const highlightRoomId = room?.id ?? selectedDevice?.roomId ?? null;
  const highlightRoom = highlightRoomId
    ? layout.rooms.find((candidate) => candidate.roomId === highlightRoomId) ?? null
    : null;
  const routeHopIds = new Set(resolvedRoute?.hopDeviceIds ?? []);
  const routeView = resolvedRoute ? routeViewForFloor(model, floor, resolvedRoute) : null;
  const routePieces = routeView?.pieces ?? [];
  const routeSeverity = resolvedRoute?.severity ?? null;
  const hopDevicesOnFloor = layout.devices.filter((device) => routeHopIds.has(device.deviceId));
  const unlabeledRooms = layout.rooms.filter((candidate) => !candidate.label);

  const body: string[] = [];
  let y = 44;
  const addWrapped = (
    value: string,
    options: { size: number; weight?: number; fill?: string; lineHeight?: number; maxWidth?: number; gapAfter?: number },
  ): void => {
    const size = options.size;
    const maxChars = Math.max(8, Math.floor((options.maxWidth ?? CONTENT_WIDTH) / (size * 0.58)));
    const lines = wrapLabel(value, maxChars);
    const lineHeight = options.lineHeight ?? size * 1.32;
    for (const line of lines) {
      body.push(textLine(MARGIN, y, line, { size, weight: options.weight, fill: options.fill }));
      y += lineHeight;
    }
    if (options.gapAfter) y += options.gapAfter;
  };

  // Header: human-readable model name, relative floor index, displayed floor purpose, disclaimers.
  addWrapped('ThreatScope 3D · Synthetic floor plan', { size: 21, weight: 700, lineHeight: 25 });
  addWrapped(`${model.name} · ${layout.name}`, { size: 16, weight: 700, lineHeight: 21 });
  addWrapped(
    `Relative floor ${relativeIndex} of ${totalFloors} · ${layout.shortName} · ${layout.rooms.length} ${layout.rooms.length === 1 ? 'room' : 'rooms'} · ${layout.devices.length} ${layout.devices.length === 1 ? 'device' : 'devices'}`,
    { size: 12, fill: MUTED, lineHeight: 16, gapAfter: 4 },
  );
  addWrapped(SYNTHETIC_FLOOR_DISCLAIMER, { size: 13, weight: 700, lineHeight: 17 });
  addWrapped(
    'Built deterministically from the bundled fictional model · relative floor index only · no live data, identifiers, hosts, addresses, timestamps or external references.',
    { size: 11.5, fill: MUTED, lineHeight: 15, gapAfter: 4 },
  );

  const selectionParts: string[] = [];
  if (highlightRoom) selectionParts.push(`Selected room: ${highlightRoom.name}`);
  if (selectedDevice) {
    selectionParts.push(`Selected device: ${KIND_LABEL[selectedDevice.kind]} (generic symbol ringed)`);
  }
  if (selectionParts.length > 0) {
    addWrapped(selectionParts.join(' · '), { size: 12.5, weight: 600, lineHeight: 17, gapAfter: 2 });
  }

  if (resolvedRoute && routeSeverity && routeView) {
    addWrapped(`Synthetic fixture route on this floor · severity: ${routeSeverity} · ${SYNTHETIC_FLOOR_ROUTE_NOTE}.`, {
      size: 12.5,
      weight: 600,
      lineHeight: 17,
    });
    addWrapped(
      routeNoteText(routeView.onFloor, routePieces.length, routeView.continuation, layout.shortName),
      { size: 12, fill: INK_2, lineHeight: 16, gapAfter: 2 },
    );
  }

  y += 4;
  const diagramTop = y;
  const diagramScale = CONTENT_WIDTH / layout.transform.width;
  const diagramHeight = layout.transform.height * diagramScale;

  // Diagram geometry: exact canonical layout coordinates, uniformly scaled into the print figure.
  body.push(
    `<g transform="translate(${num(MARGIN)} ${num(diagramTop)}) scale(${num(diagramScale, 5)})">`,
  );
  body.push(
    `<rect x="${num(layout.floorRect.x)}" y="${num(layout.floorRect.y)}" width="${num(layout.floorRect.width)}" height="${num(layout.floorRect.height)}" fill="${FLOOR_FILL}" stroke="${INK}" stroke-width="1.6"/>`,
  );
  for (const roomLayout of layout.rooms) {
    const modelRoom = floor.rooms.find((candidate) => candidate.id === roomLayout.roomId);
    const fill =
      roomLayout.roomId === highlightRoomId ? SELECT_FILL : modelRoom ? roomFill(modelRoom) : ROOM_FILL;
    body.push(
      `<rect x="${num(roomLayout.rect.x)}" y="${num(roomLayout.rect.y)}" width="${num(roomLayout.rect.width)}" height="${num(roomLayout.rect.height)}" fill="${fill}"/>`,
    );
  }
  const wallSegments = layout.rooms.flatMap((roomLayout) => roomLayout.walls);
  if (wallSegments.length > 0) {
    const d = wallSegments
      .map(
        (wall) =>
          `M${num(wall.x1)} ${num(wall.y1)} L${num(wall.x2)} ${num(wall.y2)}`,
      )
      .join(' ');
    body.push(`<path d="${d}" fill="none" stroke="${INK_2}" stroke-width="1.5" stroke-linecap="square"/>`);
  }
  if (highlightRoom) {
    body.push(
      `<rect x="${num(highlightRoom.rect.x)}" y="${num(highlightRoom.rect.y)}" width="${num(highlightRoom.rect.width)}" height="${num(highlightRoom.rect.height)}" fill="none" stroke="${SELECT_STROKE}" stroke-width="2.6" stroke-linejoin="round"/>`,
    );
  }
  for (const piece of routePieces) {
    const points = piece.map((point) => `${num(point.x, 2)},${num(point.y, 2)}`).join(' ');
    body.push(
      `<polyline points="${points}" fill="none" stroke="${PAPER}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
    body.push(
      `<polyline points="${points}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-dasharray="7 4" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  }
  for (const roomLayout of layout.rooms) {
    if (!roomLayout.label) continue;
    body.push(roomLabelMarkup(roomLayout.label));
  }
  for (const device of layout.devices) {
    const rings: string[] = [];
    if (routeHopIds.has(device.deviceId)) {
      rings.push(
        `<circle cx="0" cy="0" r="${num(device.markerRadius + 4)}" fill="none" stroke="${INK}" stroke-width="1.4" stroke-dasharray="2.5 2.5"/>`,
      );
    }
    if (selectedDevice?.deviceId === device.deviceId) {
      rings.push(
        `<circle cx="0" cy="0" r="${num(device.markerRadius + 6)}" fill="none" stroke="${SELECT_STROKE}" stroke-width="2.4"/>`,
      );
    }
    body.push(
      `<g transform="translate(${num(device.center.x)} ${num(device.center.y)})">${rings.join('')}${deviceSymbolMarkup(device.symbol, device.markerRadius)}</g>`,
    );
  }
  for (const roomLayout of unlabeledRooms) {
    const marker = roomLayout.marker;
    body.push(
      `<circle cx="${num(marker.x)}" cy="${num(marker.y)}" r="${num(marker.radius)}" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/>`,
    );
    body.push(
      `<text x="${num(marker.x)}" y="${num(marker.y)}" dy="0.35em" font-family="${FONT}" font-size="${num(marker.fontSize)}" font-weight="700" text-anchor="middle" fill="${INK}">${marker.number}</text>`,
    );
  }
  body.push('</g>');

  y = diagramTop + diagramHeight + 18;
  if (unlabeledRooms.length > 0) {
    const key = `Room key: ${unlabeledRooms.map((candidate) => `${candidate.number} ${candidate.name}`).join(' · ')}`;
    addWrapped(key, { size: 11.5, fill: MUTED, lineHeight: 15 });
  }

  // Legend: section rule + generic device symbols + route/selection samples.
  y += 12;
  body.push(
    `<line x1="${MARGIN}" y1="${num(y)}" x2="${num(FIGURE_WIDTH - MARGIN)}" y2="${num(y)}" stroke="${RULE}" stroke-width="1"/>`,
  );
  y += 22;
  body.push(textLine(MARGIN, y, 'Legend', { size: 13, weight: 700 }));
  y += 20;

  const kinds: BuildingDeviceKind[] = [];
  for (const device of layout.devices) {
    const modelRoom = floor.rooms.find((candidate) => candidate.id === device.roomId);
    const modelDevice = modelRoom?.devices.find((candidate) => candidate.id === device.deviceId);
    if (modelDevice && !kinds.includes(modelDevice.kind)) kinds.push(modelDevice.kind);
  }
  if (kinds.length === 0) {
    body.push(textLine(MARGIN, y, 'No devices are listed on this floor in the model.', { size: 11.5, fill: MUTED }));
    y += 18;
  } else {
    const columns = 3;
    const columnWidth = CONTENT_WIDTH / columns;
    kinds.forEach((kind, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const x = MARGIN + col * columnWidth;
      const cy = y + row * 26;
      const symbol: DeviceSymbol = symbolForDeviceKind(kind);
      body.push(
        `<g transform="translate(${num(x + 11)} ${num(cy)})">${deviceSymbolMarkup(symbol, 7.5)}</g>`,
      );
      body.push(textLine(x + 26, cy + 4, KIND_LABEL[kind], { size: 11.5, fill: INK_2 }));
    });
    y += Math.ceil(kinds.length / columns) * 26 + 4;
  }

  // Context legend lines: route overlay, hop ring, selected room and selected device.
  const legendLine = (sample: string, label: string): void => {
    body.push(sample);
    body.push(textLine(MARGIN + 42, y + 4, label, { size: 11.5, fill: INK_2 }));
    y += 21;
  };
  if (resolvedRoute && routeSeverity && routeView) {
    const sample =
      routePieces.length > 0
        ? `<line x1="${num(MARGIN + 2)}" y1="${num(y)}" x2="${num(MARGIN + 36)}" y2="${num(y)}" stroke="${PAPER}" stroke-width="6.5" stroke-linecap="round"/><line x1="${num(MARGIN + 2)}" y1="${num(y)}" x2="${num(MARGIN + 36)}" y2="${num(y)}" stroke="${INK}" stroke-width="2.6" stroke-dasharray="7 4" stroke-linecap="round"/>`
        : `<line x1="${num(MARGIN + 2)}" y1="${num(y)}" x2="${num(MARGIN + 36)}" y2="${num(y)}" stroke="${MUTED}" stroke-width="1.5" stroke-dasharray="3 3"/>`;
    legendLine(
      sample,
      routeLegendText(routeView.onFloor, routePieces.length, routeSeverity, layout.shortName),
    );
    if (hopDevicesOnFloor.length > 0) {
      legendLine(
        `<circle cx="${num(MARGIN + 19)}" cy="${num(y)}" r="9" fill="none" stroke="${INK}" stroke-width="1.4" stroke-dasharray="2.5 2.5"/>`,
        'Synthetic route hop device on this floor (dashed ring)',
      );
    }
  } else {
    legendLine(
      `<line x1="${num(MARGIN + 2)}" y1="${num(y)}" x2="${num(MARGIN + 36)}" y2="${num(y)}" stroke="${MUTED}" stroke-width="1.5" stroke-dasharray="3 3"/>`,
      'No synthetic route overlay active',
    );
  }
  if (highlightRoom) {
    legendLine(
      `<rect x="${num(MARGIN + 6)}" y="${num(y - 7)}" width="26" height="14" fill="${SELECT_FILL}" stroke="${SELECT_STROKE}" stroke-width="2"/>`,
      `Selected room${highlightRoom ? ` — ${highlightRoom.name}` : ''}`,
    );
  }
  if (selectedDevice) {
    legendLine(
      `<circle cx="${num(MARGIN + 19)}" cy="${num(y)}" r="9" fill="none" stroke="${SELECT_STROKE}" stroke-width="2.4"/>`,
      `Selected device — generic ${KIND_LABEL[selectedDevice.kind].toLowerCase()} symbol ringed`,
    );
  }

  // Footer: exact fictional/not-observed wording + route causation wording + no-ID provenance.
  y += 8;
  body.push(
    `<line x1="${MARGIN}" y1="${num(y)}" x2="${num(FIGURE_WIDTH - MARGIN)}" y2="${num(y)}" stroke="${RULE}" stroke-width="1"/>`,
  );
  y += 20;
  addWrapped(
    `Route overlays are ${SYNTHETIC_FLOOR_ROUTE_NOTE}. Only canonical physically depicted model cable segments on this floor are drawn; cross-floor continuation is text only and no connection is invented across floors.`,
    { size: 11.5, fill: INK_2, lineHeight: 15, gapAfter: 3 },
  );
  addWrapped(`${SYNTHETIC_FLOOR_DISCLAIMER}.`, { size: 11.5, weight: 600, lineHeight: 15, gapAfter: 3 });
  addWrapped(
    'Relative floor index only · no device identifiers, names, hosts, addresses, absolute timestamps, file names or external references.',
    { size: 11, fill: MUTED, lineHeight: 14 },
  );

  const height = Math.ceil(y + 20);
  const title = `ThreatScope 3D synthetic floor plan — ${model.name}, ${layout.name}`;
  const descParts = [
    `Synthetic floor plan of the fictional ${model.name}, ${layout.name}, relative floor ${relativeIndex} of ${totalFloors}.`,
    `${SYNTHETIC_FLOOR_DISCLAIMER}.`,
  ];
  if (resolvedRoute && routeSeverity && routeView) {
    descParts.push(
      `Active synthetic fixture route overlay: ${routeNoteText(routeView.onFloor, routePieces.length, routeView.continuation, layout.shortName)}`,
    );
    descParts.push(`Route overlays are ${SYNTHETIC_FLOOR_ROUTE_NOTE}.`);
  }
  if (highlightRoom) descParts.push(`Selected room: ${highlightRoom.name}.`);
  if (selectedDevice) descParts.push(`Selected device type: ${KIND_LABEL[selectedDevice.kind]}.`);

  const parts: string[] = [];
  parts.push('<?xml version="1.0" encoding="UTF-8"?>');
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${FIGURE_WIDTH}" height="${height}" viewBox="0 0 ${FIGURE_WIDTH} ${height}" role="img">`,
  );
  parts.push(`<title>${escapeXml(title)}</title>`);
  parts.push(`<desc>${escapeXml(descParts.join(' '))}</desc>`);
  parts.push(`<rect x="0" y="0" width="${FIGURE_WIDTH}" height="${height}" fill="${PAPER}"/>`);
  parts.push(...body);
  parts.push('</svg>');
  return `${parts.join('\n')}\n`;
}
