import { defaultThemeSettings, getContrastRatio, Provider, type ThemeSettings, useAutoPaperTheme } from '@rific/auto-paper'
import { type DialogAccent, useDialogAccent } from '@rific/dialogs'
import { render, screen } from '@testing-library/react-native'
import { type ReactNode, useEffect } from 'react'
import { StyleSheet } from 'react-native'

import { pack } from '@/pack'
import { PackProviders } from '@/providers'
import { VsCpuResultCard } from '@/shared/MatchOverlays'
import { type PlayerColors, usePlayerColors } from '@/shared/playerColors'

const YELLOW = '#fdd835'
const INDIGO = '#3f51b5'

let seen: { players: PlayerColors; surface: string; accent: DialogAccent }
function Probe() {
  const { colors } = useAutoPaperTheme()
  const now = { players: usePlayerColors(), surface: colors.surface, accent: useDialogAccent() }
  useEffect(() => {
    seen = now
  })
  return null
}

const drawn = async (appearance: ThemeSettings['appearance'], children: ReactNode = <Probe />) => {
  await render(
    <Provider initialValue={{ ...defaultThemeSettings, ...pack.seatTheme!({ 1: YELLOW, 2: INDIGO }, appearance === 'dark'), appearance }} paletteTone={pack.paletteTone}>
      <PackProviders>{children}</PackProviders>
    </Provider>
  )
  return seen
}

const colorOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style).color as string

describe("the players' colors", () => {
  it.each(['light', 'dark'] as const)('in %s mode read as text, and fill what is theirs exactly as picked', async (appearance) => {
    const { players, surface, accent } = await drawn(appearance)
    expect(players.fill).toEqual({ 1: YELLOW, 2: INDIGO })
    expect(accent.fill).toBe(YELLOW)
    for (const seat of [1, 2] as const) {
      expect(getContrastRatio(players.text[seat], surface)).toBeGreaterThanOrEqual(4.5)
      expect(getContrastRatio(players.onFill[seat], players.fill[seat])).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('leave a color that reads already as it is', async () => {
    expect((await drawn('dark')).players.text[1]).toBe(YELLOW)
    expect((await drawn('light')).players.text[2]).toBe(INDIGO)
  })

  it("give a yellow winner's card a title that reads", async () => {
    await drawn('light', <VsCpuResultCard winner={1} scoreLine={null} onPlayAgain={jest.fn()} onQuit={jest.fn()} />)
    expect(getContrastRatio(colorOf('Wins!'), '#ffffff')).toBeGreaterThanOrEqual(4.5)
  })
})

// Without a seatTheme the shell reads the seats' colors back from the theme, and would save the darker shade as the player's pick.
it("keeps the seats' colors apart from the theme's shades of them", () => {
  expect(pack.paletteTone).toBeDefined()
  expect(pack.seatTheme!({ 1: YELLOW, 2: INDIGO }, false).color).toMatchObject({ primary: YELLOW, secondary: INDIGO })
})
