import { useGameLoop } from '@tastic/core'
import { useCallback, useEffect, useRef } from 'react'

import { changedBesides, useMotionReducer } from '@/shared/motion/useMotionReducer'
import { BALL_SPEED_TIERS, PADDLE_VELOCITY_SMOOTHING_FRAMES, SERVE_PAUSE_MS, SOLO_LIVES } from '@/shared/paddleGame/constants/game'
import { BallSpeedLevel, BallState, BoardLayout, Brick, GameMode, GameState, PaddleState, PaddleStates, Player } from '@/shared/paddleGame/types'
import { buildSharedBrickField, buildSoloBrickField, centerBall, centerPaddle, clampPaddleY, sameBrickField, servingBall } from '@/shared/paddleGame/utils/board'
import { bricksActiveFor } from '@/shared/paddleGame/utils/gameMode'
import { applyBrickCollision, applyPaddleCollision, clampPaddleSpeed, computePaddleVelocity, computeServeVelocity, computeTickSubsteps, stepPhysics } from '@/shared/paddleGame/utils/physics'

// setPaddleTarget's public signature simplifies from AirHockey's (player, x, y) to (player, y) -
// a Pong paddle's X is permanently fixed by board.paddleX[player] for the whole match, so there's
// nothing left for a live input to ever set it to. paddleTargetsRef mirrors that: bare Y values,
// not {x, y} points.
type PaddleTargets = Record<Player, number>

// TICK's own random is only ever consulted for brick-bounce jitter (see applyBrickCollision) -
// optional and Math.random-defaulted the same way START/POINT_SERVE's already are, so tests can
// inject determinism without the live useGameLoop dispatch needing to pass anything explicit.
type Action = { type: 'TICK'; board: BoardLayout; dt: number; targets: PaddleTargets; random?: () => number } | { type: 'START'; random?: () => number } | { type: 'POINT_SERVE'; board: BoardLayout; random?: () => number } | { type: 'RESET'; board: BoardLayout } | { type: 'RESCALE'; prevBoard: BoardLayout; board: BoardLayout }

// The round's brick field for this board: wall to wall near the far wall alone, a band across the
// middle head to head, none without bricks.
function brickField(board: BoardLayout, mode: GameMode, bricksActive: boolean): Brick[] {
  if (!bricksActive) return []
  return mode === 'solo' ? buildSoloBrickField(board) : buildSharedBrickField(board)
}

// Where the ball waits for a serve: on the serving paddle with bricks (see servingBall), in the
// middle without.
function restingBall(board: BoardLayout, paddles: PaddleStates, server: Player | null): BallState {
  return { ...(server === null ? centerBall(board) : servingBall(board, paddles, server)), vx: 0, vy: 0, speed: 0 }
}

function makeInitialState(board: BoardLayout, mode: GameMode, bricksActive: boolean): GameState {
  const p1 = centerPaddle(board, 1)
  const p2 = centerPaddle(board, 2)
  const paddles = { 1: { ...p1, vx: 0, vy: 0 }, 2: { ...p2, vx: 0, vy: 0 } }
  // With bricks player 1 serves first, from their paddle (in a round alone there's no one else).
  const server: Player | null = bricksActive ? 1 : null
  return {
    phase: 'idle',
    scores: [0, 0],
    // speed: 0 - unlike AirHockey's puck (which also legitimately sits at rest pre-START), Pong's
    // ball genuinely gets launched by START itself (see the 'START' case below), so a resting
    // speed of 0 here is momentary by design, not a steady state anything else needs to handle.
    ball: restingBall(board, paddles, server),
    paddles,
    lastScoredBy: null,
    server,
    bounceCount: 0,
    bricks: brickField(board, mode, bricksActive),
    lives: mode === 'solo' ? SOLO_LIVES : 0
  }
}

