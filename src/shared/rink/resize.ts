import { useEffect, useRef } from 'react'

import type { MovingBody } from './bodies'
import type { RinkLayout } from './types'

// Keeping the pieces in place when the rink is resized (moved out of Air Hockey's and Disc Hockey's
// useGameState, 2026-12-05, where each had its own copy). Positions are absolute pixels on one board,
// but the board can change at any moment, not just once at mount: the safe area resolves after the
// first paint, a window can be resized at any time, and Air Hockey's rink turns with a window that
// goes from tall to wide mid-rally. Rescaling on every board change, in every phase, is what keeps the
// pieces where they were.

// The part of a board a rescale reads: its playing field.
export type RinkField = Pick<RinkLayout, 'x' | 'y' | 'width' | 'height'>

// A zero-sized board: the web's first render, before there's a window size to measure. Nothing can
// have been played on one.
function isDegenerate(board: RinkField): boolean {
  return board.width <= 0 || board.height <= 0
}

// A body (the puck, a mallet, a disc) at the same fraction of the new board's playing field as it was
// of the old one's, its velocity scaled by the same ratio so a moving piece keeps its pace. From a
// degenerate board there's no fraction to take, so it goes to dead center, unscaled, rather than to
// NaN. Anything else the body carries (a mallet's grip) comes along unchanged.
export function rescaleBody<T extends MovingBody>(body: T, prevBoard: RinkField, board: RinkField): T {
  const degenerate = isDegenerate(prevBoard)
  const fx = degenerate ? 0.5 : (body.x - prevBoard.x) / prevBoard.width
  const fy = degenerate ? 0.5 : (body.y - prevBoard.y) / prevBoard.height
  const scaleX = degenerate ? 1 : board.width / prevBoard.width
  const scaleY = degenerate ? 1 : board.height / prevBoard.height
  return { ...body, x: board.x + fx * board.width, y: board.y + fy * board.height, vx: body.vx * scaleX, vy: body.vy * scaleY }
}

// Calls rescale(prevBoard, board) each time the board changes after the first render, or restart(board)
// when the board it had was degenerate: rescaleBody would put every piece on the same center spot from
// there, where starting over puts each on its own. Keep both callbacks stable (useCallback): the
// effect runs again whenever one changes, harmlessly, since it only acts on a new board.
export function useRinkResize<B extends RinkField>(board: B, rescale: (prevBoard: B, board: B) => void, restart: (board: B) => void): void {
  const prevBoardRef = useRef(board)
  useEffect(() => {
    const prevBoard = prevBoardRef.current
    if (board === prevBoard) return
    prevBoardRef.current = board
    if (isDegenerate(prevBoard)) {
      restart(board)
      return
    }
    rescale(prevBoard, board)
  }, [board, rescale, restart])
}
