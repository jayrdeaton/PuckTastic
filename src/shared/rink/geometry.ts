import type { EdgeInsets } from 'react-native-safe-area-context'

import { fitClearOfCornerChips } from '@/shared/desktopChips'
import { hasTableShape } from '@/shared/tableShape'

import { FACEOFF_ZONE_RADIUS_RATIO, GOAL_LINE_STROKE_WIDTH, WALL_THICKNESS } from './constants'
import type { GoalAxis, GoalPost, GoalSide, RinkLayout, RinkPlayer } from './types'

// Room for the walls drawn around a rink in its table's shape (hasTableShape). A rink that fills the
// window needs none: the device's own edge reads as the boundary.
function boardMargin(screenWidth: number, screenHeight: number): number {
  return hasTableShape(screenWidth, screenHeight) ? WALL_THICKNESS : 0
}

export function computeViewportSize(screenWidth: number, screenHeight: number, insets: EdgeInsets): { width: number; height: number } {
  const margin = boardMargin(screenWidth, screenHeight)
  return {
    width: screenWidth - insets.left - insets.right - margin * 2,
    height: screenHeight - insets.top - insets.bottom - margin * 2
  }
}

// The safe-area insets at each end of the local short (goal-line) and long (goal-to-goal) axes.
function axisInsets(insets: EdgeInsets, goalAxis: GoalAxis): { shortStart: number; longStart: number; longEnd: number } {
  return goalAxis === 'vertical' ? { shortStart: insets.left, longStart: insets.top, longEnd: insets.bottom } : { shortStart: insets.top, longStart: insets.left, longEnd: insets.right }
}

// The LOCAL rink container: the whole screen, safe-area insets included, S wide (short axis, where
// the goals sit) by L tall (goal to goal). A screen that turns its rink in a wide window (Air Hockey)
// sizes the view it turns to this. It covers the insets so that with Rink on the pocket behind each
// goal can reach into the otherwise empty status bar and home indicator space; computeRinkLayout
// keeps the playing field itself clear of them.
export function computeLocalContainerSize(screenWidth: number, screenHeight: number, goalAxis: GoalAxis): { width: number; height: number } {
  return goalAxis === 'vertical' ? { width: screenWidth, height: screenHeight } : { width: screenHeight, height: screenWidth }
}

// The rink's own short and long extents (S, L) inside the safe area: a table's shape (longToShort)
// centered and clear of the corner chips in a wide window, the whole safe area anywhere else.
function computeFieldExtents(screenWidth: number, screenHeight: number, insets: EdgeInsets, goalAxis: GoalAxis, longToShort: number): { S: number; L: number; availableShort: number; availableLong: number } {
  const { width: availableWidth, height: availableHeight } = computeViewportSize(screenWidth, screenHeight, insets)
  const availableShort = goalAxis === 'vertical' ? availableWidth : availableHeight
  const availableLong = goalAxis === 'vertical' ? availableHeight : availableWidth

  if (!hasTableShape(screenWidth, screenHeight)) return { S: availableShort, L: availableLong, availableShort, availableLong }

  // The walls drawn outside it are already in computeViewportSize's margin.
  const fit = fitClearOfCornerChips(availableWidth, availableHeight, goalAxis === 'vertical' ? 1 / longToShort : longToShort)
  const [S, L] = goalAxis === 'vertical' ? [fit.width, fit.height] : [fit.height, fit.width]
  return { S, L, availableShort, availableLong }
}

// Which local side a player defends: player 1 the bottom, player 2 the top, always.
export function playerGoalSide(player: RinkPlayer): GoalSide {
  return player === 1 ? 'bottom' : 'top'
}

function buildGoalPosts(x: number, y: number, height: number, goalStart: number, goalEnd: number, radius: number): GoalPost[] {
  return [
    // Player 2 defends the local top line (y).
    { x: x + goalStart, y, radius, player: 2 },
    { x: x + goalEnd, y, radius, player: 2 },
    // Player 1 defends the local bottom line (y + height).
    { x: x + goalStart, y: y + height, radius, player: 1 },
    { x: x + goalEnd, y: y + height, radius, player: 1 }
  ]
}

export interface RinkLayoutOptions {
  screenWidth: number
  screenHeight: number
  insets: EdgeInsets
  goalAxis: GoalAxis
  // The puck's radius and the radius of whatever guards a goal (Air Hockey's mallet, Disc Hockey's
  // discs), as fractions of the rink's short edge S, so nothing jumps size when the window turns.
  puckRadiusRatio: number
  guardRadiusRatio: number
  // How much of the goal stays open around one guard sitting dead center in it: the goal's width is
  // derived from the span a centered guard blocks, 2 x (guard + puck radius), so this one number
  // decides how easy the goal is to guard, for every size.
  openFraction: number
  // Rounded corners and a pocket behind each goal (see below), or square corners and a goal line at
  // the safe area's edge.
  rink: boolean
  // Long edge over short in a wide window (a table's shape, see hasTableShape).
  longToShort: number
  // A radius, as a fraction of S, that has to fit in the pocket behind the goal mouth (Disc Hockey's
  // discs, which skate behind the net). Without it the pocket is sized off the puck alone.
  pocketFitRatio?: number
}

