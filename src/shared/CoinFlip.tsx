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

export interface CoinFlipProps {
  // Waiting for the tap that flips it: the invite ring breathes.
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
  // The invite ring's color (the rink's structure, black or white by appearance).
  wallColor: string
}

// Skia nodes, for inside a board's canvas, drawn over everything else while it plays.
export function CoinFlip({ awaitingTap, playing, winner, center, landing, puckRadius, p1Color, p2Color, wallColor }: CoinFlipProps) {
  const invitePulse = useSharedValue(0.2)
  useEffect(() => {
    if (awaitingTap) {
      invitePulse.value = 0.2
      invitePulse.value = withRepeat(withTiming(0.6, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true)
    } else {
      cancelAnimation(invitePulse)
      invitePulse.value = 0.2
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

  return (
    <>
      {/* The invite: a solid black disc (so the rink's lines don't show through) under a breathing
          ring, the coin's own size and spot, so the tap hands off to the spin with no jump. */}
      {awaitingTap && (
        <Group>
          <Circle cx={cx} cy={cy} r={r} color='#000000' />
          <Group opacity={invitePulse}>
            <Circle cx={cx} cy={cy} r={r} style='stroke' strokeWidth={2} color={wallColor} />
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
