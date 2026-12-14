import { BoardLayout } from '@/games/boxhockey/types'
import { AIDifficulty, createShotPlanner, planAIShot, randomInterceptReactionMs, slidePuck } from '@/games/boxhockey/utils/aiOpponent'
import { combineAndClampVelocity, stepPhysics } from '@/games/boxhockey/utils/physics'

// A standard open board with no obstacles/wells - mirrors the fixture in physics.test.ts.
const openBoard: BoardLayout = {
  x: 10,
  y: 10,
  width: 300,
  height: 500,
  wallThickness: 8,
  goalWidth: 80,
  goalLeft: 110,
  goalRight: 190,
  puckRadius: 18,
  centerX: 160,
  centerY: 260,
  obstacles: [],
  gravityWells: [],
  goalPosts: [],
  wallPosts: [],
  cornerRadius: 0,
  behindGoalDepth: 0,
  faceoffOffsetYRatio: 0.42,
  boardMarginTop: 0
}

const puckAtCenter = { x: openBoard.centerX, y: openBoard.centerY, vx: 0, vy: 0 }

function simulate(vx: number, vy: number, board: BoardLayout, from: { x: number; y: number } = puckAtCenter) {
  let p = { x: from.x, y: from.y, vx, vy }
  for (let i = 0; i < 500; i++) {
    const result = stepPhysics(p, board, 1)
    p = { x: result.x, y: result.y, vx: result.vx, vy: result.vy }
    if (result.scored !== null) return result.scored
    if (result.stopped) return null
  }
  return null
}

// The same seeded Math.random for each plan compared, so their noise matches.
function withRandom<T>(seed: number, fn: () => T): T {
  const original = Math.random
  let s = seed
  Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  try {
    return fn()
  } finally {
    Math.random = original
  }
}

describe('createShotPlanner', () => {
  const difficulties: AIDifficulty[] = ['easy', 'medium', 'hard']
  const pucks = [puckAtCenter, { x: 60, y: 120, vx: 0, vy: 0 }, { x: 250, y: 430, vx: 2, vy: -1 }]

  // useAIOpponent works a plan a slice at a time so the JS thread never holds for long (a whole
  // Medium plan was 0.6 to 0.8 s on an LG Stylo 6): the plan has to be the same either way.
  it.each(difficulties)('%s: a plan worked in slices is the plan worked all at once', (difficulty) => {
    pucks.forEach((puck, i) => {
      const whole = withRandom(11 + i, () => planAIShot(puck, openBoard, 2, difficulty))
      const sliced = withRandom(11 + i, () => {
        const planner = createShotPlanner(puck, openBoard, 2, difficulty)
        let slices = 0
        while (!planner.work(0)) slices++
        expect(slices).toBeGreaterThan(0)
        return planner.result()
      })
      expect(sliced).toEqual(whole)
    })
  })

  it('says when it is done, and has no result before', () => {
    const planner = createShotPlanner(puckAtCenter, openBoard, 2, 'medium')
    expect(planner.work(0)).toBe(false)
    expect(() => planner.result()).toThrow()
    expect(planner.work(Infinity)).toBe(true)
    expect(planner.work(0)).toBe(true)
    expect(planner.result().power).toBeGreaterThan(0)
  })
})

describe('planAIShot', () => {
  const difficulties: AIDifficulty[] = ['easy', 'medium', 'hard']

  it.each(difficulties)('%s: returns a unit direction and in-range power', (difficulty) => {
    const shot = planAIShot(puckAtCenter, openBoard, 2, difficulty)
    expect(Math.hypot(shot.fx, shot.fy)).toBeCloseTo(1, 5)
    expect(shot.power).toBeGreaterThan(0)
    expect(shot.power).toBeLessThanOrEqual(1)
  })

  it.each(difficulties)('%s: aims player 1 toward the top goal and player 2 toward the bottom goal', (difficulty) => {
    const p1Shot = planAIShot(puckAtCenter, openBoard, 1, difficulty)
    const p2Shot = planAIShot(puckAtCenter, openBoard, 2, difficulty)
    expect(p1Shot.fy).toBeLessThan(0)
    expect(p2Shot.fy).toBeGreaterThan(0)
  })

  // Easy is deliberately blurrier than medium/hard, but a beginner tier still shouldn't whiff a
  // dead-straight, wide-open net most of the time - only harder shots (bank angles, obstacles)
  // should be where the difficulty gap really shows up.
  const OPEN_SHOT_SUCCESS_RATE: Record<AIDifficulty, number> = { easy: 0.55, medium: 0.75, hard: 0.9 }

  it.each(difficulties)('%s: on a wide-open board, mostly finds the scoring shot', (difficulty) => {
    let scored = 0
    const trials = 20
    for (let i = 0; i < trials; i++) {
      const shot = planAIShot(puckAtCenter, openBoard, 2, difficulty)
      const speed = shot.power * 22 // MAX_SPEED
      const outcome = simulate(shot.fx * speed, shot.fy * speed, openBoard)
      if (outcome === 2) scored++
    }
    expect(scored).toBeGreaterThanOrEqual(trials * OPEN_SHOT_SUCCESS_RATE[difficulty])
  })

  it('never chooses an own-goal shot when a scoring shot is available', () => {
    let ownGoals = 0
    for (let i = 0; i < 20; i++) {
      const shot = planAIShot(puckAtCenter, openBoard, 2, 'hard')
      const speed = shot.power * 22
      const outcome = simulate(shot.fx * speed, shot.fy * speed, openBoard)
      if (outcome === 1) ownGoals++
    }
    expect(ownGoals).toBe(0)
  })
})

