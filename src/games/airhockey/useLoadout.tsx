import { ControlSchemePicker, type MenuOption, type PopoverHost } from '@tastic/hud'
import { assignSeatScheme } from '@tastic/input'
import type { GameLoadout, LoadoutOptionsProps, RoundMode, Seat, SeatControlLook } from '@tastic/shell'
import { useCallback, useMemo } from 'react'

import { LOADOUT_SHARED_CONTROLS_IDS, LoadoutSharedControls } from '@/games/airhockey/components/LoadoutSharedControls'
import { DEFAULT_SETTINGS, playerSettings } from '@/games/airhockey/redux/settingsSlice'
import { ControlScheme, PaddleSizeLevel } from '@/games/airhockey/types'
import { AIDifficulty } from '@/games/airhockey/utils/aiOpponent'
import { AI_DIFFICULTY_OPTIONS, FRICTION_OPTIONS, pickRandom, RINK_OPTION, RINK_PUCK_SIZE_OPTIONS, SCORE_TO_WIN_OPTIONS } from '@/shared/hockeyOptions'

// New relative to BoxHockey - the paddle now physically collides with the puck (see
// applyPaddleCollision in utils/physics.ts), so its size is a real defense/precision knob, not just
// cosmetic. Same size-tier option shape as RINK_PUCK_SIZE_OPTIONS above.
const PADDLE_SIZE_OPTIONS: MenuOption<PaddleSizeLevel>[] = [
  { value: 'small', label: 'Small', description: 'Smaller mallet, more precision', icon: 'circle-small' },
  { value: 'medium', label: 'Medium', description: 'Standard size', icon: 'circle-medium' },
  { value: 'large', label: 'Large', description: 'Bigger mallet, easier defense', icon: 'circle-outline' }
]

// Left icon-less, mirroring Snake's/Pong's own CONTROL_SCHEME_OPTIONS exactly - there's no
// MaterialCommunityIcons glyph that reads as "WASD" or "IJKL" at a glance the other option lists
// above get from their icons, so mixing one iconned option (Mouse) in with four icon-less ones
// would look like an inconsistency rather than a real distinction.
const CONTROL_SCHEME_OPTIONS: MenuOption<ControlScheme>[] = [
  { value: 'mouse', label: 'Mouse' },
  { value: 'wasd', label: 'WASD' },
  { value: 'arrows', label: 'Arrows' },
  { value: 'ijkl', label: 'IJKL' },
  { value: 'numpad', label: 'Numpad' }
]

// Air Hockey's part of the shared loadout (@tastic/shell's LoadoutScreen): its match options
// (rink, puck speed and size, paddle size, score to win), each seat's controls on desktop web, and
// the CPU's difficulty.
export function useLoadout(mode: RoundMode): GameLoadout {
  // Seat 1's player's own setup, and each seat's player's controls (redux/settingsSlice.ts).
  const { settings, setSettings } = playerSettings.useSettings()
  const p2IsHuman = mode === 'twoPlayer'

  // Covers exactly the fields the match options row exposes, plus the CPU's difficulty against the
  // CPU. Per-seat things (colors, controls) and pack-wide settings aren't "match settings" in the
  // sense a player means when they shuffle or reset the next match.
  const randomize = useCallback(() => {
    setSettings({
      rink: Math.random() < 0.5,
      friction: pickRandom(FRICTION_OPTIONS),
      puckSize: pickRandom(RINK_PUCK_SIZE_OPTIONS),
      paddleSize: pickRandom(PADDLE_SIZE_OPTIONS),
      scoreToWin: pickRandom(SCORE_TO_WIN_OPTIONS),
      ...(mode === 'vsCpu' ? { aiDifficulty: pickRandom(AI_DIFFICULTY_OPTIONS) } : {})
    })
  }, [setSettings, mode])

  const reset = useCallback(() => {
    setSettings({
      rink: DEFAULT_SETTINGS.rink,
      friction: DEFAULT_SETTINGS.friction,
      puckSize: DEFAULT_SETTINGS.puckSize,
      paddleSize: DEFAULT_SETTINGS.paddleSize,
      scoreToWin: DEFAULT_SETTINGS.scoreToWin,
      ...(mode === 'vsCpu' ? { aiDifficulty: DEFAULT_SETTINGS.aiDifficulty } : {})
    })
  }, [setSettings, mode])

  const options = useCallback(
    ({ host, compact, accentColor, mutedColor, onAccentColor, dark, onRandomize, onReset }: LoadoutOptionsProps) => <LoadoutSharedControls host={host} compact={compact} rink={settings.rink} rinkOption={RINK_OPTION} onRinkChange={(value) => setSettings({ rink: value })} friction={settings.friction} frictionOptions={FRICTION_OPTIONS} onFrictionChange={(value) => setSettings({ friction: value })} puckSize={settings.puckSize} puckSizeOptions={RINK_PUCK_SIZE_OPTIONS} onPuckSizeChange={(value) => setSettings({ puckSize: value })} paddleSize={settings.paddleSize} paddleSizeOptions={PADDLE_SIZE_OPTIONS} onPaddleSizeChange={(value) => setSettings({ paddleSize: value })} scoreToWin={settings.scoreToWin} scoreToWinOptions={SCORE_TO_WIN_OPTIONS} onScoreToWinChange={(value) => setSettings({ scoreToWin: value })} onRandomize={onRandomize} onReset={onReset} accentColor={accentColor} mutedColor={mutedColor} onAccentColor={onAccentColor} dark={dark} />,
    [settings, setSettings]
  )

  // A person's controls on desktop web: the mouse or a key cluster (ControlSchemePicker is null on
  // touch-first devices). Picking the other seat's scheme hands it this seat's old one
  // (@tastic/input's assignSeatScheme), so the two seats never share one; against the CPU, seat 1
  // can take any scheme.
  const seatControl = useCallback(
    (seat: Seat, host: PopoverHost, { seatColor, mutedColor, dark }: SeatControlLook) => {
      const other: Seat = seat === 1 ? 2 : 1
      return <ControlSchemePicker id={`p${seat}-control`} host={host} value={settings.controlScheme[seat]} onChange={(scheme: ControlScheme) => setSettings({ controlScheme: assignSeatScheme(settings.controlScheme, seat, scheme) })} options={CONTROL_SCHEME_OPTIONS} takenValue={p2IsHuman ? settings.controlScheme[other] : undefined} accentColor={seatColor} mutedColor={mutedColor} dark={dark} />
    },
    [settings.controlScheme, setSettings, p2IsHuman]
  )

  const cpuDifficulty = useMemo(() => ({ value: settings.aiDifficulty, options: AI_DIFFICULTY_OPTIONS, onChange: (value: string) => setSettings({ aiDifficulty: value as AIDifficulty }) }), [settings.aiDifficulty, setSettings])

  return { roundSettings: settings, options, optionIds: LOADOUT_SHARED_CONTROLS_IDS, randomize, reset, seatControl, cpuDifficulty }
}
