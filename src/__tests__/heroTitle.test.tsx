import { render } from '@testing-library/react-native'
import { Animated } from 'react-native'

import { HeroTitle } from '@/hero/HeroTitle'

// The wordmark's letters are hud's (Reanimated, which this app's mock only partly stands in for); only
// the puck matters here.
jest.mock('@tastic/hud', () => ({ MONO_FONT: 'monospace', getStaggeredWordDuration: () => 500, StaggeredWord: () => null }))

// Home's hero bounces its puck forever while Home is up, and stops while Home is covered or the app is
// in the background (`active` false). On an LG Stylo 6 the bounce under a match cost about 2.5 ms of
// every frame of it (2026-11-29), so it has to stop, and then start again when Home is back.

type Run = { kind: string; start: jest.Mock; stop: jest.Mock; reset: jest.Mock; finish: (finished?: boolean) => void }

describe('HeroTitle', () => {
  const props = { words: ['PUCK', 'TASTIC'] as const, color: '#000000', p1Color: '#f44336', p2Color: '#2196f3' }
  let runs: Run[]
  let setValue: jest.SpyInstance

  beforeEach(() => {
    runs = []
    const run = (kind: string) => () => {
      const start = jest.fn()
      const made: Run = { kind, start, stop: jest.fn(), reset: jest.fn(), finish: (finished = true) => start.mock.calls[0][0]?.({ finished }) }
      runs.push(made)
      return made
    }
    jest.spyOn(Animated, 'timing').mockImplementation(run('timing'))
    jest.spyOn(Animated, 'parallel').mockImplementation(run('parallel'))
    jest.spyOn(Animated, 'loop').mockImplementation(run('loop'))
    setValue = jest.spyOn(Animated.Value.prototype, 'setValue').mockImplementation(() => {})
  })
  afterEach(() => jest.restoreAllMocks())

  // In the order they were started (the loop is made before what leads into it).
  const started = () => runs.filter((run) => run.start.mock.calls.length > 0).sort((a, b) => a.start.mock.invocationCallOrder[0] - b.start.mock.invocationCallOrder[0])
  const lastStarted = () => started()[started().length - 1]
  // A native loop starts every trip from the value it began at, so the loop must begin right after a 0.
  const expectLoopBeganAtZero = (loop: Run) => {
    const before = setValue.mock.invocationCallOrder.filter((order) => order < loop.start.mock.invocationCallOrder[0])
    expect(setValue.mock.calls[before.length - 1]).toEqual([0])
  }

  it('drops in, then bounces while active, and stops while covered', async () => {
    const view = await render(<HeroTitle {...props} active />)
    expect(started().map((run) => run.kind)).toEqual(['parallel'])
    started()[0].finish()
    expect(started().map((run) => run.kind)).toEqual(['parallel', 'loop'])
    expectLoopBeganAtZero(lastStarted())

    const loop = lastStarted()
    await view.rerender(<HeroTitle {...props} active={false} />)
    expect(loop.stop).toHaveBeenCalled()
    expect(started()).toHaveLength(2)
    await view.unmount()
  })

  it('bounces again when Home is back: the rest of its trip, then a loop begun at 0', async () => {
    const view = await render(<HeroTitle {...props} active />)
    started()[0].finish()
    await view.rerender(<HeroTitle {...props} active={false} />)
    await view.rerender(<HeroTitle {...props} active />)
    expect(started().map((run) => run.kind)).toEqual(['parallel', 'loop', 'timing'])
    lastStarted().finish()
    expect(started().map((run) => run.kind)).toEqual(['parallel', 'loop', 'timing', 'loop'])
    expectLoopBeganAtZero(lastStarted())
    await view.unmount()
  })

  it('drops in when Home is back if it was covered before the puck had landed', async () => {
    const view = await render(<HeroTitle {...props} active />)
    await view.rerender(<HeroTitle {...props} active={false} />)
    // Stopped, not finished: no loop.
    started()[0].finish(false)
    expect(started().map((run) => run.kind)).toEqual(['parallel'])
    await view.rerender(<HeroTitle {...props} active />)
    expect(started().map((run) => run.kind)).toEqual(['parallel', 'parallel'])
    lastStarted().finish()
    expect(lastStarted().kind).toBe('loop')
    await view.unmount()
  })

  it('never starts while covered from the first', async () => {
    const view = await render(<HeroTitle {...props} active={false} />)
    await view.unmount()
    expect(started()).toHaveLength(0)
  })
})
