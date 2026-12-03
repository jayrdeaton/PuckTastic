// The rink Air Hockey and Disc Hockey are played on (moved out of Air Hockey, 2026-12-03, so Disc
// Hockey could use it: a game never imports another game). Everything is in the canonical LOCAL
// space: goals at the local top and bottom whatever the window's shape, player 1 defending the bottom
// (see playerGoalSide in geometry.ts). GoalAxis records which real screen axis the goals sit on, for
// the one screen that turns its rink in a wide window (Air Hockey).

export type RinkPlayer = 1 | 2

// Which physical screen axis the two goals sit on: 'vertical' (top/bottom) in a tall window,
// 'horizontal' (left/right) in a wide one. See computeRinkLayout, the one place it branches geometry
// (which real dimension is the short edge).
export type GoalAxis = 'vertical' | 'horizontal'

export type GoalSide = 'top' | 'bottom'

export interface Obstacle {
  x: number
  y: number
  width: number
  height: number
}

// A small round peg at one edge of a goal mouth. Round, so circleVsCircle gives a true curved
// deflection, and colored per goal rather than the neutral wall color.
export interface GoalPost {
  x: number
  y: number
  radius: number
  player: RinkPlayer
}

export interface RinkLayout {
  x: number
  y: number
  width: number
  height: number
  goalAxis: GoalAxis
  wallThickness: number
  goalWidth: number
  // The goal opening's [start, end] along the local x axis.
  goalStart: number
  goalEnd: number
  puckRadius: number
  centerX: number
  centerY: number
  // Always empty: an open rink has no center divider. Kept so a variant could add some.
  obstacles: Obstacle[]
  goalPosts: GoalPost[]
  // Both 0 unless Rink is on (see computeRinkLayout).
  cornerRadius: number // rounded-corner radius at the 4 outer boundary corners
  behindGoalDepth: number // how far the true boundary reaches past the goal line, behind each goal
}

export interface PuckState {
  x: number
  y: number
  vx: number
  vy: number
}
