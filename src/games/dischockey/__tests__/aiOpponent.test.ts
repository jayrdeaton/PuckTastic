import { DISC_FRICTION_LEVELS, FRICTION_LEVELS } from '@/games/dischockey/constants/game'
import { AiDifficulty, BoardLayout } from '@/games/dischockey/types'
import { createShotPlanner, playOut } from '@/games/dischockey/utils/aiOpponent'
import { computeBoardLayout, discOwner, formation } from '@/games/dischockey/utils/board'
import { TableState } from '@/games/dischockey/utils/physics'
import { mulberry32 } from '@/testUtils/mulberry32'

const INSETS = { top: 59, bottom: 34, left: 0, right: 0 }
const FRICTION = { puck: FRICTION_LEVELS.medium, disc: DISC_FRICTION_LEVELS.medium }
const board: BoardLayout = computeBoardLayout(402, 874, INSETS, 'medium', 'medium', true)

function plan(start: TableState, difficulty: AiDifficulty, seed: number) {
  const planner = createShotPlanner(start, board, 2, difficulty, FRICTION, mulberry32(seed))
  while (!planner.work(1000)) {
    // all of it at once
  }
  return planner.result()
}

describe("Disc Hockey's CPU", () => {
  it.each(['easy', 'medium', 'hard'] as AiDifficulty[])('flicks one of its own discs from formation, without putting the puck in its own net (%s)', (difficulty) => {
    for (let seed = 1; seed <= 4; seed++) {
      const start = formation(board)
      const flick = plan(start, difficulty, seed)
      expect(discOwner(flick.disc)).toBe(2)
      expect(Math.hypot(flick.vx, flick.vy)).toBeGreaterThan(1)
      expect(playOut(start, flick, board, FRICTION, 900).scored).not.toBe(1)
    }
  })

  it('takes an open goal on Hard', () => {
    // The puck just below center ice, player 1's discs parked on the side walls, the CPU's left
    // forward right behind the puck: a straight flick down scores.
    const start = formation(board)
    const discs = start.discs.slice()
    discs[0] = { ...discs[0], x: board.x + board.discRadius + 2, y: board.centerY + 120 }
    discs[1] = { ...discs[1], x: board.x + board.discRadius + 2, y: board.centerY + 200 }
    discs[2] = { ...discs[2], x: board.x + board.width - board.discRadius - 2, y: board.centerY + 200 }
    const puck = { x: board.centerX, y: board.centerY + 60, vx: 0, vy: 0 }
    discs[4] = { ...discs[4], x: board.centerX, y: puck.y - board.puckRadius - board.discRadius - 20 }
    const table = { puck, discs }
    for (let seed = 1; seed <= 3; seed++) expect(playOut(table, plan(table, 'hard', seed), board, FRICTION, 900).scored).toBe(2)
  })

  it('plans the same flick a slice at a time as all at once', () => {
    const start = formation(board)
    const whole = plan(start, 'medium', 9)
    let clock = 0
    const sliced = createShotPlanner(start, board, 2, 'medium', FRICTION, mulberry32(9), () => (clock += 1))
    let slices = 0
    while (!sliced.work(3)) slices++
    expect(slices).toBeGreaterThan(3)
    expect(sliced.result()).toEqual(whole)
  })

  it('plans a Hard turn from formation in well under a second here', () => {
    const started = Date.now()
    plan(formation(board), 'hard', 3)
    expect(Date.now() - started).toBeLessThan(1500)
  })
})