// Commits one player's paddle from its raw target Y into a real, velocity-bearing PaddleState -
// an EMA over the instantaneous per-tick velocity, same technique AirHockey's own commitPaddle
// uses (see its own doc comment for the full rationale). targetX is never a live input here - it's
// always board.paddleX[player], read fresh each commit so a mid-rally RESCALE's new fixed X is
// picked up automatically on the very next TICK, with no separate reconciliation step needed.
function commitPaddle(prev: PaddleState, targetY: number, board: BoardLayout, player: Player, dt: number): PaddleState {
  const targetX = board.paddleX[player]
  const instant = computePaddleVelocity(prev.x, prev.y, targetX, targetY, dt)
  const alpha = 1 / PADDLE_VELOCITY_SMOOTHING_FRAMES
  const smoothed = clampPaddleSpeed(prev.vx + (instant.vx - prev.vx) * alpha, prev.vy + (instant.vy - prev.vy) * alpha)
  return { x: targetX, y: targetY, vx: smoothed.vx, vy: smoothed.vy }
}

function otherPlayer(p: Player): Player {
  return p === 1 ? 2 : 1
}

// Board-change remap, split into a ball-specific and a paddle-specific half rather than one
// generic rescalePoint the way AirHockey's single function handles both puck and paddle - a Pong
// paddle's X is fixed geometry, not a live coordinate, so it must SNAP to the new board's own
// paddleX[player] rather than fractionally interpolate from wherever it happened to be (fractional
// interpolation would leave it off the fixed line the moment the board's own aspect ratio changed
// even slightly). The ball has no such fixed axis, so it rescales fractionally in both dimensions,
// same as AirHockey's puck.
function rescaleBall(ball: BallState, prevBoard: BoardLayout, board: BoardLayout): BallState {
  const degenerate = prevBoard.width <= 0 || prevBoard.height <= 0
  const fx = degenerate ? 0.5 : (ball.x - prevBoard.x) / prevBoard.width
  const fy = degenerate ? 0.5 : (ball.y - prevBoard.y) / prevBoard.height
  const vx = ball.vx * (degenerate ? 1 : board.width / prevBoard.width)
  const vy = ball.vy * (degenerate ? 1 : board.height / prevBoard.height)
  // speed is recomputed from the rescaled vx/vy rather than carried forward unchanged - a resize
  // isn't a "hit" (applyPaddleCollision's own ratchet never runs here), but the rescaled vx/vy's
  // own magnitude genuinely did just change, so speed (the ratchet's source of truth - see
  // BallState's doc comment in types/index.ts) has to track that or the two would silently drift
  // apart from each other.
  return { x: board.x + fx * board.width, y: board.y + fy * board.height, vx, vy, speed: Math.hypot(vx, vy) }
}

function rescalePaddleY(paddle: PaddleState, prevBoard: BoardLayout, board: BoardLayout, player: Player): PaddleState {
  const degenerate = prevBoard.height <= 0
  const fy = degenerate ? 0.5 : (paddle.y - prevBoard.y) / prevBoard.height
  return { x: board.paddleX[player], y: board.y + fy * board.height, vx: 0, vy: 0 }
}

