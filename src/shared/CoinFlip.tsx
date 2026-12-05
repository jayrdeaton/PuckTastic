import { Circle, Group, vec } from '@shopify/react-native-skia'
import { useEffect } from 'react'
import { cancelAnimation, Easing, interpolateColor, useDerivedValue, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated'

import { COIN_FLIP_BASE_HALF_TURNS, COIN_FLIP_FADE_MS, COIN_FLIP_HOLD_MS, COIN_FLIP_MIN_SCALE_X, COIN_FLIP_SPIN_MS, COIN_FLIP_TRAVEL_MS } from './coinFlipTiming'

// The coin flip tip-off's ceremony (moved out of Box Hockey's board, 2026-12-03, for Disc Hockey too):
// see coinFlipTiming.ts for what it plays. Only a board imports this file: it loads Skia, which the
// web has only once a board has loaded CanvasKit.

// The swell during the spin: up, held, and back down by the end of the hold.
const COIN_FLIP_GROW_UP_MS = 400
const COIN_FLIP_GROW_HOLD_MS = 200
const COIN_FLIP_GROW_DOWN_MS = Math.max(0, COIN_FLIP_SPIN_MS + COIN_FLIP_HOLD_MS - COIN_FLIP_GROW_UP_MS - COIN_FLIP_GROW_HOLD_MS)

// The invite (2026-12-05, Jay: the coin "needs a pulse or something to indicate that it needs to be
// pressed"): the coin swells and eases back, its white ring brightening with it, while a ripple
// spreads from its edge and fades, over and over until the tap. Until then a 2 pt ring in the
// rink's own color breathed on the coin's black edge, which in light mode didn't show at all.
const INVITE_PULSE_MS = 700
const INVITE_PULSE_SWELL = 0.08
const INVITE_RING_WIDTH = 2.5
const INVITE_RIPPLE_MS = 1400
const INVITE_RIPPLE_REACH = 0.9
const INVITE_RIPPLE_OPACITY = 0.7

export interface CoinFlipProps {
  // Waiting for the tap that flips it: the invite pulses and ripples.
  awaitingTap: boolean
  // The tap landed: the ceremony plays (from the moment this turns true).
  playing: boolean
  winner: 1 | 2
  // Where the coin spins (the rink's center) and where it lands (the puck's spot), and the puck's
  // radius, which it shrinks to.
  center: { x: number; y: number }
  landing: { x: number; y: number }
  puckRadius: number
  p1Color: string
  p2Color: string
  // The invite ripple's color (the rink's structure, black or white by appearance).
  wallColor: string
}

// Skia nodes, for inside a board's canvas, drawn over everything else while it plays.
export function CoinFlip({ awaitingTap, playing, winner, center, landing, puckRadius, p1Color, p2Color, wallColor }: CoinFlipProps) {
  // 0 to 1 and back (the swell), and 0 to 1 over and over (the ripple).
  const invitePulse = useSharedValue(0)
  const inviteRipple = useSharedValue(0)
  useEffect(() => {
    if (awaitingTap) {
      invitePulse.value = 0
      invitePulse.value = withRepeat(withTiming(1, { duration: INVITE_PULSE_MS, easing: Easing.inOut(Easing.sin) }), -1, true)
      inviteRipple.value = 0
      inviteRipple.value = withRepeat(withTiming(1, { duration: INVITE_RIPPLE_MS, easing: Easing.out(Easing.quad) }), -1, false)
    } else {
      cancelAnimation(invitePulse)
      cancelAnimation(inviteRipple)
      invitePulse.value = 0
      inviteRipple.value = 0
    }
  }, [awaitingTap]) // eslint-disable-line react-hooks/exhaustive-deps

  const spinPhase = useSharedValue(0)
  const revealT = useSharedValue(0)
  // 1 is centered and big (the invite ring's look), so the tap has nothing to hand off; only Depart
  // moves it away from 1.
  const centeredT = useSharedValue(1)
  // 0 at rest, 1 at the swell's peak.
  const spinGrowT = useSharedValue(0)

  useEffect(() => {
    if (!playing) return
    // cos(t*pi) is +1 on an even half-turn (player 1's face) and -1 on an odd one (player 2's).
    const halfTurns = COIN_FLIP_BASE_HALF_TURNS + (winner === 1 ? 0 : 1)
    const revealAt = COIN_FLIP_SPIN_MS + COIN_FLIP_HOLD_MS
    const departAt = revealAt + COIN_FLIP_FADE_MS
    spinPhase.value = 0
    revealT.value = 0
    centeredT.value = 1
    spinGrowT.value = 0
    spinPhase.value = withTiming(halfTurns, { duration: COIN_FLIP_SPIN_MS, easing: Easing.out(Easing.cubic) })
    spinGrowT.value = withSequence(withTiming(1, { duration: COIN_FLIP_GROW_UP_MS, easing: Easing.out(Easing.cubic) }), withTiming(1, { duration: COIN_FLIP_GROW_HOLD_MS }), withTiming(0, { duration: COIN_FLIP_GROW_DOWN_MS, easing: Easing.inOut(Easing.cubic) }))
    revealT.value = withDelay(revealAt, withTiming(1, { duration: COIN_FLIP_FADE_MS, easing: Easing.out(Easing.quad) }))
    centeredT.value = withDelay(departAt, withTiming(0, { duration: COIN_FLIP_TRAVEL_MS, easing: Easing.inOut(Easing.cubic) }))
  }, [playing]) // eslint-disable-line react-hooks/exhaustive-deps

  const scaleX = useDerivedValue(() => Math.max(Math.abs(Math.cos(spinPhase.value * Math.PI)), COIN_FLIP_MIN_SCALE_X))
  const faceColor = useDerivedValue(() => (Math.cos(spinPhase.value * Math.PI) >= 0 ? p1Color : p2Color))
  const fillColor = useDerivedValue(() => interpolateColor(revealT.value, [0, 1], [faceColor.value, '#000000']))

  const radiusBig = puckRadius * 2.4
  const radiusPeak = puckRadius * 3.4
  const r = useDerivedValue(() => {
    const resting = puckRadius + (radiusBig - puckRadius) * centeredT.value
    const swell = (radiusPeak - radiusBig) * spinGrowT.value * centeredT.value
    return resting + swell
  })
  const cx = useDerivedValue(() => landing.x + (center.x - landing.x) * centeredT.value)
  const cy = useDerivedValue(() => landing.y + (center.y - landing.y) * centeredT.value)
  const origin = useDerivedValue(() => vec(cx.value, cy.value))
  const transform = useDerivedValue(() => [{ scaleX: scaleX.value }])

  // The invite, at the coin's resting size and spot: at most INVITE_PULSE_SWELL bigger, so the tap
  // hands off to the spin (which swells it anyway) with no jump to speak of.
  const inviteR = useDerivedValue(() => r.value * (1 + INVITE_PULSE_SWELL * invitePulse.value))
  const inviteRingOpacity = useDerivedValue(() => 0.6 + 0.4 * invitePulse.value)
  // The ring just inside the edge, so all of it shows on the black (on a light rink, half of a ring
  // on the edge is white on white).
  const inviteRingR = useDerivedValue(() => inviteR.value - INVITE_RING_WIDTH / 2)
  const rippleR = useDerivedValue(() => inviteR.value * (1 + INVITE_RIPPLE_REACH * inviteRipple.value))
  const rippleOpacity = useDerivedValue(() => INVITE_RIPPLE_OPACITY * (1 - inviteRipple.value))

  return (
    <>
      {/* The invite: a ripple in the rink's own color (black on light, white on dark) spreading from
          under a solid black coin (so the rink's lines don't show through) with the puck's white
          ring, swelling and brightening. */}
      {awaitingTap && (
        <Group>
          <Group opacity={rippleOpacity}>
            <Circle cx={cx} cy={cy} r={rippleR} style='stroke' strokeWidth={3} color={wallColor} />
          </Group>
          <Circle cx={cx} cy={cy} r={inviteR} color='#000000' />
          <Group opacity={inviteRingOpacity}>
            <Circle cx={cx} cy={cy} r={inviteRingR} style='stroke' strokeWidth={INVITE_RING_WIDTH} color='#FFFFFF' />
          </Group>
        </Group>
      )}
      {playing && (
        <Group origin={origin} transform={transform}>
          <Circle cx={cx} cy={cy} r={r} color={fillColor} />
          <Circle cx={cx} cy={cy} r={r} style='stroke' strokeWidth={2} color='#FFFFFF' />
        </Group>
      )}
    </>
  )
}
