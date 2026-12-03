import { useGameLoop } from '@tastic/core'
import { useCallback, useEffect, useRef } from 'react'

import { GOAL_PAUSE_MS, MAX_DISC_SPEED, MAX_SLIDE_FRAMES } from '@/games/dischockey/constants/game'
import { BoardLayout, Body, GameState, GoalSide, Player } from '@/games/dischockey/types'
import { discOwner, formation } from '@/games/dischockey/utils/board'
import { stepTable, TableFriction } from '@/games/dischockey/utils/physics'
import { changedBesides, useMotionReducer } from '@/shared/motion/useMotionReducer'
import { STOP_THRESHOLD } from '@/shared/rink/constants'

export type Action =
  // A frame of the slide. eagerSpeed: how slow everything must be before the waiting side may flick
  // early (EAGER_SPEED_THRESHOLDS; STOP_THRESHOLD for never).
  | { type: 'STEP'; board: BoardLayout; dt: number; friction: TableFriction; eagerSpeed: number }
  // A side flicks one of its discs, px per 60 Hz frame (see flickVelocity).
  | { type: 'FLICK'; player: Player; disc: number; vx: number; vy: number }
  | { type: 'COIN_FLIP_DONE' }
  // The shot clock ran out on `player`'s turn: it passes to the other side.
  | { type: 'SHOT_CLOCK'; player: Player }
  | { type: 'FORMATION'; board: BoardLayout }
  | { type: 'RESET'; board: BoardLayout; firstPlayer: Player }
  | { type: 'RESCALE'; prevBoard: BoardLayout; board: BoardLayout }

export function otherPlayer(player: Player): Player {
  return player === 1 ? 2 : 1
}

// A new match: everything in formation, and the coin flip to decide who moves first (`firstPlayer`,
// drawn by the caller: the reducer stays pure).
export function makeInitialState(board: BoardLayout, firstPlayer: Player): GameState {
  const { puck, discs } = formation(board)
  return {
    phase: 'coinFlip',
    scores: [0, 0],
    currentPlayer: firstPlayer,
    mover: null,
    puck,
    discs,
    lastShooter: null,
    lastScoredGoal: null,
    lastGoalOwn: false,
    bounceCount: 0,
    knockCount: 0,
    goalDoorHitCount: 0,
    lastGoalDoorSide: null,
    pocketDoorHit: null,
    slideFrames: 0,
    shotClockPasses: 0,
    shots: [0, 0],
    ownGoals: [0, 0]
  }
}

function still(body: Body): Body {
  return body.vx === 0 && body.vy === 0 ? body : { ...body, vx: 0, vy: 0 }
}

// The pocket the puck sits fully inside (entirely past that goal line), or null.
function puckPocket(puck: Body, board: BoardLayout): GoalSide | null {
  if (puck.y + board.puckRadius < board.y) return 'top'
  if (puck.y - board.puckRadius > board.y + board.height) return 'bottom'
  return null
}

// A piece's spot as the same fraction of a resized rink, its speed scaled with it.
function rescaleBody(body: Body, prevBoard: BoardLayout, board: BoardLayout): Body {
  const degenerate = prevBoard.width <= 0 || prevBoard.height <= 0
  const fx = degenerate ? 0.5 : (body.x - prevBoard.x) / prevBoard.width
  const fy = degenerate ? 0.5 : (body.y - prevBoard.y) / prevBoard.height
  const scaleX = degenerate ? 1 : board.width / prevBoard.width
  const scaleY = degenerate ? 1 : board.height / prevBoard.height
  return { x: board.x + fx * board.width, y: board.y + fy * board.height, vx: body.vx * scaleX, vy: body.vy * scaleY }
}

