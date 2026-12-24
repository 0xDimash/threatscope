import { crossing, cueTracker } from './cues';
import { clockAt } from './track';

const check = (ok: boolean, what: string): void => { if (!ok) throw new Error(what); };
const at = (s: number) => ({ s, clock: clockAt(s) });
const replay = (clock: number) => ({ s: 9.5, clock });
const track = cueTracker();
check(!track(replay(7), 0), 'enabling sound must not play past alerts');
check(track(replay(8), 1) === 'mail', 'first phishing message');
check(!track(replay(7.9), 1.5) && !track(replay(8), 1.6), 'scrubber jitter');
check(!crossing(replay(8), replay(9)), 'duplicate phishing event');
check(!crossing(replay(12), replay(49)), 'ignore a large seek');
check(!crossing(at(0), at(8)), 'ignore an anchor jump');
check(!crossing(at(8.93), at(8.96)), 'entering the interactive view');
const cues = [];
for (let i = 1; i < 900; i++) {
  const cue = crossing(at((i - 1) / 100), at(i / 100));
  if (cue) cues.push(cue);
}
for (const name of ['reveal', 'rise', 'mail', 'access', 'exit', 'lock', 'rewind', 'return']) {
  check(cues.filter(c => c === name).length === 1, name + ' should sound once');
}
check(cues.filter(c => c === 'hop').length === 4, 'one hop per new destination');
check(cues.filter(c => c === 'layer').length === 4, 'four plates');

check(crossing(at(7.59), at(7.6)) === 'return', 'return ping at the end of the rewind');
check(!crossing(at(7.6), at(7.57)), 'no incident alerts when scrolling back through rewind');
check(!crossing({ s: 8.94, clock: 35.9 }, { s: 8.96, clock: 36.1 }), 'no phantom event on entering replay');
check(!crossing(replay(36.2), replay(35.9)), 'no outgoing alert on backwards seek');
for (const [time, cue] of [[8, 'mail'], [13, 'access'], [23, 'hop'], [26, 'hop'], [31, 'hop'],
  [32.5, 'hop'], [36, 'exit'], [43, 'lock']] as const) {
  check(crossing(replay(time - 0.05), replay(time)) === cue, cue + ' at wire arrival ' + time);
}

const fast = cueTracker();
fast(replay(30.9), 0);
check(fast(replay(31), 0.02) === 'hop', 'first of two close arrivals');
check(fast(replay(32.5), 0.17) === 'hop', 'second destination gets its own accent');
fast(replay(32.4), 0.3);
check(!fast(replay(32.5), 0.5), 'no repeated accent for the same destination');
const plates = cueTracker();
plates(at(7.89), 0);
for (const [i, s] of [7.91, 8.15, 8.25, 8.35].entries()) {
  check(plates(at(s), 0.15 * i) === 'layer', 'distinct plate ' + i);
}
