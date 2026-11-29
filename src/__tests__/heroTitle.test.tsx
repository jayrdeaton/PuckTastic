import { render } from '@testing-library/react-native'
import { Animated } from 'react-native'

import { HeroTitle } from '@/hero/HeroTitle'

// The wordmark's letters are hud's (Reanimated, which this app's mock only partly stands in for); only
// the puck matters here.
jest.mock('@tastic/hud', () => ({ MONO_FONT: 'monospace', getStaggeredWordDuration: () => 500, StaggeredWord: () => null }))

// Home's hero bounces its puck forever while Home is up, and stops while Home is covered or the app is
// in the background (`active` false). On an LG Stylo 6 the bounce under a match cost about 2.5 ms of
// every frame of it (2026-11-29), so it has to stop.

describe('HeroTitle', () => {
  const props = { words: ['PUCK', 'TASTIC'] as const, color: '#000000', p1Color: '#f44336', p2Color: '#2196f3' }

  it('bounces only while active, and picks up again when Home is back', async () => {
    const runs: { start: jest.Mock; stop: jest.Mock }[] = []
    const sequence = jest.spyOn(Animated, 'sequence').mockImplementation(() => {
      const run = { start: jest.fn(), stop: jest.fn(), reset: jest.fn() }
      runs.push(run)
      return run
    })
    const view = await render(<HeroTitle {...props} active />)
    // The outer run (the drop-in, then the loop) started once.
    const started = () => runs.filter((run) => run.start.mock.calls.length > 0)
    expect(started()).toHaveLength(1)
    const first = started()[0]
    expect(first.stop).not.toHaveBeenCalled()

    await view.rerender(<HeroTitle {...props} active={false} />)
    expect(first.stop).toHaveBeenCalled()
    expect(started()).toHaveLength(1)

    await view.rerender(<HeroTitle {...props} active />)
    expect(started()).toHaveLength(2)
    await view.unmount()
    sequence.mockRestore()
  })

  it('never starts while covered from the first', async () => {
    const start = jest.fn()
    const sequence = jest.spyOn(Animated, 'sequence').mockImplementation(() => ({ start, stop: jest.fn(), reset: jest.fn() }))
    const view = await render(<HeroTitle {...props} active={false} />)
    await view.unmount()
    expect(start).not.toHaveBeenCalled()
    sequence.mockRestore()
  })
})
