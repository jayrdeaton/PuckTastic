import type { GameDefinition } from '@tastic/shell'

import { ControlScheme } from '@/games/airhockey/types'

import { GameIcon } from './components/GameIcon'
import { getGuideSteps } from './constants/guideSteps'
import { achievementsActions, achievementsReducer, GameStatsProvider } from './hooks/useGameStats'
import PlayScreen from './PlayScreen'
import guide, { GUIDE_VERSION, guideActions, selectGuideVersionSeen } from './redux/guideSlice'
import { playerSettings } from './redux/settingsSlice'
import { AchievementList, StatsSections } from './StatsSections'
import { useLoadout } from './useLoadout'

// What Air Hockey's How to Play cards are built from (see getGuideSteps), flat so the guide's
// shallow compare sees no change while none of them change.
interface GuideInput {
  control1: ControlScheme
  control2: ControlScheme
  scoreToWin: number
}

// Air Hockey, from the AirHockey repo (never released on its own). Its store keys are its own
// (airhockeySettings, airhockeyControls, airhockeyAchievements, airhockeyGuide).
export const airHockey: GameDefinition = {
  id: 'airhockey',
  title: 'Air Hockey',
  blurb: 'The arcade table classic. Guard your goal and fire back.',
  icon: GameIcon,
  seatTwo: ['cpu', 'person'],
  // 2 Player seats by the window's shape, as the rink does (see the play screen's goalAxis): face to
  // face in a tall window (a phone, always portrait), side by side in a wide one (a landscape iPad, a
  // browser window), player 1 on the left. At a computer side by side whatever the window's shape
  // (the shell's useAtComputer), as its Game Over cards are.
  sideBySideAtComputer: true,
  sideBySideWhenWide: true,
  reducers: { ...playerSettings.reducers, airhockeyAchievements: achievementsReducer, airhockeyGuide: guide },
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
      return { control1: s.controlScheme[1], control2: s.controlScheme[2], scoreToWin: s.scoreToWin }
    },
    getSteps: (input, { touch }) => {
      const { control1, control2, scoreToWin } = input as GuideInput
      return getGuideSteps({ touch, controlScheme: { 1: control1, 2: control2 }, scoreToWin })
    },
    // Over the board, the first time a match starts (the play screen holds it, useGuideCovering)
    atStart: true
  }
}