export function makeReducer(scoreToWin: number) {
  return function reducer(state: GameState, action: Action): GameState {
    switch (action.type) {
      case 'COIN_FLIP_DONE':
        if (state.phase !== 'coinFlip') return state
        return { ...state, phase: 'aiming', mover: state.currentPlayer }

      // The shot clock ran out before the side to move flicked: the turn passes, nothing moved. Only
      // while that side is still the one to move (a flick that just beat the buzzer already took it).
      case 'SHOT_CLOCK': {
        if (state.phase !== 'aiming' || state.mover !== action.player) return state
        const next = otherPlayer(action.player)
        return { ...state, currentPlayer: next, mover: next, shotClockPasses: state.shotClockPasses + 1 }
      }

      // A flick from the side that may move now: while aiming, it sets the disc going; mid-slide (the
      // Eager setting) it adds onto the disc's motion. Either way the slide runs on from here with
      // the flicker as the side that moved.
      case 'FLICK': {
        if (state.mover !== action.player || discOwner(action.disc) !== action.player) return state
        if (state.phase !== 'aiming' && state.phase !== 'simulating') return state
        const disc = state.discs[action.disc]
        if (!disc) return state
        let vx = action.vx + (state.phase === 'simulating' ? disc.vx : 0)
        let vy = action.vy + (state.phase === 'simulating' ? disc.vy : 0)
        const speed = Math.hypot(vx, vy)
        if (speed > MAX_DISC_SPEED) {
          vx = (vx / speed) * MAX_DISC_SPEED
          vy = (vy / speed) * MAX_DISC_SPEED
        }
        const discs = state.discs.slice()
        discs[action.disc] = { ...disc, vx, vy }
        const shots: [number, number] = [state.shots[0], state.shots[1]]
        shots[action.player - 1]++
        return { ...state, phase: 'simulating', currentPlayer: action.player, mover: null, lastShooter: action.player, discs, slideFrames: 0, shots }
      }

      case 'STEP': {
        if (state.phase !== 'simulating') return state
        const result = stepTable(state, action.board, action.dt, action.friction)

        // A puck rattling between a pocket's back wall and its door hits the door on every lap: only
        // the first hit of each visit counts (the flash).
        const pocket = puckPocket(result.puck, action.board)
        const goalDoorHit = result.goalDoorHit !== state.pocketDoorHit ? result.goalDoorHit : null
        const goalDoorHitCount = goalDoorHit ? state.goalDoorHitCount + 1 : state.goalDoorHitCount
        const lastGoalDoorSide = goalDoorHit ?? state.lastGoalDoorSide
        const pocketDoorHit = pocket === null ? null : (goalDoorHit ?? state.pocketDoorHit)
        const bounceCount = result.bounced ? state.bounceCount + 1 : state.bounceCount
        const knockCount = result.knocked ? state.knockCount + 1 : state.knockCount

        if (result.scored !== null) {
          // Into the top goal (player 2's) scores for player 1, whoever's flick put it there: an own
          // goal (the puck into your own net on your own flick) counts for the other side.
          const scorer = result.scored
          const goalOwner = otherPlayer(scorer)
          const own = state.lastShooter === goalOwner
          const scores: [number, number] = [state.scores[0], state.scores[1]]
          scores[scorer - 1]++
          const ownGoals: [number, number] = own ? [state.ownGoals[0] + (goalOwner === 1 ? 1 : 0), state.ownGoals[1] + (goalOwner === 2 ? 1 : 0)] : state.ownGoals
          return {
            ...state,
            phase: scores[scorer - 1] >= scoreToWin ? 'gameOver' : 'scored',
            scores,
            mover: null,
            puck: still(result.puck),
            discs: result.discs.map(still),
            lastScoredGoal: scorer === 1 ? 'top' : 'bottom',
            lastGoalOwn: own,
            bounceCount,
            knockCount,
            goalDoorHitCount,
            lastGoalDoorSide,
            pocketDoorHit: null,
            ownGoals
          }
        }

        const slideFrames = state.slideFrames + action.dt
        if (result.atRest || slideFrames >= MAX_SLIDE_FRAMES) {
          const next = otherPlayer(state.currentPlayer)
          return { ...state, phase: 'aiming', currentPlayer: next, mover: next, puck: still(result.puck), discs: result.discs.map(still), bounceCount, knockCount, goalDoorHitCount, lastGoalDoorSide, pocketDoorHit, slideFrames: 0 }
        }

        // Eager: once everything is slow enough, the waiting side may flick before it all stops.
        const mover = action.eagerSpeed > STOP_THRESHOLD && result.topSpeed < action.eagerSpeed ? otherPlayer(state.currentPlayer) : null
        return { ...state, mover, puck: result.puck, discs: result.discs, bounceCount, knockCount, goalDoorHitCount, lastGoalDoorSide, pocketDoorHit, slideFrames }
      }

      // After a goal, every piece back in formation and the scored-on side moves first.
      case 'FORMATION': {
        if (state.phase !== 'scored') return state
        const scoredOn: Player = state.lastScoredGoal === 'top' ? 2 : 1
        const { puck, discs } = formation(action.board)
        return { ...state, phase: 'aiming', currentPlayer: scoredOn, mover: scoredOn, puck, discs, lastScoredGoal: null, lastGoalOwn: false, slideFrames: 0, pocketDoorHit: null }
      }

      case 'RESET':
        return makeInitialState(action.board, action.firstPlayer)

      case 'RESCALE':
        return { ...state, puck: rescaleBody(state.puck, action.prevBoard, action.board), discs: state.discs.map((disc) => rescaleBody(disc, action.prevBoard, action.board)) }

      default:
        return state
    }
  }
}

