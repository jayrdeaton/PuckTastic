import type { GameDefinition } from '@tastic/shell'

import type { EagerLevel } from '@/games/dischockey/types'

import { GameIcon } from './components/GameIcon'
import { getGuideSteps } from './constants/guideSteps'
import { achievementsActions, achievementsReducer, GameStatsProvider } from './hooks/useGameStats'
import PlayScreen from './PlayScreen'
import guide, { GUIDE_VERSION, guideActions, selectGuideVersionSeen } from './redux/guideSlice'
import { playerSettings } from './redux/settingsSlice'
import { AchievementList, StatsSections } from './StatsSections'
import { useLoadout } from './useLoadout'

// What Disc Hockey's How to Play cards are built from, flat for the guide's shallow compare.
interface GuideInput {
  scoreToWin: number
  eager: EagerLevel
  shotClock: number
}

// Disc Hockey (2026-12-03, docs/three-on-three.md): turn-based hockey, three discs a side, flicked one
// per turn, from a disc-flicking soccer game Jay used to play. Its store keys are its own
// (dischockeySettings, dischockeyControls, dischockeyAchievements, dischockeyGuide).
export const discHockey: GameDefinition = {
  id: 'dischockey',
  title: 'Disc Hockey',
  blurb: 'The disc-flicking table game, made hockey. One flick a turn.',
  icon: GameIcon,
  seatTwo: ['cpu', 'person'],
  // Face to face on a phone or tablet in any window (as Box Hockey: the rink never turns), side by
  // side at a computer.
  sideBySideAtComputer: true,
  reducers: { ...playerSettings.reducers, dischockeyAchievements: achievementsReducer, dischockeyGuide: guide },
  Provider: GameStatsProvider,
  useLoadout,
  PlayScreen,
  StatsSections,
  AchievementList,
  resetStats: achievementsActions.reset,
  guide: {
    version: GUIDE_VERSION,
    selectVersionSeen: (state) => selectGuideVersionSeen(state),
    markSeen: guideActions.markSeen,
    selectInput: (state): GuideInput => {
      const s = playerSettings.select(state)
      return { scoreToWin: s.scoreToWin, eager: s.eager, shotClock: s.shotClock }
    },
    getSteps: (input, { touch }) => {
      const { scoreToWin, eager, shotClock } = input as GuideInput
      return getGuideSteps({ touch, scoreToWin, eager, shotClock })
    },
    // Over the board, the first time a match starts (the play screen holds it, useGuideCovering).
    atStart: true
  }
}
