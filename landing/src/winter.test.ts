import { isWinterCelebration } from './winter';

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
