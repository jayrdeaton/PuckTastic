import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

// How the boards draw, measured on an LG Stylo 6 (2026-11-29, see CLAUDE.md, "Android performance on
// the LG Stylo 6"). Skia is an inert stand-in under Jest (src/__mocks__), so a board can't be drawn
// here; these read the source for the rules that kept the boards smooth on that phone.

const SRC = join(__dirname, '..')
const BOARDS = ['games/boxhockey/components/Board.tsx', 'games/airhockey/components/Board.tsx', 'shared/paddleGame/components/Board.tsx', 'games/dischockey/components/Board.tsx']

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' || name === '__mocks__' ? [] : sourceFiles(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

describe('the boards', () => {
  it('draw on BoardCanvas, never a Canvas of their own', () => {
    // BoardCanvas makes a board's canvas opaque on Android (a SurfaceView, so the window isn't redrawn
    // with every frame of the board) and covers it until Skia first draws.
    const offenders = sourceFiles(SRC)
      .filter((file) => !file.endsWith('shared/BoardCanvas.tsx'))
      .filter((file) => /<Canvas\b/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file))
    expect(offenders).toEqual([])
    for (const board of BOARDS) expect(readFileSync(join(SRC, board), 'utf8')).toMatch(/<BoardCanvas\b/)
  })

  it('are memoized, so a render of the play screen that changes nothing on the board skips it', () => {
    // Each board render makes Skia record the whole scene again: 5 to 40 ms of the JS thread, and the
    // moving pieces frozen until Skia's mapper for the new scene starts.
    for (const board of BOARDS) expect(readFileSync(join(SRC, board), 'utf8')).toMatch(/export default memo\(Board\b/)
  })

  it("keep a serve or a point from rendering the paddle board: the ball's waiting pulse comes as a shared value, not the phase", () => {
    // A phase prop rendered the board at every serve, and Skia's re-record froze a paddle under a moving
    // finger for 2 to 4 frames on the Stylo, then it rushed to catch up (2026-12-03).
    expect(readFileSync(join(SRC, 'shared/paddleGame/PlayScreen.tsx'), 'utf8')).toMatch(/<Board\b[^>]*\bwaiting=\{waiting\}/)
    expect(readFileSync(join(SRC, 'shared/paddleGame/PlayScreen.tsx'), 'utf8')).not.toMatch(/<Board\b[^>]*\bphase=/)
    expect(readFileSync(join(SRC, 'shared/paddleGame/components/Board.tsx'), 'utf8')).not.toMatch(/^\s+phase\??: |function Board\(\{[^}]*\bphase\b/m)
  })

  it("keep the turn passing mid-slide from rendering Disc Hockey's board: who may move comes as a shared value", () => {
    // Eager play hands the turn over while the pieces still slide; a mover prop would render the board
    // there and freeze the pieces while Skia records the scene again (2026-12-03).
    expect(readFileSync(join(SRC, 'games/dischockey/PlayScreen.tsx'), 'utf8')).toMatch(/<Board\b[^>]*\bmover=\{moverShared\}/)
    expect(readFileSync(join(SRC, 'games/dischockey/components/Board.tsx'), 'utf8')).toMatch(/mover: SharedValue<number>/)
  })

  it('tell BoardCanvas when they sit in a turned view, where a SurfaceView would draw unturned', () => {
    expect(readFileSync(join(SRC, 'games/airhockey/PlayScreen.tsx'), 'utf8')).toMatch(/<Board\b[^>]*\bturned=\{rotationDeg !== 0\}/)
    expect(readFileSync(join(SRC, 'shared/paddleGame/PlayScreen.tsx'), 'utf8')).toMatch(/<Board\b[^>]*\bturned=\{rotation !== 0\}/)
  })

  it('are the only files that load the shared Skia drawings, which the web has only once a board has loaded CanvasKit', () => {
    // A play screen took the coin flip's timing from the file that draws it, and the web build's Disc
    // Hockey loadout threw "Cannot read properties of undefined (reading 'XYWHRect')" (2026-12-03).
    const drawings = /from '@\/shared\/(CoinFlip|rink\/RinkMarkings)'/
    const importers = sourceFiles(SRC)
      .filter((file) => drawings.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file))
      .sort()
    expect(importers).toEqual(['games/airhockey/components/Board.tsx', 'games/boxhockey/components/Board.tsx', 'games/dischockey/components/Board.tsx'])
  })

  it('take the match chrome from shared/matchChrome, memoized', () => {
    for (const screen of ['games/boxhockey/PlayScreen.tsx', 'games/airhockey/PlayScreen.tsx', 'shared/paddleGame/PlayScreen.tsx', 'games/dischockey/PlayScreen.tsx']) {
      const source = readFileSync(join(SRC, screen), 'utf8')
      expect(source).toMatch(/import \{ ConfirmDialog, MatchChips, SettingsDialog \} from '@\/shared\/matchChrome'/)
      expect(source).not.toMatch(/onSettings=\{\(\) =>/)
      expect(source).not.toMatch(/onDismiss=\{\(\) => setSettingsOpen/)
    }
  })
})
