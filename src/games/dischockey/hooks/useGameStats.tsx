import { ACHIEVEMENT_CATALOG } from '@/games/dischockey/constants/achievements'
import { applyMatchOutcome, getProfileStatsView } from '@/games/dischockey/utils/statsEngine'
import { DEFAULT_PROFILE_STATS, DEFAULT_STATS, isValidStats } from '@/games/dischockey/utils/statsValidation'
import { createMatchStats } from '@/shared/matchStats'

// Disc Hockey's stats and achievements, under its own store key (see the shared createMatchStats).
const gameStats = createMatchStats({ key: 'dischockeyAchievements', defaultStats: DEFAULT_STATS, defaultProfileStats: DEFAULT_PROFILE_STATS, isValidStats, catalog: ACHIEVEMENT_CATALOG, getProfileStatsView, applyMatchOutcome })

export const achievementsReducer = gameStats.reducer
export const achievementsActions = gameStats.actions
export const GameStatsProvider = gameStats.Provider
export const useGameStats = gameStats.useGameStats
export const useStatsView = gameStats.useStatsView
export const AchievementList = gameStats.AchievementList
