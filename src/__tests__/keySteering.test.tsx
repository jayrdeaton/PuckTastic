import { act, renderHook } from '@testing-library/react-native'
import { Platform } from 'react-native'

import AirHockeyKeys from '@/games/airhockey/components/KeyboardInputLayer'
import { KEY_CROSS_MS, nextKeySteer, useKeySteering } from '@/shared/keySteering'
import PaddleKeys from '@/shared/paddleGame/components/KeyboardInputLayer'
import type { BoardTurn } from '@/shared/screenVector'

type Listener = (e: { key: string; code: string; preventDefault: () => void }) => void
const FRAME_MS = 1000 / 60

// The browser's side of the hook: its listeners, and animation frames run by hand.
let listeners: Record<string, Listener>
let frames: ((now: number) => void)[]
let now: number
const os = Platform.OS
const saved = { add: globalThis.window?.addEventListener, remove: globalThis.window?.removeEventListener, raf: globalThis.requestAnimationFrame, cancel: globalThis.cancelAnimationFrame }

beforeEach(() => {
  listeners = {}
  frames = []
  now = 0
  Platform.OS = 'web'
  Object.assign(globalThis.window, {
    addEventListener: (type: string, listener: Listener) => (listeners[type] = listener),
    removeEventListener: (type: string) => delete listeners[type]
  })
  globalThis.requestAnimationFrame = (frame) => frames.push(frame)
  globalThis.cancelAnimationFrame = () => (frames = [])
})
afterEach(() => {
  Platform.OS = os
  Object.assign(globalThis.window, { addEventListener: saved.add, removeEventListener: saved.remove })
  globalThis.requestAnimationFrame = saved.raf
  globalThis.cancelAnimationFrame = saved.cancel
})

const press = (key: string) => listeners.keydown({ key, code: '', preventDefault: () => {} })
const release = (key: string) => listeners.keyup({ key, code: '', preventDefault: () => {} })
const run = (ms: number) => {
  for (const end = now + ms; now < end;) {
    now += FRAME_MS
    for (const frame of frames.splice(0)) frame(now)
  }
}

// Where a mallet on a 400 by 800 rink ends up on the screen, from its middle, with `keys` held.
async function malletMoves(rotationDeg: BoardTurn, keys: string[], ms = 300, seat: 1 | 2 = 1) {
  const at = { 1: { x: 0, y: 0 }, 2: { x: 0, y: 0 } }
  const { unmount } = await renderHook(() => AirHockeyKeys({ enabled: true, humanPlayers: [1, 2], controlScheme: { 1: 'wasd', 2: 'arrows' }, rotationDeg, tableWidth: 400, paddlePos: () => at, onPaddleTarget: (player, x, y) => (at[player] = { x, y }) }))
  keys.forEach(press)
  run(ms)
  await unmount()
  const { x, y } = at[seat]
  // The turn the play screen draws the rink with
  return rotationDeg === 90 ? { x: -y, y: x } : { x, y }
}

describe("Air Hockey's keys", () => {
  // Jay, 2026-12-30: "The keys dont even map correctly". On a computer the rink lies on its side.
  it.each([0, 90] as const)('move the mallet the way they point on the screen, with the rink turned %i', async (turn) => {
    const up = await malletMoves(turn, ['w'])
    expect(up.y).toBeLessThan(-50)
    expect(up.x).toBeCloseTo(0)
    const left = await malletMoves(turn, ['a'])
    expect(left.x).toBeLessThan(-50)
    expect(left.y).toBeCloseTo(0)
    expect((await malletMoves(turn, ['s'])).y).toBeGreaterThan(50)
    expect((await malletMoves(turn, ['d'])).x).toBeGreaterThan(50)
  })

  it('point the same way for player 2', async () => {
    expect((await malletMoves(90, ['ArrowUp'], 300, 2)).y).toBeLessThan(-50)
    expect((await malletMoves(90, ['ArrowRight'], 300, 2)).x).toBeGreaterThan(50)
  })

  it('go no faster on a diagonal', async () => {
    const both = await malletMoves(90, ['w', 'd'])
    const one = await malletMoves(90, ['d'])
    expect(Math.hypot(both.x, both.y)).toBeCloseTo(one.x)
  })

  // "next to impossible to control": a tap used to throw the mallet a third of the way across.
  it('nudge on a tap, and cross the table in about KEY_CROSS_MS when held', async () => {
    const tap = await malletMoves(90, ['d'], 80)
    expect(tap.x).toBeGreaterThan(4)
    expect(tap.x).toBeLessThan(40)
    const held = await malletMoves(90, ['d'], KEY_CROSS_MS + 75)
    expect(held.x).toBeGreaterThan(370)
    expect(held.x).toBeLessThan(420)
  })
})

describe("Paddles' and Breaker's keys", () => {
  async function paddleMoves(rotation: BoardTurn, key: string) {
    let y = 0
    const { unmount } = await renderHook(() => PaddleKeys({ enabled: true, humanPlayers: [1], controlScheme: { 1: 'wasd', 2: 'arrows' }, rotation, courtHeight: 400, paddleY: () => y, onPaddleTargetY: (_, to) => (y = to) }))
    press(key)
    run(300)
    await unmount()
    return y
  }

  it('slide it up and down in a wide window', async () => {
    expect(await paddleMoves(0, 'w')).toBeLessThan(-50)
    expect(await paddleMoves(0, 's')).toBeGreaterThan(50)
    expect(await paddleMoves(0, 'a')).toBe(0)
    expect(await paddleMoves(0, 'd')).toBe(0)
  })

  // Turned -90, the court's own down is the screen's right.
  it('slide it left and right in a tall one, where Up and Down still work', async () => {
    expect(await paddleMoves(-90, 'd')).toBeGreaterThan(50)
    expect(await paddleMoves(-90, 'a')).toBeLessThan(-50)
    expect(await paddleMoves(-90, 's')).toBeGreaterThan(50)
    expect(await paddleMoves(-90, 'w')).toBeLessThan(-50)
  })
})

describe('useKeySteering', () => {
  it('stops soon after the key comes up, or the page loses the keyboard', async () => {
    const steered: number[] = []
    await renderHook(() => useKeySteering({ enabled: true, humanPlayers: [1], controlScheme: { 1: 'wasd', 2: 'mouse' }, onSteer: (_, moved) => steered.push(moved.x) }))
    for (const stop of [() => release('d'), () => listeners.blur({ key: '', code: '', preventDefault: () => {} })]) {
      press('d')
      run(300)
      stop()
      run(60)
      steered.length = 0
      run(200)
      expect(steered).toEqual([])
    }
  })

  it('reads no keys for a seat on the mouse, a CPU, or while the match waits', async () => {
    const onSteer = jest.fn()
    const { rerender } = await renderHook(({ enabled }: { enabled: boolean }) => useKeySteering({ enabled, humanPlayers: [1], controlScheme: { 1: 'mouse', 2: 'wasd' }, onSteer }), { initialProps: { enabled: true } })
    press('d')
    run(200)
    await act(async () => rerender({ enabled: false }))
    expect(listeners.keydown).toBeUndefined()
    expect(onSteer).not.toHaveBeenCalled()
  })

  it('turns straight back at once, not after slowing down', () => {
    expect(nextKeySteer({ x: 1, y: 0 }, ['left'], FRAME_MS).x).toBeLessThan(0)
  })
})
