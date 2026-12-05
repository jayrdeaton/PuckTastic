import { useGameLoop } from '@tastic/core'
import { useCallback, useEffect, useRef } from 'react'

import { GOAL_SERVE_PAUSE_MS, MAX_PADDLE_SPEED, PADDLE_RECALL_SPEED, PADDLE_VELOCITY_SMOOTHING_FRAMES } from '@/games/airhockey/constants/game'
import { BoardLayout, GameState, PaddleState, Player, PuckState } from '@/games/airhockey/types'
import { centerPaddle, centerPuck, clampToOwnHalf, faceoffZoneCenter } from '@/games/airhockey/utils/board'
import { applyPaddleCollision, clampPaddleSpeed, collidePuckWithFreePaddle, computePaddleVelocity, confinePaddle, stepFreePaddle, stepPhysics } from '@/games/airhockey/utils/physics'
import { changedBesides, useMotionReducer } from '@/shared/motion/useMotionReducer'
import { countDoorHit, puckPocket } from '@/shared/rink/pocket'
import { rescaleBody, useRinkResize } from '@/shared/rink/resize'

// Where each player's mallet is headed: held to x, y (a finger, keys or the CPU), or let go of there
// with the finger's velocity (`release`, px per 60 Hz frame), which the mallet slides on with once it
// gets there (see movePaddle). null: nothing has held it yet, so it slides free.
export interface PaddleTarget {
  x: number
  y: number
  release?: { vx: number; vy: number }
}
type PaddleTargets = Record<Player, PaddleTarget | null>

type Action = { type: 'TICK'; board: BoardLayout; dt: number; targets: PaddleTargets } | { type: 'START' } | { type: 'GOAL_SERVE'; board: BoardLayout; zoneIndex: 0 | 1 } | { type: 'RESET'; board: BoardLayout } | { type: 'RESCALE'; prevBoard: BoardLayout; board: BoardLayout }

// A mallet's target, onto a resized board the same way as the pieces (the shared rink's rescaleBody,
// 2026-12-05), its release velocity with it.
function rescaleTarget(target: PaddleTarget | null, prevBoard: BoardLayout, board: BoardLayout): PaddleTarget | null {
  if (target === null) return null
  const point = rescaleBody({ x: target.x, y: target.y, vx: target.release?.vx ?? 0, vy: target.release?.vy ?? 0 }, prevBoard, board)
  return target.release ? { x: point.x, y: point.y, release: { vx: point.vx, vy: point.vy } } : { x: point.x, y: point.y }
}

function makeInitialState(board: BoardLayout): GameState {
  const puckPos = centerPuck(board)
  const p1 = centerPaddle(board, 1)
  const p2 = centerPaddle(board, 2)
  return {
    phase: 'idle',
    scores: [0, 0],
    puck: { ...puckPos, vx: 0, vy: 0 },
    paddles: { 1: { ...p1, vx: 0, vy: 0, grip: 'free' }, 2: { ...p2, vx: 0, vy: 0, grip: 'free' } },
    lastScoredGoal: null,
    bounceCount: 0,
    goalDoorHitCount: 0,
    lastGoalDoorSide: null,
    pocketDoorHit: null,
    puckInPlay: false
  }
}

// Commits one player's paddle from its raw target position into a real, velocity-bearing
// PaddleState - an EMA over the instantaneous per-tick velocity (rather than a plain moving-
// average ring buffer) so a single jittery touch sample can't read as a wild instantaneous
// velocity: PADDLE_VELOCITY_SMOOTHING_FRAMES doubles as the EMA's effective window, expressed
// purely as a function of the PREVIOUS committed paddle state (already itself smoothed from the
// tick before) - no separate history buffer needs to live anywhere.
function commitPaddle(prev: PaddleState, target: { x: number; y: number }, dt: number): PaddleState {
  const instant = computePaddleVelocity(prev.x, prev.y, target.x, target.y, dt)
  const alpha = 1 / PADDLE_VELOCITY_SMOOTHING_FRAMES
  const smoothed = clampPaddleSpeed(prev.vx + (instant.vx - prev.vx) * alpha, prev.vy + (instant.vy - prev.vy) * alpha)
  return { x: target.x, y: target.y, vx: smoothed.vx, vy: smoothed.vy, grip: 'held' }
}

