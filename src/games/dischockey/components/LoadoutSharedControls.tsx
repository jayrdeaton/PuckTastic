import { MenuOption, OptionActions, OptionGroup, PopoverHost, SectionedDropdown, usePopoverHost } from '@tastic/hud'
import { StyleSheet, View } from 'react-native'

import { DiscSizeLevel, EagerLevel, FrictionLevel, PuckSizeLevel } from '@/games/dischockey/types'

interface Props {
  // Seat 1's popover host, so only one of these menus or seat 1's is open at a time.
  host?: PopoverHost
  // The form (the shell's LoadoutOptionsProps.compact): dials when people share the screen, a list with
  // titles and captions with one person. Every setting below is written once and drawn either way.
  compact: boolean
  rink: boolean
  rinkOption: MenuOption<'on'>
  onRinkChange: (value: boolean) => void
  friction: FrictionLevel
  frictionOptions: MenuOption<FrictionLevel>[]
  onFrictionChange: (value: FrictionLevel) => void
  puckSize: PuckSizeLevel
  puckSizeOptions: MenuOption<PuckSizeLevel>[]
  onPuckSizeChange: (value: PuckSizeLevel) => void
  discSize: DiscSizeLevel
  discSizeOptions: MenuOption<DiscSizeLevel>[]
  onDiscSizeChange: (value: DiscSizeLevel) => void
  eager: EagerLevel
  eagerOptions: MenuOption<EagerLevel>[]
  onEagerChange: (value: EagerLevel) => void
  scoreToWin: number
  scoreToWinOptions: MenuOption<number>[]
  onScoreToWinChange: (value: number) => void
  shotClock: number
  shotClockOptions: MenuOption<number>[]
  onShotClockChange: (value: number) => void
  onRandomize?: () => void
  onReset?: () => void
  accentColor: string
  mutedColor: string
  onAccentColor?: string
  dark: boolean
}

export const LOADOUT_SHARED_CONTROLS_IDS = ['board', 'friction', 'puckSize', 'discSize', 'eager', 'matchRules']

// Disc Hockey's match options (every open menu titled with its name): the board (Rink), how far things
// glide, the puck's and the discs' size, whether the waiting side may flick before everything stops
// (Box Hockey's Slap shot, its name and icon since 2026-12-05; it was Eager play), and the match rules, the score to win with the shot clock under it (as Box
// Hockey's Match rules holds its tip-off). Six dials, at Box Hockey's 14 apart, fit a 375 pt phone's
// row; a seventh would wrap.
export function LoadoutSharedControls({ host: sharedHost, compact, rink, rinkOption, onRinkChange, friction, frictionOptions, onFrictionChange, puckSize, puckSizeOptions, onPuckSizeChange, discSize, discSizeOptions, onDiscSizeChange, eager, eagerOptions, onEagerChange, scoreToWin, scoreToWinOptions, onScoreToWinChange, shotClock, shotClockOptions, onShotClockChange, onRandomize, onReset, accentColor, mutedColor, onAccentColor, dark }: Props) {
  const ownHost = usePopoverHost()
  const host = sharedHost ?? ownHost
  const ownPopoverOpen = host.openId !== null && LOADOUT_SHARED_CONTROLS_IDS.includes(host.openId)
  const fg = dark ? '#FFFFFF' : '#000000'
  const look = { accentColor, mutedColor, onAccentColor, dark }

  return (
    <View style={[styles.container, ownPopoverOpen && styles.containerOpen]}>
      {onRandomize && onReset && <OptionActions compact={compact} onRandomize={onRandomize} onReset={onReset} color={fg} />}
      <OptionGroup compact={compact} gap={14}>
        <SectionedDropdown id='board' host={host} icon='view-grid-outline' accessibilityLabel='Board' sections={[{ kind: 'multi', id: 'rink', options: [rinkOption], value: rink ? ['on'] : [], onChange: (value) => onRinkChange(value.length > 0) }]} {...look} />
        <SectionedDropdown id='friction' host={host} icon='speedometer-medium' accessibilityLabel='Puck speed' sections={[{ kind: 'single', id: 'friction', options: frictionOptions, value: friction, onChange: onFrictionChange }]} {...look} />
        <SectionedDropdown id='puckSize' host={host} icon='hockey-puck' accessibilityLabel='Puck size' sections={[{ kind: 'single', id: 'puckSize', options: puckSizeOptions, value: puckSize, onChange: onPuckSizeChange }]} {...look} />
        {/* Its own icon on the trigger (a disc from above), since its options share the puck's circles. */}
        <SectionedDropdown id='discSize' host={host} icon='circle-double' staticIcon accessibilityLabel='Disc size' sections={[{ kind: 'single', id: 'discSize', options: discSizeOptions, value: discSize, onChange: onDiscSizeChange }]} {...look} />
        <SectionedDropdown id='eager' host={host} icon='hockey-sticks' accessibilityLabel='Slap shot' sections={[{ kind: 'single', id: 'eager', options: eagerOptions, value: eager, onChange: onEagerChange }]} {...look} />
        {/* autoDismiss off, as Box Hockey's, so picking one doesn't close it before the other's been seen. One row
        in the one-person list, its shot clock named in the caption (hud's rowCaption). */}
        <SectionedDropdown
          id='matchRules'
          host={host}
          icon='flag-checkered'
          accessibilityLabel='Match rules'
          autoDismiss={false}
          sections={[
            { kind: 'single', id: 'scoreToWin', options: scoreToWinOptions, value: scoreToWin, onChange: onScoreToWinChange },
            { kind: 'single', id: 'shotClock', title: 'Shot clock', options: shotClockOptions, value: shotClock, onChange: onShotClockChange }
          ]}
          {...look}
        />
      </OptionGroup>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: 4 },
  containerOpen: { zIndex: 100 }
})