// Drawn on the UI thread, in this order: the puck, then the six discs.
export function positions(state: GameState): number[] {
  const out = [state.puck.x, state.puck.y]
  for (const disc of state.discs) out.push(disc.x, disc.y)
  return out
}

// What the board draws from props (anything else it takes from shared values), so the drawing only
// waits on renders that make Skia record the scene again (see useMotionReducer's `redraws`): who may
// move changes mid-slide with the Eager setting, and a turn cue that waited on a render would stall
// the pieces.
function redraws(prev: GameState, next: GameState): boolean {
  return prev.scores !== next.scores || prev.lastScoredGoal !== next.lastScoredGoal || prev.goalDoorHitCount !== next.goalDoorHitCount || (prev.phase === 'coinFlip') !== (next.phase === 'coinFlip')
}

function randomPlayer(): Player {
  return Math.random() < 0.5 ? 1 : 2
}

export interface GameRules {
  scoreToWin: number
  friction: TableFriction
  eagerSpeed: number
}

export function useGameState(board: BoardLayout, rules: GameRules, paused: boolean) {
  // A slide frame that only moves the pieces doesn't render: they're drawn on the UI thread from
  // `drawn`. Anything else renders once the pieces are drawn there (a goal, a bounce's sound, the turn
  // passing). The reducer is made fresh every render, so a scoreToWin change reaches the next action.
  const { state, live, dispatch, step, onStep, drawn } = useMotionReducer(makeReducer(rules.scoreToWin), () => makeInitialState(board, randomPlayer()), {
    positions,
    renders: (prev: GameState, next: GameState) => changedBesides(prev, next, ['puck', 'discs', 'slideFrames']),
    redraws
  })

  const boardRef = useRef(board)
  const rulesRef = useRef(rules)
  useEffect(() => {
    boardRef.current = board
    rulesRef.current = rules
  })

  useGameLoop((dt) => step({ type: 'STEP', board: boardRef.current, dt, friction: rulesRef.current.friction, eagerSpeed: rulesRef.current.eagerSpeed }, dt), { enabled: state.phase === 'simulating' && !paused, maxDt: 2.5 })

  // The board can change at any time (the safe area resolving after the first paint, a window
  // resize): every piece keeps its place as a fraction of the rink. A degenerate first board (the
  // web's first render) starts the match over instead.
  const prevBoardRef = useRef(board)
  useEffect(() => {
    const prevBoard = prevBoardRef.current
    if (board === prevBoard) return
    prevBoardRef.current = board
    if (prevBoard.width <= 0 || prevBoard.height <= 0) {
      dispatch({ type: 'RESET', board, firstPlayer: live().currentPlayer })
      return
    }
    dispatch({ type: 'RESCALE', prevBoard, board })
  }, [board, dispatch, live])

  // The beat after a goal, then formation. Restarts when a dialog closes, so time under a dialog
  // doesn't count.
  useEffect(() => {
    if (paused || state.phase !== 'scored') return
    const timer = setTimeout(() => dispatch({ type: 'FORMATION', board: boardRef.current }), GOAL_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [state.phase, paused, dispatch])

  const flick = useCallback((player: Player, disc: number, vx: number, vy: number) => dispatch({ type: 'FLICK', player, disc, vx, vy }), [dispatch])
  const coinFlipDone = useCallback(() => dispatch({ type: 'COIN_FLIP_DONE' }), [dispatch])
  const shotClockOut = useCallback((player: Player) => dispatch({ type: 'SHOT_CLOCK', player }), [dispatch])
  const resetGame = useCallback((currentBoard: BoardLayout) => dispatch({ type: 'RESET', board: currentBoard, firstPlayer: randomPlayer() }), [dispatch])

  return { state, live, onStep, drawn, flick, coinFlipDone, shotClockOut, resetGame }
}
