import { DISC_FRICTION_LEVELS, EAGER_SPEED_THRESHOLDS, FRICTION_LEVELS, MAX_DISC_SPEED } from '@/games/dischockey/constants/game'
import { Action, makeInitialState, makeReducer } from '@/games/dischockey/hooks/useGameState'
import { BoardLayout, GameState } from '@/games/dischockey/types'
import { computeBoardLayout, discsOf, formation } from '@/games/dischockey/utils/board'

const INSETS = { top: 59, bottom: 34, left: 0, right: 0 }
const FRICTION = { puck: FRICTION_LEVELS.medium, disc: DISC_FRICTION_LEVELS.medium }
const board: BoardLayout = computeBoardLayout(402, 874, INSETS, 'medium', 'medium', true)
const reducer = makeReducer(3)

function step(state: GameState, eager = EAGER_SPEED_THRESHOLDS.low): GameState {
  return reducer(state, { type: 'STEP', board, dt: 1, friction: FRICTION, eagerSpeed: eager })
}

// Steps until the slide ends (the turn passes or a goal), or the limit.
function slide(state: GameState, limit = 60 * 25): GameState {
  let current = state
  for (let i = 0; i < limit && current.phase === 'simulating'; i++) current = step(current)
  return current
}

function started(firstPlayer: 1 | 2): GameState {
  return reducer(makeInitialState(board, firstPlayer), { type: 'COIN_FLIP_DONE' })
}

