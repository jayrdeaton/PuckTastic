import { readFileSync } from 'fs'
import { join } from 'path'

import { games } from '@/pack'

// Every game's How to Play cards open over its board the first time a match starts (the shell's
// GameGuide.atStart), so the match holds until they're closed (useGuideCovering): its physics, its CPU and
// its input all stop on the `paused` that Settings stops them with, and leaving the app under the cards
// doesn't come back to the Paused dialog as well. Scanned, since each play screen is a whole Skia board.

const SRC = join(__dirname, '..')
const SCREENS = ['games/boxhockey/PlayScreen.tsx', 'games/airhockey/PlayScreen.tsx', 'shared/paddleGame/PlayScreen.tsx', 'games/dischockey/PlayScreen.tsx']
const source = (screen: string) => readFileSync(join(SRC, screen), 'utf8')

it('opens every game over its board', () => {
  expect(games.map((game) => [game.id, game.guide?.atStart])).toEqual(games.map((game) => [game.id, true]))
})

it.each(SCREENS)('%s holds its match under its cards', (screen) => {
  expect(source(screen)).toContain('const guideCovering = useGuideCovering()')
  expect(source(screen)).toContain('const paused = settingsOpen || confirmVisible || backgroundPaused || guideCovering')
  expect(source(screen)).toMatch(/useBackgroundPause\(\(\) => [^\n]* && !guideCovering\)/)
})

// Box Hockey's taps, drags and keys follow its phase rather than `paused`, and its face-off is waiting for
// both players' first tap the moment the board comes up.
// Disc Hockey's flicks and its coin flip's tap wait too.
it("holds Disc Hockey's every way in", () => {
  const discHockey = source(SCREENS[3])
  expect(discHockey).toMatch(/<TouchInputLayer\b[^>]*\benabled=\{!paused && phase !== 'coinFlip'\}/)
  expect(discHockey).toContain('{coinFlipAwaiting && !guideCovering && <Pressable')
})

it("holds Box Hockey's every way in", () => {
  const boxHockey = source(SCREENS[0])
  expect(boxHockey).toContain("phase !== 'faceoff' || guideCovering) return")
  expect(boxHockey.match(/\.enabled\(phase === 'faceoff' && !guideCovering\)/g)).toHaveLength(2)
  expect(boxHockey.match(/const p[12]TripleTapLive = !guideCovering && /g)).toHaveLength(2)
  expect(boxHockey).toContain(".enabled(phase === 'coinFlip' && !coinFlipStarted && !guideCovering)")
  expect(boxHockey).toContain('const gestureEnabled = !guideCovering && ')
})
