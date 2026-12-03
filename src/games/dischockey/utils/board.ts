import { EdgeInsets } from 'react-native-safe-area-context'

import { DISC_SIZE_RATIOS, GOAL_OPEN_FRACTION, PUCK_SIZE_RATIOS, TABLE_LONG_TO_SHORT_RATIO } from '@/games/dischockey/constants/game'
import { BoardLayout, Body, DiscRole, DiscSizeLevel, Player, PuckSizeLevel } from '@/games/dischockey/types'
import { computeRinkLayout, faceoffZoneCenter, playerGoalSide } from '@/shared/rink/geometry'

export { computeLocalContainerSize, playerGoalSide } from '@/shared/rink/geometry'

// Disc Hockey's rink: the shared rink (src/shared/rink), always with the goals at the top and bottom
// (face to face, as Box Hockey's board), the goal derived from the span a centered goalie blocks
// (GOAL_OPEN_FRACTION), and with Rink a pocket deep enough for a disc to skate behind the net.
export function computeBoardLayout(screenWidth: number, screenHeight: number, insets: EdgeInsets, puckSize: PuckSizeLevel = 'medium', discSize: DiscSizeLevel = 'medium', rink = true): BoardLayout {
  const ratio = DISC_SIZE_RATIOS[discSize]
  const layout = computeRinkLayout({ screenWidth, screenHeight, insets, goalAxis: 'vertical', puckRadiusRatio: PUCK_SIZE_RATIOS[puckSize], guardRadiusRatio: ratio, openFraction: GOAL_OPEN_FRACTION, rink, longToShort: TABLE_LONG_TO_SHORT_RATIO, pocketFitRatio: ratio })
  return { ...layout, discRadius: layout.width * ratio }
}

export const DISC_ROLES: readonly DiscRole[] = ['goalie', 'left', 'right']
export const DISCS_PER_SIDE = DISC_ROLES.length

// The indexes of a side's discs in GameState.discs: player 1's 0 to 2, player 2's 3 to 5.
export function discsOf(player: Player): number[] {
  const base = (player - 1) * DISCS_PER_SIDE
  return DISC_ROLES.map((_, i) => base + i)
}

export function discOwner(index: number): Player {
  return index < DISCS_PER_SIDE ? 1 : 2
}

export function discRole(index: number): DiscRole {
  return DISC_ROLES[index % DISCS_PER_SIDE]
}

// The goal line a side defends, and which way is "out of the rink" past it (+1 down, -1 up).
export function goalLine(board: BoardLayout, player: Player): { y: number; back: 1 | -1 } {
  return playerGoalSide(player) === 'bottom' ? { y: board.y + board.height, back: 1 } : { y: board.y, back: -1 }
}

// How far in front of its goal line the goalie starts, in disc radii: inside the crease (whose radius
// is half the goal's width).
const GOALIE_OFFSET_RADII = 1.4

// Where a side's disc starts, in its triangle: the goalie in the crease, the two forwards on that
// side's faceoff dots. Left and right are the rink's local x (the same for both sides, so player 2's
// left forward faces player 2's right hand).
export function formationSpot(board: BoardLayout, player: Player, role: DiscRole): { x: number; y: number } {
  if (role === 'goalie') {
    const line = goalLine(board, player)
    return { x: board.centerX, y: line.y - line.back * board.discRadius * GOALIE_OFFSET_RADII }
  }
  return faceoffZoneCenter(board, player, role === 'left' ? 0 : 1)
}

// Every piece in formation, at rest: the puck at center ice, each side's triangle.
export function formation(board: BoardLayout): { puck: Body; discs: Body[] } {
  const discs: Body[] = []
  for (const player of [1, 2] as Player[]) {
    for (const role of DISC_ROLES) discs.push({ ...formationSpot(board, player, role), vx: 0, vy: 0 })
  }
  return { puck: { x: board.centerX, y: board.centerY, vx: 0, vy: 0 }, discs }
}

// Whether a point is past a goal line (behind the top or bottom goal), where nothing may stop.
export function behindGoalLine(board: BoardLayout, y: number): boolean {
  return y < board.y || y > board.y + board.height
}
