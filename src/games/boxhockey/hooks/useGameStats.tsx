import { ACHIEVEMENT_CATALOG } from '@/games/boxhockey/constants/achievements'
import { applyMatchOutcome, getProfileStatsView } from '@/games/boxhockey/utils/statsEngine'
import { DEFAULT_PROFILE_STATS, DEFAULT_STATS, isValidStats } from '@/games/boxhockey/utils/statsValidation'
import { createMatchStats } from '@/shared/matchStats'

// Box Hockey's stats and achievements, under boxhockeyAchievements (BoxHockey 1.0's `achievements`,
// renamed for the pack by importBoxHockey1.ts; see the shared createMatchStats).
const gameStats = createMatchStats({ key: 'boxhockeyAchievements', defaultStats: DEFAULT_STATS, defaultProfileStats: DEFAULT_PROFILE_STATS, isValidStats, catalog: ACHIEVEMENT_CATALOG, getProfileStatsView, applyMatchOutcome })

export const achievementsReducer = gameStats.reducer
export const achievementsActions = gameStats.actions
export const GameStatsProvider = gameStats.Provider
export const useGameStats = gameStats.useGameStats