// The rink's geometry, in the canonical local space (goals at the local top and bottom). goalAxis
// only decides which real screen dimension is the short edge, so every size derives from the true
// short edge whichever way the window is turned.
export function computeRinkLayout({ screenWidth, screenHeight, insets, goalAxis, puckRadiusRatio, guardRadiusRatio, openFraction, rink, longToShort, pocketFitRatio }: RinkLayoutOptions): RinkLayout {
  const { S, L, availableShort, availableLong } = computeFieldExtents(screenWidth, screenHeight, insets, goalAxis, longToShort)
  const { shortStart, longStart, longEnd } = axisInsets(insets, goalAxis)

  const margin = boardMargin(screenWidth, screenHeight)
  const puckRadius = S * puckRadiusRatio
  const guardRadius = S * guardRadiusRatio
  const blockingSpan = (guardRadius + puckRadius) * 2
  const goalWidth = blockingSpan / (1 - openFraction)
  const goalStart = (S - goalWidth) / 2
  const goalEnd = goalStart + goalWidth

  // Rink only: rounded outer corners and a real pocket behind each goal the puck can skate into (see
  // stepRinkPuck: the corners and the one-way door). Both 0 when it's off: square corners and a
  // permeable goal line at the safe area's edge, where a puck whose center clears the posts and the
  // line scores at once.
  //
  // The depth must be >= 2*puckRadius + WALL_THICKNESS so a gradual score can fully clear the line
  // before meeting the pocket's back wall; 2.5x leaves real margin. It also fits pocketFitRatio's
  // radius behind the mouth, and it's floored at both long-axis insets so the pocket reaches the
  // physical screen edge at both ends (see the borrows below).
  const fitDepth = pocketFitRatio === undefined ? 0 : S * pocketFitRatio * 2 + GOAL_LINE_STROKE_WIDTH
  const behindGoalDepth = rink ? Math.max(puckRadius * 2.5 + WALL_THICKNESS, fitDepth, longStart, longEnd) : 0
  const cornerRadius = rink ? S * 0.12 : 0

  // Rather than shrink the field by the full behindGoalDepth at both ends, borrow from the safe-area
  // insets first: that space is otherwise empty background. Capped at each inset; whatever's left
  // still shrinks the field. With unequal insets the smaller end can't borrow its full share, so that
  // goal line sits slightly in from its edge.
  const startBorrow = Math.min(behindGoalDepth, longStart)
  const endBorrow = Math.min(behindGoalDepth, longEnd)

  const x = shortStart + margin + (availableShort - S) / 2
  const outerTop = longStart + margin + (availableLong - L) / 2 - startBorrow
  const y = outerTop + behindGoalDepth
  const width = S
  const height = L - behindGoalDepth * 2 + startBorrow + endBorrow

  const postRadius = puckRadius * 0.18

  return {
    x,
    y,
    width,
    height,
    goalAxis,
    wallThickness: GOAL_LINE_STROKE_WIDTH,
    goalWidth,
    goalStart,
    goalEnd,
    puckRadius,
    centerX: x + width / 2,
    centerY: y + height / 2,
    obstacles: [],
    goalPosts: buildGoalPosts(x, y, height, goalStart, goalEnd, postRadius),
    cornerRadius,
    behindGoalDepth
  }
}

export function centerPuck(board: RinkLayout): { x: number; y: number } {
  return { x: board.centerX, y: board.centerY }
}

// The rink's faceoff circles, two per player flanking their own goal (Box Hockey's offsets).
const FACEOFF_OFFSET_Y_RATIO = 0.42

export function faceoffZoneCenters(board: RinkLayout, player: RinkPlayer): { x: number; y: number }[] {
  const goalCX = board.x + (board.goalStart + board.goalEnd) / 2
  const offsetX = board.width * 0.27
  const offsetY = (board.height / 2) * FACEOFF_OFFSET_Y_RATIO
  const cy = playerGoalSide(player) === 'bottom' ? board.y + board.height - offsetY : board.y + offsetY
  return [
    { x: goalCX - offsetX, y: cy },
    { x: goalCX + offsetX, y: cy }
  ]
}

export function faceoffZoneCenter(board: RinkLayout, player: RinkPlayer, zoneIndex: 0 | 1): { x: number; y: number } {
  return faceoffZoneCenters(board, player)[zoneIndex]
}

export function faceoffZoneRadius(board: RinkLayout): number {
  return board.width * FACEOFF_ZONE_RADIUS_RATIO
}
