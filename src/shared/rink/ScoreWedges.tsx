import { Path, Skia } from '@shopify/react-native-skia'
import { useMemo } from 'react'

import { type GoalWedge, WEDGE_GAP_DEG } from './goalWedges'

const STROKE_WIDTH = 2.5

export interface ScoreWedgesProps {
  // The crease's circle.
  cx: number
  cy: number
  radius: number
  // One per point needed to win, in the order they fill (computeGoalWedges). Keep the array stable: the paths are
  // built again when it changes.
  wedges: GoalWedge[]
  // How many are filled in `color`; the rest are `unfilledColor`.
  score: number
  color: string
  unfilledColor: string
}

// A goal's score meter: an arc per point needed to win, filled as its player scores.
export function ScoreWedges({ cx, cy, radius, wedges, score, color, unfilledColor }: ScoreWedgesProps) {
  const paths = useMemo(() => {
    const rect = Skia.XYWHRect(cx - radius, cy - radius, radius * 2, radius * 2)
    return wedges.map(({ startAngle, sweepAngle }) =>
      Skia.PathBuilder.Make()
        .addArc(rect, startAngle + WEDGE_GAP_DEG / 2, sweepAngle - WEDGE_GAP_DEG)
        .detach()
    )
  }, [cx, cy, radius, wedges])

  return (
    <>
      {paths.map((path, i) => (
        <Path key={i} path={path} style='stroke' strokeWidth={STROKE_WIDTH} strokeCap='round' color={i < score ? color : unfilledColor} />
      ))}
    </>
  )
}
