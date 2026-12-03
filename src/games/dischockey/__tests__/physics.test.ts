import { DISC_FRICTION_LEVELS, DISC_MASS_RATIO, FRICTION_LEVELS } from '@/games/dischockey/constants/game'
import { BoardLayout, Body } from '@/games/dischockey/types'
import { behindGoalLine, computeBoardLayout, formation } from '@/games/dischockey/utils/board'
import { stepTable, TableState } from '@/games/dischockey/utils/physics'

const INSETS = { top: 59, bottom: 34, left: 0, right: 0 }
const FRICTION = { puck: FRICTION_LEVELS.medium, disc: DISC_FRICTION_LEVELS.medium }

function rinkBoard(rink = true): BoardLayout {
  return computeBoardLayout(402, 874, INSETS, 'medium', 'medium', rink)
}

// Six discs parked out of the way along the side walls, at rest.
function parked(board: BoardLayout): Body[] {
  const x = board.x + board.discRadius + 2
  return Array.from({ length: 6 }, (_, i) => ({ x, y: board.centerY + (i - 2.5) * board.discRadius * 2.4, vx: 0, vy: 0 }))
}

function run(state: TableState, board: BoardLayout, frames: number, onFrame?: (s: TableState) => void) {
  let current = state
  for (let i = 0; i < frames; i++) {
    const result = stepTable(current, board, 1, FRICTION)
    current = { puck: result.puck, discs: result.discs }
    onFrame?.(current)
    if (result.scored !== null || result.atRest) return { ...result, frames: i + 1 }
  }
  return { ...stepTable(current, board, 0, FRICTION), frames }
}

