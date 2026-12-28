import { buildGarland, isWinterCelebration } from './winter';

function check(date: Date, expected: boolean): void {
  if (isWinterCelebration(date) !== expected) throw new Error(`Incorrect winter season at ${date.toDateString()}`);
}

check(new Date(2026, 11, 19), false);
check(new Date(2026, 11, 20), true);
check(new Date(2026, 11, 29), true);
check(new Date(2027, 0, 1), true);
check(new Date(2027, 0, 7), true);
check(new Date(2027, 0, 8), false);
check(new Date(2027, 5, 15), false);

const { wire, lights } = buildGarland();
if (!wire.startsWith('M0.0 8Q') || lights.length !== 12) throw new Error('Unexpected garland layout');
for (const light of lights) {
  if (light.x < 0 || light.x > 1000 || light.y < 0 || light.y > 100) throw new Error(`Garland light out of bounds at ${light.x},${light.y}`);
}