// One player's mallet over a tick, by what holds it (Jay, 2026-12-03). Nothing holding it, or let go
// of and already sliding: it slides on (stepFreePaddle). Held and caught up with its target: it
// follows exactly (commitPaddle). A finger put down away from it, or let go of before it got there:
// it races there at PADDLE_RECALL_SPEED, not a teleport, held all the way (the puck can't move it, and
// it can hit the puck on the way); arriving, it's held, or if the finger has lifted meanwhile it slides
// off with the finger's release velocity (a tap stops it there). Every move is kept where a mallet can
// be (confinePaddle): a finger behind the goal draws the mallet only as far as the net, and one let go
// of there lets the mallet go where the net stopped it.
function movePaddle(prev: PaddleState, target: PaddleTarget | null, board: BoardLayout, player: Player, dt: number): PaddleState {
  const grip = prev.grip ?? 'held'
  if (target === null || (target.release && grip === 'free')) return stepFreePaddle(prev, board, player, dt)
  const dx = target.x - prev.x
  const dy = target.y - prev.y
  const distance = Math.hypot(dx, dy)
  const reach = PADDLE_RECALL_SPEED * dt
  const caughtUp = grip === 'held' && !target.release
  const arrives = caughtUp || distance <= reach
  const wanted = arrives ? target : { x: prev.x + (dx / distance) * reach, y: prev.y + (dy / distance) * reach }
  const kept = confinePaddle(prev, wanted, board, player)
  if (target.release && (arrives || kept.normals.length > 0)) return { x: kept.x, y: kept.y, vx: target.release.vx, vy: target.release.vy, grip: 'free' }
  const moved = commitPaddle(prev, kept, dt)
  return arrives ? moved : { ...moved, grip: 'reaching' }
}

