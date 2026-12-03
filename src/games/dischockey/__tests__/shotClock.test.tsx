import { act, renderHook } from '@testing-library/react-native'

import { useShotClock } from '@/games/dischockey/hooks/useShotClock'

// The shot clock (Jay, 2026-12-03: a setting, off by default).
describe("Disc Hockey's shot clock", () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  interface Props {
    turn: string | null
    seconds: number
    paused: boolean
  }

  async function clock(initial: Props) {
    const onExpire = jest.fn()
    const hook = await renderHook((props: Props) => useShotClock(props.turn, props.seconds, props.paused, onExpire), { initialProps: initial })
    return { onExpire, rerender: (props: Props) => act(async () => hook.rerender(props)), left: () => hook.result.current.value }
  }

  const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms))

  it('runs out after its seconds on a turn, once', async () => {
    const { onExpire } = await clock({ turn: 'a', seconds: 10, paused: false })
    await advance(9999)
    expect(onExpire).not.toHaveBeenCalled()
    await advance(1)
    expect(onExpire).toHaveBeenCalledTimes(1)
    await advance(30000)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('never runs when off, or on nobody’s turn', async () => {
    const off = await clock({ turn: 'a', seconds: 0, paused: false })
    const nobody = await clock({ turn: null, seconds: 10, paused: false })
    await advance(60000)
    expect(off.onExpire).not.toHaveBeenCalled()
    expect(nobody.onExpire).not.toHaveBeenCalled()
    expect(off.left()).toBe(0)
  })

  it('stops where it is while paused and carries on from there', async () => {
    const { onExpire, rerender, left } = await clock({ turn: 'a', seconds: 10, paused: false })
    await advance(6000)
    await rerender({ turn: 'a', seconds: 10, paused: true })
    expect(left()).toBeCloseTo(0.4)
    await advance(60000)
    expect(onExpire).not.toHaveBeenCalled()
    await rerender({ turn: 'a', seconds: 10, paused: false })
    await advance(3999)
    expect(onExpire).not.toHaveBeenCalled()
    await advance(1)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('starts full on a new turn', async () => {
    const { onExpire, rerender } = await clock({ turn: 'a', seconds: 10, paused: false })
    await advance(8000)
    await rerender({ turn: 'b', seconds: 10, paused: false })
    await advance(9000)
    expect(onExpire).not.toHaveBeenCalled()
    await advance(1000)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })
})
