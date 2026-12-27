import { act, fireEvent, render, screen, within } from '@testing-library/react-native'
import { Dimensions } from 'react-native'

import { SeatResultCards } from '@/shared/SeatResultCards'

const COLORS = { 1: '#E53935', 2: '#1E88E5' }
const ON_COLORS = { 1: '#FFFFFF', 2: '#FFFFFF' }
const FACE_TO_FACE = { 1: { rotation: 0, zone: 'bottom' }, 2: { rotation: 180, zone: 'top' } } as const
const { height: H, width: W } = Dimensions.get('window')
// The board's center, below the window's middle, as a board inside the safe area has it.
const SPLIT = { x: W / 2, y: H / 2 + 14 }

// The card inside a seat's half: its rotation, flattened from its style.
const cardRotation = (seat: 1 | 2) => {
  const zone = screen.getByTestId(`seat-result-${seat}`)
  const card = zone.children[0] as unknown as { props: { style: unknown } }
  const transform = Object.assign({}, ...[card.props.style].flat(Infinity).filter(Boolean)).transform
  return transform?.[0]?.rotate ?? '0deg'
}
const zoneStyle = (seat: 1 | 2) => Object.assign({}, ...[screen.getByTestId(`seat-result-${seat}`).props.style].flat(Infinity).filter(Boolean))

// The nearest view laying its children out in a row: hud's action row, for a card's buttons.
const rowOf = (el: { parent: unknown }) => {
  let node = el.parent as { parent: unknown; props?: { style?: unknown } } | null
  while (node && Object.assign({}, ...[node.props?.style].flat(Infinity).filter(Boolean)).flexDirection !== 'row') node = node.parent as typeof node
  return node
}

const renderCards = (props: Partial<Parameters<typeof SeatResultCards>[0]> = {}) => {
  const onPlayAgain = jest.fn()
  const onQuit = jest.fn()
  return render(<SeatResultCards winner={1} scores={[7, 4]} playerColor={COLORS} playerOnColor={ON_COLORS} spots={FACE_TO_FACE} split={SPLIT} onPlayAgain={onPlayAgain} onQuit={onQuit} {...props} />).then(() => ({ onPlayAgain, onQuit }))
}

describe('SeatResultCards', () => {
  it('gives each seat its own card, in its own half, saying whether that player won, their score first', async () => {
    await renderCards()
    const seat1 = within(screen.getByTestId('seat-result-1'))
    const seat2 = within(screen.getByTestId('seat-result-2'))
    expect(seat1.getByText('YOU WIN!')).toBeTruthy()
    expect(seat1.getByText('7')).toBeTruthy()
    expect(seat2.getByText('YOU LOSE!')).toBeTruthy()
    expect(seat2.queryByText('YOU WIN!')).toBeNull()
    // The halves meet on the board's center line, not the window's middle.
    expect(zoneStyle(1)).toMatchObject({ height: H / 2 - 14, left: 0, top: H / 2 + 14, width: W })
    expect(zoneStyle(2)).toMatchObject({ height: H / 2 + 14, left: 0, top: 0, width: W })
  })

  it('turns each card to face its own seat', async () => {
    await renderCards()
    expect(cardRotation(1)).toBe('0deg')
    expect(cardRotation(2)).toBe('180deg')
  })

  it('follows the spots it is given (side by side, both upright)', async () => {
    await renderCards({ spots: { 1: { rotation: 0, zone: 'left' }, 2: { rotation: 0, zone: 'right' } }, split: { x: W / 2 - 20, y: H / 2 } })
    expect(cardRotation(1)).toBe('0deg')
    expect(cardRotation(2)).toBe('0deg')
    expect(zoneStyle(1)).toMatchObject({ height: H, left: 0, top: 0, width: W / 2 - 20 })
    expect(zoneStyle(2)).toMatchObject({ height: H, left: W / 2 - 20, top: 0, width: W / 2 + 20 })
  })

  it("puts each card's Quit and Play Again side by side on hud's action row, Quit first", async () => {
    await renderCards()
    for (const seat of [1, 2] as const) {
      const card = within(screen.getByTestId(`seat-result-${seat}`))
      const row = rowOf(card.getByText('Quit'))
      expect(row).not.toBeNull()
      expect(rowOf(card.getByText('Play Again'))).toBe(row)
    }
  })

  it('plays again once both players have asked to', async () => {
    const { onPlayAgain } = await renderCards()
    const seat1 = within(screen.getByTestId('seat-result-1'))
    const seat2 = within(screen.getByTestId('seat-result-2'))
    await fireEvent.press(seat2.getByText('Play Again'))
    // A second press by the same player doesn't stand in for the other's.
    await fireEvent.press(seat2.getByText('Waiting…'))
    expect(onPlayAgain).not.toHaveBeenCalled()
    await fireEvent.press(seat1.getByText('Play Again'))
    expect(onPlayAgain).toHaveBeenCalledTimes(1)
  })

  it('plays again once when both press together', async () => {
    const { onPlayAgain } = await renderCards()
    const buttons = screen.getAllByText('Play Again')
    await act(async () => {
      void fireEvent.press(buttons[0])
      void fireEvent.press(buttons[1])
    })
    expect(onPlayAgain).toHaveBeenCalledTimes(1)
  })

  it("quits on either seat's press at once", async () => {
    const { onQuit } = await renderCards()
    await fireEvent.press(within(screen.getByTestId('seat-result-1')).getByText('Quit'))
    expect(onQuit).toHaveBeenCalledTimes(1)
  })
})
