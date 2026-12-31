import { Platform } from 'react-native'

import { TABLE_LONG_TO_SHORT_RATIO as AIR_RATIO } from '@/games/airhockey/constants/game'
import { computeBoardLayout as airHockey } from '@/games/airhockey/utils/board'
import { BOARD_ASPECT_RATIO } from '@/games/boxhockey/constants/game'
import { makeReducer } from '@/games/boxhockey/hooks/useGameState'
import { GameState } from '@/games/boxhockey/types'
import { computeBoardLayout as boxHockey, faceoffZoneCenter } from '@/games/boxhockey/utils/board'
import { TABLE_LONG_TO_SHORT_RATIO as DISC_RATIO } from '@/games/dischockey/constants/game'
import { computeBoardLayout as discHockey } from '@/games/dischockey/utils/board'
import { TABLE_WIDTH_TO_HEIGHT_RATIO } from '@/shared/paddleGame/constants/game'
import { computeBoardLayout as paddles } from '@/shared/paddleGame/utils/board'
import { hasTableShape } from '@/shared/tableShape'

const NO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 }
const WALL = 10
const CHIP_EDGE = 56 // The shell's MatchChips: 8 in, 48 across.

// Each game's table as it sits on screen (a turned rink or court turned back), Rink off, with the
// width to height it should have. Turned as the play screens turn them, by the window's shape.
function tables(w: number, h: number, insets = NO_INSETS) {
  const wide = w > h
  const box = boxHockey(w, h, insets, 'classic', 'medium', false)
  const disc = discHockey(w, h, insets, 'medium', 'medium', false)
  const rink = airHockey(w, h, insets, wide ? 'horizontal' : 'vertical', 'medium', 'medium', false)
  const court = paddles(wide ? w : h, wide ? h : w, insets, 'medium', hasTableShape(w, h))
  const across = (b: { x: number; y: number; width: number; height: number }) => ({ x: b.y, y: b.x, width: b.height, height: b.width })
  return [
    { game: 'boxhockey', rect: box, aspect: BOARD_ASPECT_RATIO },
    { game: 'dischockey', rect: disc, aspect: 1 / DISC_RATIO },
    { game: 'airhockey', rect: wide ? across(rink) : rink, aspect: wide ? AIR_RATIO : 1 / AIR_RATIO },
    { game: 'paddles and breaker', rect: wide ? court : across(court), aspect: wide ? TABLE_WIDTH_TO_HEIGHT_RATIO : 1 / TABLE_WIDTH_TO_HEIGHT_RATIO }
  ]
}

const originalOS = Platform.OS
afterEach(() => {
  Platform.OS = originalOS
})

describe.each(['ios', 'android', 'web'] as const)('a wide window on %s', (os) => {
  // A Mac window, a landscape iPad, a very wide window, a short one, and one a little taller than wide.
  it.each([
    [1330, 1000],
    [1376, 1032],
    [2200, 900],
    [1600, 800],
    [1300, 500],
    [900, 1000]
  ])('at %ix%i, every table keeps its shape, centered, with its walls clear of the corner chips', (w, h) => {
    Platform.OS = os
    for (const { game, rect, aspect } of tables(w, h)) {
      expect([game, (rect.width / rect.height).toFixed(4)]).toEqual([game, aspect.toFixed(4)])
      expect(rect.x + rect.width / 2).toBeCloseTo(w / 2, 5)
      expect(rect.y + rect.height / 2).toBeCloseTo(h / 2, 5)
      expect(rect.x).toBeGreaterThanOrEqual(0)
      expect(rect.y).toBeGreaterThanOrEqual(0)
      const besideChips = rect.x - WALL >= CHIP_EDGE - 1e-6
      const belowChips = rect.y - WALL >= CHIP_EDGE - 1e-6
      expect([game, besideChips || belowChips]).toEqual([game, true])
    }
  })
})

describe('a phone or a portrait tablet', () => {
  it.each([
    ['iPhone SE', 375, 667, 0, 0],
    ['iPhone', 402, 874, 62, 34],
    ['iPhone Pro Max', 440, 956, 62, 34],
    ['Android phone', 360, 800, 24, 24],
    ['iPad mini', 744, 1133, 24, 20],
    ['iPad 3:4', 810, 1080, 24, 0],
    ['iPad 13', 1032, 1376, 24, 20]
  ])('%s fills the screen inside its safe area', (_name, w, h, top, bottom) => {
    for (const os of ['ios', 'android'] as const) {
      Platform.OS = os
      expect(hasTableShape(w, h)).toBe(false)
      const insets = { ...NO_INSETS, top, bottom }
      for (const rect of [boxHockey(w, h, insets, 'classic', 'medium', false), discHockey(w, h, insets, 'medium', 'medium', false), airHockey(w, h, insets, 'vertical', 'medium', 'medium', false)]) {
        expect(rect.x).toBe(0)
        expect(rect.width).toBe(w)
        expect(rect.height).toBeCloseTo(h - top - bottom, 5)
      }
      const court = paddles(h, w, { top: 0, bottom: 0, left: bottom, right: top }, 'medium', hasTableShape(w, h))
      expect(court.width).toBeCloseTo(h - top - bottom, 5)
      expect(court.height).toBe(w)
    }
  })

  it('a phone browser fills too', () => {
    Platform.OS = 'web'
    expect(hasTableShape(402, 780)).toBe(false)
  })
})

describe("Box Hockey's puck when the window is resized", () => {
  it('keeps its place on the table, and its pace', () => {
    Platform.OS = 'ios'
    const before = boxHockey(1032, 1376, NO_INSETS)
    const after = boxHockey(1376, 1032, NO_INSETS)
    const reducer = makeReducer(5, 'coinFlip', 0.98, { 1: 'flick', 2: 'flick' }, 1)
    const start = reducer({} as GameState, { type: 'RESET', board: before, coinFlipWinner: 1, zoneIndex: 0, faceoffZones: [0, 0], faceoffReadyGuess: [0, 0] })
    const next = reducer({ ...start, puck: { ...start.puck, vx: 4, vy: -4 } }, { type: 'RESCALE', prevBoard: before, board: after })
    const spot = faceoffZoneCenter(after, 1, 0)
    expect(next.puck.x).toBeCloseTo(spot.x, 5)
    expect(next.puck.y).toBeCloseTo(spot.y, 5)
    expect(next.puck.vx).toBeCloseTo((4 * after.width) / before.width, 5)
    expect(next).toEqual({ ...start, puck: next.puck })
  })

  it("drops an aim, so a CPU resized mid-windup plans again instead of holding 'aiming' for good", () => {
    Platform.OS = 'ios'
    const before = boxHockey(1376, 1032, NO_INSETS)
    const after = boxHockey(1330, 1000, NO_INSETS)
    const reducer = makeReducer(5, 'coinFlip', 0.98, { 1: 'flick', 2: 'flick' }, 1)
    const start = reducer({} as GameState, { type: 'RESET', board: before, coinFlipWinner: 2, zoneIndex: 0, faceoffZones: [0, 0], faceoffReadyGuess: [0, 0] })
    const aiming = reducer(reducer(start, { type: 'COIN_FLIP_DONE' }), { type: 'AIM_START', x: start.puck.x, y: start.puck.y })
    expect(aiming.phase).toBe('aiming')
    const next = reducer(aiming, { type: 'RESCALE', prevBoard: before, board: after })
    expect(next.phase).toBe('idle')
    expect(next.aim).toBeNull()
    expect(next.currentPlayer).toBe(2)
  })
})
