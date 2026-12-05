import { getGuideSteps } from '@/games/dischockey/constants/guideSteps'
import { EagerLevel } from '@/games/dischockey/types'
import { applyMatchOutcome } from '@/games/dischockey/utils/statsEngine'
import { DEFAULT_STATS, isValidStats } from '@/games/dischockey/utils/statsValidation'
import { GuideScoreArcs } from '@/shared/GuideScoreArcs'

const COMBOS = [true, false].flatMap((touch) => [3, 5, 7, 10].flatMap((scoreToWin) => (['low', 'medium', 'high'] as EagerLevel[]).flatMap((eager) => [0, 5, 10, 20].map((shotClock) => ({ touch, scoreToWin, eager, shotClock })))))

describe("Disc Hockey's How to Play", () => {
  it.each(COMBOS)('keeps the copy rules (%o)', (input) => {
    const steps = getGuideSteps(input)
    expect(steps).toHaveLength(4)
    for (const step of steps) {
      expect(step.body.length).toBeLessThanOrEqual(90)
      expect(step.title).toMatch(/^([A-Z0-9][\w']*)( (to|the|a|of|for|on|[A-Z0-9][\w']*))*$/)
      expect(`${step.title} ${step.body}`).not.toMatch(/[\u2013\u2014?]/)
      expect(step.art).toBeTruthy()
      // Copy says puck and disc, never ball.
      expect(step.body.toLowerCase()).not.toMatch(/\bball\b/)
    }
    const text = steps.map((s) => s.body).join(' ')
    if (input.touch) expect(text).not.toMatch(/\b(drag|mouse|click)\b/i)
    else expect(text).not.toMatch(/\bswipe\b/i)
  })

  it('names the score to win and draws its arcs, tells own goals count, and says when the other side may go', () => {
    const steps = getGuideSteps({ touch: true, scoreToWin: 7, eager: 'low', shotClock: 0 })
    expect(steps[2].title).toBe('First to 7 Goals Wins')
    expect(steps[2].art).toMatchObject({ type: GuideScoreArcs, props: { count: 7 } })
    expect(steps[2].body).toContain('your own net counts for the other side')
    expect(steps[1].body).toContain('Once everything stops')
    expect(getGuideSteps({ touch: true, scoreToWin: 7, eager: 'medium', shotClock: 0 })[1].body).toContain('may go')
    expect(getGuideSteps({ touch: true, scoreToWin: 7, eager: 'high', shotClock: 0 })[1].body).toContain('flick back right away')
    expect(steps[1].body).not.toMatch(/seconds/)
  })
})

it('names the shot clock on the turns card when there is one', () => {
  expect(getGuideSteps({ touch: true, scoreToWin: 5, eager: 'low', shotClock: 10 })[1].body).toBe('Flick within 10 seconds or your turn passes. Once everything stops, the other side goes.')
  expect(getGuideSteps({ touch: false, scoreToWin: 5, eager: 'medium', shotClock: 5 })[1].body).toBe('Flick within 5 seconds or your turn passes. Once it slows, the other side may go.')
  expect(getGuideSteps({ touch: false, scoreToWin: 5, eager: 'high', shotClock: 20 })[1].body).toBe('Flick within 20 seconds or your turn passes. The other side may flick back right away.')
})

describe("Disc Hockey's stats", () => {
  const vsCpu = { gameMode: 'vsCpu' as const, aiDifficulty: 'medium' as const }

  it('counts flicks, own goals and the fewest flicks to win', () => {
    let stats = applyMatchOutcome(DEFAULT_STATS, { winner: 1, scores: [5, 2], shots: [14, 15], ownGoals: [1, 0] }, vsCpu)
    expect(stats.shots).toBe(14)
    expect(stats.ownGoals).toBe(1)
    expect(stats.fewestShotsWin).toBe(14)
    stats = applyMatchOutcome(stats, { winner: 1, scores: [5, 0], shots: [9, 10], ownGoals: [0, 1] }, vsCpu)
    expect(stats.fewestShotsWin).toBe(9)
    expect(stats.shutouts).toBe(1)
    // A loss never lowers it.
    stats = applyMatchOutcome(stats, { winner: 2, scores: [1, 5], shots: [4, 5], ownGoals: [0, 0] }, vsCpu)
    expect(stats.fewestShotsWin).toBe(9)
    expect(stats.vsCpu.byDifficulty.medium).toMatchObject({ played: 3, wins: 2, losses: 1 })
    expect(isValidStats(stats)).toBe(true)
  })

  it("keeps each seat's own flicks in its profile in 2 Player", () => {
    const stats = applyMatchOutcome(DEFAULT_STATS, { winner: 2, scores: [3, 5], shots: [20, 18], ownGoals: [2, 0] }, { gameMode: 'twoPlayer', aiDifficulty: 'medium', profileIds: { 1: 'a', 2: 'b' } })
    expect(stats.profiles.a).toMatchObject({ shots: 20, ownGoals: 2, fewestShotsWin: 0 })
    expect(stats.profiles.b).toMatchObject({ shots: 18, ownGoals: 0, fewestShotsWin: 18 })
  })
})
