import { EVENTS } from '../data';

type Cue = 'reveal' | 'rise' | 'mail' | 'access' | 'hop' | 'exit' | 'lock' | 'rewind' | 'return' | 'layer';

interface Position { s: number; clock: number }

// One accent per change of phase. Internal hops follow the first visit to each device.
const destinations = new Set<string>();
const phases: Record<string, Cue> = {
  phishing: 'mail', credential_attack: 'access', lateral_movement: 'hop',
  data_exfiltration: 'exit', ransomware: 'lock',
};
const markers = EVENTS.flatMap(e => {
  const cue = phases[e.type];
  const key = cue === 'hop' ? e.dstAsset : cue;
  if (!cue || destinations.has(key)) return [];
  destinations.add(key);
  return [{ at: e.t, cue }];
});

export function crossing(previous: Position, current: Position): Cue | undefined {
  const { s, clock } = current;
  const forward = (at: number) => previous.s < at && s >= at;
  // Anchor jumps and reduced-motion cuts should not play the intervening story.
  if (Math.abs(s - previous.s) > 0.65) return;
  if (forward(0.28)) return 'reveal';
  if (forward(0.67)) return 'rise';
  if (forward(7.02)) return 'rewind';
  if (forward(7.56)) return 'return';
  if ([8.13, 8.24, 8.35, 8.46].some(forward)) return 'layer';
  // Clock changes during camera transitions and rewinds are not new events.
  if ((s >= 7 && s < 8.95) || previous.clock < 0 || clock <= previous.clock ||
      clock - previous.clock > 4 || (previous.s < 8.95 && s >= 8.95)) return;
  return markers.find(m => previous.clock < m.at && clock >= m.at)?.cue;
}

export function cueTracker() {
  let last: Position | undefined;
  let next = 0;
  const recent = new Map<Cue, number>();
  return (position: Position, now: number): Cue | undefined => {
    const cue = last && crossing(last, position);
    last = position;
    if (!cue || now < next || now < (recent.get(cue) ?? 0)) return;
    // Resist jitter at a scroll boundary without losing the next distinct accent.
    const short = cue === 'hop' || cue === 'layer';
    recent.set(cue, now + (short ? 0.23 : 1.6));
    next = now + (short ? 0.2 : 0.32);
    return cue;
  };
}
