import { configureStore } from '@reduxjs/toolkit'
import type { AchievementDefinition } from '@tastic/achievements'
import { act, render, renderHook, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { Provider as ReduxProvider } from 'react-redux'

import { applyHockeyMatch, createHockeyBucket, createHockeyStats, getProfileStatsView, type HockeyMatchContext, type HockeyMatchOutcome, type HockeyRecord, type HockeyStats, isValidHockeyBucket, isValidHockeyStats } from '@/shared/hockeyStats'
import { createMatchStats } from '@/shared/matchStats'

// createMatchStats (src/shared/matchStats.tsx, 2026-12-05): every game's stats store, recorder, stats
// view and achievement list, through the shell's real createGameStats and a real Redux store.

type Bucket = HockeyRecord & { taps: number }
type Stats = HockeyStats<Bucket>

const DEFAULT_PROFILE_STATS: Bucket = createHockeyBucket({ taps: 0 })
const DEFAULT_STATS: Stats = createHockeyStats({ taps: 0 })
const isValidBucket = (value: unknown) => isValidHockeyBucket(value, ['taps'])

const catalog: AchievementDefinition<Stats>[] = [
  { id: 'first_tap', title: 'First Tap', description: 'Tap once.', tier: 'bronze', icon: 'star', isUnlocked: (stats) => stats.taps >= 1 },
  { id: 'first_win', title: 'First Win', description: 'Win a match.', tier: 'silver', icon: 'trophy', isUnlocked: (stats) => stats.vsCpu.wins + stats.twoPlayer.p1Wins + stats.twoPlayer.p2Wins >= 1 }
]

function applyMatchOutcome(prev: Stats, outcome: HockeyMatchOutcome, context: HockeyMatchContext): Stats {
  return applyHockeyMatch<Bucket>(prev, outcome, context, new Date(2026, 11, 5), DEFAULT_PROFILE_STATS, (bucket) => ({ taps: bucket.taps + 1 }))
}

const KEY = 'testAchievements'

function setup() {
  const matchStats = createMatchStats({ key: KEY, defaultStats: DEFAULT_STATS, defaultProfileStats: DEFAULT_PROFILE_STATS, isValidStats: (value) => isValidHockeyStats(value, isValidBucket), catalog, getProfileStatsView: (bucket: Bucket) => getProfileStatsView(bucket), applyMatchOutcome })
  const store = configureStore({ reducer: { [KEY]: matchStats.reducer } })
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <ReduxProvider store={store}>
        <matchStats.Provider>{children}</matchStats.Provider>
      </ReduxProvider>
    )
  }
  return { matchStats, store, Wrapper }
}

describe('createMatchStats', () => {
  it('records a match into the store under its key, and returns the unlocks device-wide and per seated profile', async () => {
    const { matchStats, store, Wrapper } = setup()
    const { result } = await renderHook(() => matchStats.useGameStats(), { wrapper: Wrapper })
    expect(result.current.stats).toEqual(DEFAULT_STATS)

    let unlocks: ReturnType<typeof result.current.recordMatchOutcome> | undefined
    await act(async () => {
      unlocks = result.current.recordMatchOutcome({ winner: 2, scores: [3, 5] }, { gameMode: 'twoPlayer', aiDifficulty: 'medium', profileIds: { 2: 'bea' } })
    })

    expect(result.current.stats.taps).toBe(1)
    expect(result.current.stats.twoPlayer).toEqual({ played: 1, p1Wins: 0, p2Wins: 1 })
    expect(result.current.stats.profiles.bea).toMatchObject({ taps: 1, twoPlayer: { played: 1, p1Wins: 0, p2Wins: 1 } })
    expect((store.getState()[KEY] as { stats: Stats }).stats).toEqual(result.current.stats)
    expect(unlocks?.device.map((a) => a.id)).toEqual(['first_tap', 'first_win'])
    expect(unlocks?.profiles[2]?.map((a) => a.id)).toEqual(['first_tap', 'first_win'])
    expect(unlocks?.profiles[1]).toBeUndefined()
    expect(Object.keys(result.current.unlockedAchievements).sort()).toEqual(['bea:first_tap', 'bea:first_win', 'first_tap', 'first_win'])
  })

  it("views everyone's stats, a profile's own bucket, or a new profile's empty one", async () => {
    const { matchStats, Wrapper } = setup()
    const { result } = await renderHook(() => ({ game: matchStats.useGameStats(), everyone: matchStats.useStatsView(null), bea: matchStats.useStatsView('bea'), newcomer: matchStats.useStatsView('newcomer') }), { wrapper: Wrapper })
    await act(async () => {
      result.current.game.recordMatchOutcome({ winner: 1, scores: [5, 0] }, { gameMode: 'vsCpu', aiDifficulty: 'easy', profileIds: { 1: 'bea' } })
    })
    await act(async () => {
      result.current.game.recordMatchOutcome({ winner: 1, scores: [5, 1] }, { gameMode: 'vsCpu', aiDifficulty: 'easy' })
    })

    expect(result.current.everyone.profileBucket).toBeNull()
    expect(result.current.everyone.statsView).toBe(result.current.everyone.stats)
    expect(result.current.everyone.statsView.vsCpu.wins).toBe(2)
    expect(result.current.bea.profileBucket?.vsCpu.wins).toBe(1)
    expect(result.current.bea.statsView).toEqual({ ...result.current.bea.profileBucket, profiles: {}, firstGameResult: null })
    expect(result.current.newcomer.profileBucket).toBe(DEFAULT_PROFILE_STATS)
  })

  it('wipes the stats and the unlocks on reset', async () => {
    const { matchStats, Wrapper } = setup()
    const { result } = await renderHook(() => matchStats.useGameStats(), { wrapper: Wrapper })
    await act(async () => {
      result.current.recordMatchOutcome({ winner: 1, scores: [5, 0] }, { gameMode: 'vsCpu', aiDifficulty: 'hard' })
    })
    await act(async () => result.current.resetAll())
    expect(result.current.stats).toEqual(DEFAULT_STATS)
    expect(result.current.unlockedAchievements).toEqual({})
  })

  it('lists the whole catalog for everyone, and for a profile by its own unlocks', async () => {
    const { matchStats, Wrapper } = setup()
    const { result } = await renderHook(() => matchStats.useGameStats(), { wrapper: Wrapper })
    // A guest wins against the CPU, then Bea loses to it: the device has both, Bea only her tap.
    await act(async () => {
      result.current.recordMatchOutcome({ winner: 1, scores: [5, 1] }, { gameMode: 'vsCpu', aiDifficulty: 'medium' })
    })
    await act(async () => {
      result.current.recordMatchOutcome({ winner: 2, scores: [1, 5] }, { gameMode: 'vsCpu', aiDifficulty: 'medium', profileIds: { 1: 'bea' } })
    })

    const everyone = await render(<matchStats.AchievementList profileId={null} />, { wrapper: Wrapper })
    expect(screen.getByText('First Tap')).toBeTruthy()
    expect(screen.getByText('First Win')).toBeTruthy()
    expect(screen.getAllByText('Unlocked today')).toHaveLength(2)
    await everyone.unmount()

    await render(<matchStats.AchievementList profileId='bea' />, { wrapper: Wrapper })
    expect(screen.getByText('First Win')).toBeTruthy()
    expect(screen.getAllByText('Unlocked today')).toHaveLength(1)
  })
})
