import { getColorRoles, getTriadicPalette, type TriadicPalette, useAutoPaperTheme, useThemeSettings } from '@rific/auto-paper'
import type { Seat } from '@tastic/shell'
import { useMemo } from 'react'

// The players' colors as they picked them: seat 1's, seat 2's and the third the theme makes from both. The theme's own
// `primary` and `secondary` are for text: src/pack.ts's `paletteTone` darkens a pale one in light mode so it reads, which turns
// yellow brown.
export function usePickedColors(): TriadicPalette {
  const { color } = useThemeSettings().settings
  return useMemo(() => (typeof color === 'string' ? getTriadicPalette(color) : color), [color])
}

export interface PlayerColors {
  // What's filled with it or drawn on the board (a puck's ring, a paddle, a crease, a button): as picked.
  fill: Record<Seat, string>
  // What's written on that fill.
  onFill: Record<Seat, string>
  // Words, scores and line icons on a card or the page: the theme's shade of it, which reads there.
  text: Record<Seat, string>
}

// Each player's color for everything a match draws (2026-12-31: a yellow player's "Quit Match?" and score were 1.4:1 on white).
export function usePlayerColors(): PlayerColors {
  const { primary, secondary } = usePickedColors()
  const { colors } = useAutoPaperTheme()
  return useMemo(
    () => ({
      fill: { 1: primary, 2: secondary },
      onFill: { 1: getColorRoles(primary, colors.surface).onColor, 2: getColorRoles(secondary, colors.surface).onColor },
      text: { 1: colors.primary, 2: colors.secondary }
    }),
    [primary, secondary, colors.surface, colors.primary, colors.secondary]
  )
}

// A result card's header (@rific/dialogs' DialogHeader) in one player's color, as the dialogs draw theirs: the title in the
// shade that reads, the icon as picked with a thin line of that shade round it where the two differ.
export function playerHeaderProps({ fill, text }: PlayerColors, seat: Seat): { color: string; iconColor?: string; iconLine?: string } {
  return fill[seat].toLowerCase() === text[seat].toLowerCase() ? { color: text[seat] } : { color: text[seat], iconColor: fill[seat], iconLine: text[seat] }
}