export function makeReducer(scoreToWin: number, friction: number) {
  return function reducer(state: GameState, action: Action): GameState {
    switch (action.type) {
      // idle -> live: the "get ready" beat, same pause GOAL_SERVE gives after a goal (see
      // useGameState's own effect below). The puck is already on its spot (center from
      // makeInitialState, or a faceoff zone after TICK re-served a stranded puck), so this only has
      // to flip the phase, no repositioning needed.
      case 'START':
        if (state.phase !== 'idle') return state
        return { ...state, phase: 'live' }

      case 'TICK': {
        if (state.phase !== 'live') return state

        const paddles = {
          1: movePaddle(state.paddles[1], action.targets[1], action.board, 1, action.dt),
          2: movePaddle(state.paddles[2], action.targets[2], action.board, 2, action.dt)
        }

        // A held (or reaching) mallet is a hand's: the puck bounces off it and can't move it. A loose
        // one is knocked as well (collidePuckWithFreePaddle).
        let puck: PuckState = state.puck
        for (const player of [1, 2] as const) {
          if (paddles[player].grip === 'free') {
            const hit = collidePuckWithFreePaddle(puck, paddles[player], action.board, player)
            puck = hit.puck
            paddles[player] = hit.paddle
          } else {
            puck = applyPaddleCollision(puck, state.paddles[player], paddles[player], action.board.puckRadius, action.board.paddleRadius)
          }
        }
        const result = stepPhysics(puck, action.board, action.dt, friction)

        // Only the first door hit of each pocket visit counts (the stat and Board's flash). The CPU's
        // mallet never goes into a pocket, and a player's only around the net (confinePaddle), so a
        // puck that stops in one is re-served (below).
        const pocket = puckPocket(result, action.board)
        const { goalDoorHitCount, lastGoalDoorSide, pocketDoorHit } = countDoorHit(state, result.goalDoorHit, pocket)

        if (result.scored !== null) {
          const scores: [number, number] = [state.scores[0], state.scores[1]]
          scores[result.scored - 1]++
          const nextPuck: PuckState = { x: result.x, y: result.y, vx: 0, vy: 0 }
          // Player 1 scores by entering the LOCAL TOP goal (player 2's own crease - see
          // playerGoalSide in utils/board.ts and stepPhysics' own scored:1/2 convention), so the
          // celebration's physical side is the inverse of the scoring player number.
          const lastScoredGoal = result.scored === 1 ? 'top' : 'bottom'
          if (scores[result.scored - 1] >= scoreToWin) {
            return { ...state, phase: 'gameOver', scores, puck: nextPuck, paddles, lastScoredGoal, goalDoorHitCount, lastGoalDoorSide, pocketDoorHit: null, puckInPlay: false }
          }
          return { ...state, phase: 'goalScored', scores, puck: nextPuck, paddles, lastScoredGoal, goalDoorHitCount, lastGoalDoorSide, pocketDoorHit: null, puckInPlay: false }
        }

        const bounceCount = result.bounced ? state.bounceCount + 1 : state.bounceCount

        // Unlike BoxHockey, a stopped puck does not end anything here - there is no turn to pass.
        // It simply sits there, mid-rally, until a paddle touches it again, same as a real table.
        // Except behind a goal line, where no paddle can follow it. Pucks back there skip friction
        // (see stepPhysicsOnce), but every bounce between the one-way door and the pocket's back
        // wall still costs WALL_RESTITUTION, so one with little sideways speed slows to a stop
        // without ever getting out. Re-serve it, with no goal, from the nearer faceoff zone in that
        // end (the top pocket sits behind player 2's goal, the same mapping GOAL_SERVE uses for the
        // scored-on player), after the usual 'idle' serve beat.
        if (result.stopped && pocket !== null) {
          const owner: Player = pocket === 'top' ? 2 : 1
          const goalCX = action.board.x + (action.board.goalStart + action.board.goalEnd) / 2
          const puckPos = faceoffZoneCenter(action.board, owner, result.x < goalCX ? 0 : 1)
          return { ...state, phase: 'idle', puck: { ...puckPos, vx: 0, vy: 0 }, paddles, bounceCount, goalDoorHitCount, lastGoalDoorSide, pocketDoorHit: null, puckInPlay: false }
        }

        // In play from the first tick a paddle sets the puck moving; it stays so until the puck is
        // next placed at rest (a goal, a re-serve), even if friction stops it mid-rally.
        const puckInPlay = state.puckInPlay || result.vx !== 0 || result.vy !== 0
        return { ...state, puck: result, paddles, bounceCount, goalDoorHitCount, lastGoalDoorSide, pocketDoorHit, puckInPlay }
      }

      // Post-goal re-serve - see useGameState's own GOAL_SERVE_PAUSE_MS timer. Unlike BoxHockey
      // there's no possession/turn logic to resolve here (either player can go for the puck the
      // instant it lands), but the SPOT itself isn't neutral: the puck spawns at one of the
      // scored-on player's own rink faceoff zones (action.zoneIndex, randomized at the dispatch
      // site below - reducers stay pure) rather than dead center, the same way a real rink awards
      // the ensuing faceoff to whoever just conceded.
      //
      // The mallets stay where they are, as on a real table (Jay, 2026-12-03; they went back to
      // center until then): held, reaching or sliding, they carry on from where the goal stopped
      // them. So the puck isn't served under the scored-on player's mallet, it takes the other zone
      // when that one is covered (one mallet can't cover both: they're over half the rink's width apart).
      case 'GOAL_SERVE': {
        if (state.phase !== 'goalScored') return state
        const scoredOnPlayer: Player = state.lastScoredGoal === 'top' ? 2 : 1
        const mallet = state.paddles[scoredOnPlayer]
        const covered = (spot: { x: number; y: number }) => Math.hypot(spot.x - mallet.x, spot.y - mallet.y) < action.board.puckRadius + action.board.paddleRadius
        const picked = faceoffZoneCenter(action.board, scoredOnPlayer, action.zoneIndex)
        const puckPos = covered(picked) ? faceoffZoneCenter(action.board, scoredOnPlayer, action.zoneIndex === 0 ? 1 : 0) : picked
        return {
          ...state,
          phase: 'live',
          puck: { ...puckPos, vx: 0, vy: 0 },
          lastScoredGoal: null,
          puckInPlay: false
        }
      }

      case 'RESET':
        return makeInitialState(action.board)

      case 'RESCALE':
        return {
          ...state,
          puck: rescaleBody(state.puck, action.prevBoard, action.board),
          paddles: { 1: rescaleBody(state.paddles[1], action.prevBoard, action.board), 2: rescaleBody(state.paddles[2], action.prevBoard, action.board) }
        }

      default:
        return state
    }
  }
}

// Drawn on the UI thread, in this order: the puck, player 1's paddle, player 2's.
function positions(state: GameState): number[] {
  return [state.puck.x, state.puck.y, state.paddles[1].x, state.paddles[1].y, state.paddles[2].x, state.paddles[2].y]
}

