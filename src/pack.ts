import AsyncStorage from '@react-native-async-storage/async-storage'
import { getThirdColor, readableTone } from '@rific/auto-paper'
import { createPackStore, type GameDefinition, type PackDefinition } from '@tastic/shell'

import { release } from '@/constants/release'
import { airHockey } from '@/games/airhockey'
import { boxHockey } from '@/games/boxhockey'
import { breaker } from '@/games/breaker'
import { discHockey } from '@/games/dischockey'
import { paddles } from '@/games/paddles'
import { titleType } from '@/hero/fonts'
import { HeroTitle } from '@/hero/HeroTitle'
import { createBoxHockey1Import } from '@/importBoxHockey1'
import { PackProviders } from '@/providers'

// PuckTastic: the pack's identity and its games, in Home's order. Box Hockey first: it's the star,
// and the game BoxHockey 1.0 shipped as. The App Store record, bundle id, EAS project and URL scheme
// all stay BoxHockey's (see app.json). Disc Hockey (2026-12-03) sits with the other two hockeys, above
// Paddles (Jay, 2026-12-04).
export const games: readonly GameDefinition[] = [boxHockey, airHockey, discHockey, paddles, breaker]

export const pack: PackDefinition = {
  name: 'PuckTastic',
  wordmark: ['PUCK', 'TASTIC'],
  colorCaption: 'PuckTastic only',
  games,
  // Every game opens a setup screen with the player picker first (Jay, 2026-11-25, as CardTastic and
  // AlphaTastic), so Home doesn't carry one too.
  homePlayerPicker: false,
  // BoxHockey's red (player 1) and blue (player 2), the sticks in Jay's icon art.
  seatColors: { 1: '#f44336', 2: '#2196f3' },
  // The theme's colors are its text and icons too, so a pale one (a yellow player) comes darker in light mode, and a deep one
  // lighter in dark mode. What's filled with a player's color is drawn as they picked it: src/shared/playerColors.ts, and
  // PackProviders for the dialogs' buttons.
  paletteTone: readableTone,
  // The shell's usual theme from the seats' colors, said here so it reads the seats' colors from where they're saved. Without
  // it they'd come back from the theme, and a player's yellow would be saved as the theme's brown.
  seatTheme: ({ 1: primary, 2: secondary }) => ({ color: { primary, secondary, tertiary: getThirdColor(primary, secondary) }, harmony: 'split-complementary' }),
  Provider: PackProviders,
  // No appearance or fontFamily: the theme follows the system's appearance, and Paper keeps its own font.
  // The wordmark stacked over a goal line in the players' colors, with a puck bouncing on it.
  HeroTitle,
  // Every title in the wordmark's monospace (hero/fonts.ts' titleType); small labels stay in Paper's font.
  titleStyle: titleType,
  // Edge Guard on in a fresh install (Jay, 2026-12-03): every game is played right at the screen's
  // edges, and with Rink the pocket behind player 1's goal sits in Android's gesture strip, where one
  // sideways drag switched apps mid-match. A saved setting stays as it was.
  edgeGuardDefault: true,
  // Its web pages in search results and link previews.
  seo: {
    description: 'Five tabletop puck games in one: Box Hockey, Air Hockey, Disc Hockey, Paddles and Breaker. Play the CPU or a friend across the table, free in your browser with no ads.',
    gameDescription: 'One of five tabletop puck games in PuckTastic, free in your browser with no ads.',
    appStoreId: '6824717751'
  },
  otaVersion: release.otaVersion
}

// The one store, saved under 'pucktastic:root', every game's keys named for it. A BoxHockey 1.0 save
// (under 'boxhockey:root', Box Hockey's keys unprefixed) is copied over once, on the first launch of a
// pack build (see importBoxHockey1.ts). Never change this prefix or a key now: every player would
// start over.
export const { store, persistor } = createPackStore(pack, { keyPrefix: 'pucktastic:', migrate: createBoxHockey1Import(AsyncStorage) })
