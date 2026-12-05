import { callWorkletCallback, useWorkletCallback } from '@rific/core'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { DISCS_PER_SIDE } from '@/games/dischockey/utils/board'
import { MAX_FLICK_GESTURE_MS, MIN_SHOOT_DRAG, passesFlickShotGate } from '@/shared/flick'

export interface TouchInputLayerProps {
  // Which sides a finger here plays for: both in 2 Player (whoever's turn it is), seat 1 against the CPU.
  humanSeats: readonly (1 | 2)[]
  enabled: boolean
  width: number
  height: number
  // Where the pieces are drawn now (the puck, then the six discs), so the disc a finger picks is the
  // one under it on screen.
  drawn: SharedValue<number[]>
  // Who may flick now (0 for nobody).
  mover: SharedValue<number>
  // The aim, for the board to draw (see the board's AIM_FIELDS).
  aim: SharedValue<number[]>
  // A flick let go of (or held past MAX_FLICK_GESTURE_MS): the disc, how far it swiped and its speed
  // (points per second, the gesture handler's own), in the rink's own coordinates.
  onFlick: (disc: number, dx: number, dy: number, vx: number, vy: number) => void
  // A finger put down on a turn, picking a disc (Box Hockey's touch-down click and haptic).
  onTouchDown: () => void
  // A live drag crossing the cancel line (MIN_SHOOT_DRAG from where it went down) either way (Box
  // Hockey's tick).
  onCancelLineCross: () => void
}

// The flick (Box Hockey's Flick, a player's control style): a finger put down anywhere picks the
// nearest disc of the side that may move now, and the swipe as it lifts sends that disc off along it,
// harder the faster. The rink is never turned (its goals always at the top and bottom), so the
// gesture's own coordinates are the rink's. One pan over the whole rink: only one side may move at a
// time, so the two players never need a half each. It runs on the UI thread, so aiming doesn't render.
// Since 2026-12-05 it feels like Box Hockey's Flick (Jay: shared code and chrome): a click and a
// haptic at touch-down, a tick each time the drag crosses the cancel line, and a flick still held
// MAX_FLICK_GESTURE_MS after touch-down fires then with the peak speed it reached.
export default function TouchInputLayer({ humanSeats, enabled, width, height, drawn, mover, aim, onFlick, onTouchDown, onCancelLineCross }: TouchInputLayerProps) {
  const plays1 = humanSeats.includes(1)
  const plays2 = humanSeats.includes(2)
  // [which gesture this is (counts up with each touch-down), the peak speed so far x and y, whether
  // the drag is inside the cancel line (1) or past it (0)].
  const gesture = useSharedValue([0, 0, 0, 1])

  // Box Hockey's auto-commit: armed at touch-down, it fires the flick if the same gesture is still
  // held when it runs and its drag and peak speed pass the flick gate; a release before then wins,
  // since onEnd sends the flick and the board's aim is let go of.
  const onFlickRef = useRef(onFlick)
  const onTouchDownRef = useRef(onTouchDown)
  useEffect(() => {
    onFlickRef.current = onFlick
    onTouchDownRef.current = onTouchDown
  })
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current)
    },
    []
  )
  const touchedDown = useCallback(
    (serial: number) => {
      onTouchDownRef.current()
      if (timer.current !== null) clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        timer.current = null
        const [held, disc, x0, y0, x, y] = aim.get()
        const [now, peakVx, peakVy] = gesture.get()
        if (held !== 1 || now !== serial) return
        if (!passesFlickShotGate(Math.hypot(x - x0, y - y0), Math.hypot(peakVx, peakVy))) return
        aim.set([0, disc, x0, y0, x, y])
        onFlickRef.current(disc, x - x0, y - y0, peakVx, peakVy)
      }, MAX_FLICK_GESTURE_MS)
    },
    [aim, gesture]
  )

  // Through keys and the module-level callWorkletCallback, never scheduleOnRN(callback): native code
  // would hold this screen for as long as the gesture's cached worklet lives.
  const flickKey = useWorkletCallback(onFlick)
  const touchDownKey = useWorkletCallback(touchedDown)
  const crossKey = useWorkletCallback(onCancelLineCross)

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .maxPointers(1)
        .minDistance(0)
        .enabled(enabled)
        .onBegin((e) => {
          const side = mover.get()
          if ((side === 1 && !plays1) || (side === 2 && !plays2) || side === 0) {
            aim.set([0, 0, 0, 0, 0, 0])
            return
          }
          const positions = drawn.get()
          const base = (side - 1) * DISCS_PER_SIDE
          let best = base
          let bestDistance = Infinity
          for (let k = 0; k < DISCS_PER_SIDE; k++) {
            const index = base + k
            const dx = positions[(index + 1) * 2] - e.x
            const dy = positions[(index + 1) * 2 + 1] - e.y
            const distance = dx * dx + dy * dy
            if (distance < bestDistance) {
              bestDistance = distance
              best = index
            }
          }
          aim.set([1, best, e.x, e.y, e.x, e.y])
          const serial = gesture.get()[0] + 1
          gesture.set([serial, 0, 0, 1])
          scheduleOnRN(callWorkletCallback, touchDownKey, serial)
        })
        .onUpdate((e) => {
          const current = aim.get()
          if (current[0] !== 1) return
          aim.set([1, current[1], current[2], current[3], e.x, e.y])
          const [serial, peakVx, peakVy, wasInside] = gesture.get()
          const faster = e.velocityX * e.velocityX + e.velocityY * e.velocityY > peakVx * peakVx + peakVy * peakVy
          const inside = Math.hypot(e.x - current[2], e.y - current[3]) < MIN_SHOOT_DRAG ? 1 : 0
          gesture.set([serial, faster ? e.velocityX : peakVx, faster ? e.velocityY : peakVy, inside])
          if (inside !== wasInside) scheduleOnRN(callWorkletCallback, crossKey)
        })
        .onEnd((e) => {
          const current = aim.get()
          if (current[0] !== 1) return
          scheduleOnRN(callWorkletCallback, flickKey, current[1], e.x - current[2], e.y - current[3], e.velocityX, e.velocityY)
        })
        .onFinalize(() => {
          const current = aim.get()
          if (current[0] === 1) aim.set([0, current[1], current[2], current[3], current[4], current[5]])
        }),
    [enabled, plays1, plays2, drawn, mover, aim, gesture, flickKey, touchDownKey, crossKey]
  )

  return (
    <GestureDetector gesture={pan}>
      {/* collapsable={false}: otherwise React Native flattens this plain view away and the gesture
          never sees a touch. */}
      <View collapsable={false} style={[styles.zone, { width, height }]} />
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  zone: { left: 0, position: 'absolute', top: 0 }
})
