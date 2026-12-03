import { callWorkletCallback, useWorkletCallback } from '@rific/core'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import type { SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { DISCS_PER_SIDE } from '@/games/dischockey/utils/board'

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
  // A finger lifted off a flick: the disc, how far it swiped and its speed as it lifted (points per
  // second, the gesture handler's own), in the rink's own coordinates.
  onFlick: (disc: number, dx: number, dy: number, vx: number, vy: number) => void
}

// The flick (Box Hockey's Flick, a player's control style): a finger put down anywhere picks the
// nearest disc of the side that may move now, and the swipe as it lifts sends that disc off along it,
// harder the faster. The rink is never turned (its goals always at the top and bottom), so the
// gesture's own coordinates are the rink's. One pan over the whole rink: only one side may move at a
// time, so the two players never need a half each. It runs on the UI thread, so aiming doesn't render.
export default function TouchInputLayer({ humanSeats, enabled, width, height, drawn, mover, aim, onFlick }: TouchInputLayerProps) {
  // Through a key and the module-level callWorkletCallback, never scheduleOnRN(onFlick): native code
  // would hold this screen for as long as the gesture's cached worklet lives.
  const flickKey = useWorkletCallback(onFlick)
  const plays1 = humanSeats.includes(1)
  const plays2 = humanSeats.includes(2)

  const gesture = useMemo(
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
        })
        .onUpdate((e) => {
          const current = aim.get()
          if (current[0] !== 1) return
          aim.set([1, current[1], current[2], current[3], e.x, e.y])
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
    [enabled, plays1, plays2, drawn, mover, aim, flickKey]
  )

  return (
    <GestureDetector gesture={gesture}>
      {/* collapsable={false}: otherwise React Native flattens this plain view away and the gesture
          never sees a touch. */}
      <View collapsable={false} style={[styles.zone, { width, height }]} />
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  zone: { left: 0, position: 'absolute', top: 0 }
})
