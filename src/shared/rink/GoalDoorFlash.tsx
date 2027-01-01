import { Group, Line, vec } from '@shopify/react-native-skia'
import { useEffect, useRef } from 'react'
import { Easing, interpolateColor, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated'

import { GOAL_LINE_STROKE_WIDTH } from './constants'
import type { GoalSide } from './types'

// Both layers go straight to full, since a hit reads as sudden. The white cools to the goal's own color, and the wide
// soft glow burns off, in COLOR_DECAY_MS. The line itself stays, in that color, for OPACITY_DECAY_MS (Jay: "fade a lot
// slower from primary or secondary to off after the flash"), so the hit reads as instant and what's left of it lingers.
const COLOR_DECAY_MS = 120
const OPACITY_DECAY_MS = 1200
const GLOW_WIDTH_RATIO = 4
const GLOW_PEAK_OPACITY = 0.55
const PEAK_COLOR = '#FFFFFF'

export interface GoalDoorFlashProps {
  // The goal mouth's ends, shared by both doors: the gap the goal lines leave.
  leftX: number
  rightX: number
  topY: number
  bottomY: number
  // Each goal's own color, its owner's.
  topColor: string
  bottomColor: string
  // Goes up by one a hit, and which door it was. It never resets, and the flash only follows a change, so a board
  // mounted in the middle of a match doesn't flash for the hits before it.
  hitCount: number
  hitSide: GoalSide | null
}

// The one-way door at a goal's mouth, lit for a moment when the puck strikes it from behind.
export function GoalDoorFlash({ leftX, rightX, topY, bottomY, topColor, bottomColor, hitCount, hitSide }: GoalDoorFlashProps) {
  const topColorT = useSharedValue(0)
  const bottomColorT = useSharedValue(0)
  const topOpacityT = useSharedValue(0)
  const bottomOpacityT = useSharedValue(0)
  const prevHitCountRef = useRef(hitCount)
  useEffect(() => {
    if (hitCount === prevHitCountRef.current) return
    prevHitCountRef.current = hitCount
    if (hitSide === null) return
    const color = hitSide === 'top' ? topColorT : bottomColorT
    const opacity = hitSide === 'top' ? topOpacityT : bottomOpacityT
    color.value = 1
    color.value = withTiming(0, { duration: COLOR_DECAY_MS, easing: Easing.out(Easing.quad) })
    opacity.value = 1
    opacity.value = withTiming(0, { duration: OPACITY_DECAY_MS, easing: Easing.out(Easing.quad) })
  }, [hitCount]) // eslint-disable-line react-hooks/exhaustive-deps

  const topColorV = useDerivedValue(() => interpolateColor(topColorT.value, [0, 1], [topColor, PEAK_COLOR]))
  const bottomColorV = useDerivedValue(() => interpolateColor(bottomColorT.value, [0, 1], [bottomColor, PEAK_COLOR]))
  const topGlowOpacity = useDerivedValue(() => topColorT.value * GLOW_PEAK_OPACITY)
  const bottomGlowOpacity = useDerivedValue(() => bottomColorT.value * GLOW_PEAK_OPACITY)

  return (
    <>
      <Group opacity={topGlowOpacity}>
        <Line p1={vec(leftX, topY)} p2={vec(rightX, topY)} color={topColorV} strokeWidth={GOAL_LINE_STROKE_WIDTH * GLOW_WIDTH_RATIO} />
      </Group>
      <Group opacity={bottomGlowOpacity}>
        <Line p1={vec(leftX, bottomY)} p2={vec(rightX, bottomY)} color={bottomColorV} strokeWidth={GOAL_LINE_STROKE_WIDTH * GLOW_WIDTH_RATIO} />
      </Group>
      <Group opacity={topOpacityT}>
        <Line p1={vec(leftX, topY)} p2={vec(rightX, topY)} color={topColorV} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
      </Group>
      <Group opacity={bottomOpacityT}>
        <Line p1={vec(leftX, bottomY)} p2={vec(rightX, bottomY)} color={bottomColorV} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
      </Group>
    </>
  )
}