describe('Disc Hockey physics', () => {
  it('a disc sent into a resting puck keeps the momentum, the puck flying off faster than the disc', () => {
    const board = rinkBoard()
    const discs = parked(board)
    // A disc right behind the puck, closing at 8 px a frame along the rink.
    const puck: Body = { x: board.centerX, y: board.centerY, vx: 0, vy: 0 }
    discs[0] = { x: board.centerX, y: board.centerY + board.puckRadius + board.discRadius + 1, vx: 0, vy: -8 }
    const result = stepTable({ puck, discs }, board, 1, { puck: 1, disc: 1 })
    const momentumBefore = DISC_MASS_RATIO * -8
    const momentumAfter = result.puck.vy + DISC_MASS_RATIO * result.discs[0].vy
    // Within the frame's steady slide drag (SLIDE_DRAG on each body), which friction 1 doesn't turn off.
    expect(Math.abs(momentumAfter - momentumBefore)).toBeLessThan(0.15)
    expect(result.puck.vy).toBeLessThan(-8)
    expect(result.discs[0].vy).toBeLessThan(0)
    expect(result.discs[0].vy).toBeGreaterThan(-8)
  })

  it('two discs meeting head on swap most of their speed (equal mass)', () => {
    const board = rinkBoard()
    const discs = parked(board)
    discs[3] = { x: board.centerX, y: board.centerY - board.discRadius - 0.5, vx: 0, vy: 6 }
    discs[4] = { x: board.centerX, y: board.centerY + board.discRadius + 0.5, vx: 0, vy: 0 }
    const result = stepTable({ puck: { x: board.x + 30, y: board.y + 30, vx: 0, vy: 0 }, discs }, board, 1, { puck: 1, disc: 1 })
    expect(result.discs[4].vy).toBeGreaterThan(4.5)
    expect(result.discs[3].vy).toBeLessThan(1.5)
  })

  it('a full flick never passes through another disc', () => {
    const board = rinkBoard()
    const discs = parked(board)
    discs[0] = { x: board.centerX, y: board.y + board.height - 60, vx: 0, vy: -16 }
    discs[3] = { x: board.centerX, y: board.centerY, vx: 0, vy: 0 }
    let crossed = false
    run({ puck: { x: board.x + 40, y: board.centerY + 200, vx: 0, vy: 0 }, discs }, board, 600, (s) => {
      if (s.discs[0].y < s.discs[3].y) crossed = true
    })
    expect(crossed).toBe(false)
  })

  it('the puck through the goal mouth scores, into the top goal for player 1', () => {
    const board = rinkBoard()
    const puck: Body = { x: board.centerX, y: board.y + 80, vx: 0, vy: -10 }
    const result = run({ puck, discs: parked(board) }, board, 120)
    expect(result.scored).toBe(1)
  })

  it('without Rink, the puck still scores through the mouth and nothing gets behind a goal line', () => {
    const board = rinkBoard(false)
    expect(board.behindGoalDepth).toBe(0)
    const scoring = run({ puck: { x: board.centerX, y: board.y + board.height - 80, vx: 0, vy: 10 }, discs: parked(board) }, board, 120)
    expect(scoring.scored).toBe(2)
    // A disc driven at the goal mouth stops at the goal line.
    const discs = parked(board)
    discs[0] = { x: board.centerX, y: board.y + 120, vx: 0, vy: -16 }
    let behind = false
    run({ puck: { x: board.x + 40, y: board.centerY, vx: 0, vy: 0 }, discs }, board, 600, (s) => {
      if (s.discs[0].y - board.discRadius < board.y - 0.5) behind = true
    })
    expect(behind).toBe(false)
  })

  it('a disc can not pass through the goal mouth, from the front or from behind', () => {
    const board = rinkBoard()
    const fromFront = parked(board)
    fromFront[0] = { x: board.centerX, y: board.y + 100, vx: 0, vy: -16 }
    let through = false
    run({ puck: { x: board.x + 40, y: board.centerY, vx: 0, vy: 0 }, discs: fromFront }, board, 400, (s) => {
      if (s.discs[0].y < board.y) through = true
    })
    expect(through).toBe(false)

    // Behind the net, driven at it from the back.
    const fromBehind = parked(board)
    fromBehind[0] = { x: board.centerX, y: board.y - board.behindGoalDepth + board.discRadius + 1, vx: 0, vy: 12 }
    let back = false
    let current: TableState = { puck: { x: board.x + 40, y: board.centerY, vx: 0, vy: 0 }, discs: fromBehind }
    for (let i = 0; i < 20; i++) {
      const r = stepTable(current, board, 1, FRICTION)
      current = r
      if (r.discs[0].y > board.y) back = true
    }
    expect(back).toBe(false)
  })

  it('nothing stops behind a goal line: a disc and the puck left in a pocket come out and settle on the ice', () => {
    const board = rinkBoard()
    const discs = parked(board)
    // A disc at rest right behind the net, and the puck at rest in the other pocket beside its net.
    discs[0] = { x: board.centerX, y: board.y - board.behindGoalDepth + board.discRadius + 2, vx: 0, vy: 0 }
    const puck: Body = { x: board.x + board.goalEnd + 30, y: board.y + board.height + board.behindGoalDepth - board.puckRadius - 2, vx: 0, vy: 0 }
    const result = run({ puck, discs }, board, 60 * 30)
    expect(result.scored).toBeNull()
    expect(result.atRest).toBe(true)
    expect(behindGoalLine(board, result.discs[0].y)).toBe(false)
    expect(behindGoalLine(board, result.puck.y)).toBe(false)
  })

  it('a slide always settles: every random flick from formation comes to rest or scores within the time limit', () => {
    const board = rinkBoard()
    let seed = 7
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let trial = 0; trial < 40; trial++) {
      const start = formation(board)
      const disc = Math.floor(rand() * 6)
      const angle = rand() * Math.PI * 2
      const speed = 4 + rand() * 12
      start.discs[disc] = { ...start.discs[disc], vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }
      const result = run(start, board, 60 * 20)
      expect(result.scored !== null || result.atRest).toBe(true)
      for (const body of [result.puck, ...result.discs]) {
        expect(body.x).toBeGreaterThanOrEqual(board.x - 0.5)
        expect(body.x).toBeLessThanOrEqual(board.x + board.width + 0.5)
        expect(Number.isFinite(body.y)).toBe(true)
      }
    }
  })
})
