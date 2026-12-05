import type { ProfileStats, StatsState } from '@/games/airhockey/types'
import { createHockeyBucket, createHockeyStats, isValidHockeyBucket, isValidHockeyStats } from '@/shared/hockeyStats'

// Kept out of hooks/useGameStats.tsx so it's testable without dragging in
// @react-native-async-storage/async-storage, which throws at import time under Jest's plain Node
// environment.

// The hockeys' record (src/shared/hockeyStats.ts, since 2026-12-05) plus Air Hockey's own counter,
// the goal door's hits. Each call makes its own nested objects, so the two defaults never share one.
export const DEFAULT_PROFILE_STATS: ProfileStats = createHockeyBucket({ goalDoorHits: 0 })
export const DEFAULT_STATS: StatsState = createHockeyStats({ goalDoorHits: 0 })

function isValidProfileStats(value: unknown): value is ProfileStats {
  return isValidHockeyBucket(value, ['goalDoorHits'])
}

export function isValidStats(value: unknown): value is StatsState {
  return isValidHockeyStats(value, isValidProfileStats)
}
