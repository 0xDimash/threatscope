/**
 * Tests for the connection rules and API messages. Plain script that throws on failure. Run from `frontend/`:
 *   node_modules/.bin/esbuild src/ui/connectionState.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import { describeStatus, detailOf, isTransportError } from './apiMessages';
import {
  OFFLINE_AFTER_MS, REPLAY_PENDING_TEXT, chipFor, emptyEventsText, linkFor, liveBadge, replayEmptyText, type Link,
} from './connectionState';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}\n     got      ${a}\n     expected ${e}`);
  }
}

// link
check('open feed is live', linkFor({ feed: 'open', apiUp: null, downMs: 0 }), 'live');
check('open feed wins over a stale probe', linkFor({ feed: 'open', apiUp: false, downMs: 99999 }), 'live');
check('feed lost, API not probed yet: reconnecting', linkFor({ feed: 'closed', apiUp: null, downMs: 300 }), 'reconnecting');
check('feed lost, API answers: reconnecting however long', linkFor({ feed: 'closed', apiUp: true, downMs: 60000 }), 'reconnecting');
check('feed lost, API silent, still early: reconnecting', linkFor({ feed: 'closed', apiUp: false, downMs: OFFLINE_AFTER_MS - 1 }), 'reconnecting');
check('feed lost, API silent for a while: offline', linkFor({ feed: 'closed', apiUp: false, downMs: OFFLINE_AFTER_MS }), 'offline');
check('connecting counts as down', linkFor({ feed: 'connecting', apiUp: false, downMs: OFFLINE_AFTER_MS + 1 }), 'offline');

// every state has its own words and glyph (text plus shape, never colour alone)
const links: Link[] = ['live', 'reconnecting', 'offline'];
const chips = links.map((l) => chipFor(l, true));
check('three distinct labels', new Set(chips.map((c) => c.label)).size, 3);
check('three distinct glyphs', new Set(chips.map((c) => c.glyph)).size, 3);
check('every chip has text and a hint', chips.every((c) => c.label.length > 0 && c.hint.length > 0), true);
check('first connect says CONNECTING', chipFor('reconnecting', false).label, 'CONNECTING');
check('a lost connection says RECONNECTING', chipFor('reconnecting', true).label, 'RECONNECTING');
check('replay badge never says plain LIVE while down', [liveBadge('live'), liveBadge('reconnecting'), liveBadge('offline')], ['LIVE', 'LIVE · RECONNECTING', 'LIVE · OFFLINE']);
check('feed chip says CONNECTED, so LIVE is reserved for the data mode', chipFor('live', true).label, 'CONNECTED');
check('empty text differs per state', new Set(links.map(emptyEventsText)).size, 3);
check('a frozen feed never reads as "no events"', emptyEventsText('reconnecting').startsWith('No events yet'), false);
check('replay empty text separates demo and history', replayEmptyText('demo') !== replayEmptyText('history'), true);
check('history empty text suggests a longer window or Demo', replayEmptyText('history').includes('Demo'), true);
check('paused replay before the first event says how to start', REPLAY_PENDING_TEXT.includes('play') && REPLAY_PENDING_TEXT.includes('scrub'), true);

// messages
check('detail is pulled from an ApiError message', detailOf('POST /api/spaces failed with HTTP 422: unknown asset_id: x'), 'unknown asset_id: x');
check('no detail gives empty', detailOf('GET /api/state failed with HTTP 500'), '');
check('404', describeStatus(404, 'x', 'save'), 'That space no longer exists on the server.');
check('409', describeStatus(409, 'x', 'save'), 'The server already has a space with that id.');
check('422 keeps the server detail', describeStatus(422, 'POST /a failed with HTTP 422: unknown asset_id: z', 'save'), 'The server rejected this layout: unknown asset_id: z');
check('422 without detail', describeStatus(422, 'POST /a failed with HTTP 422', 'save'), 'The server rejected this layout.');
check('5xx says nothing changed and no path or method', describeStatus(503, 'PUT /api/spaces/x failed with HTTP 503', 'save the space').includes('/api'), false);
check('5xx wording', describeStatus(500, 'x', 'save the space'), 'The server had a problem (HTTP 500), so it could not save the space. Nothing was changed; try again in a moment.');
check('401', describeStatus(401, 'x', 'save the space'), 'The server refused to save the space (HTTP 401).');
check('unknown status still a sentence', describeStatus(418, 'x', 'save the space'), 'The server could not save the space (HTTP 418).');

// transport vs bad answer
check('fetch failure is transport', isTransportError(new TypeError('Failed to fetch')), true);
check('timeout is transport', isTransportError(Object.assign(new Error('t'), { name: 'TimeoutError' })), true);
check('abort is transport', isTransportError(Object.assign(new Error('t'), { name: 'AbortError' })), true);
check('bad JSON is not transport', isTransportError(new SyntaxError('Unexpected token')), false);
check('null is not transport', isTransportError(null), false);

if (failures > 0) {
  throw new Error(`${failures} connection test(s) failed`);
}
console.log('all passed');
