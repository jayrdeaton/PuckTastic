import { EdgeInsets } from 'react-native-safe-area-context'

import { GOAL_OPEN_FRACTION, PADDLE_SIZE_RATIOS, PUCK_SIZE_RATIOS, TABLE_LONG_TO_SHORT_RATIO } from '@/games/airhockey/constants/game'
import { BoardLayout, GoalAxis, PaddleSizeLevel, Player, PuckSizeLevel } from '@/games/airhockey/types'
import { computeRinkLayout, playerGoalSide } from '@/shared/rink/geometry'

// The rink itself is shared with Disc Hockey (src/shared/rink/geometry.ts, moved out of here
// 2026-12-03); these are re-exported so Air Hockey's call sites read as before.
export { centerPuck, computeLocalContainerSize, computeViewportSize, faceoffZoneCenter, faceoffZoneCenters, faceoffZoneRadius, playerGoalSide } from '@/shared/rink/geometry'

// Air Hockey's rink (see computeRinkLayout): puck and mallet sized by the loadout's tiers, the goal
// derived from the span a centered mallet blocks (GOAL_OPEN_FRACTION), a real table's 2:1 shape in
// a wide window (hasTableShape). goalAxis only decides which real screen dimension is the short edge.
export function computeBoardLayout(screenWidth: number, screenHeight: number, insets: EdgeInsets, goalAxis: GoalAxis, puckSize: PuckSizeLevel = 'medium', paddleSize: PaddleSizeLevel = 'medium', rink: boolean = false): BoardLayout {
  const rinkLayout = computeRinkLayout({ screenWidth, screenHeight, insets, goalAxis, puckRadiusRatio: PUCK_SIZE_RATIOS[puckSize], guardRadiusRatio: PADDLE_SIZE_RATIOS[paddleSize], openFraction: GOAL_OPEN_FRACTION, rink, longToShort: TABLE_LONG_TO_SHORT_RATIO })
  return { ...rinkLayout, paddleRadius: rinkLayout.width * PADDLE_SIZE_RATIOS[paddleSize] }
}

// A player's defensive rest position - their own goal line, offset in - used to reset both
// paddles after a goal (see GOAL_SERVE in useGameState.ts) and as the AI's own "retreat and cover
// the net" target when the puck isn't a threat (see aiOpponent.ts).
const PADDLE_HOME_OFFSET_RATIO = 1.5

export function centerPaddle(board: BoardLayout, player: Player): { x: number; y: number } {
  const offset = board.paddleRadius * PADDLE_HOME_OFFSET_RATIO
  const y = playerGoalSide(player) === 'bottom' ? board.y + board.height - offset : board.y + offset
  return { x: board.centerX, y }
}

// Clamps a target position to a player's own playable half - both the board's own outer bounds
// (minus radius) AND their own side of the local centerline (minus radius, so the paddle disc's
// own edge stops exactly at the centerline rather than overlapping it). Shared by
// TouchInputLayer's setPaddleTarget (a human's live drag) and aiOpponent's target selection - the
// same clamp rule applies to both input sources, so it lives here once.
// behindGoal: whether the half reaches back into the pocket behind the goal line (Rink only), as a
// player's mallet does since 2026-12-03 (Jay: "the pucks should also be able to go behind the goal
// line"); the CPU's stays in front of it, where it can't wedge itself behind its own goal.
export function clampToOwnHalf(x: number, y: number, board: BoardLayout, player: Player, radius: number, behindGoal = false): { x: number; y: number } {
  const { minX, maxX, minY, maxY } = ownHalfBounds(board, player, radius, behindGoal)
  return { x: Math.min(maxX, Math.max(minX, x)), y: Math.min(maxY, Math.max(minY, y)) }
}

// Where the center of a circle of `radius` can be in `player`'s own half: inside the rink's walls and
// short of the center line, and with `behindGoal` back to the pocket's back wall behind the goal line
// (board.behindGoalDepth, 0 without Rink). A held mallet's target is clamped to it, and every mallet
// is kept in it (see confinePaddle in physics.ts).
export function ownHalfBounds(board: BoardLayout, player: Player, radius: number, behindGoal = false): { minX: number; maxX: number; minY: number; maxY: number } {
  const bottom = playerGoalSide(player) === 'bottom'
  const pocket = behindGoal ? board.behindGoalDepth : 0
  return {
    minX: board.x + radius,
    maxX: board.x + board.width - radius,
    minY: bottom ? board.centerY + radius : board.y - pocket + radius,
    maxY: bottom ? board.y + board.height + pocket - radius : board.centerY - radius
  }
}
