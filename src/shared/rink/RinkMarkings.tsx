import { Group, Line, Path, Rect, Skia, vec } from '@shopify/react-native-skia'
import { computeGoalWedges } from '@tastic/physics'
import { FaceoffCircle, GoalDoorFlash, ScoreWedges, ZoneLine } from '@tastic/sprites/hockey'
import { GoalPost, ObstacleRect } from '@tastic/sprites/shapes'
import { useMemo } from 'react'

import { GOAL_LINE_STROKE_WIDTH } from './constants'
import { faceoffZoneCenters, faceoffZoneRadius } from './geometry'
import type { GoalSide, RinkLayout, RinkPlayer } from './types'

// Flip to true locally to see the rink's true collision curve (corners + behind-goal pocket) while
// tuning cornerRadius/behindGoalDepth in computeRinkLayout. Off: normal play draws nothing back there.
const SHOW_RINK_DEBUG_PERIMETER = false

export interface RinkMarkingsProps {
  board: RinkLayout
  scores: [number, number]
  scoreToWin: number
  // Bumped whenever the puck strikes the one-way door at the goal mouth, and which side: the door
  // flashes there. Never resets between rounds.
  goalDoorHitCount: number
  lastGoalDoorSide: GoalSide | null
  // Walls around all four sides (Rink off only), for desktop web, where there's no device edge.
  showWalls: boolean
  p1Color: string
  p2Color: string
  // The rink's own structure, black or white by appearance.
  wallColor: string
  lineColor: string
  centerLineColor: string
}

