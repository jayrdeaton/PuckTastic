import type { ProfileStats, StatsState } from '@/games/dischockey/types'
import { DEFAULT_PROFILE_STATS } from '@/games/dischockey/utils/statsValidation'
import { applyHockeyMatch, getProfileStatsView as hockeyProfileView, type HockeyMatchContext, type HockeyMatchOutcome } from '@/shared/hockeyStats'

// The hockeys' totals and rankings read Disc Hockey's record as is (src/shared/hockeyStats.ts).
export { getOverallTotals, getProfileRankings } from '@/shared/hockeyStats'

// One finished match, as the stats layer sees it, with Disc Hockey's own counts.
export interface MatchOutcome extends HockeyMatchOutcome {
  // Flicks each seat took, and own goals each seat put in (GameState's shots and ownGoals).
  shots: [number, number]
  ownGoals: [number, number]
}

export type MatchContext = HockeyMatchContext

// The hockeys' update (src/shared/hockeyStats.ts, since 2026-12-05) plus each seat's own flicks and
// own goals, and its fewest flicks to win when it won. `now` defaults to the real clock, overridable
// so tests can drive day boundaries directly.
export function applyMatchOutcome(prev: StatsState, outcome: MatchOutcome, context: MatchContext, now: Date = new Date()): StatsState {
  return applyHockeyMatch<ProfileStats>(prev, outcome, context, now, DEFAULT_PROFILE_STATS, (bucket, seat, won) => {
    const shots = outcome.shots[seat - 1]
    return {
      shots: bucket.shots + shots,
      ownGoals: bucket.ownGoals + outcome.ownGoals[seat - 1],
      fewestShotsWin: won ? (bucket.fewestShotsWin === 0 ? shots : Math.min(bucket.fewestShotsWin, shots)) : bucket.fewestShotsWin
    }
  })
}

export const getProfileStatsView: (profileStats: ProfileStats) => StatsState = hockeyProfileView
