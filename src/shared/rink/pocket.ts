import type { GoalSide, RinkLayout } from './types'

// The pocket behind each goal line, as the rink games' reducers keep track of it (moved out of Air
// Hockey's and Disc Hockey's useGameState, 2026-12-05, where each had its own copy).

// The pocket the puck sits fully inside (entirely past that goal line), or null.
export function puckPocket(puck: { y: number }, board: Pick<RinkLayout, 'y' | 'height' | 'puckRadius'>): GoalSide | null {
  if (puck.y + board.puckRadius < board.y) return 'top'
  if (puck.y - board.puckRadius > board.y + board.height) return 'bottom'
  return null
}

// A game's count of the puck striking the one-way door at a goal mouth (Board's flash, Air Hockey's
// stat), kept in its GameState.
export interface DoorHits {
  // Never resets between rounds: the board diffs it against the last one it saw.
  goalDoorHitCount: number
  lastGoalDoorSide: GoalSide | null
  // The pocket whose door the puck has already hit since it last went fully behind that goal line,
  // or null.
  pocketDoorHit: GoalSide | null
}

// A puck rattling between a pocket's back wall and its one-way door hits the door again on every lap:
// only the first hit of each pocket visit counts. `goalDoorHit` is the door this step's bounce was
// against, if any, and `pocket` the pocket the puck is in after the step (puckPocket); out of the
// pockets, the visit is over.
export function countDoorHit(prev: DoorHits, goalDoorHit: GoalSide | null, pocket: GoalSide | null): DoorHits {
  const counted = goalDoorHit !== prev.pocketDoorHit ? goalDoorHit : null
  return {
    goalDoorHitCount: counted ? prev.goalDoorHitCount + 1 : prev.goalDoorHitCount,
    lastGoalDoorSide: counted ?? prev.lastGoalDoorSide,
    pocketDoorHit: pocket === null ? null : (counted ?? prev.pocketDoorHit)
  }
}
