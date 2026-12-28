/**
 * Shared canvas gesture guard for room and building scenes: a click only selects a target when
 * the primary pointer travelled at most `slop` CSS pixels between pointerdown and pointerup.
 * Drags (orbit/pan/pinch) and cancelled pointers suppress the synthetic click that follows.
 */
export const GESTURE_SLOP_PX = 6;

export interface GesturePoint {
  pointerId?: number;
  pointerType?: string;
  isPrimary?: boolean;
  button?: number;
  clientX: number;
  clientY: number;
}

export interface PointerGestureGuard {
  pointerDown(point: GesturePoint): void;
  pointerUp(point: GesturePoint): void;
  pointerCancel(): void;
  /** Call from the canvas `click` handler; consumed on every call. */
  shouldPick(): boolean;
  reset(): void;
}

export function createPointerGestureGuard(slop = GESTURE_SLOP_PX): PointerGestureGuard {
  let active: { id: number; x: number; y: number } | null = null;
  let multi = false;
  let suppressClick = false;
  const idOf = (point: GesturePoint): number => point.pointerId ?? 0;

  return {
    pointerDown(point): void {
      // Ignore secondary mouse buttons; touch/pen contacts and the left mouse button are button 0.
      if (point.button !== undefined && point.button !== 0) return;
      const id = idOf(point);
      if (point.isPrimary === false || (active !== null && id !== active.id)) {
        multi = true;
        suppressClick = true;
        return;
      }
      active = { id, x: point.clientX, y: point.clientY };
      multi = false;
      suppressClick = false;
    },
    pointerUp(point): void {
      const id = idOf(point);
      if (!active) {
        suppressClick = true; // pointercancel/leave already ended the gesture
        return;
      }
      if (id !== active.id) {
        multi = true;
        suppressClick = true;
        return;
      }
      const moved = Math.hypot(point.clientX - active.x, point.clientY - active.y);
      if (moved > slop || multi) suppressClick = true;
      active = null;
      multi = false;
    },
    pointerCancel(): void {
      active = null;
      multi = false;
      suppressClick = true;
    },
    shouldPick(): boolean {
      const allow = !suppressClick;
      suppressClick = false;
      return allow;
    },
    reset(): void {
      active = null;
      multi = false;
      suppressClick = false;
    },
  };
}
