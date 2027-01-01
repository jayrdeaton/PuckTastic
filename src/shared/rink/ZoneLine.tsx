import { Group, Line, vec } from '@shopify/react-native-skia'

import { GOAL_LINE_STROKE_WIDTH } from './constants'

const ZONE_LINE_OPACITY = 0.5

// One player's zone line, a real rink's blue line: wall to wall in their color, so it reads as "this whole zone is
// yours" rather than another mark for the goal.
export function ZoneLine({ x, width, y, color }: { x: number; width: number; y: number; color: string }) {
  return (
    <Group opacity={ZONE_LINE_OPACITY}>
      <Line p1={vec(x, y)} p2={vec(x + width, y)} color={color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
    </Group>
  )
}
