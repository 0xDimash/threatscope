import { createPointerGestureGuard, GESTURE_SLOP_PX } from './pointerGesture';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    console.error(`FAIL ${name}: expected ${String(expected)}, got ${String(actual)}`);
    failures += 1;
  }
}

const pt = (x: number, y: number, extra: Record<string, unknown> = {}) => ({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y, ...extra });

// Normal tap/click selects.
{
  const g = createPointerGestureGuard();
  g.pointerDown(pt(100, 100));
  g.pointerUp(pt(100, 100));
  check('tap picks', g.shouldPick(), true);
}
// Small tremor within the 6 px slop still selects.
{
  const g = createPointerGestureGuard();
  g.pointerDown(pt(100, 100));
  g.pointerUp(pt(104, 103)); // 5 px
  check('5 px tremor still picks', g.shouldPick(), true);
}
// 80 px drag suppresses the click that follows.
{
  const g = createPointerGestureGuard();
  g.pointerDown(pt(100, 100));
  g.pointerUp(pt(180, 100));
  check('80 px drag suppresses click', g.shouldPick(), false);
  // The next clean tap works again.
  g.pointerDown(pt(50, 50));
  g.pointerUp(pt(50, 50));
  check('tap after drag picks', g.shouldPick(), true);
}
// Threshold boundary: 6 px allowed, 7 px suppressed.
{
  const g = createPointerGestureGuard();
  check('slop default is 6', GESTURE_SLOP_PX, 6);
  g.pointerDown(pt(0, 0));
  g.pointerUp(pt(6, 0));
  check('6 px allowed', g.shouldPick(), true);
  g.pointerDown(pt(0, 0));
  g.pointerUp(pt(7, 0));
  check('7 px suppressed', g.shouldPick(), false);
}
// pointercancel suppresses any following click.
{
  const g = createPointerGestureGuard();
  g.pointerDown(pt(10, 10));
  g.pointerCancel();
  check('cancelled pointer suppresses click', g.shouldPick(), false);
  g.pointerDown(pt(10, 10));
  g.pointerUp(pt(10, 10));
  check('tap after cancel picks', g.shouldPick(), true);
}
// Second touch (pinch) suppresses even when the primary finger barely moved.
{
  const g = createPointerGestureGuard();
  g.pointerDown(pt(100, 100));
  g.pointerDown(pt(200, 100, { pointerId: 2, isPrimary: false }));
  g.pointerUp(pt(101, 100));
  check('multi-touch suppresses click', g.shouldPick(), false);
}
// Non-primary finger lifting first does not clear the primary tracking or allow a pick.
{
  const g = createPointerGestureGuard();
  g.pointerDown(pt(100, 100));
  g.pointerDown(pt(200, 100, { pointerId: 2, isPrimary: false }));
  g.pointerUp(pt(200, 100, { pointerId: 2, isPrimary: false }));
  g.pointerUp(pt(100, 100));
  check('multi-touch lifts suppress click', g.shouldPick(), false);
}
// Right mouse button down is ignored and does not arm a pick.
{
  const g = createPointerGestureGuard();
  g.pointerDown(pt(10, 10, { button: 2 }));
  g.pointerUp(pt(10, 10, { button: 2 }));
  check('secondary button does not pick', g.shouldPick(), false);
}
// A click without a tracked pointerdown (keyboard/programmatic) still works.
{
  const g = createPointerGestureGuard();
  check('programmatic click allowed', g.shouldPick(), true);
}
// Stray pointerup (after leaving the canvas) suppresses the following click.
{
  const g = createPointerGestureGuard();
  g.pointerUp(pt(20, 20));
  check('stray pointerup suppresses pick', g.shouldPick(), false);
}
// reset clears a pending suppression (route leave).
{
  const g = createPointerGestureGuard();
  g.pointerDown(pt(0, 0));
  g.pointerCancel();
  g.reset();
  check('reset clears suppression', g.shouldPick(), true);
}

if (failures > 0) throw new Error(`${failures} pointerGesture assertion(s) failed`);
console.log('pointerGesture: ok');
