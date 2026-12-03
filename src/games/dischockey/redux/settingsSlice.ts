import { createPlayerSettings } from '@tastic/shell'

import { SCORE_TO_WIN } from '@/games/dischockey/constants/game'
import type { Settings, ShotStyle } from '@/games/dischockey/types'

// What a player who hasn't changed a thing plays with. Each player's own changes are saved over it,
// so a field added later starts at its default for everyone.
export const DEFAULT_SETTINGS: Settings = {
  scoreToWin: SCORE_TO_WIN,
  aiDifficulty: 'medium',
  rink: true,
  friction: 'medium',
  puckSize: 'medium',
  discSize: 'medium',
  // A full stop before the next flick, as Box Hockey's default.
  eager: 'low',
  // No shot clock: a turn waits as long as it takes (Jay, 2026-12-03).
  shotClock: 0,
  controlScheme: { 1: 'flick', 2: 'flick' }
}

// Disc Hockey's loadout, per player (@tastic/shell's createPlayerSettings): the match settings seat 1's
// player last set up, under dischockeySettings, and each player's control style, under
// dischockeyControls.
export const playerSettings = createPlayerSettings<Settings, ShotStyle>({ id: 'dischockey', defaults: DEFAULT_SETTINGS })
