import type { Vec2 } from '@tastic/core/math'

// How far a play screen turns its board to fit the window.
export type BoardTurn = 0 | 90 | -90

// A direction or velocity as the player sees it on the screen (+x right, +y down), in the board's own
// local axes: the inverse of the turn the play screen draws the board with.
export function screenToLocalVector(x: number, y: number, turn: BoardTurn): Vec2 {
  'worklet'
  if (turn === 90) return { x: y, y: -x }
  if (turn === -90) return { x: -y, y: x }
  return { x, y }
}
