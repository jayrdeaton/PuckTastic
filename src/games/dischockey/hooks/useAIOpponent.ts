import { useEffect, useRef } from 'react'

import { GameRules } from '@/games/dischockey/hooks/useGameState'
import { AiDifficulty, BoardLayout, GameState, Player } from '@/games/dischockey/types'
import { createShotPlanner, PlannedFlick, ShotPlanner, thinkDelayMs } from '@/games/dischockey/utils/aiOpponent'

interface AIOptions {
  state: GameState
  // The live state: where the pieces are now (a frame that only moves them doesn't render).
  live: () => GameState
  onStep: (listener: (state: GameState) => void) => () => void
  board: BoardLayout
  aiPlayer: Player | null
  difficulty: AiDifficulty
  rules: GameRules
  paused: boolean
  flick: (player: Player, disc: number, vx: number, vy: number) => void
}

// How long one slice of planning may hold the JS thread (ms): everything is at rest while the CPU
// thinks, so nothing else waits on it but the screen.
const PLAN_SLICE_MS = 12

// The CPU's turn: when it's the CPU's to move and nothing's paused, it plans a flick a slice at a time
// (each slice its own zero-delay task, so the screen stays live), and flicks once it's planned and its
// think delay has passed. Any change of turn, a pause or a new match cancels it. It plays only once
// everything has stopped: it doesn't take the Eager setting's early flicks.
export function useAIOpponent({ state, live, board, aiPlayer, difficulty, rules, paused, flick }: AIOptions) {
  const latest = useRef({ board, rules, flick, live })
  useEffect(() => {
    latest.current = { board, rules, flick, live }
  })

  const myTurn = aiPlayer !== null && state.phase === 'aiming' && state.mover === aiPlayer && !paused
  // A new turn is a new object for these (FLICK, a slide ending, formation), so the effect below starts
  // over for each one.
  const turnKey = myTurn ? `${state.scores[0]}-${state.scores[1]}-${state.shots[0]}-${state.shots[1]}-${state.shotClockPasses}` : null

  useEffect(() => {
    if (turnKey === null || aiPlayer === null) return
    const { board: plannedBoard, rules: plannedRules, live: getLive } = latest.current
    const start = getLive()
    const timers: ReturnType<typeof setTimeout>[] = []
    const startedAt = Date.now()
    const delay = thinkDelayMs(difficulty)
    const planner: ShotPlanner = createShotPlanner(start, plannedBoard, aiPlayer, difficulty, plannedRules.friction)
    const take = (shot: PlannedFlick) => {
      const wait = Math.max(0, delay - (Date.now() - startedAt))
      timers.push(setTimeout(() => latest.current.flick(aiPlayer, shot.disc, shot.vx, shot.vy), wait))
    }
    const slice = () => {
      if (planner.work(PLAN_SLICE_MS)) take(planner.result())
      else timers.push(setTimeout(slice, 0))
    }
    timers.push(setTimeout(slice, 0))
    return () => timers.forEach(clearTimeout)
  }, [turnKey, aiPlayer, difficulty])
}
