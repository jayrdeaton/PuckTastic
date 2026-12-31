import { Group, Line, Path, RoundedRect, Skia, vec } from '@shopify/react-native-skia'
import { computeGoalWedges } from '@tastic/physics'
import { FaceoffCircle, GoalDoorFlash, ScoreWedges, ZoneLine } from '@tastic/sprites/hockey'
import { GoalPost, ObstacleRect } from '@tastic/sprites/shapes'
import { useMemo } from 'react'

import { GOAL_LINE_STROKE_WIDTH } from './constants'
import { faceoffZoneCenters, faceoffZoneRadius } from './geometry'
import type { GoalSide, RinkLayout, RinkPlayer } from './types'

// The parts every hockey's markings share (Box Hockey's own board draws these too since 2026-12-05,
// between its own face-off circles and walls; Jay: the hockeys' repeated code shared). Each takes
// plain numbers, so it fits Box Hockey's board layout as well as the shared rink's.

// The goal ends under everything: each goal's crease, a half disc as wide as the goal on its goal
// line, tinted in its player's color and doubling as the scorer's score meter (a wedge filled per
// goal): player 1's at the bottom (base angle 180), player 2's at the top (0).
export function GoalEnds({ x, y, width, height, goalWidth, scores, scoreToWin, p1Color, p2Color, lineColor }: { x: number; y: number; width: number; height: number; goalWidth: number; scores: readonly number[]; scoreToWin: number; p1Color: string; p2Color: string; lineColor: string }) {
  const goalCX = x + width / 2
  const r = goalWidth / 2
  const p1CreaseFill = useMemo(
    () =>
      Skia.PathBuilder.Make()
        .addArc({ x: goalCX - r, y: y + height - r, width: r * 2, height: r * 2 }, 180, 180)
        .close()
        .detach(),
    [goalCX, y, height, r]
  )
  const p2CreaseFill = useMemo(
    () =>
      Skia.PathBuilder.Make()
        .addArc({ x: goalCX - r, y: y - r, width: r * 2, height: r * 2 }, 0, 180)
        .close()
        .detach(),
    [goalCX, y, r]
  )
  const p1WedgeAngles = useMemo(() => computeGoalWedges(scoreToWin, 180), [scoreToWin])
  const p2WedgeAngles = useMemo(() => computeGoalWedges(scoreToWin, 0), [scoreToWin])
  return (
    <>
      <Group opacity={0.28}>
        <Path path={p1CreaseFill} color={p1Color} />
        <Path path={p2CreaseFill} color={p2Color} />
      </Group>
      <ScoreWedges cx={goalCX} cy={y + height} radius={r} wedges={p1WedgeAngles} score={scores[0]} color={p1Color} unfilledColor={lineColor} />
      <ScoreWedges cx={goalCX} cy={y} radius={r} wedges={p2WedgeAngles} score={scores[1]} color={p2Color} unfilledColor={lineColor} />
    </>
  )
}

