import { parseReplayLink, stripReplayParams, withoutReplayLink } from './replayLink';

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

// Deep link parsing
eq(parseReplayLink('?replay=demo&at=32'), { demo: true, at: 32 }, 'demo with at');
eq(parseReplayLink('?replay=demo'), { demo: true, at: null }, 'demo without at');
eq(parseReplayLink('?at=0&replay=demo'), { demo: true, at: 0 }, 'zero at is valid');
eq(parseReplayLink('?replay=demo&at=abc'), { demo: true, at: null }, 'non-numeric at ignored');
eq(parseReplayLink('?replay=demo&at=-4'), { demo: true, at: null }, 'negative at ignored');
eq(parseReplayLink('?replay=history&at=12'), { demo: false, at: 12 }, 'other replay value is not the demo link');
eq(parseReplayLink(''), { demo: false, at: null }, 'no query');

// Parameter cleanup keeps unrelated parameters
eq(stripReplayParams('?replay=demo&at=32'), '', 'strips both params');
eq(stripReplayParams('?foo=1&replay=demo&bar=2&at=32'), '?foo=1&bar=2', 'keeps others in order');
eq(stripReplayParams('?foo=1'), '?foo=1', 'untouched when no replay params');
eq(stripReplayParams(''), '', 'empty search stays empty');

// URL cleanup keeps path, other params and hash
eq(withoutReplayLink('https://app.example/?replay=demo&at=12#/space/room'), '/#/space/room', 'deep link stripped');
eq(withoutReplayLink('https://app.example/?x=1&replay=demo&at=12#/space/room'), '/?x=1#/space/room', 'other params kept');
eq(withoutReplayLink('https://app.example/#/'), '/#/', 'no query untouched');
eq(withoutReplayLink('/?replay=demo#/space/room'), '/#/space/room', 'relative input');

console.log('replayLink: ok');
