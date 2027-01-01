import { Circle, Group, Line, Path, Skia } from '@shopify/react-native-skia'
import { render } from '@testing-library/react-native'

import { FaceoffCircle } from '@/shared/rink/FaceoffCircle'
import { GoalDoorFlash, type GoalDoorFlashProps } from '@/shared/rink/GoalDoorFlash'
import { computeGoalWedges } from '@/shared/rink/goalWedges'
import { ScoreWedges } from '@/shared/rink/ScoreWedges'
import { ZoneLine } from '@/shared/rink/ZoneLine'

// What each of the rink's markings draws (from @tastic/sprites' hockey tests, home with the code on 2026-12-31). Skia
// doesn't run here, so every shape is a stand-in that records its props; Group draws its children.
jest.mock('@shopify/react-native-skia', () => {
  const addArc = jest.fn()
  const builder = { addArc: addArc.mockImplementation(() => builder), detach: jest.fn(() => ({})) }
  return {
    Circle: jest.fn(() => null),
    Line: jest.fn(() => null),
    Path: jest.fn(() => null),
    Group: jest.fn(({ children }) => children),
    vec: (x: number, y: number) => ({ x, y }),
    Skia: { PathBuilder: { Make: jest.fn(() => builder) }, XYWHRect: (x: number, y: number, width: number, height: number) => ({ x, y, width, height }) }
  }
})

const drawn = (shape: unknown) => (shape as jest.Mock).mock.calls.map(([props]) => props)

beforeEach(() => jest.clearAllMocks())

describe('FaceoffCircle', () => {
  it('is a thin ring and a small dot at its center, in one color', async () => {
    await render(<FaceoffCircle x={30} y={40} radius={25} color='#ff0000' />)
    const [ring, dot] = drawn(Circle)
    expect(drawn(Circle)).toHaveLength(2)
    expect(ring).toMatchObject({ cx: 30, cy: 40, r: 25, style: 'stroke', strokeWidth: 1.5, color: '#ff0000' })
    expect(dot).toMatchObject({ cx: 30, cy: 40, r: 2, color: '#ff0000' })
  })
})

describe('ZoneLine', () => {
  it('runs the full width at half strength, as thick as a goal line', async () => {
    await render(<ZoneLine x={10} width={200} y={50} color='#123456' />)
    expect(drawn(Line)).toEqual([expect.objectContaining({ p1: { x: 10, y: 50 }, p2: { x: 210, y: 50 }, color: '#123456', strokeWidth: 4 })])
    expect(drawn(Group)[0].opacity).toBe(0.5)
  })
})

describe('ScoreWedges', () => {
  const wedges = computeGoalWedges(3, 180)
  const meter = (score: number) => <ScoreWedges cx={100} cy={50} radius={20} wedges={wedges} score={score} color='#ff0000' unfilledColor='#cccccc' />

  it('draws one arc a wedge on the crease, with a 5 degree gap between them', async () => {
    await render(meter(1))
    const { addArc } = (Skia.PathBuilder.Make as jest.Mock).mock.results[0].value
    const crease = { x: 80, y: 30, width: 40, height: 40 }
    expect(addArc.mock.calls).toEqual([
      [crease, 182.5, 55],
      [crease, 242.5, 55],
      [crease, 302.5, 55]
    ])
    for (const props of drawn(Path)) expect(props).toMatchObject({ style: 'stroke', strokeWidth: 2.5, strokeCap: 'round' })
  })

  it.each([
    [0, ['#cccccc', '#cccccc', '#cccccc']],
    [2, ['#ff0000', '#ff0000', '#cccccc']],
    [3, ['#ff0000', '#ff0000', '#ff0000']]
  ])('with %i scored fills that many', async (score, colors) => {
    await render(meter(score))
    expect(drawn(Path).map(({ color }) => color)).toEqual(colors)
  })
})

describe('GoalDoorFlash', () => {
  const flash = (props: Partial<GoalDoorFlashProps> = {}) => <GoalDoorFlash leftX={10} rightX={90} topY={5} bottomY={95} topColor='#111111' bottomColor='#222222' hitCount={0} hitSide={null} {...props} />
  const opacities = () =>
    drawn(Group)
      .slice(0, 4)
      .map(({ opacity }) => opacity)

  it('draws each door twice across the goal mouth: a wide glow, then a line as thick as a goal line', async () => {
    await render(flash())
    const top = { p1: { x: 10, y: 5 }, p2: { x: 90, y: 5 } }
    const bottom = { p1: { x: 10, y: 95 }, p2: { x: 90, y: 95 } }
    expect(drawn(Line)).toEqual([top, bottom, top, bottom].map((ends, i) => expect.objectContaining({ ...ends, strokeWidth: i < 2 ? 16 : 4 })))
  })

  it('shows nothing until a hit, or for the hits before the board was mounted', async () => {
    await render(flash({ hitCount: 5, hitSide: 'top' }))
    expect(opacities().map(({ value }) => value)).toEqual([0, 0, 0, 0])
  })

  // The mocked withTiming lands on its target at once, so a flash is caught by the 1 each layer is set to on the way
  it.each(['top', 'bottom'] as const)('lights the %s door, and only that one', async (hitSide) => {
    const { rerender } = await render(flash())
    const [, , topLine, bottomLine] = opacities()
    const lit: string[] = []
    for (const [name, shared] of [
      ['top', topLine],
      ['bottom', bottomLine]
    ] as const) {
      let value = shared.value
      Object.defineProperty(shared, 'value', {
        get: () => value,
        set: (next: number) => {
          if (next === 1) lit.push(name)
          value = next
        }
      })
    }
    await rerender(flash({ hitCount: 1, hitSide }))
    expect(lit).toEqual([hitSide])
  })
})
