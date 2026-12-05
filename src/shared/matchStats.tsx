import { type AchievementDefinition, getAchievementCatalogRows } from '@tastic/achievements'
import { AchievementCatalogSection } from '@tastic/hud'
import { createGameStats, type PartySeat, type RecordResult } from '@tastic/shell'
import { useCallback } from 'react'

interface MatchStatsOptions<TStats, TBucket, TOutcome, TContext> {
  // The store key, which is also where the stats are saved (`<id>Achievements`): never change one.
  key: string
  defaultStats: TStats
  // A profile's bucket before its first match.
  defaultProfileStats: TBucket
  isValidStats: (value: unknown) => boolean
  catalog: AchievementDefinition<TStats>[]
  // A profile's own bucket seen through the same shape as the device-wide stats, so every
  // achievement predicate reads either.
  getProfileStatsView: (bucket: TBucket) => TStats
  // One finished match onto the stats.
  applyMatchOutcome: (prev: TStats, outcome: TOutcome, context: TContext) => TStats
}

// One game's stats and achievements, built the same way in every game's hooks/useGameStats.tsx and
// the paddle games' stats.tsx until 2026-12-05: the shell's createGameStats (the store slice under
// `key` and the Provider), the hook a play screen records a finished match through, the stats one
// profile (or everyone) sees, and the game's achievements on the shared stats screen.
export function createMatchStats<TStats extends { profiles: Record<string, TBucket> }, TBucket, TOutcome, TContext extends { profileIds?: Partial<Record<PartySeat, string>> }>({ key, defaultStats, defaultProfileStats, isValidStats, catalog, getProfileStatsView, applyMatchOutcome }: MatchStatsOptions<TStats, TBucket, TOutcome, TContext>) {
  const gameStats = createGameStats<TStats, TBucket>({ key, defaultStats, isValidStats, catalog, getProfileStatsView })

  function useGameStats() {
    const { stats, unlockedAchievements, record, resetAll } = gameStats.useStats()
    // Records one finished match: who sat where (context.profileIds) gives the per-seat unlocks.
    const recordMatchOutcome = useCallback((outcome: TOutcome, context: TContext): RecordResult<TStats> => record((prev) => applyMatchOutcome(prev, outcome, context), context.profileIds), [record])
    return { stats, unlockedAchievements, recordMatchOutcome, resetAll }
  }

  // The stats for one profile (a profile id) or every player (null): its own bucket viewed through
  // the same shape every predicate already reads, or the device-wide stats themselves.
  function useStatsView(profileId: string | null) {
    const { stats } = gameStats.useStats()
    const profileBucket = profileId ? (stats.profiles[profileId] ?? defaultProfileStats) : null
    return { stats, profileBucket, statsView: profileBucket ? getProfileStatsView(profileBucket) : stats }
  }

  // The game's achievements on the shared stats screen.
  function AchievementList({ profileId }: { profileId: string | null }) {
    const { unlockedAchievements } = gameStats.useStats()
    const { stats, statsView } = useStatsView(profileId)
    return <AchievementCatalogSection rows={getAchievementCatalogRows(catalog, stats, statsView, unlockedAchievements, profileId)} />
  }

  return { reducer: gameStats.reducer, actions: gameStats.actions, Provider: gameStats.Provider, useStats: gameStats.useStats, useGameStats, useStatsView, AchievementList }
}
