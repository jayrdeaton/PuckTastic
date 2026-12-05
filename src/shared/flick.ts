import { computeAimVector } from '@tastic/input'

// A flick shot (moved out of Box Hockey, 2026-12-03, for Disc Hockey too): a swipe whose release
// speed is the shot's power, along the swipe. Box Hockey's constants re-export these.

// Release speed (points per second, the gesture handler's own velocity) at which a shot maxes out.
// Retuned down from 2200: a firm, deliberate flick still felt weak. Tune on a device.
export const MAX_FLICK_VELOCITY = 1300
// Release speed below which a flick is too weak to count (ANDed with MIN_SHOOT_DRAG below, so a fast
// jitter and a slow long drag both cancel cleanly instead of firing a limp accidental shot).
export const MIN_FLICK_VELOCITY = 180
// Drag distance (the finger's net displacement from touch-down to release) below which any shot is
// too weak to count. 28 rather than the original 12, which was too tight a target to cancel a shot
// reliably.
export const MIN_SHOOT_DRAG = 28
// A flick has to be a short, decisive gesture: real box hockey doesn't let you "guide" the puck by
// holding the stick against it. A flick still held this long after touch-down fires right then with
// the peak speed it already reached and the drag so far, as if let go; a real release before this
// always wins. It should never read as the shot being refused, only as the swipe's own early energy
// having fired (Box Hockey's, Disc Hockey's too since 2026-12-05). Not yet tuned by feel.
export const MAX_FLICK_GESTURE_MS = 200

// Whether a flick of `dist` px at `speed` points per second counts as a shot.
export function passesFlickShotGate(dist: number, speed: number): boolean {
  return dist >= MIN_SHOOT_DRAG && speed >= MIN_FLICK_VELOCITY
}

// The velocity a flick gives, px per 60 Hz frame, along the swipe and up to maxSpeed at
// MAX_FLICK_VELOCITY; null when it's too weak to count (passesFlickShotGate).
export function flickVelocity(dx: number, dy: number, vx: number, vy: number, maxSpeed: number): { vx: number; vy: number } | null {
  if (!passesFlickShotGate(Math.hypot(dx, dy), Math.hypot(vx, vy))) return null
  const { velocity } = computeAimVector({ x: vx, y: vy }, MAX_FLICK_VELOCITY, maxSpeed)
  return { vx: velocity.x, vy: velocity.y }
}
