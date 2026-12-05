import type { MenuOption } from '@tastic/hud'

import type { FrictionLevel, MidSlideLevel } from '@/shared/ice'

// The loadout choices Box Hockey, Air Hockey and Disc Hockey offer alike, one list each since
// 2026-12-05 (Jay: the hockeys' repeated code shared, matching Box Hockey's look and feel). Each game
// still lays out its own dials (LoadoutSharedControls) and keeps the lists that are its own (Box
// Hockey's boards, tip-offs and puck sizes, which talk about its gaps; the mallet and disc sizes).

// The rink toggle's single option: presence in a one-item multi-select's value array means "on", so
// an "off" row would add nothing tapping the "on" row again doesn't.
export const RINK_OPTION: MenuOption<'on'> = { value: 'on', label: 'Rink', description: 'Rounded corners + net pocket', icon: 'rounded-corner' }

// The Puck speed dial (src/shared/ice.ts' PUCK_FRICTION_LEVELS).
export const FRICTION_OPTIONS: MenuOption<FrictionLevel>[] = [
  { value: 'high', label: 'Slow', description: 'Puck stops quickly', icon: 'speedometer-slow' },
  { value: 'medium', label: 'Medium', description: 'Standard glide', icon: 'speedometer-medium' },
  { value: 'low', label: 'Fast', description: 'Puck glides farther', icon: 'speedometer' }
]

// The Slap shot dial: when the side waiting for its turn may play into a slide that's still going
// (Box Hockey takes the moving puck, Disc Hockey flicks a disc). src/shared/ice.ts'
// MID_SLIDE_SPEED_THRESHOLDS.
export const MID_SLIDE_OPTIONS: MenuOption<MidSlideLevel>[] = [
  { value: 'low', label: 'Patient', description: 'Wait until it all stops', icon: 'timer-sand-full' },
  { value: 'medium', label: 'Alert', description: 'Jump in once it slows', icon: 'hand-back-right-outline' },
  { value: 'high', label: 'Aggressive', description: 'Jump in right away', icon: 'lightning-bolt' }
]

// The puck sizes on the shared rink (Air Hockey and Disc Hockey), where a bigger puck means a wider
// goal mouth (the shared computeRinkLayout).
export const RINK_PUCK_SIZE_OPTIONS: MenuOption<'small' | 'medium' | 'large'>[] = [
  { value: 'small', label: 'Small', description: 'Narrower goals, harder to score', icon: 'circle-small' },
  { value: 'medium', label: 'Medium', description: 'Standard size', icon: 'circle-medium' },
  { value: 'large', label: 'Large', description: 'Wider goals, easier to score', icon: 'circle-outline' }
]

// "First to 5", not a bare 5, in every hockey: How to Play's card says the same (First to N Goals
// Wins), and a menu that holds other rules beside it doesn't say what bare numbers are.
export const SCORE_TO_WIN_OPTIONS: MenuOption<number>[] = [3, 5, 7, 10].map((value) => ({ value, label: `First to ${value}` }))

export type CpuDifficulty = 'easy' | 'medium' | 'hard'

export const AI_DIFFICULTY_OPTIONS: MenuOption<CpuDifficulty>[] = [
  { value: 'easy', label: 'Easy', icon: 'emoticon-happy-outline' },
  { value: 'medium', label: 'Medium', icon: 'emoticon-neutral-outline' },
  { value: 'hard', label: 'Hard', icon: 'emoticon-devil-outline' }
]

// One of the options' values at random, for a loadout's Randomize.
export function pickRandom<T>(options: readonly { value: T }[]): T {
  return options[Math.floor(Math.random() * options.length)].value
}
