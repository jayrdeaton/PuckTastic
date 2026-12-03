import { type MenuOption } from '@tastic/hud'
import type { GameLoadout, LoadoutOptionsProps, RoundMode } from '@tastic/shell'
import { useCallback, useMemo } from 'react'

import { LOADOUT_SHARED_CONTROLS_IDS, LoadoutSharedControls } from '@/games/dischockey/components/LoadoutSharedControls'
import { DEFAULT_SETTINGS, playerSettings } from '@/games/dischockey/redux/settingsSlice'
import { AiDifficulty, DiscSizeLevel, EagerLevel, FrictionLevel, PuckSizeLevel } from '@/games/dischockey/types'

const RINK_OPTION: MenuOption<'on'> = { value: 'on', label: 'Rink', description: 'Rounded corners + net pocket', icon: 'rounded-corner' }

const FRICTION_OPTIONS: MenuOption<FrictionLevel>[] = [
  { value: 'high', label: 'Slow', description: 'Everything stops quickly', icon: 'speedometer-slow' },
  { value: 'medium', label: 'Medium', description: 'Standard glide', icon: 'speedometer-medium' },
  { value: 'low', label: 'Fast', description: 'Everything glides farther', icon: 'speedometer' }
]

const PUCK_SIZE_OPTIONS: MenuOption<PuckSizeLevel>[] = [
  { value: 'small', label: 'Small', description: 'Narrower goals, harder to score', icon: 'circle-small' },
  { value: 'medium', label: 'Medium', description: 'Standard size', icon: 'circle-medium' },
  { value: 'large', label: 'Large', description: 'Wider goals, easier to score', icon: 'circle-outline' }
]

const DISC_SIZE_OPTIONS: MenuOption<DiscSizeLevel>[] = [
  { value: 'small', label: 'Small', description: 'More room around the discs', icon: 'circle-small' },
  { value: 'medium', label: 'Medium', description: 'Standard size', icon: 'circle-medium' },
  { value: 'large', label: 'Large', description: 'Bigger discs, easier to block', icon: 'circle-outline' }
]

// Box Hockey's slap shot (its INTERCEPT_SPEED_OPTIONS), for the waiting side (Jay, 2026-12-03).
const EAGER_OPTIONS: MenuOption<EagerLevel>[] = [
  { value: 'low', label: 'Patient', description: 'Wait until everything stops', icon: 'timer-sand-full' },
  { value: 'medium', label: 'Alert', description: 'Jump in on a slow slide', icon: 'hand-back-right-outline' },
  { value: 'high', label: 'Aggressive', description: 'Flick while it’s still gliding', icon: 'lightning-bolt' }
]

// "First to N" under the Match rules title, as Box Hockey's.
const SCORE_TO_WIN_OPTIONS: MenuOption<number>[] = [3, 5, 7, 10].map((value) => ({ value, label: `First to ${value}` }))

// Seconds a person has to flick on their turn before it passes, 0 for none (the default, Jay 2026-12-03).
const SHOT_CLOCK_OPTIONS: MenuOption<number>[] = [
  { value: 0, label: 'Off', description: 'Take as long as you like', icon: 'timer-off-outline' },
  { value: 20, label: '20 Seconds', description: 'Time to line it up', icon: 'timer-sand' },
  { value: 10, label: '10 Seconds', description: 'Keep it moving', icon: 'timer-outline' },
  { value: 5, label: '5 Seconds', description: 'Flick fast', icon: 'timer-alert-outline' }
]

const AI_DIFFICULTY_OPTIONS: MenuOption<AiDifficulty>[] = [
  { value: 'easy', label: 'Easy', icon: 'emoticon-happy-outline' },
  { value: 'medium', label: 'Medium', icon: 'emoticon-neutral-outline' },
  { value: 'hard', label: 'Hard', icon: 'emoticon-devil-outline' }
]

function pickRandom<T>(options: readonly { value: T }[]): T {
  return options[Math.floor(Math.random() * options.length)].value
}

// Disc Hockey's part of the shared loadout: its match options and the CPU's difficulty. Flick is the
// only control style so far, so there's no per-seat control picker.
export function useLoadout(mode: RoundMode): GameLoadout {
  const { settings, setSettings } = playerSettings.useSettings()

  const randomize = useCallback(() => {
    setSettings({
      rink: Math.random() < 0.5,
      friction: pickRandom(FRICTION_OPTIONS),
      puckSize: pickRandom(PUCK_SIZE_OPTIONS),
      discSize: pickRandom(DISC_SIZE_OPTIONS),
      eager: pickRandom(EAGER_OPTIONS),
      scoreToWin: pickRandom(SCORE_TO_WIN_OPTIONS),
      shotClock: pickRandom(SHOT_CLOCK_OPTIONS),
      ...(mode === 'vsCpu' ? { aiDifficulty: pickRandom(AI_DIFFICULTY_OPTIONS) } : {})
    })
  }, [setSettings, mode])

  const reset = useCallback(() => {
    setSettings({
      rink: DEFAULT_SETTINGS.rink,
      friction: DEFAULT_SETTINGS.friction,
      puckSize: DEFAULT_SETTINGS.puckSize,
      discSize: DEFAULT_SETTINGS.discSize,
      eager: DEFAULT_SETTINGS.eager,
      scoreToWin: DEFAULT_SETTINGS.scoreToWin,
      shotClock: DEFAULT_SETTINGS.shotClock,
      ...(mode === 'vsCpu' ? { aiDifficulty: DEFAULT_SETTINGS.aiDifficulty } : {})
    })
  }, [setSettings, mode])

  const options = useCallback(
    ({ host, accentColor, mutedColor, onAccentColor, dark, onRandomize, onReset }: LoadoutOptionsProps) => (
      <LoadoutSharedControls
        host={host}
        rink={settings.rink}
        rinkOption={RINK_OPTION}
        onRinkChange={(value) => setSettings({ rink: value })}
        friction={settings.friction}
        frictionOptions={FRICTION_OPTIONS}
        onFrictionChange={(value) => setSettings({ friction: value })}
        puckSize={settings.puckSize}
        puckSizeOptions={PUCK_SIZE_OPTIONS}
        onPuckSizeChange={(value) => setSettings({ puckSize: value })}
        discSize={settings.discSize}
        discSizeOptions={DISC_SIZE_OPTIONS}
        onDiscSizeChange={(value) => setSettings({ discSize: value })}
        eager={settings.eager}
        eagerOptions={EAGER_OPTIONS}
        onEagerChange={(value) => setSettings({ eager: value })}
        scoreToWin={settings.scoreToWin}
        scoreToWinOptions={SCORE_TO_WIN_OPTIONS}
        onScoreToWinChange={(value) => setSettings({ scoreToWin: value })}
        shotClock={settings.shotClock}
        shotClockOptions={SHOT_CLOCK_OPTIONS}
        onShotClockChange={(value) => setSettings({ shotClock: value })}
        onRandomize={onRandomize}
        onReset={onReset}
        accentColor={accentColor}
        mutedColor={mutedColor}
        onAccentColor={onAccentColor}
        dark={dark}
      />
    ),
    [settings, setSettings]
  )

  const seatControl = useCallback(() => undefined, [])
  const cpuDifficulty = useMemo(() => ({ value: settings.aiDifficulty, options: AI_DIFFICULTY_OPTIONS, onChange: (value: string) => setSettings({ aiDifficulty: value as AiDifficulty }) }), [settings.aiDifficulty, setSettings])

  return { roundSettings: settings, options, optionIds: LOADOUT_SHARED_CONTROLS_IDS, randomize, reset, seatControl, cpuDifficulty }
}