describe('Disc Hockey turns', () => {
  it('opens on the coin flip, and its winner moves first', () => {
    const initial = makeInitialState(board, 2)
    expect(initial.phase).toBe('coinFlip')
    expect(initial.mover).toBeNull()
    const state = reducer(initial, { type: 'COIN_FLIP_DONE' })
    expect(state.phase).toBe('aiming')
    expect(state.mover).toBe(2)
  })

  it('only the side to move can flick, and only its own discs', () => {
    const state = started(1)
    const action = (player: 1 | 2, disc: number): Action => ({ type: 'FLICK', player, disc, vx: 0, vy: -5 })
    expect(reducer(state, action(2, 3))).toBe(state)
    expect(reducer(state, action(1, 3))).toBe(state)
    const flicked = reducer(state, action(1, 1))
    expect(flicked.phase).toBe('simulating')
    expect(flicked.discs[1].vy).toBe(-5)
    expect(flicked.shots).toEqual([1, 0])
  })

  it('the turn passes to the other side once everything is at rest', () => {
    // Player 1's left forward nudged sideways, nowhere near the puck.
    const state = reducer(started(1), { type: 'FLICK', player: 1, disc: 1, vx: 3, vy: 0 })
    const after = slide(state)
    expect(after.phase).toBe('aiming')
    expect(after.currentPlayer).toBe(2)
    expect(after.mover).toBe(2)
    expect([after.puck, ...after.discs].every((b) => b.vx === 0 && b.vy === 0)).toBe(true)
  })

  it('a goal scores for the side whose goal it is not, and the scored-on side moves first from formation', () => {
    // Player 1's goalie sent straight up the rink: the puck at center ice goes into player 2's goal,
    // their goalie moved aside first.
    let state = started(1)
    const discs = state.discs.slice()
    discs[3] = { ...discs[3], x: board.x + board.discRadius + 4 }
    discs[4] = { ...discs[4], x: board.x + board.discRadius + 4, y: board.centerY - 100 }
    discs[5] = { ...discs[5], x: board.x + board.width - board.discRadius - 4 }
    discs[1] = { ...discs[1], x: board.centerX, y: board.centerY + board.puckRadius + board.discRadius + 2 }
    state = { ...state, discs }
    state = reducer(state, { type: 'FLICK', player: 1, disc: 1, vx: 0, vy: -16 })
    const scored = slide(state)
    expect(scored.phase).toBe('scored')
    expect(scored.scores).toEqual([1, 0])
    expect(scored.lastScoredGoal).toBe('top')
    expect(scored.lastGoalOwn).toBe(false)
    const next = reducer(scored, { type: 'FORMATION', board })
    expect(next.phase).toBe('aiming')
    expect(next.mover).toBe(2)
    expect(next.discs).toEqual(formation(board).discs)
    expect(next.puck).toEqual(formation(board).puck)
  })

  it('an own goal counts for the other side', () => {
    // Player 1's forward right above the puck, sent down: the puck goes into player 1's own goal, the
    // goalie moved aside.
    let state = started(1)
    const discs = state.discs.slice()
    discs[0] = { ...discs[0], x: board.x + board.discRadius + 4 }
    discs[2] = { ...discs[2], x: board.centerX, y: board.centerY - board.puckRadius - board.discRadius - 2 }
    state = { ...state, discs }
    state = reducer(state, { type: 'FLICK', player: 1, disc: 2, vx: 0, vy: 16 })
    const scored = slide(state)
    expect(scored.scores).toEqual([0, 1])
    expect(scored.lastScoredGoal).toBe('bottom')
    expect(scored.lastGoalOwn).toBe(true)
    expect(scored.ownGoals).toEqual([1, 0])
  })

  it("a late flick that never touches the puck doesn't take the blame for the other side's shot going in", () => {
    // Player 1's goalie sent up the rink into player 2's open goal, as above. On Aggressive player 2
    // flicks their forward along the far wall at once, missing everything: it's player 1's goal, not
    // player 2's own (2026-12-14: the last side to flick took the blame).
    let state = started(1)
    const discs = state.discs.slice()
    discs[3] = { ...discs[3], x: board.x + board.discRadius + 4 }
    discs[4] = { ...discs[4], x: board.x + board.discRadius + 4, y: board.centerY - 100 }
    discs[5] = { ...discs[5], x: board.x + board.width - board.discRadius - 4 }
    discs[1] = { ...discs[1], x: board.centerX, y: board.centerY + board.puckRadius + board.discRadius + 2 }
    state = { ...state, discs }
    state = step(reducer(state, { type: 'FLICK', player: 1, disc: 1, vx: 0, vy: -16 }), EAGER_SPEED_THRESHOLDS.high)
    expect(state.mover).toBe(2)
    state = reducer(state, { type: 'FLICK', player: 2, disc: 5, vx: 0, vy: 3 })
    expect(state.currentPlayer).toBe(2)
    const scored = slide(state)
    expect(scored.scores).toEqual([1, 0])
    expect(scored.lastScoredGoal).toBe('top')
    expect(scored.lastGoalOwn).toBe(false)
    expect(scored.ownGoals).toEqual([0, 0])
  })

  it("blames the side whose flick set the puck going, through a knock: a disc knocked into the puck carries its knocker's flick", () => {
    // Player 2's goalie stands just behind the puck toward player 1's goal (the bottom). Player 1's
    // forward knocks it from above: the goalie drives the puck down into player 1's own goal, off
    // player 1's flick, so it's player 1's own goal though player 2's disc touched the puck last.
    let state = started(1)
    const discs = state.discs.slice()
    discs[0] = { ...discs[0], x: board.x + board.discRadius + 4 }
    discs[1] = { ...discs[1], x: board.x + board.width - board.discRadius - 4 }
    const goalieY = board.centerY - board.puckRadius - board.discRadius - 2
    discs[3] = { ...discs[3], x: board.centerX, y: goalieY }
    discs[2] = { ...discs[2], x: board.centerX, y: goalieY - board.discRadius * 2 - 2 }
    state = { ...state, discs }
    state = reducer(state, { type: 'FLICK', player: 1, disc: 2, vx: 0, vy: 16 })
    const scored = slide(state)
    expect(scored.scores).toEqual([0, 1])
    expect(scored.lastScoredGoal).toBe('bottom')
    expect(scored.lastGoalOwn).toBe(true)
    expect(scored.ownGoals).toEqual([1, 0])
  })

  it('forgets who set what moving at each formation', () => {
    let state = started(1)
    state = reducer(state, { type: 'FLICK', player: 1, disc: 1, vx: 0, vy: -16 })
    expect(state.pushedBy[2]).toBe(1)
    const formed = reducer({ ...state, phase: 'scored', lastScoredGoal: 'top' }, { type: 'FORMATION', board })
    expect(formed.pushedBy.every((side) => side === null)).toBe(true)
    expect(formed.pushedBy).toHaveLength(state.discs.length + 1)
  })

  it('reaching the score to win ends the match', () => {
    let state = started(1)
    state = { ...state, scores: [2, 0] }
    const discs = state.discs.slice()
    discs[3] = { ...discs[3], x: board.x + board.discRadius + 4 }
    discs[4] = { ...discs[4], x: board.x + board.discRadius + 4, y: board.centerY - 100 }
    discs[5] = { ...discs[5], x: board.x + board.width - board.discRadius - 4 }
    discs[1] = { ...discs[1], x: board.centerX, y: board.centerY + board.puckRadius + board.discRadius + 2 }
    state = reducer({ ...state, discs }, { type: 'FLICK', player: 1, disc: 1, vx: 0, vy: -16 })
    expect(slide(state).phase).toBe('gameOver')
  })

  it('eager: the waiting side may flick once everything is slow enough, and its flick takes the turn', () => {
    let state = reducer(started(1), { type: 'FLICK', player: 1, disc: 1, vx: 6, vy: 0 })
    let sawMover = false
    for (let i = 0; i < 600 && state.phase === 'simulating'; i++) {
      state = step(state, EAGER_SPEED_THRESHOLDS.high)
      if (state.mover === 2) {
        sawMover = true
        break
      }
    }
    expect(sawMover).toBe(true)
    expect(state.phase).toBe('simulating')
    // Player 1 can't flick again mid-slide; player 2 can, and the slide runs on as theirs.
    expect(reducer(state, { type: 'FLICK', player: 1, disc: 2, vx: 0, vy: -5 })).toBe(state)
    const eager = reducer(state, { type: 'FLICK', player: 2, disc: discsOf(2)[1], vx: 0, vy: 5 })
    expect(eager.currentPlayer).toBe(2)
    expect(eager.mover).toBeNull()
    expect(slide(eager).currentPlayer).toBe(1)
  })

  it("aggressive lets the waiting side in on the slide's first frame, even after a full flick", () => {
    const state = step(reducer(started(1), { type: 'FLICK', player: 1, disc: 1, vx: 0, vy: -MAX_DISC_SPEED }), EAGER_SPEED_THRESHOLDS.high)
    expect(state.phase).toBe('simulating')
    expect(state.mover).toBe(2)
  })

  it('alert lets the waiting side in sooner than it did (once nothing is faster than 5 px a frame)', () => {
    let state = reducer(started(1), { type: 'FLICK', player: 1, disc: 1, vx: 8, vy: 0 })
    let frames = 0
    while (state.phase === 'simulating' && state.mover === null && frames < 600) {
      state = step(state, EAGER_SPEED_THRESHOLDS.medium)
      frames++
    }
    expect(state.mover).toBe(2)
    expect(Math.max(...[state.puck, ...state.discs].map((b) => Math.hypot(b.vx, b.vy)))).toBeLessThan(5)
    expect(frames).toBeLessThan(60)
  })

  it('once let in mid-slide, the waiting side stays in though a piece speeds back up past the line', () => {
    let state = reducer(started(1), { type: 'FLICK', player: 1, disc: 1, vx: 4, vy: 0 })
    state = step(state, EAGER_SPEED_THRESHOLDS.medium)
    expect(state.mover).toBe(2)
    // A knock (or anything) puts the puck back above Alert's 5 px a frame: still player 2's to take.
    const faster = { ...state, puck: { ...state.puck, vx: 9, vy: 0 } }
    expect(step(faster, EAGER_SPEED_THRESHOLDS.medium).mover).toBe(2)
  })

  it('the shot clock running out passes the turn, nothing moving, and only while that side is still to move', () => {
    const state = started(1)
    const passed = reducer(state, { type: 'SHOT_CLOCK', player: 1 })
    expect(passed.phase).toBe('aiming')
    expect(passed.mover).toBe(2)
    expect(passed.currentPlayer).toBe(2)
    expect(passed.shotClockPasses).toBe(1)
    expect(passed.discs).toBe(state.discs)
    expect(passed.shots).toEqual([0, 0])
    // Too late: the flick already took the turn, or it's the other side's.
    const flicked = reducer(state, { type: 'FLICK', player: 1, disc: 1, vx: 3, vy: 0 })
    expect(reducer(flicked, { type: 'SHOT_CLOCK', player: 1 })).toBe(flicked)
    expect(reducer(state, { type: 'SHOT_CLOCK', player: 2 })).toBe(state)
  })

  it('patient (the default): nobody may flick until everything stops', () => {
    let state = reducer(started(1), { type: 'FLICK', player: 1, disc: 1, vx: 6, vy: 0 })
    while (state.phase === 'simulating') {
      state = step(state)
      if (state.phase === 'simulating') expect(state.mover).toBeNull()
    }
    expect(state.mover).toBe(2)
  })
})
