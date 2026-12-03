import { render } from '@testing-library/react-native'

import TouchInputLayer from '@/games/airhockey/components/TouchInputLayer'

// Air Hockey's touch layer (Jay, 2026-12-03): a finger's spot from the moment it touches down, so a
// finger put down and held still calls the mallet to it (on Android the drag only starts once it
// moves), and its velocity as it lifts, for the mallet to slide on with. A recording stand-in for
// gesture-handler's Pan keeps each gesture's callbacks to call by hand.
type Event = { absoluteX?: number; absoluteY?: number; velocityX?: number; velocityY?: number }
type Handlers = { onBegin?: (e: Event) => void; onFinalize?: (e: Event) => void }
const mockGestures: Handlers[] = []
jest.mock('react-native-gesture-handler', () => {
  const pan = () => {
    const handlers: Handlers = {}
    mockGestures.push(handlers)
    const gesture: Record<string, unknown> = {}
    for (const name of ['maxPointers', 'minDistance', 'hitSlop', 'enabled', 'onStart', 'onUpdate']) gesture[name] = () => gesture
    gesture.onBegin = (fn: Handlers['onBegin']) => ((handlers.onBegin = fn), gesture)
    gesture.onFinalize = (fn: Handlers['onFinalize']) => ((handlers.onFinalize = fn), gesture)
    return gesture
  }
  return { Gesture: { Pan: pan }, GestureDetector: ({ children }: { children: unknown }) => children }
})

beforeEach(() => {
  mockGestures.length = 0
})

async function renderLayer(rotationDeg: 0 | 90 | -90) {
  const onPaddleTarget = jest.fn()
  const onPaddleRelease = jest.fn()
  await render(<TouchInputLayer humanPlayers={[1]} enabled localWidth={400} localHeight={800} screenCenterX={200} screenCenterY={400} rotationDeg={rotationDeg} onPaddleTarget={onPaddleTarget} onPaddleRelease={onPaddleRelease} />)
  return { gesture: mockGestures[mockGestures.length - 1], onPaddleTarget, onPaddleRelease }
}

describe("Air Hockey's touch layer", () => {
  it('calls the mallet to a finger as it touches down, before it drags', async () => {
    const { gesture, onPaddleTarget } = await renderLayer(0)
    gesture.onBegin!({ absoluteX: 120, absoluteY: 650 })
    expect(onPaddleTarget).toHaveBeenCalledWith(1, 120, 650)
  })

  it("lets go with the finger's velocity, turned into the rink's frame", async () => {
    const upright = await renderLayer(0)
    upright.gesture.onFinalize!({ velocityX: 300, velocityY: -600 })
    expect(upright.onPaddleRelease).toHaveBeenCalledWith(1, 300, -600)
    // Turned +90 (a wide window): screen right is the rink's up.
    const turned = await renderLayer(90)
    turned.gesture.onFinalize!({ velocityX: 300, velocityY: 0 })
    expect(turned.onPaddleRelease).toHaveBeenCalledWith(1, 0, -300)
  })
})
