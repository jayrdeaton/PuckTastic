import { ACHIEVEMENT_CATALOG } from '@/games/airhockey/constants/achievements'
import { applyMatchOutcome, getProfileStatsView } from '@/games/airhockey/utils/statsEngine'
import { DEFAULT_PROFILE_STATS, DEFAULT_STATS, isValidStats } from '@/games/airhockey/utils/statsValidation'
import { createMatchStats } from '@/shared/matchStats'

// Air Hockey's stats and achievements, under its own store key (see the shared createMatchStats).
const gameStats = createMatchStats({ key: 'airhockeyAchievements', defaultStats: DEFAULT_STATS, defaultProfileStats: DEFAULT_PROFILE_STATS, isValidStats, catalog: ACHIEVEMENT_CATALOG, getProfileStatsView, applyMatchOutcome })

export const achievementsReducer = gameStats.reducer
export const achievementsActions = gameStats.actions
export const GameStatsProvider = gameStats.Provider
export const useGameStats = gameStats.useGameStats
export const useStatsView = gameStats.useStatsView
export const AchievementList = gameStats.AchievementList