// The rink's markings, drawn under the pieces (moved out of Air Hockey's board, 2026-12-03, for Disc
// Hockey too): each goal's crease, which doubles as its scorer's score meter (wedges filled per
// goal), the faceoff circles, the center line, the zone lines, the goal lines (each player's color in
// front of a pocket, the wall's color where the line is the wall), the one-way door's flash, desktop
// walls and the goal posts. Skia nodes, for inside a board's canvas.
export function RinkMarkings({ board, scores, scoreToWin, goalDoorHitCount, lastGoalDoorSide, showWalls, p1Color, p2Color, wallColor, lineColor, centerLineColor }: RinkMarkingsProps) {
  const { x, y, width, height, wallThickness, goalStart, goalEnd, obstacles, goalPosts } = board
  const goalAbsLeft = x + goalStart
  const goalAbsRight = x + goalEnd
  const goalCX = x + width / 2

  // The crease, a half disc the goal's width across, doubles as the score meter: player 1's at the
  // local bottom (base angle 180), player 2's at the top (0).
  const goalCreaseRadius = board.goalWidth / 2
  const p1CreaseFill = useMemo(() => {
    const r = goalCreaseRadius
    return Skia.PathBuilder.Make()
      .addArc({ x: goalCX - r, y: y + height - r, width: r * 2, height: r * 2 }, 180, 180)
      .close()
      .detach()
  }, [goalCX, y, height, goalCreaseRadius])
  const p2CreaseFill = useMemo(() => {
    const r = goalCreaseRadius
    return Skia.PathBuilder.Make()
      .addArc({ x: goalCX - r, y: y - r, width: r * 2, height: r * 2 }, 0, 180)
      .close()
      .detach()
  }, [goalCX, y, goalCreaseRadius])
  const p1WedgeAngles = useMemo(() => computeGoalWedges(scoreToWin, 180), [scoreToWin])
  const p2WedgeAngles = useMemo(() => computeGoalWedges(scoreToWin, 0), [scoreToWin])

  // The pocket's true perimeter behind each goal, null with Rink off. Never drawn in normal play (the
  // pocket reads best with nothing drawn there), only for SHOW_RINK_DEBUG_PERIMETER, and the "Rink is
  // on" signal the desktop walls key off.
  const rinkPerimeterPath = useMemo(() => {
    if (board.cornerRadius <= 0) return null
    const cr = board.cornerRadius
    const outerTop = y - board.behindGoalDepth
    const outerBottom = y + height + board.behindGoalDepth
    const left = x
    const right = x + width
    return Skia.PathBuilder.Make()
      .moveTo(left, outerTop + cr)
      .addArc({ x: left, y: outerTop, width: cr * 2, height: cr * 2 }, 180, 90)
      .lineTo(right - cr, outerTop)
      .addArc({ x: right - cr * 2, y: outerTop, width: cr * 2, height: cr * 2 }, 270, 90)
      .moveTo(right, outerBottom - cr)
      .addArc({ x: right - cr * 2, y: outerBottom - cr * 2, width: cr * 2, height: cr * 2 }, 0, 90)
      .lineTo(left + cr, outerBottom)
      .addArc({ x: left, y: outerBottom - cr * 2, width: cr * 2, height: cr * 2 }, 90, 90)
      .detach()
  }, [board.cornerRadius, board.behindGoalDepth, x, y, width, height])

  // A real rink's blue lines sit about 70% of the way from the goal line to center ice.
  const zoneLineFraction = 0.72
  const p1ZoneLineY = y + height - (height / 2) * zoneLineFraction
  const p2ZoneLineY = y + (height / 2) * zoneLineFraction

  const faceoffRadius = faceoffZoneRadius(board)
  const faceoffCenters: { cx: number; cy: number; color: string }[] = ([1, 2] as RinkPlayer[]).flatMap((player) => faceoffZoneCenters(board, player).map((c) => ({ cx: c.x, cy: c.y, color: player === 1 ? p1Color : p2Color })))
  const pocketless = board.behindGoalDepth === 0

  return (
    <>
      {/* Goal crease tint */}
      <Group opacity={0.28}>
        <Path path={p1CreaseFill} color={p1Color} />
        <Path path={p2CreaseFill} color={p2Color} />
      </Group>

      {/* Score arcs */}
      <ScoreWedges cx={goalCX} cy={y + height} radius={goalCreaseRadius} wedges={p1WedgeAngles} score={scores[0]} color={p1Color} unfilledColor={lineColor} />
      <ScoreWedges cx={goalCX} cy={y} radius={goalCreaseRadius} wedges={p2WedgeAngles} score={scores[1]} color={p2Color} unfilledColor={lineColor} />

      {faceoffCenters.map((c, i) => (
        <FaceoffCircle key={i} x={c.cx} y={c.cy} radius={faceoffRadius} color={c.color} />
      ))}

      <Line p1={vec(x, board.centerY)} p2={vec(x + width, board.centerY)} color={centerLineColor} strokeWidth={2} />

      <ZoneLine x={x} width={width} y={p1ZoneLineY} color={p1Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
      <ZoneLine x={x} width={width} y={p2ZoneLineY} color={p2Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />

      {/* Goal lines: each player's color in front of a pocket, the wall's color where there's none
          (the line is the solid boundary then). */}
      <Line p1={vec(x, y)} p2={vec(goalAbsLeft, y)} color={pocketless ? wallColor : p2Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
      <Line p1={vec(goalAbsRight, y)} p2={vec(x + width, y)} color={pocketless ? wallColor : p2Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
      <Line p1={vec(x, y + height)} p2={vec(goalAbsLeft, y + height)} color={pocketless ? wallColor : p1Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
      <Line p1={vec(goalAbsRight, y + height)} p2={vec(x + width, y + height)} color={pocketless ? wallColor : p1Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />

      {/* The one-way door's flash, in the gap the goal lines leave: the only cue that the gap isn't
          open from behind. Rink only: with no pocket there's no door. */}
      {!pocketless && <GoalDoorFlash leftX={goalAbsLeft} rightX={goalAbsRight} topY={y} bottomY={y + height} topColor={p2Color} bottomColor={p1Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} hitCount={goalDoorHitCount} hitSide={lastGoalDoorSide} />}

      {SHOW_RINK_DEBUG_PERIMETER && rinkPerimeterPath && <Path path={rinkPerimeterPath} style='stroke' strokeWidth={wallThickness} strokeCap='round' color={wallColor} />}
      {/* Desktop walls, Rink off only: with a pocket, a wall beside the goal would mark the line as
          uncrossable. */}
      {showWalls && !rinkPerimeterPath && (
        <>
          <ObstacleRect x={x - wallThickness} y={y - wallThickness} width={wallThickness} height={height + wallThickness * 2} color={wallColor} />
          <ObstacleRect x={x + width} y={y - wallThickness} width={wallThickness} height={height + wallThickness * 2} color={wallColor} />
          <ObstacleRect x={x} y={y - wallThickness} width={goalAbsLeft - x} height={wallThickness} color={wallColor} />
          <ObstacleRect x={goalAbsRight} y={y - wallThickness} width={x + width - goalAbsRight} height={wallThickness} color={wallColor} />
          <ObstacleRect x={x} y={y + height} width={goalAbsLeft - x} height={wallThickness} color={wallColor} />
          <ObstacleRect x={goalAbsRight} y={y + height} width={x + width - goalAbsRight} height={wallThickness} color={wallColor} />
        </>
      )}

      {obstacles.map((obs, i) => (
        <Rect key={i} x={obs.x} y={obs.y} width={obs.width} height={obs.height} color={wallColor} />
      ))}

      {goalPosts.map((post, i) => (
        <GoalPost key={i} x={post.x} y={post.y} radius={post.radius} color={post.player === 1 ? p1Color : p2Color} />
      ))}
    </>
  )
}
