import { createGameGuideSlice, type GameDefinition, type GameIconProps, type RoundMode } from '@tastic/shell'
import type { ComponentType } from 'react'

import { PaddlesIcon } from '@/shared/paddleGame/components/PaddlesIcon'
import { getGuideSteps } from '@/shared/paddleGame/constants/guideSteps'
import { PaddlePlayScreen } from '@/shared/paddleGame/PlayScreen'
import { createPaddleSettings, DEFAULT_SETTINGS } from '@/shared/paddleGame/settings'
import { createPaddleGameStats } from '@/shared/paddleGame/stats'
import type { ControlScheme } from '@/shared/paddleGame/types'
import { usePaddleLoadout } from '@/shared/paddleGame/usePaddleLoadout'

interface PaddleGameOptions {
  id: string
  title: string
  blurb: string
  // The game's icon on Home; Paddles' (Pong's art) when the game has none of its own.
  icon?: ComponentType<GameIconProps>
  // A brick field every round, and a solo round with seat 2 set to Nobody (Breaker), or neither
  // (Paddles).
  hasBricks: boolean
  // The version of the game's How to Play cards. Bump it ONLY when a controls or rules change would
  // leave the cards teaching something wrong: every player sees them once more after a bump.
  guideVersion: number
}

// What a paddle game's How to Play cards are built from (see getGuideSteps), flat so the guide's
// shallow compare sees no change while none of them change.
interface GuideInput {
  control1: ControlScheme
  control2: ControlScheme
  scoreToWin: number
}

// One of the pack's paddle games (Paddles and Breaker, both from Pong): one engine, one play screen,
// one stats shape, with the game's own store keys (`<id>Settings`, `<id>Controls`,
// `<id>Achievements`, `<id>Guide`) so each keeps its own settings, stats, achievements and How to
// Play.
export function createPaddleGame({ id, title, blurb, icon = PaddlesIcon, hasBricks, guideVersion }: PaddleGameOptions): GameDefinition {
  const settings = createPaddleSettings(id)
  const stats = createPaddleGameStats({ key: `${id}Achievements`, hasBricks })
  const guide = createGameGuideSlice(`${id}Guide`)

  function useLoadout(mode: RoundMode) {
    const { settings: current, setSettings } = settings.useSettings()
    return usePaddleLoadout(mode, current, setSettings)
  }

  function PlayScreen() {
    const { recordMatchOutcome, recordSoloOutcome } = stats.useGameStats()
    return <PaddlePlayScreen game={id} defaults={DEFAULT_SETTINGS} hasBricks={hasBricks} recordMatchOutcome={recordMatchOutcome} recordSoloOutcome={recordSoloOutcome} />
  }

  return {
    id,
    title,
    blurb,
    icon,
    seatTwo: hasBricks ? ['cpu', 'person', 'nobody'] : ['cpu', 'person'],
    // 2 Player seats by the window's shape, as the court does (see the play screen's rotation): face
    // to face in a tall window, P1 at the bottom (a phone, always portrait), side by side in a wide
    // one, P1 on the left (a landscape iPad, a browser window). At a computer side by side whatever
    // the window's shape (the shell's useAtComputer), as its Game Over cards are.
    sideBySideAtComputer: true,
    sideBySideWhenWide: true,
    reducers: { ...settings.reducers, [`${id}Achievements`]: stats.reducer, [`${id}Guide`]: guide.reducer },
    Provider: stats.Provider,
    useLoadout,
    PlayScreen,
    StatsSections: stats.StatsSections,
    AchievementList: stats.AchievementList,
    resetStats: stats.actions.reset,
    guide: {
      version: guideVersion,
      selectVersionSeen: (state) => guide.selectVersionSeen(state),
      markSeen: guide.actions.markSeen,
      selectInput: (state): GuideInput => {
        const s = settings.select(state)
        return { control1: s.controlScheme[1], control2: s.controlScheme[2], scoreToWin: s.scoreToWin }
      },
      getSteps: (input, { touch }) => {
        const { control1, control2, scoreToWin } = input as GuideInput
        return getGuideSteps({ touch, hasBricks, controls: { 1: control1, 2: control2 }, scoreToWin })
      },
      // Over the board, the first time a match starts (the play screen holds it, useGuideCovering)
      atStart: true
    }
  }
}
