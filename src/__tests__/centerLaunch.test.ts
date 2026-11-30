import { FACEOFF_KNOCK_MAX_POWER, FACEOFF_KNOCK_MIN_POWER, FACEOFF_MARGIN_MAX_MS, FACEOFF_REACTION_MAX_MS, FRICTION_LEVELS, MAX_SPEED } from '@/games/boxhockey/constants/game'
import { BoardLayout, BoardVariant, PuckSizeLevel, PuckState } from '@/games/boxhockey/types'
import { computeBoardLayout } from '@/games/boxhockey/utils/board'
import { computeFaceoffKnock } from '@/games/boxhockey/utils/faceoff'
import { circleVsRect, stepPhysics } from '@/games/boxhockey/utils/physics'

// The center spot is inside classic's and gravity's divider, and the knock off a face-off (or a Triple
// Tap swipe) starts there. Its first step used to be shoved clear of the wall at once: 29 to 40 dp in a
// frame on an LG Stylo 6 (2026-11-29), with a bounce that never happened, and up the board whichever
// way it was knocked when that step left the puck's center within the wall's thickness (120 Hz).
const PHONES = [
  { name: 'iPhone 17 Pro Max', width: 440, height: 956, insets: { top: 62, bottom: 34, left: 0, right: 0 } },
  { name: 'LG Stylo 6', width: 411, height: 914, insets: { top: 24, bottom: 0, left: 0, right: 0 } }
]
const VARIANTS: BoardVariant[] = ['classic', 'gravity']
const PUCK_SIZES: PuckSizeLevel[] = ['small', 'medium', 'large']
// 60 Hz, 120 Hz, and frames dropped.
const DTS = [1, 0.5, 2, 2.5]
const frictions = Object.values(FRICTION_LEVELS)
// The slowest a puck leaves the wall, and what rounding may add.
const EXIT_SPEED = 1.8
const SLACK = 0.02

const boards = PHONES.flatMap((phone) => VARIANTS.flatMap((variant) => PUCK_SIZES.map((size) => ({ name: `${phone.name} ${variant} ${size}`, board: computeBoardLayout(phone.width, phone.height, phone.insets, variant, size) }))))

function inWall(board: BoardLayout, p: PuckState): boolean {
  return board.obstacles.some((obs) => circleVsRect(p.x, p.y, board.puckRadius - SLACK, obs.x, obs.y, obs.width, obs.height).hit)
}

// Steps a puck launched off the center spot until it's clear of the divider.
function leave(board: BoardLayout, vx: number, vy: number, dt: number, friction = FRICTION_LEVELS.medium) {
  let p: PuckState = { x: board.centerX, y: board.centerY, vx, vy }
  const steps: { moved: number; speed: number; bounced: boolean }[] = []
  while (inWall(board, p) && steps.length < 60) {
    const result = stepPhysics(p, board, dt, friction)
    steps.push({ moved: Math.hypot(result.x - p.x, result.y - p.y) / dt, speed: Math.hypot(p.vx, p.vy), bounced: result.bounced })
    p = { x: result.x, y: result.y, vx: result.vx, vy: result.vy }
  }
  return { puck: p, steps }
}

describe('a puck launched off the center spot, inside the divider', () => {
  it('starts inside the wall on every board here', () => {
    for (const { board } of boards) expect(inWall(board, { x: board.centerX, y: board.centerY, vx: 0, vy: 0 })).toBe(true)
  })

  it.each(boards)('slides out the way a knock sends it, with no jump and no bounce ($name)', ({ board }) => {
    for (const dt of DTS) {
      for (const friction of frictions) {
        for (const power of [FACEOFF_KNOCK_MIN_POWER, 0.4, FACEOFF_KNOCK_MAX_POWER]) {
          for (const dir of [-1, 1]) {
            for (const deg of [-50, -20, 0, 20, 50]) {
              const angle = (deg * Math.PI) / 180
              const speed = power * MAX_SPEED
              const { puck, steps } = leave(board, Math.sin(angle) * speed, dir * Math.cos(angle) * speed, dt, friction)
              expect(steps.length).toBeLessThanOrEqual(Math.ceil(40 / dt))
              expect(Math.sign(puck.y - board.centerY)).toBe(dir)
              // Gravity's well turns the weakest knocks back toward it once they're out of the wall.
              if (board.gravityWells.length === 0 || power > FACEOFF_KNOCK_MIN_POWER) expect(Math.sign(puck.vy)).toBe(dir)
              for (const step of steps) {
                expect(step.moved).toBeLessThanOrEqual(Math.max(step.speed, Math.hypot(EXIT_SPEED, step.speed * Math.sin(Math.abs(angle)))) + 0.5)
                // Gravity's well can pull the weakest knocks back against the wall, a real touch.
                if (board.gravityWells.length === 0 || power > FACEOFF_KNOCK_MIN_POWER) expect(step.bounced).toBe(false)
              }
            }
          }
        }
      }
    }
  })

  it('goes down the board on a slow knock at 120 Hz, as it did only at 60', () => {
    const board = boards[0].board
    // The weakest knock there is, to player 2's own winner's side (down), straight and at its widest.
    for (let i = 0; i < 200; i++) {
      const knock = computeFaceoffKnock(board, 2, i % 2 ? 0 : FACEOFF_MARGIN_MAX_MS, FACEOFF_REACTION_MAX_MS)
      const { puck } = leave(board, knock.vx, knock.vy, 0.5)
      expect(puck.y).toBeGreaterThan(board.centerY)
      expect(puck.vy).toBeGreaterThan(0)
    }
  })

  it('carries a swipe along the wall out of it', () => {
    for (const { board } of boards) {
      for (const vx of [-MAX_SPEED, -6, 6, MAX_SPEED]) {
        const { puck, steps } = leave(board, vx, 0, 1)
        expect(inWall(board, puck)).toBe(false)
        expect(steps.length).toBeLessThanOrEqual(40)
        // As far along the wall as its speed, and out of it at half that or EXIT_SPEED (the large puck
        // clears the wall at its end, whose corner pushes it a little more).
        for (const step of steps) expect(step.moved).toBeLessThanOrEqual(Math.hypot(Math.max(EXIT_SPEED, step.speed / 2), step.speed) + 6)
      }
    }
  })

  it('turns back a puck headed into the wall from the side it is already on (a Triple Tap clash)', () => {
    const board = boards[0].board
    const half = board.wallThickness / 2
    const start = { x: board.centerX, y: board.centerY + half + board.puckRadius / 2, vx: 0, vy: -10 }
    const result = stepPhysics(start, board, 1, FRICTION_LEVELS.medium)
    expect(result.bounced).toBe(true)
    expect(result.vy).toBeGreaterThan(0)
    expect(result.y).toBeGreaterThan(start.y)
  })
})
