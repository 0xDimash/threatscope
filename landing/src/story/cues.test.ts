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
