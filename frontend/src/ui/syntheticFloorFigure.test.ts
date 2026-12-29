/**
 * Pure checks for the standalone synthetic floor-plan SVG. Run from `frontend/`: npm test
 * (the runner bundles every src/**\/*.test.ts with esbuild and runs it in Node).
 */
import {
  DEMO_BUILDING_EVENTS,
  resolveEvidence,
  type BuildingEvidenceEvent,
} from '../scene/buildingEvidence';
import {
  BUILDING_MODEL,
  findFloor,
  type BuildingModel,
} from '../scene/buildingModel';
import { TOWER_DEMO_EVENTS } from '../scene/towerEvidence';
import { TOWER_MODEL } from '../scene/towerModel';
import {
  isTrustedRoute,
  layoutFloor,
  routeViewForFloor,
  type Point2,
} from './buildingSchematicLayout';
import { schematicProfile } from './buildingSchematicSession';
import {
  SYNTHETIC_FLOOR_DISCLAIMER,
  SYNTHETIC_FLOOR_FILE_NAME,
  SYNTHETIC_FLOOR_ROUTE_NOTE,
  buildSyntheticFloorSvg,
} from './syntheticFloorFigure';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) console.log(`ok   ${name}`);
  else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `\n     ${detail}` : ''}`);
  }
}

function throws(fn: () => unknown): boolean {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const ALLOWED_TAGS = new Set(['svg', 'title', 'desc', 'rect', 'path', 'line', 'polyline', 'circle', 'text', 'tspan', 'g']);
const ALLOWED_ATTRS = new Set([
  'xmlns', 'width', 'height', 'viewBox', 'role', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'rx', 'fill', 'stroke',
  'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'font-family', 'font-size',
  'font-weight', 'text-anchor', 'dy', 'd', 'points', 'cx', 'cy', 'r', 'transform',
]);
const ALLOWED_PAINTS = new Set([
  'none', '#ffffff', '#111111', '#333333', '#45514c', '#c9c7c0', '#fbfbf8', '#faf9f5', '#f3f2ec',
  '#f0efe9', '#eceae3', '#e2f1ea', '#0f5c46', '#eef4f0',
]);
const NUMERIC_ATTRS = new Set(['width', 'height', 'x', 'y', 'rx', 'stroke-width', 'font-size', 'cx', 'cy', 'r']);
const FONT = 'Helvetica, Arial, sans-serif';

function validateSvg(label: string, svg: string): void {
  check(`${label}: XML declaration and closing svg`, svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<svg ') && svg.trimEnd().endsWith('</svg>'));
  check(`${label}: standard SVG namespace on root only`, svg.includes('xmlns="http://www.w3.org/2000/svg"'));
  check(`${label}: bounded size`, svg.length > 1000 && svg.length < 200_000, String(svg.length));
  check(`${label}: deterministic output`, buildSyntheticFloorSvg(JSON.parse(JSON.stringify(currentRequest!))) === svg);

  const lower = svg.toLowerCase();
  const forbiddenMarkup = [
    '<script', '<foreignobject', '<image', '<iframe', '<use', '<style', '<a ', '<a>', 'href', 'xlink',
    'url(', 'data:', 'javascript:', '<!doctype', '<!entity', '@font-face', '<!--', ' onload=', ' onclick=',
    ' onerror=', 'data-', 'class=', ' style=', ' id=', 'id="', 'aria-', '<!',
  ];
  const foundForbidden = forbiddenMarkup.filter((forbidden) => lower.includes(forbidden));
  check(`${label}: no forbidden markup`, foundForbidden.length === 0, foundForbidden.join(', '));
  const withoutNamespace = svg.replace('http://www.w3.org/2000/svg', '');
  check(`${label}: no URLs beyond the SVG namespace`, !/https?:\/\//i.test(withoutNamespace) && !withoutNamespace.includes('www.'));
  check(`${label}: no absolute date or timestamp`, !/\d{4}-\d{2}-\d{2}/.test(svg) && !/\d{2}:\d{2}(?::\d{2})?/.test(svg));
  check(`${label}: no IP or email-shaped strings`, !/\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(svg) && !/@/.test(svg));
  check(`${label}: no raw model/floor/room/device/event/link ids`, !svg.includes('demo-building') && !/route-[a-z0-9-]+/i.test(svg));

  const tagMatches = [...svg.matchAll(/<\/?([A-Za-z][\w:-]*)([^>]*)>/g)];
  const tags = tagMatches.map((match) => match[1]);
  const disallowedTags = [...new Set(tags.filter((tag) => !ALLOWED_TAGS.has(tag)))];
  check(`${label}: only allowlisted SVG tags`, disallowedTags.length === 0, disallowedTags.join(', '));

  let attrsOk = true;
  let numericOk = true;
  let paintsOk = true;
  let badDetail = '';
  for (const match of tagMatches) {
    if (match[0].startsWith('</')) continue;
    const attrs = [...match[2].matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*"([^"]*)"/g)];
    for (const attr of attrs) {
      const name = attr[1];
      const value = attr[2];
      if (!ALLOWED_ATTRS.has(name)) {
        attrsOk = false;
        badDetail ||= `attr ${name}`;
        break;
      }
      if (NUMERIC_ATTRS.has(name) && !/^-?\d+(?:\.\d+)?$/.test(value)) {
        numericOk = false;
        badDetail ||= `${name}=${value}`;
      }
      if (name === 'dy' && !/^-?\d+(?:\.\d+)?(?:em)?$/.test(value)) {
        numericOk = false;
        badDetail ||= `dy=${value}`;
      }
      if (name === 'transform' && !/^(?:translate\(-?\d+(?:\.\d+)? -?\d+(?:\.\d+)?\)(?: scale\(\d+(?:\.\d+)?\))?)$/.test(value)) {
        numericOk = false;
        badDetail ||= `transform=${value}`;
      }
      if ((name === 'fill' || name === 'stroke') && !ALLOWED_PAINTS.has(value)) {
        paintsOk = false;
        badDetail ||= `${name}=${value}`;
      }
      if (name === 'font-family' && value !== FONT) {
        attrsOk = false;
        badDetail ||= `font=${value}`;
      }
    }
  }
  check(`${label}: only allowlisted attributes`, attrsOk && numericOk, badDetail);
  check(`${label}: finite safe numbers and transforms`, numericOk && !svg.includes('NaN') && !svg.includes('Infinity'));
  check(`${label}: allowlisted high-contrast print palette only`, paintsOk, badDetail);
  check(`${label}: no unescaped ampersands`, !/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(svg));
  check(`${label}: white paper background`, svg.includes('fill="#ffffff"'));
  check(`${label}: exact fictional-model disclaimer`, svg.includes(SYNTHETIC_FLOOR_DISCLAIMER));
  check(`${label}: exact modeled-links causation note`, svg.includes(SYNTHETIC_FLOOR_ROUTE_NOTE));
  check(`${label}: accessible title and desc`, /<title>[^<]+<\/title>/.test(svg) && /<desc>[^<]+<\/desc>/.test(svg));
}

let currentRequest: unknown = null;
function render(label: string, request: unknown): string {
  currentRequest = request;
  const svg = buildSyntheticFloorSvg(request);
  validateSvg(label, svg);
  return svg;
}

function expectedPolylines(pieces: readonly (readonly Point2[])[]): string[] {
  return pieces.map((piece) =>
    piece
      .map((point) => {
        const x = point.x.toFixed(2).replace(/\.?0+$/, '');
        const y = point.y.toFixed(2).replace(/\.?0+$/, '');
        return `${x === '-0' ? '0' : x},${y === '-0' ? '0' : y}`;
      })
      .join(' '),
  );
}

function svgPolylines(svg: string): string[] {
  return [...svg.matchAll(/<polyline points="([^"]+)"[^>]*stroke="#111111"/g)].map((match) => match[1]);
}

const MODELS: Array<{ variant: 'meridian' | 'tower'; model: BuildingModel; catalog: readonly BuildingEvidenceEvent[] }> = [
  { variant: 'meridian', model: BUILDING_MODEL, catalog: DEMO_BUILDING_EVENTS },
  { variant: 'tower', model: TOWER_MODEL, catalog: TOWER_DEMO_EVENTS },
];

check('fixed safe filename', SYNTHETIC_FLOOR_FILE_NAME === 'threatscope-synthetic-floor.svg');
check('exact disclaimer constant', SYNTHETIC_FLOOR_DISCLAIMER === 'Fictional synthetic model · not observed telemetry · not a real facility plan');
check('exact modeled-links note constant', SYNTHETIC_FLOOR_ROUTE_NOTE === 'illustrative modeled links, not proof of causation');

// Every plain floor of both canonical models: exact content, schema, no IDs, no route lines.
for (const { variant, model, catalog } of MODELS) {
  for (const [index, floor] of model.floors.entries()) {
    const label = `${variant} ${floor.shortName} plain`;
    const svg = render(label, { variant, floorId: floor.id });
    check(`${label}: model name, floor purpose and relative index shown`, svg.includes(escapeXml(model.name)) && svg.includes(escapeXml(floor.name)) && svg.includes(`Relative floor ${index + 1} of ${model.floors.length}`));
    check(`${label}: accessible title names model and floor`, svg.includes(`<title>`) && svg.includes(escapeXml(model.name)) && svg.includes(escapeXml(floor.name)));
    const layout = layoutFloor(model, floor.id);
    const missingRooms = layout.rooms.filter((room) => {
      if (room.label) return !room.label.lines.every((line) => svg.includes(escapeXml(line)));
      return !svg.includes(escapeXml(room.name));
    });
    check(`${label}: every canonical room name is legible (labels or room key)`, missingRooms.length === 0 && svg.includes('Room key:'), missingRooms.map((r) => r.name).join(', '));
    check(`${label}: plain floor has no route polyline and honest legend`, !svg.includes('<polyline') && svg.includes('No synthetic route overlay active'));
    const deviceNamesLeaked = floor.rooms.flatMap((room) => room.devices).filter((device) => svg.includes(device.name));
    check(`${label}: no device names or identifiers leaked`, deviceNamesLeaked.length === 0, deviceNamesLeaked.map((d) => d.name).slice(0, 3).join(', '));
    const eventStrings = catalog.flatMap((event) => [event.id, event.title, event.summary, event.route?.routeId ?? '']);
    check(`${label}: no catalog record, title, summary or route id leaked`, eventStrings.every((value) => !value || !svg.includes(value)));
    check(`${label}: no link or model ids leaked`, model.links.every((link) => !svg.includes(link.id) && !svg.includes(link.name)) && !svg.includes(model.id) && !svg.includes(model.title));
    check(`${label}: amp-less raw floor name does not appear unescaped`, !floor.name.includes('&') || svg.includes(escapeXml(floor.name)));
  }
}

// Escaping in canonical text (floor purpose has an ampersand).
{
  const receptionFloor = TOWER_MODEL.floors[0];
  const svg = buildSyntheticFloorSvg({ variant: 'tower', floorId: receptionFloor.id });
  check('canonical ampersand text is XML-escaped', svg.includes('Reception &amp; Meeting') || svg.includes(escapeXml(receptionFloor.name)));
}

// Strict variant / floor / room / device / route validation fails closed.
{
  const towerFloor = TOWER_MODEL.floors[9];
  const towerRoom = towerFloor.rooms[0];
  const towerDevice = towerRoom.devices[0];
  const meridianFloor = BUILDING_MODEL.floors[0];
  const meridianRoom = meridianFloor.rooms[0];
  const meridianDevice = meridianRoom.devices[0];
  const towerRoute0 = TOWER_DEMO_EVENTS[0].route!.routeId;
  const towerRoute1 = TOWER_DEMO_EVENTS[1].route!.routeId;
  const meridianRoute0 = DEMO_BUILDING_EVENTS[0].route!.routeId;
  const validTower = { variant: 'tower', floorId: towerFloor.id };

  check('request must be a plain object', [null, undefined, 'tower', 7, [], [validTower]].every((bad) => throws(() => buildSyntheticFloorSvg(bad))));
  check('unknown/malformed variant is rejected even though schematicProfile falls back', schematicProfile('unknown').variant === 'meridian' && ['unknown', 'Meridian', 'TOWER', '', 7, null, {}, []].every((variant) => throws(() => buildSyntheticFloorSvg({ ...validTower, variant }))));
  check('missing/unknown/cross-model/malformed floor is rejected', [undefined, null, '', 7, 'demo-building-floor-0', 'missing-floor', {}].every((floorId) => throws(() => buildSyntheticFloorSvg({ variant: 'tower', floorId }))));
  check('unknown/cross-model/malformed room is rejected', ['', 7, 'missing-room', meridianRoom.id, { id: towerRoom.id }].every((roomId) => throws(() => buildSyntheticFloorSvg({ ...validTower, roomId }))));
  check('absent/null optional room is treated as no room selection', !throws(() => buildSyntheticFloorSvg({ ...validTower, roomId: undefined })) && !throws(() => buildSyntheticFloorSvg({ ...validTower, roomId: null })));
  check('room on another floor of the same model is rejected', throws(() => buildSyntheticFloorSvg({ variant: 'tower', floorId: towerFloor.id, roomId: TOWER_MODEL.floors[8].rooms[0].id })));
  check('unknown/cross-model/malformed device is rejected', ['', 7, 'missing-device', meridianDevice.id, [towerDevice.id]].every((deviceId) => throws(() => buildSyntheticFloorSvg({ ...validTower, deviceId }))));
  check('absent/null optional device is treated as no device selection', !throws(() => buildSyntheticFloorSvg({ ...validTower, deviceId: undefined })) && !throws(() => buildSyntheticFloorSvg({ ...validTower, deviceId: null })));
  check('device on another floor is rejected (no wrong-floor selection)', throws(() => buildSyntheticFloorSvg({ variant: 'tower', floorId: towerFloor.id, deviceId: TOWER_MODEL.floors[8].rooms[0].devices[0].id })));
  check('device in a different room than the selected room is rejected', throws(() => buildSyntheticFloorSvg({ variant: 'tower', floorId: towerFloor.id, roomId: towerRoom.id, deviceId: towerFloor.rooms[1].devices[0].id })));
  check('unknown/cross-model/malformed route id is rejected', ['', 7, 'missing-route', 'demo-building-route-unknown', meridianRoute0, { routeId: towerRoute0 }].every((routeId) => throws(() => buildSyntheticFloorSvg({ ...validTower, routeId }))));
  check('absent/null optional route is treated as no route overlay', !throws(() => buildSyntheticFloorSvg({ ...validTower, routeId: undefined })) && !throws(() => buildSyntheticFloorSvg({ ...validTower, routeId: null })));
  check('valid same-floor ids are accepted', !throws(() => buildSyntheticFloorSvg({ variant: 'tower', floorId: towerFloor.id, roomId: towerRoom.id, deviceId: towerDevice.id, routeId: towerRoute0 })));
  check('route not on this floor is still a valid explicit fixture (text-only)', !throws(() => buildSyntheticFloorSvg({ ...validTower, routeId: towerRoute1 })));
  check('unknown extra request fields are ignored without leaking', (() => {
    const cleanRequest = { variant: 'tower', floorId: towerFloor.id, roomId: towerRoom.id, deviceId: towerDevice.id };
    const clean = buildSyntheticFloorSvg(cleanRequest);
    const poisoned = buildSyntheticFloorSvg({
      ...cleanRequest,
      title: 'SENTINEL_TITLE',
      name: 'SENTINEL_NAME',
      userText: '<script>alert("SENTINEL")</script>',
      snapshot: { roomName: 'SENTINEL_ROOM', deviceName: 'SENTINEL_DEVICE', points: [[1, 2], [3, 4]] },
      routePieces: [[{ x: 0, y: 0 }, { x: 500, y: 500 }]],
      severity: 'critical',
      href: 'https://evil.example/SENTINEL',
      nested: { token: 'SENTINEL_SECRET' },
    });
    return poisoned === clean && !poisoned.includes('SENTINEL') && !poisoned.includes('evil.example') && !poisoned.includes('<script');
  })());
}

// Tower cross-floor fixture: L9 floor cable + continuation, L8 text-only, L0 arrival text-only.
{
  const event = TOWER_DEMO_EVENTS[1];
  const routeId = event.route!.routeId;
  const resolved = resolveEvidence(event, TOWER_MODEL, TOWER_DEMO_EVENTS);
  check('tower cross-floor fixture resolves canonically', isTrustedRoute(resolved));

  const floor9 = findFloor(TOWER_MODEL, 'demo-building-tower-floor-9')!;
  const view9 = routeViewForFloor(TOWER_MODEL, floor9, resolved);
  const svg9 = render('tower L9 cross-floor', { variant: 'tower', floorId: floor9.id, routeId });
  check('tower L9 route draws exactly the canonical floor-level segment(s)', view9.pieces.length === 1 && JSON.stringify(svgPolylines(svg9)) === JSON.stringify(expectedPolylines(view9.pieces)), JSON.stringify({ canonical: expectedPolylines(view9.pieces), drawn: svgPolylines(svg9) }));
  check('tower L9 route shows canonical continuation + severity + causation note', svg9.includes('Continues down to L0 via riser') && svg9.includes('severity: high') && svg9.includes('1 depicted floor-level cable segment') && svg9.includes('cross-floor continuation is text only'));
  check('tower L9 exported bytes leak no route id or record', !svg9.includes(routeId) && !svg9.includes(event.id) && !svg9.includes(event.title) && !svg9.includes(event.summary));

  const floor8 = findFloor(TOWER_MODEL, 'demo-building-tower-floor-8')!;
  const view8 = routeViewForFloor(TOWER_MODEL, floor8, resolved);
  const svg8 = render('tower L8 continuation only', { variant: 'tower', floorId: floor8.id, routeId });
  check('tower L8 intermediate floor invents no cable', view8.pieces.length === 0 && svgPolylines(svg8).length === 0 && !svg8.includes('<polyline'));
  check('tower L8 shows truthful text-only continuation', svg8.includes('Continues from L9 to L0 via riser') && svg8.includes('No floor-level cable segment is depicted on L8') && svg8.includes('text-only continuation'));

  const floor0 = findFloor(TOWER_MODEL, 'demo-building-tower-floor-0')!;
  const view0 = routeViewForFloor(TOWER_MODEL, floor0, resolved);
  const svg0 = render('tower L0 arrival', { variant: 'tower', floorId: floor0.id, routeId });
  check('tower L0 arrival invents no cross-riser cable', view0.pieces.length === 0 && !svg0.includes('<polyline'));
  check('tower L0 arrival shows honest continuation note', svg0.includes('Arrives from L9 via riser') && svg0.includes('No floor-level cable segment is depicted on L0'));

  const offFloorEvent = TOWER_DEMO_EVENTS[2];
  const offResolved = resolveEvidence(offFloorEvent, TOWER_MODEL, TOWER_DEMO_EVENTS);
  const offFloor = findFloor(TOWER_MODEL, 'demo-building-tower-floor-0')!;
  const offView = routeViewForFloor(TOWER_MODEL, offFloor, offResolved);
  const offSvg = render('tower L0 route not on floor', { variant: 'tower', floorId: offFloor.id, routeId: offFloorEvent.route!.routeId });
  check('route outside the floor is text-only and does not draw or invent', offView.onFloor === false && offView.pieces.length === 0 && !offSvg.includes('<polyline') && offSvg.includes('No depicted device or cable from this synthetic route is on L0') && offSvg.includes('does not touch L0'));
}

// Meridian cross-floor and same-floor fixtures: exact canonical pieces, both arrival and departure wording.
{
  const crossEvent = DEMO_BUILDING_EVENTS[2];
  const crossResolved = resolveEvidence(crossEvent, BUILDING_MODEL, DEMO_BUILDING_EVENTS);
  check('Meridian cross-floor fixture resolves canonically', isTrustedRoute(crossResolved));

  const floor1 = findFloor(BUILDING_MODEL, 'demo-building-floor-1')!;
  const view1 = routeViewForFloor(BUILDING_MODEL, floor1, crossResolved);
  const svg1 = render('meridian L1 cross-floor', { variant: 'meridian', floorId: floor1.id, routeId: crossEvent.route!.routeId });
  check('Meridian L1 draws exact canonical pieces', view1.pieces.length >= 1 && JSON.stringify(svgPolylines(svg1)) === JSON.stringify(expectedPolylines(view1.pieces)));
  check('Meridian L1 shows continues-up continuation', svg1.includes('Continues up to L2 via riser') && svg1.includes('severity: high'));

  const floor2 = findFloor(BUILDING_MODEL, 'demo-building-floor-2')!;
  const view2 = routeViewForFloor(BUILDING_MODEL, floor2, crossResolved);
  const svg2 = render('meridian L2 arrival', { variant: 'meridian', floorId: floor2.id, routeId: crossEvent.route!.routeId });
  check('Meridian L2 draws exact canonical pieces', view2.pieces.length >= 1 && JSON.stringify(svgPolylines(svg2)) === JSON.stringify(expectedPolylines(view2.pieces)));
  check('Meridian L2 shows arrives-from continuation', svg2.includes('Arrives from L1 via riser'));

  const floor0 = findFloor(BUILDING_MODEL, 'demo-building-floor-0')!;
  const view0 = routeViewForFloor(BUILDING_MODEL, floor0, crossResolved);
  const svg0 = render('meridian L0 off-route', { variant: 'meridian', floorId: floor0.id, routeId: crossEvent.route!.routeId });
  check('Meridian L0 outside route invents nothing', view0.onFloor === false && view0.pieces.length === 0 && !svg0.includes('<polyline') && svg0.includes('No depicted device or cable from this synthetic route is on L0'));

  const sameEvent = DEMO_BUILDING_EVENTS[1];
  const sameResolved = resolveEvidence(sameEvent, BUILDING_MODEL, DEMO_BUILDING_EVENTS);
  const sameView = routeViewForFloor(BUILDING_MODEL, floor0, sameResolved);
  const sameSvg = render('meridian L0 same-floor route', { variant: 'meridian', floorId: floor0.id, routeId: sameEvent.route!.routeId });
  check('Meridian L0 same-floor route draws exact canonical pieces', sameView.pieces.length >= 1 && JSON.stringify(svgPolylines(sameSvg)) === JSON.stringify(expectedPolylines(sameView.pieces)));
  check('same-floor route has no cross-floor continuation wording', sameView.continuation === null && !sameSvg.includes('Continues ') && !sameSvg.includes('Arrives from') && sameSvg.includes('Only the validated floor-level cable segment is drawn.'));
}

// Selected room/device context: validated same-floor highlight + generic symbol only, never names or wrong floor.
{
  const floor9 = TOWER_MODEL.floors[9];
  const room = floor9.rooms[0];
  const device = room.devices[0];
  const routeId = TOWER_DEMO_EVENTS[3].route!.routeId;
  const withContext = render('tower L9 selected context', {
    variant: 'tower',
    floorId: floor9.id,
    roomId: room.id,
    deviceId: device.id,
    routeId,
  });
  check('selected room is highlighted and named in safe display text only', withContext.includes(`Selected room: ${escapeXml(room.name)}`) && withContext.includes('fill="#e2f1ea"') && withContext.includes(`Selected room — ${escapeXml(room.name)}`));
  check('selected device uses generic kind and ring only, never device name/id', withContext.includes('Selected device: Router (generic symbol ringed)') && withContext.includes('Selected device — generic router symbol ringed') && !withContext.includes(device.name) && !withContext.includes(device.id));
  check('selected device draws selection ring in ink-independent stroke', withContext.includes('stroke="#0f5c46" stroke-width="2.4"'));

  const roomOnly = render('tower L9 selected room only', { variant: 'tower', floorId: floor9.id, roomId: room.id });
  check('room-only selection highlights room and has no selected-device wording', roomOnly.includes(`Selected room: ${escapeXml(room.name)}`) && !roomOnly.includes('Selected device'));

  const deviceOnly = render('tower L9 selected device only', { variant: 'tower', floorId: floor9.id, deviceId: device.id });
  check('device-only selection highlights its room and generic device symbol', deviceOnly.includes(`Selected room: ${escapeXml(room.name)}`) && deviceOnly.includes(`Selected device: ${device.kind === 'router' ? 'Router' : ''}`) && !deviceOnly.includes(device.name));

  const wrongFloor = { variant: 'tower', floorId: TOWER_MODEL.floors[0].id, roomId: room.id, deviceId: device.id };
  check('wrong-floor selection fails closed rather than highlighting another floor', throws(() => buildSyntheticFloorSvg(wrongFloor)));
}

// Cross-model route rejection (route id belongs to Meridian, requested on Tower, and vice versa).
{
  const towerFloor = TOWER_MODEL.floors[0];
  const meridianFloor = BUILDING_MODEL.floors[0];
  check('Meridian route id rejected on Tower', throws(() => buildSyntheticFloorSvg({ variant: 'tower', floorId: towerFloor.id, routeId: DEMO_BUILDING_EVENTS[0].route!.routeId })));
  check('Tower route id rejected on Meridian', throws(() => buildSyntheticFloorSvg({ variant: 'meridian', floorId: meridianFloor.id, routeId: TOWER_DEMO_EVENTS[0].route!.routeId })));
}

if (failures > 0) throw new Error(`${failures} synthetic floor figure check(s) failed`);
console.log('all synthetic floor figure checks passed');
