// The score arcs around each goal's crease, one per point needed to win (GoalEnds and GoalCelebration draw them, and
// the store art does too). No Skia here, so anything can import it. From @tastic/physics, home since 2026-12-31: this
// is the only project that used it.

export interface GoalWedge {
  startAngle: number
  sweepAngle: number
}

// The gap between two arcs, degrees: half comes off each end of each one.
export const WEDGE_GAP_DEG = 5

// A crease's half circle in `count` equal wedges, edge to edge, from `baseAngle` (where the crease's own arc starts)
// the way the arc is drawn.
export function computeGoalWedges(count: number, baseAngle: number): GoalWedge[] {
  const sweepAngle = 180 / count
  return Array.from({ length: count }, (_, i) => ({ startAngle: baseAngle + i * sweepAngle, sweepAngle }))
}