export function makeReducer(scoreToWin: number, ballSpeedLevel: BallSpeedLevel, mode: GameMode = 'twoPlayer', hasBricks: boolean = false) {
  const tier = BALL_SPEED_TIERS[ballSpeedLevel]
  const isSolo = mode === 'solo'
  const bricksActive = bricksActiveFor(mode, hasBricks)

  return function reducer(state: GameState, action: Action): GameState {
    switch (action.type) {
      // idle -> live: the pre-game "get ready" beat, same pause POINT_SERVE gives after a point
      // (see useGameState's own effect below). Unlike AirHockey's own START (which only has to
      // flip the phase, since the puck legitimately sits at rest until struck), Pong's ball has no
      // such mechanic - this is the very first thing that ever puts it in motion, via
      // computeServeVelocity with towardPlayer: null (a coin-flip direction, since neither player
      // has conceded anything yet). Solo has no "neither player" - always serve toward 2 (rightward,
      // away from paddle 1) so the opening serve heads into the brick field rather than sometimes
      // serving straight back at the player.
      //
      // With bricks the ball is already resting on the server's paddle (player 1's: see
      // makeInitialState) and goes from there, away from them.
      case 'START': {
        if (state.phase !== 'idle') return state
        const toward = state.server !== null ? otherPlayer(state.server) : isSolo ? 2 : null
        const velocity = computeServeVelocity(tier.base, toward, action.random)
        return { ...state, phase: 'live', ball: { ...state.ball, vx: velocity.vx, vy: velocity.vy, speed: tier.base } }
      }

      case 'TICK': {
        // Waiting for a serve from a paddle (bricks only, see useGameState's loop): the paddles
        // follow their players and the ball rides on the server's, nothing else moves.
        if ((state.phase === 'idle' || state.phase === 'pointScored') && state.server !== null) {
          const waiting = { 1: commitPaddle(state.paddles[1], action.targets[1], action.board, 1, action.dt), 2: commitPaddle(state.paddles[2], action.targets[2], action.board, 2, action.dt) }
          return { ...state, paddles: waiting, ball: restingBall(action.board, waiting, state.server) }
        }
        if (state.phase !== 'live') return state

        const paddles = {
          1: commitPaddle(state.paddles[1], action.targets[1], action.board, 1, action.dt),
          // Committed unconditionally even in solo - harmless (paddle 2 is never collided against
          // or rendered there), and simpler than special-casing it out of a shape every other
          // action already assumes exists.
          2: commitPaddle(state.paddles[2], action.targets[2], action.board, 2, action.dt)
        }

        // Substepping lives HERE, not inside stepPhysics itself (unlike AirHockey) - each substep
        // needs its own fresh applyPaddleCollision check against a thin paddle bar, not just wall
        // integration, so the loop has to live at the layer that already owns both paddles' state.
        const substeps = computeTickSubsteps(state.ball.speed, action.dt, action.board.paddleWidth)
        const subDt = action.dt / substeps

        let ball: BallState = state.ball
        let bricks: Brick[] = state.bricks
        let anyBounced = false
        let scoredBy: 1 | 2 | null = null

        for (let i = 0; i < substeps; i++) {
          ball = applyPaddleCollision(ball, paddles[1], action.board, tier.increment, tier.max)
          // Solo has no second paddle to collide against - the far edge is a wall instead (see
          // farEdgeIsWall below).
          if (!isSolo) ball = applyPaddleCollision(ball, paddles[2], action.board, tier.increment, tier.max)

          if (bricksActive) {
            const hit = applyBrickCollision(ball, bricks, action.board, action.random)
            ball = hit.ball
            if (hit.hitIndex !== null) {
              bricks = bricks.map((b, idx) => (idx === hit.hitIndex ? { ...b, destroyed: true } : b))
              anyBounced = true
            }
          }

          // Wall-bounce jitter only when bricksActive - see stepPhysics' own doc: classic Pong's
          // wall bounces stay exactly as deterministic as they've always been otherwise.
          const result = stepPhysics(ball, action.board, subDt, isSolo, bricksActive ? action.random : undefined)
          anyBounced = anyBounced || result.bounced
          ball = { x: result.x, y: result.y, vx: result.vx, vy: result.vy, speed: result.speed }
          // A score is final - stop sub-stepping immediately rather than continuing to integrate a
          // ball that's already left play this frame, same discipline AirHockey's own stepPhysics
          // substep loop uses for a scored/stopped puck.
          if (result.scored !== null) {
            scoredBy = result.scored
            break
          }
        }

        // Checked before scoredBy: if the last brick is destroyed in an early substep and the ball
        // also gets past paddle 1 in a later substep of the SAME tick, the win takes priority over
        // the miss that happened to follow it.
        if (isSolo && bricksActive && bricks.every((b) => b.destroyed)) {
          return { ...state, phase: 'gameOver', ball, paddles, bricks, bounceCount: anyBounced ? state.bounceCount + 1 : state.bounceCount }
        }

        if (scoredBy !== null) {
          // At rest, dead center (or, with bricks, on the paddle of the player who lost the ball:
          // they serve the next one, as in the classic) - the actual re-launch happens on the
          // FOLLOWING POINT_SERVE, once SERVE_PAUSE_MS has given both players a beat to see the score
          // change (see useGameState's own effect below). speed: 0 here, not tier.base - a scored
          // ball isn't "in play" again until POINT_SERVE actually serves it.
          const server: Player | null = !bricksActive ? null : isSolo ? 1 : otherPlayer(scoredBy)
          const nextBall = restingBall(action.board, paddles, server)

          if (isSolo) {
            // scoredBy is always 2 in solo (farEdgeIsWall means P2's edge never scores) - i.e. a
            // miss, not an opponent's point. lastScoredBy stays 1 regardless; the next ball is
            // player 1's to serve, from their paddle into the field (server).
            const lives = state.lives - 1
            if (lives <= 0) return { ...state, phase: 'gameOver', ball: nextBall, paddles, bricks, lives, lastScoredBy: 1, server }
            return { ...state, phase: 'pointScored', ball: nextBall, paddles, bricks, lives, lastScoredBy: 1, server }
          }

          const scores: [number, number] = [state.scores[0], state.scores[1]]
          scores[scoredBy - 1]++
          if (scores[scoredBy - 1] >= scoreToWin) {
            return { ...state, phase: 'gameOver', scores, ball: nextBall, paddles, bricks, lastScoredBy: scoredBy, server }
          }
          return { ...state, phase: 'pointScored', scores, ball: nextBall, paddles, bricks, lastScoredBy: scoredBy, server }
        }

        return { ...state, ball, paddles, bricks, bounceCount: anyBounced ? state.bounceCount + 1 : state.bounceCount }
      }

      // Post-point re-serve - see useGameState's own SERVE_PAUSE_MS timer. Re-centers both
      // paddles (real Pong re-serves fresh, no possession/turn logic to carry over) and serves the
      // ball toward whoever just conceded (otherPlayer(lastScoredBy) - the scorer doesn't also get
      // to receive their own serve).
      //
      // With bricks the server (who lost the last ball) serves it from their paddle, where it has
      // been riding, away from them; nothing is re-centered, so the paddles stay under their players.
      case 'POINT_SERVE': {
        if (state.phase !== 'pointScored') return state
        if (state.server !== null) {
          const velocity = computeServeVelocity(tier.base, otherPlayer(state.server), action.random)
          return { ...state, phase: 'live', ball: { ...restingBall(action.board, state.paddles, state.server), vx: velocity.vx, vy: velocity.vy, speed: tier.base }, lastScoredBy: null }
        }
        const p1 = centerPaddle(action.board, 1)
        const p2 = centerPaddle(action.board, 2)
        const velocity = computeServeVelocity(tier.base, otherPlayer(state.lastScoredBy!), action.random)
        return {
          ...state,
          phase: 'live',
          ball: { ...centerBall(action.board), vx: velocity.vx, vy: velocity.vy, speed: tier.base },
          paddles: { 1: { ...p1, vx: 0, vy: 0 }, 2: { ...p2, vx: 0, vy: 0 } },
          lastScoredBy: null
        }
      }

      case 'RESET':
        return makeInitialState(action.board, mode, bricksActive)

      // The bricks are laid out again for the new board, each one broken or not as it was: they're
      // sized off the court's width across, so scaling the old ones would stretch them out of shape
      // when the court's proportions change. A ball waiting on a paddle stays on it.
      case 'RESCALE': {
        const paddles = { 1: rescalePaddleY(state.paddles[1], action.prevBoard, action.board, 1), 2: rescalePaddleY(state.paddles[2], action.prevBoard, action.board, 2) }
        const waiting = state.server !== null && (state.phase === 'idle' || state.phase === 'pointScored')
        return {
          ...state,
          ball: waiting ? restingBall(action.board, paddles, state.server) : rescaleBall(state.ball, action.prevBoard, action.board),
          paddles,
          bricks: brickField(action.board, mode, bricksActive).map((b, i) => ({ ...b, destroyed: state.bricks[i]?.destroyed ?? false }))
        }
      }

      default:
        return state
    }
  }
}

