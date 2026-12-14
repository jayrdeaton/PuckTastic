import { renderHook } from '@testing-library/react-native'

import { useMatchFeedback } from '@/shared/useMatchFeedback'

// The hockeys' shared match feedback (src/shared/useMatchFeedback.ts): the goal sound and haptic play
// for a goal, and not when Play Again puts the score back to 0-0.

const mockPlayed: string[] = []
const mockBuzzed: string[] = []

jest.mock('@/shared/useGameSound', () => {
  // The hook asks for its four sounds in this order on every render.
  const names = ['bounce', 'goal', 'win', 'select']
  let call = 0
  return {
    useGameSound: () => {
      const name = names[call++ % names.length]
      return () => mockPlayed.push(name)
    }
  }
})
jest.mock('@rific/feedback-press', () => ({
  useVibration: () => ({ short: () => mockBuzzed.push('short'), notification: () => mockBuzzed.push('notification') })
}))
jest.mock('@tastic/shell', () => ({ useProfiles: () => ({ profiles: [], lastSelected: {} }) }))
jest.mock('@/shared/useUnlockToasts', () => ({ SEAT_TOAST_STACKS: {}, useUnlockToasts: () => () => {} }))

type Props = { scores: number[]; phase: string }

function renderFeedback(initial: Props) {
  return renderHook((props: Props) => useMatchFeedback({ phase: props.phase, scores: props.scores, scoreToWin: 5, bounceCount: 0, twoPlayer: true, record: () => ({ profiles: {}, device: [] }) }), { initialProps: initial })
}

beforeEach(() => {
  mockPlayed.length = 0
  mockBuzzed.length = 0
})

describe('useMatchFeedback', () => {
  it('plays the goal sound and haptic when a score goes up', async () => {
    const { rerender } = await renderFeedback({ scores: [0, 0], phase: 'aiming' })
    await rerender({ scores: [1, 0], phase: 'scored' })
    expect(mockPlayed).toEqual(['goal'])
    expect(mockBuzzed).toEqual(['notification'])
  })

  it('stays quiet when Play Again puts the score back to 0-0', async () => {
    const { rerender } = await renderFeedback({ scores: [4, 2], phase: 'aiming' })
    await rerender({ scores: [0, 0], phase: 'aiming' })
    expect(mockPlayed).toEqual([])
    expect(mockBuzzed).toEqual([])
  })
})
