import { act, renderHook } from '@testing-library/react-native'

import { countDoorHit, DoorHits, puckPocket } from '@/shared/rink/pocket'
import { rescaleBody, RinkField, useRinkResize } from '@/shared/rink/resize'

// What Air Hockey's and Disc Hockey's reducers share about the rink (moved out of both useGameState
// files, 2026-12-05): keeping the pieces in place on a resized rink, which pocket the puck is in, and
// counting the one-way door once per pocket visit.

const tall: RinkField = { x: 0, y: 40, width: 400, height: 800 }
const wide: RinkField = { x: 30, y: 10, width: 700, height: 350 }

describe('rescaleBody', () => {
  it('keeps a body at the same fraction of the rink and scales its speed with it', () => {
    const body = { x: 100, y: 240, vx: 4, vy: -8 }
    const moved = rescaleBody(body, tall, wide)
    // A quarter across and a quarter down the tall rink is a quarter across and down the wide one.
    expect(moved.x).toBeCloseTo(30 + 0.25 * 700)
    expect(moved.y).toBeCloseTo(10 + 0.25 * 350)
    expect(moved.vx).toBeCloseTo(4 * (700 / 400))
    expect(moved.vy).toBeCloseTo(-8 * (350 / 800))
  })

  it('comes back to where it started after a rescale there and back', () => {
    const body = { x: 321.5, y: 77.25, vx: -3.3, vy: 12.1 }
    const back = rescaleBody(rescaleBody(body, tall, wide), wide, tall)
    expect(back.x).toBeCloseTo(body.x)
    expect(back.y).toBeCloseTo(body.y)
    expect(back.vx).toBeCloseTo(body.vx)
    expect(back.vy).toBeCloseTo(body.vy)
  })

  it('carries anything else the body has along unchanged (a mallet grip)', () => {
    const mallet = { x: 200, y: 440, vx: 1, vy: 2, grip: 'free' as const }
    expect(rescaleBody(mallet, tall, wide).grip).toBe('free')
  })

  it('puts a body on dead center, its speed unscaled, from a zero-sized rink', () => {
    const body = { x: 0, y: 0, vx: 5, vy: -6 }
    for (const empty of [
      { x: 0, y: 0, width: 0, height: 0 },
      { x: 0, y: 0, width: 400, height: 0 },
      { x: 0, y: 0, width: 0, height: 800 }
    ]) {
      const moved = rescaleBody(body, empty, wide)
      expect(moved).toEqual({ x: 30 + 350, y: 10 + 175, vx: 5, vy: -6 })
    }
  })
})

describe('puckPocket', () => {
  const board = { y: 40, height: 800, puckRadius: 10 }

  it('is the top pocket once the whole puck is past the top goal line', () => {
    expect(puckPocket({ y: 29.9 }, board)).toBe('top')
  })

  it('is the bottom pocket once the whole puck is past the bottom goal line', () => {
    expect(puckPocket({ y: 850.1 }, board)).toBe('bottom')
  })

  it('is no pocket while the puck is in play or still touching a goal line', () => {
    expect(puckPocket({ y: 440 }, board)).toBeNull()
    expect(puckPocket({ y: 30 }, board)).toBeNull()
    expect(puckPocket({ y: 45 }, board)).toBeNull()
    expect(puckPocket({ y: 850 }, board)).toBeNull()
    expect(puckPocket({ y: 835 }, board)).toBeNull()
  })
})

describe('countDoorHit', () => {
  const fresh: DoorHits = { goalDoorHitCount: 0, lastGoalDoorSide: null, pocketDoorHit: null }

  it('counts the first door hit of a pocket visit', () => {
    expect(countDoorHit(fresh, 'top', 'top')).toEqual({ goalDoorHitCount: 1, lastGoalDoorSide: 'top', pocketDoorHit: 'top' })
  })

  it('counts the door once per visit, however many laps the puck rattles', () => {
    let hits = countDoorHit(fresh, 'top', 'top')
    for (let lap = 0; lap < 5; lap++) {
      hits = countDoorHit(hits, 'top', 'top')
      hits = countDoorHit(hits, null, 'top')
    }
    expect(hits).toEqual({ goalDoorHitCount: 1, lastGoalDoorSide: 'top', pocketDoorHit: 'top' })
  })

  it('counts the door again on the next visit, once the puck has left the pocket', () => {
    const first = countDoorHit(fresh, 'bottom', 'bottom')
    const out = countDoorHit(first, null, null)
    expect(out).toEqual({ goalDoorHitCount: 1, lastGoalDoorSide: 'bottom', pocketDoorHit: null })
    expect(countDoorHit(out, 'bottom', 'bottom')).toEqual({ goalDoorHitCount: 2, lastGoalDoorSide: 'bottom', pocketDoorHit: 'bottom' })
  })

  it('counts a door hit on a step that ends with the puck out of the pockets, and keeps no visit', () => {
    expect(countDoorHit(fresh, 'top', null)).toEqual({ goalDoorHitCount: 1, lastGoalDoorSide: 'top', pocketDoorHit: null })
  })

  it('counts the other door, even with a visit to the first one remembered', () => {
    const visit = countDoorHit(fresh, 'top', 'top')
    expect(countDoorHit(visit, 'bottom', 'bottom')).toEqual({ goalDoorHitCount: 2, lastGoalDoorSide: 'bottom', pocketDoorHit: 'bottom' })
  })

  it('changes nothing on a step with no door hit while the puck stays out of the pockets', () => {
    const earlier: DoorHits = { goalDoorHitCount: 3, lastGoalDoorSide: 'bottom', pocketDoorHit: null }
    expect(countDoorHit(earlier, null, null)).toEqual(earlier)
  })
})

describe('useRinkResize', () => {
  async function renderResize(first: RinkField) {
    const rescale = jest.fn()
    const restart = jest.fn()
    const hook = await renderHook(({ board }: { board: RinkField }) => useRinkResize(board, rescale, restart), { initialProps: { board: first } })
    return { ...hook, rescale, restart }
  }

  it('does nothing on the first board or the same board again', async () => {
    const { rerender, rescale, restart } = await renderResize(tall)
    await act(async () => rerender({ board: tall }))
    expect(rescale).not.toHaveBeenCalled()
    expect(restart).not.toHaveBeenCalled()
  })

  it('rescales from the board it had to each new one', async () => {
    const { rerender, rescale, restart } = await renderResize(tall)
    await act(async () => rerender({ board: wide }))
    expect(rescale).toHaveBeenLastCalledWith(tall, wide)
    const again = { ...tall }
    await act(async () => rerender({ board: again }))
    expect(rescale).toHaveBeenLastCalledWith(wide, again)
    expect(rescale).toHaveBeenCalledTimes(2)
    expect(restart).not.toHaveBeenCalled()
  })

  it('starts over on the new board when the one it had was zero-sized', async () => {
    const empty = { x: 0, y: 0, width: 0, height: 0 }
    const { rerender, rescale, restart } = await renderResize(empty)
    await act(async () => rerender({ board: tall }))
    expect(restart).toHaveBeenCalledWith(tall)
    expect(rescale).not.toHaveBeenCalled()
    await act(async () => rerender({ board: wide }))
    expect(rescale).toHaveBeenCalledWith(tall, wide)
    expect(restart).toHaveBeenCalledTimes(1)
  })
})