export function useGameState(board: BoardLayout, scoreToWin: number, friction: number, paused: boolean) {
  // A tick that only moves the puck and paddles doesn't render: they're drawn on the UI thread from
  // `drawn` (see useMotionReducer). Anything else a tick changes renders once the puck is drawn
  // there (a goal, a bounce's sound, a door flash, the puck first going into play). A stranded puck
  // re-served from inside a tick (TICK's 'idle' branch) jumps to its spot rather than gliding there.
  // The reducer is made fresh every render, so scoreToWin/friction changes reach the next action.
  const { state, live, dispatch, step, onStep, drawn } = useMotionReducer(makeReducer(scoreToWin, friction), () => makeInitialState(board), {
    positions,
    renders: (prev: GameState, next: GameState) => changedBesides(prev, next, ['puck', 'paddles']),
    jumps: (prev: GameState, next: GameState) => prev.phase === 'live' && next.phase === 'idle'
  })

  const boardRef = useRef(board)
  useEffect(() => {
    boardRef.current = board
  })

  // Raw, unthrottled paddle targets - written every touch sample (TouchInputLayer) or AI decision
  // (useAIOpponent) via setPaddleTarget below, WITHOUT dispatching (a dispatch per touch sample
  // would re-render well over 60 times a second on some devices). The physics tick reads whatever
  // this ref currently holds once per animation frame - the same cadence stepPhysics itself runs
  // at - and folds the read into the SAME TICK dispatch that also steps the puck, so a player's
  // and the AI's target both flow through this identical commit path (see movePaddle above). Empty
  // until something first holds a mallet, so an untouched one is loose and the puck can knock it.
  const paddleTargetsRef = useRef<PaddleTargets>({ 1: null, 2: null })

  const setPaddleTarget = useCallback((player: Player, x: number, y: number) => {
    const clamped = clampToOwnHalf(x, y, boardRef.current, player, boardRef.current.paddleRadius, true)
    paddleTargetsRef.current = { ...paddleTargetsRef.current, [player]: clamped }
  }, [])

  // A finger lifting off a mallet (TouchInputLayer), with its velocity in rink px per second: the
  // mallet slides on with it, capped at MAX_PADDLE_SPEED, once it's where the finger was (see
  // movePaddle). The gesture's own velocity, not the mallet's, which only counts the frames the
  // finger's moves reached the physics: a fling's last few may not have.
  const releasePaddle = useCallback((player: Player, vxPerSecond: number, vyPerSecond: number) => {
    const target = paddleTargetsRef.current[player]
    if (target === null) return
    const release = clampPaddleSpeed(vxPerSecond / 60, vyPerSecond / 60, MAX_PADDLE_SPEED)
    paddleTargetsRef.current = { ...paddleTargetsRef.current, [player]: { x: target.x, y: target.y, release } }
  }, [])

  useGameLoop((dt) => step({ type: 'TICK', board: boardRef.current, dt, targets: paddleTargetsRef.current }, dt), { enabled: state.phase === 'live' && !paused, maxDt: 2.5 })

  const resetGame = useCallback(
    (currentBoard: BoardLayout) => {
      paddleTargetsRef.current = { 1: null, 2: null }
      dispatch({ type: 'RESET', board: currentBoard })
    },
    [dispatch]
  )

  // The initial state (makeInitialState(board), above) is only ever made once, at this hook's first
  // mount, but the board can change again at any time: the pieces and the mallets' targets keep their
  // places as fractions of the rink (the shared rink's useRinkResize, 2026-12-05), and a degenerate
  // first board (the web's first render) starts the match over instead, each piece on its own spot.
  const rescale = useCallback(
    (prevBoard: BoardLayout, nextBoard: BoardLayout) => {
      paddleTargetsRef.current = { 1: rescaleTarget(paddleTargetsRef.current[1], prevBoard, nextBoard), 2: rescaleTarget(paddleTargetsRef.current[2], prevBoard, nextBoard) }
      dispatch({ type: 'RESCALE', prevBoard, board: nextBoard })
    },
    [dispatch]
  )
  useRinkResize(board, rescale, resetGame)

  // Owns the idle->live and goalScored->live pauses itself, rather than pushing timer bookkeeping
  // out to game.tsx - this is the game's own internal rhythm, not something the screen layer
  // needs to orchestrate. Re-runs (and so restarts the pause from scratch) whenever `paused`
  // toggles, so a settings/quit-confirm dialog opened mid-pause doesn't let the puck go live off
  // a stale timer that counted time the dialog was covering the board.
  useEffect(() => {
    if (paused) return
    if (state.phase === 'idle' || state.phase === 'goalScored') {
      const t = setTimeout(() => {
        if (state.phase === 'idle') dispatch({ type: 'START' })
        else dispatch({ type: 'GOAL_SERVE', board: boardRef.current, zoneIndex: Math.random() < 0.5 ? 0 : 1 })
      }, GOAL_SERVE_PAUSE_MS)
      return () => clearTimeout(t)
    }
    return undefined
  }, [state.phase, paused, dispatch])

  return { state, live, onStep, drawn, setPaddleTarget, releasePaddle, resetGame }
}
