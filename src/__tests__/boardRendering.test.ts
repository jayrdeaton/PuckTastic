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
    // Slap shot hands the turn over while the pieces still slide; a mover prop would render the board
    // there and freeze the pieces while Skia records the scene again (2026-12-03).
    expect(readFileSync(join(SRC, 'games/dischockey/PlayScreen.tsx'), 'utf8')).toMatch(/<Board\b[^>]*\bmover=\{moverShared\}/)
    expect(readFileSync(join(SRC, 'games/dischockey/components/Board.tsx'), 'utf8')).toMatch(/mover: SharedValue<number>/)
  })

  it("keep the turn passing from rendering Disc Hockey's board: the coin's winner changes only during the coin flip", () => {
    // The board took the side to move as the coin's winner, so every turn change, and every flick on
    // Alert or Aggressive, rendered it: 180 to 330 ms of the JS thread on the Stylo (2026-12-14).
    const play = readFileSync(join(SRC, 'games/dischockey/PlayScreen.tsx'), 'utf8')
    expect(play).toMatch(/const coinWinner: Player = phase === 'coinFlip' \? currentPlayer : 1/)
    expect(play).toMatch(/<Board\b[^>]*\bcoinWinner=\{coinWinner\}/)
    expect(play).not.toMatch(/<Board\b[^>]*\b(currentPlayer|firstPlayer|phase)=/)
  })

  it('tell BoardCanvas when they sit in a turned view, where a SurfaceView would draw unturned', () => {
    expect(readFileSync(join(SRC, 'games/airhockey/PlayScreen.tsx'), 'utf8')).toMatch(/<Board\b[^>]*\bturned=\{rotationDeg !== 0\}/)
    expect(readFileSync(join(SRC, 'shared/paddleGame/PlayScreen.tsx'), 'utf8')).toMatch(/<Board\b[^>]*\bturned=\{rotation !== 0\}/)
  })

  it('are the only files that load the shared Skia drawings, which the web has only once a board has loaded CanvasKit', () => {
    // A play screen took the coin flip's timing from the file that draws it, and the web build's Disc
    // Hockey loadout threw "Cannot read properties of undefined (reading 'XYWHRect')" (2026-12-03).
    const drawings = /from '[^']*\/(CoinFlip|FaceoffCircle|GoalDoorFlash|RinkMarkings|ScoreWedges|ZoneLine)'/
    const importers = sourceFiles(SRC)
      .filter((file) => drawings.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file))
      .sort()
    expect(importers).toEqual(['games/airhockey/components/Board.tsx', 'games/boxhockey/components/Board.tsx', 'games/dischockey/components/Board.tsx', 'shared/rink/RinkMarkings.tsx'])
  })

  // The chips and Settings from shared/matchChrome, and since 2026-12-05 Quit Match?, Paused and the vs
  // CPU card from shared/MatchOverlays (one copy, its dialogs on matchChrome's memoized ConfirmDialog).
  it('take the match chrome from shared/matchChrome and shared/MatchOverlays, memoized', () => {
    expect(readFileSync(join(SRC, 'shared/MatchOverlays.tsx'), 'utf8')).toMatch(/import \{ ConfirmDialog \} from '@\/shared\/matchChrome'/)
    for (const screen of ['games/boxhockey/PlayScreen.tsx', 'games/airhockey/PlayScreen.tsx', 'shared/paddleGame/PlayScreen.tsx', 'games/dischockey/PlayScreen.tsx']) {
      const source = readFileSync(join(SRC, screen), 'utf8')
      expect(source).toMatch(/import \{ MatchChips, SettingsDialog \} from '@\/shared\/matchChrome'/)
      expect(source).toMatch(/import \{ MatchDialogs, useScoreLine, VsCpuResultCard \} from '@\/shared\/MatchOverlays'/)
      expect(source).not.toMatch(/<ConfirmDialog\b/)
      expect(source).not.toMatch(/onSettings=\{\(\) =>/)
      expect(source).not.toMatch(/onDismiss=\{\(\) => setSettingsOpen/)
    }
  })

  // A board sits inside the safe area, so its center line is off the window's middle: 2 Player's halves and the chips between the players
  // go on the board's own line (Jay, 2026-12-05: "split there", after the Paddles court's line sat 14pt below the cards' seam).
  // The chips stay up and pressable over a Game Over card (Jay, 2026-12-05: Paddles' cards covered them, and its back and Settings belong over
  // the cards); Quit Match? and Paused are Portals, modal over everything.
  it('draw the chips after every Game Over card, so they sit over the cards', () => {
    for (const screen of ['games/boxhockey/PlayScreen.tsx', 'games/airhockey/PlayScreen.tsx', 'shared/paddleGame/PlayScreen.tsx', 'games/dischockey/PlayScreen.tsx']) {
      const source = readFileSync(join(SRC, screen), 'utf8')
      const chips = source.indexOf('<MatchChips')
      for (const card of ['<SeatResultCards', '<VsCpuResultCard', '<OverlayBackdrop']) {
        const at = source.lastIndexOf(card)
        if (at !== -1) expect({ screen, card, after: chips > at }).toEqual({ screen, card, after: true })
      }
    }
  })

  it("put the chips between the players on the board's own center line", () => {
    for (const screen of ['games/boxhockey/PlayScreen.tsx', 'games/airhockey/PlayScreen.tsx', 'shared/paddleGame/PlayScreen.tsx', 'games/dischockey/PlayScreen.tsx']) {
      expect(readFileSync(join(SRC, screen), 'utf8')).toMatch(/<MatchChips\b[^>]*\bcenterLineY=\{/)
    }
  })
})
