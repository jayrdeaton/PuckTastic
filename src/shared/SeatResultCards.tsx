import { DialogHeader, overlayActionStyles, OverlayBackdrop, OverlayCard, useOverlayCardColors } from '@rific/dialogs'
import { Button } from '@rific/feedback-press'
import { MONO_FONT } from '@tastic/hud'
import type { Seat as Player } from '@tastic/shell'
import { useRef, useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { Text } from 'react-native-paper'

import { playerHeaderProps, usePlayerColors } from '@/shared/playerColors'
import { useGoodMoment } from '@/shared/reviewPrompt'
import { seatHalfRect, type SeatSplit, type SeatToastSpot } from '@/shared/SeatToasters'

const SEATS: readonly Player[] = [1, 2]

export interface SeatResultCardsProps {
  winner: Player
  // Index 0 is player 1's, as GameScreen keeps them.
  scores: [number, number]
  // Each seat's half of the screen and the angle it reads at: the same spots its unlock toasts use
  // (seatToastSpots), so a player's card sits where their toasts do, facing the same way.
  spots: Record<Player, SeatToastSpot>
  // Where the two halves meet: the board's center, in window points, so each half ends on the board's
  // center line (the toasts' frames split there too).
  split: SeatSplit
  // Called once both players have pressed Play Again.
  onPlayAgain: () => void
  onQuit: () => void
}

// 2 Player's Game Over: one card per seat, each in that seat's half and turned to face it, the way
// LightCycles' RoundOverDialog splits its round-over cards (Jay, 2026-10-20: the single card only
// faced player 1). Each card says whether its own player won, with their score first, and has its
// own Quit and Play Again. Quit acts at once; Play Again waits for both players, as in every 2 Player
// game (Jay, 2026-12-27). Who has pressed is kept here, so it starts over with each Game Over's cards.
export function SeatResultCards({ winner, scores, spots, split, onPlayAgain, onQuit }: SeatResultCardsProps) {
  const window = useWindowDimensions()
  // Quit's outlined label is fg, the card's own text color, not Paper's default (the theme's
  // primary), so neither seat's card shows another seat's color (Jay, 2026-10-20).
  const { fg, fgMuted } = useOverlayCardColors()
  const playerColors = usePlayerColors()
  // 2 Player always has a person winning, which counts toward asking for a rating.
  useGoodMoment(true)

  const [ready, setReady] = useState<Partial<Record<Player, boolean>>>({})
  // The same, for both players pressing theirs in one batch.
  const readyRef = useRef(ready)
  const requestPlayAgain = (seat: Player) => {
    const next = { ...readyRef.current, [seat]: true }
    readyRef.current = next
    setReady(next)
    if (SEATS.every((each) => next[each])) onPlayAgain()
  }

  const renderCard = (seat: Player) => {
    const other: Player = seat === 1 ? 2 : 1
    const won = winner === seat
    const rotation = spots[seat].rotation
    return (
      <OverlayCard style={[styles.card, rotation % 360 !== 0 && { transform: [{ rotate: `${rotation}deg` }] }]}>
        {/* The dialogs' own header (@rific/dialogs), the icon beside the title, as every dialog's is (Jay, 2026-12-05), in the
        pack's title lettering (the wordmark's monospace) */}
        <DialogHeader icon={won ? 'trophy' : 'emoticon-sad-outline'} title={won ? 'YOU WIN!' : 'YOU LOSE!'} {...(won ? playerHeaderProps(playerColors, seat) : { color: fgMuted })} />
        <Text variant='bodyLarge' style={{ fontFamily: MONO_FONT }}>
          <Text style={{ color: playerColors.text[seat] }}>{scores[seat - 1]}</Text>
          <Text style={{ color: fgMuted }}> - </Text>
          <Text style={{ color: playerColors.text[other] }}>{scores[other - 1]}</Text>
        </Text>
        {/* The dialogs' action row, as in ConfirmDialog: Quit (outlined) on the left and Play Again (filled in
        the seat's color) on the right, side by side, wrapping to a stack only on a card too narrow for
        both. Side by side keeps the card short, leaving room in the half for that seat's unlock toasts
        (Jay, 2026-10-20). */}
        <View style={overlayActionStyles.actions}>
          <Button mode='outlined' onPress={onQuit} style={overlayActionStyles.actionButton} textColor={fg}>
            Quit
          </Button>
          <Button mode='contained' disabled={ready[seat] ?? false} onPress={() => requestPlayAgain(seat)} style={overlayActionStyles.actionButton} buttonColor={playerColors.fill[seat]} textColor={playerColors.onFill[seat]}>
            {ready[seat] ? 'Waiting…' : 'Play Again'}
          </Button>
        </View>
      </OverlayCard>
    )
  }

  return (
    <OverlayBackdrop>
      {SEATS.map((seat) => (
        <View key={seat} style={[styles.zone, seatHalfRect(spots[seat].zone, window.width, window.height, split), { backgroundColor: `${playerColors.fill[seat]}22`, borderColor: playerColors.fill[seat] }]} testID={`seat-result-${seat}`}>
          {renderCard(seat)}
        </View>
      ))}
    </OverlayBackdrop>
  )
}

const styles = StyleSheet.create({
  // Trimmed from the single card (smaller icon and title, tighter gaps), as Snake's per-seat card
  // is, so it fits half of a 667pt phone, and, turned a quarter for a sideways hold, its width fits
  // that half's height. The full width allowance (OverlayCard's maxWidth, 360), as ConfirmDialog's
  // card takes, so the action row has room to sit side by side: sized to its content the card would
  // be as narrow as one button and the row would wrap.
  card: { gap: 8, padding: 18, width: '100%' },
  // LightCycles' RoundOverDialog zones: each seat's half of the screen, up to the board's center line,
  // clipped at the edge so an extreme case crops instead of the two cards overlapping at the seam.
  // The padding keeps a full-width card off the half's dashed edge.
  zone: {
    alignItems: 'center',
    borderStyle: 'dashed',
    borderWidth: 3,
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 16,
    position: 'absolute'
  }
})
