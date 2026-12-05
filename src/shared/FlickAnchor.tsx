import { Circle, Group } from '@shopify/react-native-skia'
import { SharedValue } from 'react-native-reanimated'

// Where a flick's finger went down, drawn faintly in the puck's look while it's aimed: Box Hockey's
// "phantom puck", shared with Disc Hockey since 2026-12-05 (Jay: "shared code and chrome"). Letting
// go back near it lets go inside the cancel zone (MIN_SHOOT_DRAG, src/shared/flick.ts), so nothing
// fires. A position marker, not a turn cue, so never in a player's color. Only a board imports this
// file: it loads Skia, which the web has only once a board has loaded CanvasKit.

export const FLICK_ANCHOR_OPACITY = 0.3

type Value = number | SharedValue<number>

export interface FlickAnchorProps {
  cx: Value
  cy: Value
  // The flicked piece's radius.
  r: number
  // 0 to hide it, FLICK_ANCHOR_OPACITY (the default) to show it.
  opacity?: Value
}

export function FlickAnchor({ cx, cy, r, opacity = FLICK_ANCHOR_OPACITY }: FlickAnchorProps) {
  return (
    <Group opacity={opacity}>
      <Circle cx={cx} cy={cy} r={r} color='#000000' />
      <Circle cx={cx} cy={cy} r={r} style='stroke' strokeWidth={2} color='#FFFFFF' />
    </Group>
  )
}
