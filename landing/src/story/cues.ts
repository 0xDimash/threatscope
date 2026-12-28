import { EVENTS } from '../data';
import { layerCount, revealAt } from './track';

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
  if (revealAt(previous.s) < 0.5 && revealAt(s) >= 0.5 && s > previous.s) return 'reveal';
  if (forward(0.67)) return 'rise';
  if (forward(7.02)) return 'rewind';
  if (forward(7.6)) return 'return';
  if (layerCount(s) > layerCount(previous.s)) return 'layer';
  // Clock changes during camera transitions and rewinds are not new events.
  if (s < previous.s || (s >= 7 && s < 8.95) || previous.clock < 0 || clock <= previous.clock ||
      clock - previous.clock > 4 || (previous.s < 8.95 && s >= 8.95)) return;
  return markers.find(m => previous.clock < m.at && clock >= m.at)?.cue;
}

export function cueTracker() {
  let last: Position | undefined;
  let next = 0;
  const recent = new Map<string, number>();
  return (position: Position, now: number): Cue | undefined => {
    const cue = last && crossing(last, position);
    last = position;
    if (!cue || now < next) return;
    // Debounce each destination and plate separately. Neighboring arrivals
    // can be less than 200 ms apart at a normal scroll speed.
    const key = cue === 'hop' ? 'hop-' + markers.findIndex(m => m.at > position.clock)
      : cue === 'layer' ? 'layer-' + layerCount(position.s) : cue;
    if (now < (recent.get(key) ?? 0)) return;
    recent.set(key, now + 1.6);
    next = now + (cue === 'hop' || cue === 'layer' ? 0.10 : 0.32);
    return cue;
  };
}
