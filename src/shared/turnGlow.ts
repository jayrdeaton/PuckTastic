import { cancelAnimation, Easing, SharedValue, withRepeat, withTiming } from 'react-native-reanimated'

// The glow under a piece that's yours to play: Box Hockey's puck (from its board) and, since
// 2026-12-05, Disc Hockey's discs, one look for both (Jay: "shared code and chrome"). A soft halo in
// the rink's own color, swelling and easing back while the piece waits for its player, and holding
// still and a little bigger while it's being aimed. Disc Hockey's board drew its own until then: a
// breathing ring in the seat's color around the side to move, and while a flick was aimed, a black
// ring around the disc and a line the way the finger swiped, which Box Hockey's Flick never drew.

export const TURN_PULSE_MS = 900
// The halo's radius over the piece's: from REST to REST + SWELL and back while waiting, AIMING while
// aimed.
export const TURN_GLOW_REST = 1.3
export const TURN_GLOW_SWELL = 0.35
export const TURN_GLOW_AIMING = 1.45

export function turnGlowColor(dark: boolean): string {
  return dark ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.13)'
}

// The halo's radius for a piece of this radius, at this point of the pulse (0 to 1).
export function turnGlowRadius(radius: number, pulse: number, aiming: boolean): number {
  'worklet'
  return radius * (aiming ? TURN_GLOW_AIMING : TURN_GLOW_REST + pulse * TURN_GLOW_SWELL)
}

// Starts or stops the pulse driving the halo (0 to 1 and back, over and over), from either thread.
export function startTurnPulse(pulse: SharedValue<number>): void {
  'worklet'
  pulse.value = 0
  pulse.value = withRepeat(withTiming(1, { duration: TURN_PULSE_MS, easing: Easing.inOut(Easing.sin) }), -1, true)
}

export function stopTurnPulse(pulse: SharedValue<number>): void {
  'worklet'
  cancelAnimation(pulse)
  pulse.value = 0
}