// Each player's zone line, where a real rink's blue lines sit: about 70% of the way from the goal
// line to center ice.
const ZONE_LINE_FRACTION = 0.72
export function ZoneLines({ x, y, width, height, p1Color, p2Color }: { x: number; y: number; width: number; height: number; p1Color: string; p2Color: string }) {
  return (
    <>
      <ZoneLine x={x} width={width} y={y + height - (height / 2) * ZONE_LINE_FRACTION} color={p1Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
      <ZoneLine x={x} width={width} y={y + (height / 2) * ZONE_LINE_FRACTION} color={p2Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
    </>
  )
}

export interface GoalLinesProps {
  x: number
  y: number
  width: number
  height: number
  // The goal mouth's ends, absolute x.
  goalLeft: number
  goalRight: number
  // Rink: rounded corners and how deep the pocket behind each goal line runs (0 with Rink off).
  cornerRadius: number
  behindGoalDepth: number
  wallThickness: number
  // Walls all the way around, in a wide window, where there's no device edge (hasTableShape).
  showWalls: boolean
  obstacles: readonly { x: number; y: number; width: number; height: number }[]
  goalPosts: readonly { x: number; y: number; radius: number; player: 1 | 2 }[]
  // Bumped whenever the puck strikes the one-way door at the goal mouth, and which side: the door
  // flashes there. Never resets between rounds.
  goalDoorHitCount: number
  lastGoalDoorSide: GoalSide | null
  p1Color: string
  p2Color: string
  wallColor: string
}

// The goal lines (each player's color in front of a pocket, the wall's color where there's none: the
// line is the solid boundary then), the one-way door's flash, a wide window's walls, obstacles and the goal
// posts, over the field's other markings.
export function GoalLines({ x, y, width, height, goalLeft, goalRight, cornerRadius, behindGoalDepth, wallThickness, showWalls, obstacles, goalPosts, goalDoorHitCount, lastGoalDoorSide, p1Color, p2Color, wallColor }: GoalLinesProps) {
  const pocketless = behindGoalDepth === 0

  return (
    <>
      <Line p1={vec(x, y)} p2={vec(goalLeft, y)} color={pocketless ? wallColor : p2Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
      <Line p1={vec(goalRight, y)} p2={vec(x + width, y)} color={pocketless ? wallColor : p2Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
      <Line p1={vec(x, y + height)} p2={vec(goalLeft, y + height)} color={pocketless ? wallColor : p1Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
      <Line p1={vec(goalRight, y + height)} p2={vec(x + width, y + height)} color={pocketless ? wallColor : p1Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} />

      {/* The one-way door's flash, in the gap the goal lines leave: the only cue that the gap isn't
          open from behind. Rink only: with no pocket there's no door. */}
      {!pocketless && <GoalDoorFlash leftX={goalLeft} rightX={goalRight} topY={y} bottomY={y + height} topColor={p2Color} bottomColor={p1Color} strokeWidth={GOAL_LINE_STROKE_WIDTH} hitCount={goalDoorHitCount} hitSide={lastGoalDoorSide} />}

      {/* Walls around a table that doesn't fill the window (see hasTableShape). With Rink, the whole
          outline the puck bounces off: the sides, the rounded corners and the back wall behind each
          goal. Without that back wall the goal is an open gap (Jay, 2026-12-30). On a phone the
          pocket ends at the screen's own edge, so nothing is drawn there. */}
      {showWalls && !pocketless && <RoundedRect x={x - wallThickness / 2} y={y - behindGoalDepth - wallThickness / 2} width={width + wallThickness} height={height + behindGoalDepth * 2 + wallThickness} r={cornerRadius + wallThickness / 2} style='stroke' strokeWidth={wallThickness} color={wallColor} />}
      {showWalls && pocketless && (
        <>
          <ObstacleRect x={x - wallThickness} y={y - wallThickness} width={wallThickness} height={height + wallThickness * 2} color={wallColor} />
          <ObstacleRect x={x + width} y={y - wallThickness} width={wallThickness} height={height + wallThickness * 2} color={wallColor} />
          <ObstacleRect x={x} y={y - wallThickness} width={goalLeft - x} height={wallThickness} color={wallColor} />
          <ObstacleRect x={goalRight} y={y - wallThickness} width={x + width - goalRight} height={wallThickness} color={wallColor} />
          <ObstacleRect x={x} y={y + height} width={goalLeft - x} height={wallThickness} color={wallColor} />
          <ObstacleRect x={goalRight} y={y + height} width={x + width - goalRight} height={wallThickness} color={wallColor} />
        </>
      )}

      {obstacles.map((obs, i) => (
        <ObstacleRect key={i} x={obs.x} y={obs.y} width={obs.width} height={obs.height} color={wallColor} />
      ))}

      {goalPosts.map((post, i) => (
        <GoalPost key={i} x={post.x} y={post.y} radius={post.radius} color={post.player === 1 ? p1Color : p2Color} />
      ))}
    </>
  )
}

export interface RinkMarkingsProps {
  board: RinkLayout
  scores: [number, number]
  scoreToWin: number
  // Bumped whenever the puck strikes the one-way door at the goal mouth, and which side: the door
  // flashes there. Never resets between rounds.
  goalDoorHitCount: number
  lastGoalDoorSide: GoalSide | null
  // Walls all the way around, in a wide window, where there's no device edge (hasTableShape).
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
// front of a pocket, the wall's color where the line is the wall), the one-way door's flash, a wide
// window's walls and the goal posts. Skia nodes, for inside a board's canvas.
export function RinkMarkings({ board, scores, scoreToWin, goalDoorHitCount, lastGoalDoorSide, showWalls, p1Color, p2Color, wallColor, lineColor, centerLineColor }: RinkMarkingsProps) {
  const { x, y, width, height } = board
  const faceoffRadius = faceoffZoneRadius(board)
  const faceoffCenters: { cx: number; cy: number; color: string }[] = ([1, 2] as RinkPlayer[]).flatMap((player) => faceoffZoneCenters(board, player).map((c) => ({ cx: c.x, cy: c.y, color: player === 1 ? p1Color : p2Color })))

  return (
    <>
      <GoalEnds x={x} y={y} width={width} height={height} goalWidth={board.goalWidth} scores={scores} scoreToWin={scoreToWin} p1Color={p1Color} p2Color={p2Color} lineColor={lineColor} />

      {faceoffCenters.map((c, i) => (
        <FaceoffCircle key={i} x={c.cx} y={c.cy} radius={faceoffRadius} color={c.color} />
      ))}

      <Line p1={vec(x, board.centerY)} p2={vec(x + width, board.centerY)} color={centerLineColor} strokeWidth={2} />

      <ZoneLines x={x} y={y} width={width} height={height} p1Color={p1Color} p2Color={p2Color} />

      <GoalLines x={x} y={y} width={width} height={height} goalLeft={x + board.goalStart} goalRight={x + board.goalEnd} cornerRadius={board.cornerRadius} behindGoalDepth={board.behindGoalDepth} wallThickness={board.wallThickness} showWalls={showWalls} obstacles={board.obstacles} goalPosts={board.goalPosts} goalDoorHitCount={goalDoorHitCount} lastGoalDoorSide={lastGoalDoorSide} p1Color={p1Color} p2Color={p2Color} wallColor={wallColor} />
    </>
  )
}
