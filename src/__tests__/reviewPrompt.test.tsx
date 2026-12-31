import { act, render, renderHook } from '@testing-library/react-native'

import { VsCpuResultCard } from '@/shared/MatchOverlays'
import { reviewPrompt, useGoodMoment } from '@/shared/reviewPrompt'
import { SeatResultCards } from '@/shared/SeatResultCards'

const goodMoment = jest.mocked(reviewPrompt.goodMoment)

const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms))

beforeEach(() => {
  goodMoment.mockClear()
  jest.useFakeTimers()
})
afterEach(() => jest.useRealTimers())

describe('useGoodMoment', () => {
  it('counts a good moment once, when it has held for a beat', async () => {
    const { rerender } = await renderHook(({ good }: { good: boolean }) => useGoodMoment(good), { initialProps: { good: false } })
    await wait(5000)
    expect(goodMoment).not.toHaveBeenCalled()

    await rerender({ good: true })
    await wait(500)
    expect(goodMoment).not.toHaveBeenCalled()
    await wait(5000)
    expect(goodMoment).toHaveBeenCalledTimes(1)
  })

  // So the prompt never comes up over the next game.
  it('drops one left at once', async () => {
    const { unmount } = await renderHook(() => useGoodMoment(true))
    await wait(500)
    await unmount()
    await wait(5000)
    expect(goodMoment).not.toHaveBeenCalled()
  })
})

describe('what counts', () => {
  const COLORS = { 1: '#E53935', 2: '#1E88E5' }
  const vsCpu = async (winner: 1 | 2) => {
    await render(<VsCpuResultCard winner={winner} scoreLine={null} playerColor={COLORS} playerOnColor={COLORS} onPlayAgain={jest.fn()} onQuit={jest.fn()} />)
    await wait(5000)
  }

  it('a match won against the CPU', async () => {
    await vsCpu(1)
    expect(goodMoment).toHaveBeenCalledTimes(1)
  })

  it('not one lost to it', async () => {
    await vsCpu(2)
    expect(goodMoment).not.toHaveBeenCalled()
  })

  it('a 2 Player match, whoever won, once for its two cards', async () => {
    await render(<SeatResultCards winner={2} scores={[4, 7]} playerColor={COLORS} playerOnColor={COLORS} spots={{ 1: { rotation: 0, zone: 'bottom' }, 2: { rotation: 180, zone: 'top' } }} split={{ x: 200, y: 400 }} onPlayAgain={jest.fn()} onQuit={jest.fn()} />)
    await wait(5000)
    expect(goodMoment).toHaveBeenCalledTimes(1)
  })
})