// serveHeld holds the next serve (the opening one and each after a point) where it is, and the serve
// beat with it, until it turns false: the play screen holds it until every human player is touching
// the screen (Jay, 2026-11-07: time to back out, and no ball served at nobody). A rally in progress
// never stops for it.
// Drawn on the UI thread, in this order: the ball, player 1's paddle, player 2's.
function positions(state: GameState): number[] {
  return [state.ball.x, state.ball.y, state.paddles[1].x, state.paddles[1].y, state.paddles[2].x, state.paddles[2].y]
}

export function useGameState(board: BoardLayout, scoreToWin: number, ballSpeedLevel: BallSpeedLevel, mode: GameMode, hasBricks: boolean, paused: boolean, serveHeld = false) {
  // A tick that only moves the ball and paddles doesn't render: they're drawn on the UI thread from
  // `drawn` (see useMotionReducer). Anything else a tick changes renders once the ball is drawn
  // there (a point, a broken brick, a bounce's sound). A point or a lost life puts the ball back at
  // rest for the next serve inside the same tick, so the drawing jumps there rather than gliding
  // across the court. The reducer is made fresh every render, so settings changes reach the next
  // action (useMotionReducer keeps the latest). Of the state, the board draws only the brick field's
  // layout (broken bricks and the serve's wait come as shared values, see the play screen), so only a
  // new layout (a resize, a new round) redraws it, and only that holds the drawing (`redraws`).
  const bricksActive = bricksActiveFor(mode, hasBricks)
  const { state, live, dispatch, step, onStep, drawn } = useMotionReducer(makeReducer(scoreToWin, ballSpeedLevel, mode, hasBricks), () => makeInitialState(board, mode, bricksActive), {
    positions,
    renders: (prev: GameState, next: GameState) => changedBesides(prev, next, ['ball', 'paddles']),
    jumps: (prev: GameState, next: GameState) => prev.scores !== next.scores || prev.lives !== next.lives,
    redraws: (prev: GameState, next: GameState) => !sameBrickField(prev.bricks, next.bricks)
  })

  const boardRef = useRef(board)
  // Mirrored every render so the physics rAF loop below always reads the current board layout
  // without needing it in that effect's own deps - an effect (no dependency array) rather than a
  // bare render-time assignment (React may render more than once for a single commit, and only an
  // effect runs once per real commit), matching BoxHockey's identical boardRef.
  useEffect(() => {
    boardRef.current = board
  })

  // Raw, unthrottled paddle target Ys - written every touch sample (TouchInputLayer) or AI
  // decision (useAIOpponent) via setPaddleTarget below, WITHOUT dispatching (a dispatch per touch
  // sample would re-render well over 60 times a second on some devices). The physics tick reads
  // whatever this ref currently holds once per animation frame - the same cadence stepPhysics
  // itself runs at - and folds the read into the SAME TICK dispatch that also steps the ball, so a
  // player's and the AI's target both flow through this identical commit path (see commitPaddle
  // above). Same pattern as AirHockey's own paddleTargetsRef, just bare Ys instead of {x, y}
  // points.
  const paddleTargetsRef = useRef<PaddleTargets>({ 1: centerPaddle(board, 1).y, 2: centerPaddle(board, 2).y })

  const setPaddleTarget = useCallback((player: Player, y: number) => {
    const clamped = clampPaddleY(y, boardRef.current)
    paddleTargetsRef.current = { ...paddleTargetsRef.current, [player]: clamped }
  }, [])
  // Where a paddle is headed: the latest target written, which the next tick puts it at. Tilt
  // steering calibrates from it, so a paddle a finger just let go of stays where the finger left it
  // even before the tick that commits its last move (see TiltInputLayer).
  const paddleTargetY = useCallback((player: Player) => paddleTargetsRef.current[player], [])

  // With bricks the loop runs while a serve waits too, so the paddles follow their players and the
  // ball rides on the server's (see TICK).
  const waitingOnPaddle = bricksActive && (state.phase === 'idle' || state.phase === 'pointScored')
  useGameLoop((dt) => step({ type: 'TICK', board: boardRef.current, dt, targets: paddleTargetsRef.current }, dt), { enabled: (state.phase === 'live' || waitingOnPaddle) && !paused, maxDt: 2.5 })

  // The initial state (makeInitialState, above) is only ever made ONCE,
  // at this hook's very first mount - but `board` itself can change again at any later point too:
  // useSafeAreaInsets/useOrientationState both resolve asynchronously after game.tsx's
  // first paint, a live window resize can fire at any time, and rotating the device mid-rally
  // genuinely changes which real dimensions feed computeBoardLayout. Rescaling on every board
  // change (see rescaleBall/rescalePaddleY above), not just while idle, is what actually keeps the
  // ball/paddles' absolute-pixel positions sane across all of those - including the pre-game
  // settling window, where it's simply invisible since nothing's moved yet. Mirrors AirHockey's own
  // identical effect.
  const prevBoardRef = useRef(board)
  useEffect(() => {
    const prevBoard = prevBoardRef.current
    if (board === prevBoard) return
    prevBoardRef.current = board
    // A degenerate zero-sized prevBoard (web's very first render, before hydration has a real
    // window size to measure) can only ever be true right at mount - real gameplay can't have
    // happened against a board with 0 width. Re-centering fresh (each point at its OWN correct
    // spot) rather than fractionally rescaling from it is what actually matters here: rescaleBall/
    // rescalePaddleY both treat a degenerate prevBoard as "everything was at the 0.5,0.5 fraction"
    // (their own last-resort anti-NaN fallback), which would collapse the ball AND BOTH paddles
    // onto the same center Y instead of each landing at its own distinct starting position.
    if (prevBoard.width <= 0 || prevBoard.height <= 0) {
      paddleTargetsRef.current = { 1: centerPaddle(board, 1).y, 2: centerPaddle(board, 2).y }
      dispatch({ type: 'RESET', board })
      return
    }
    paddleTargetsRef.current = {
      1: rescalePaddleY({ x: 0, y: paddleTargetsRef.current[1], vx: 0, vy: 0 }, prevBoard, board, 1).y,
      2: rescalePaddleY({ x: 0, y: paddleTargetsRef.current[2], vx: 0, vy: 0 }, prevBoard, board, 2).y
    }
    dispatch({ type: 'RESCALE', prevBoard, board })
  }, [board, dispatch])

  // Owns the idle->live and pointScored->live pauses itself, rather than pushing timer bookkeeping
  // out to game.tsx - this is the game's own internal rhythm, not something the screen layer needs
  // to orchestrate. Re-runs (and so restarts the pause from scratch) whenever `paused` toggles, so
  // a settings/quit-confirm dialog opened mid-pause doesn't let the ball go live off a stale timer
  // that counted time the dialog was covering the board. Mirrors AirHockey's own identical effect.
  useEffect(() => {
    if (paused || serveHeld) return undefined
    if (state.phase === 'idle' || state.phase === 'pointScored') {
      const t = setTimeout(() => {
        if (state.phase === 'idle') dispatch({ type: 'START' })
        else dispatch({ type: 'POINT_SERVE', board: boardRef.current })
      }, SERVE_PAUSE_MS)
      return () => clearTimeout(t)
    }
    return undefined
  }, [state.phase, paused, serveHeld, dispatch])

  const resetGame = useCallback(
    (currentBoard: BoardLayout) => {
      paddleTargetsRef.current = { 1: centerPaddle(currentBoard, 1).y, 2: centerPaddle(currentBoard, 2).y }
      dispatch({ type: 'RESET', board: currentBoard })
    },
    [dispatch]
  )

  return { state, live, onStep, drawn, setPaddleTarget, paddleTargetY, resetGame }
}