// Aggressive steals at any speed (MID_SLIDE_SPEED_THRESHOLDS), and the strike adds the shot to the
// puck's own velocity (combineAndClampVelocity): the plan has to play it out the same way, or a steal
// of a fast puck goes somewhere the planner never tried (2026-12-14).
describe('a steal mid-slide', () => {
  // The CPU is player 2, shooting at the bottom goal; the puck slides fast up toward its own (the top).
  const sliding = [
    { x: 160, y: 300, vx: 0, vy: -12 },
    { x: 120, y: 260, vx: 6, vy: -10 },
    { x: 200, y: 220, vx: -9, vy: -8 }
  ]

  it('plays a shot out from the puck as it moves, so it never puts a sliding puck in its own goal', () => {
    let ownGoals = 0
    let goals = 0
    let trials = 0
    for (const puck of sliding) {
      for (let i = 0; i < 10; i++) {
        const shot = withRandom(101 + trials, () => planAIShot(puck, openBoard, 2, 'hard'))
        const speed = shot.power * 22 // MAX_SPEED
        const { vx, vy } = combineAndClampVelocity(puck.vx, puck.vy, shot.fx * speed, shot.fy * speed)
        const outcome = simulate(vx, vy, openBoard, puck)
        if (outcome === 1) ownGoals++
        if (outcome === 2) goals++
        trials++
      }
    }
    // Hard scores about 80% of these over many seeds, own goals 0.2% (its aim noise); planned for a
    // puck at rest, it scored none.
    expect(ownGoals).toBe(0)
    expect(goals).toBeGreaterThanOrEqual(trials * 0.6)
  })

  it('plans a puck at rest as before: the shot alone', () => {
    const atRest = withRandom(5, () => planAIShot(puckAtCenter, openBoard, 2, 'medium'))
    const speed = atRest.power * 22
    expect(combineAndClampVelocity(0, 0, atRest.fx * speed, atRest.fy * speed)).toEqual({ vx: atRest.fx * speed, vy: atRest.fy * speed })
  })

  it('looks ahead to where the puck will be when the windup lands, still sliding, and at rest once it stops', () => {
    const puck = sliding[0]
    let p = puck
    for (let i = 0; i < 22; i++) {
      const step = stepPhysics(p, openBoard, 1)
      p = { x: step.x, y: step.y, vx: step.vx, vy: step.vy }
    }
    expect(slidePuck(puck, openBoard, 22)).toEqual(p)
    expect(Math.hypot(p.vx, p.vy)).toBeGreaterThan(0)
    const stopped = slidePuck({ x: 160, y: 260, vx: 0.5, vy: 0 }, openBoard, 500)
    expect(stopped.vx).toBe(0)
    expect(stopped.vy).toBe(0)
    expect(slidePuck(puck, openBoard, 0)).toBe(puck)
  })
})

describe('randomInterceptReactionMs', () => {
  it("stays within each difficulty's configured range", () => {
    // Reuses FACEOFF_REACTION_MS's own ranges (see utils/aiOpponent.ts's own comment on why) -
    // both are "notice a state change and react" tasks, not shot-planning ones.
    const ranges: Record<AIDifficulty, [number, number]> = { easy: [340, 620], medium: [230, 430], hard: [150, 280] }
    for (const [difficulty, [min, max]] of Object.entries(ranges) as [AIDifficulty, [number, number]][]) {
      for (let i = 0; i < 10; i++) {
        const delay = randomInterceptReactionMs(difficulty)
        expect(delay).toBeGreaterThanOrEqual(min)
        expect(delay).toBeLessThanOrEqual(max)
      }
    }
  })
})
