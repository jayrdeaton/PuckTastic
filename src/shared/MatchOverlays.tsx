import { DialogHeader, overlayActionStyles, OverlayBackdrop, OverlayCard, useOverlayCardColors } from '@rific/dialogs'
import { Button } from '@rific/feedback-press'
import { MONO_FONT } from '@tastic/hud'
import { memo, ReactNode, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from 'react-native-paper'

import { ConfirmDialog } from '@/shared/matchChrome'
import { playerHeaderProps, usePlayerColors } from '@/shared/playerColors'
import { useGoodMoment } from '@/shared/reviewPrompt'

// What every two-seat match shows over its board, one copy since 2026-12-05 (Jay: the hockeys'
// repeated code shared, matching Box Hockey's look and feel): the colored score line, Quit Match?
// and Paused, and the vs CPU Game Over card. Box Hockey, Air Hockey, Disc Hockey and the paddle
// games each wrote their own copy until then, and Disc Hockey's card said "You Win!" or "CPU Wins!"
// where the others say "Wins!" in the winner's color. 2 Player's cards, one per seat, are
// SeatResultCards.

type Seat = 1 | 2

// The score in each seat's color, "3 - 2", for the dialogs and the card. Memoized on the score and
// colors, so the memoized dialogs (shared/matchChrome.ts) skip the renders play makes.
export function useScoreLine(scores: readonly [number, number] | readonly number[]): ReactNode {
  const { fgMuted } = useOverlayCardColors()
  const { text } = usePlayerColors()
  const [first, second] = scores
  return useMemo(
    () => (
      <>
        <Text style={{ color: text[1] }}>{first}</Text>
        <Text style={{ color: fgMuted }}> - </Text>
        <Text style={{ color: text[2] }}>{second}</Text>
      </>
    ),
    [first, second, text, fgMuted]
  )
}

export interface MatchDialogsProps {
  scoreLine: ReactNode
  // Quit Match?, from the back chip or a system back mid-match (useQuitConfirmation, useBackBlock).
  confirmVisible: boolean
  onQuit: () => void
  onCancel: () => void
  // Paused, after the app comes back from the background mid-match (useBackgroundPause).
  paused: boolean
  onResume: () => void
}

// Quit Match? and Paused, upright over any board. Quit from either is the back block's quit
// (useBackBlock's), which gets past the block a plain safeBack would be stopped by.
export const MatchDialogs = memo(function MatchDialogs({ scoreLine, confirmVisible, onQuit, onCancel, paused, onResume }: MatchDialogsProps) {
  return (
    <>
      <ConfirmDialog visible={confirmVisible} title='Quit Match?' message={scoreLine} confirmLabel='Quit' cancelLabel='Cancel' icon='alert-circle-outline' destructive={false} onConfirm={onQuit} onCancel={onCancel} />
      <ConfirmDialog visible={paused} title='Paused' message={scoreLine} confirmLabel='Resume' cancelLabel='Quit' icon='pause-circle-outline' destructive={false} onConfirm={onResume} onCancel={onQuit} />
    </>
  )
})

export interface VsCpuResultCardProps {
  winner: Seat
  scoreLine: ReactNode
  onPlayAgain: () => void
  onQuit: () => void
  // Under the title (the paddle games name the winner there).
  children?: ReactNode
}

// The vs CPU Game Over card (Box Hockey's): the dialogs' own header, a trophy beside "Wins!" in the winner's
// color, as every dialog's header is (Jay, 2026-12-05: the compact header on the result cards too), the score,
// then Quit (outlined) and Play Again (filled in the loser's color) side by side on the dialogs' action row,
// as ConfirmDialog's (Jay, 2026-10-20).
export function VsCpuResultCard({ winner, scoreLine, onPlayAgain, onQuit, children }: VsCpuResultCardProps) {
  const { fg: cardFg } = useOverlayCardColors()
  const playerColors = usePlayerColors()
  const loser: Seat = winner === 1 ? 2 : 1
  // Beating the CPU counts toward asking for a rating; losing to it doesn't.
  useGoodMoment(winner === 1)
  return (
    <OverlayBackdrop style={styles.backdrop}>
      <OverlayCard style={styles.card}>
        <DialogHeader icon='trophy' title='Wins!' {...playerHeaderProps(playerColors, winner)} />
        {children}
        <Text variant='bodyLarge' style={{ fontFamily: MONO_FONT }}>
          {scoreLine}
        </Text>
        <View style={overlayActionStyles.actions}>
          <Button mode='outlined' onPress={onQuit} style={overlayActionStyles.actionButton} textColor={cardFg}>
            Quit
          </Button>
          <Button mode='contained' onPress={onPlayAgain} style={overlayActionStyles.actionButton} buttonColor={playerColors.fill[loser]} textColor={playerColors.onFill[loser]}>
            Play Again
          </Button>
        </View>
      </OverlayCard>
    </OverlayBackdrop>
  )
}

const styles = StyleSheet.create({
  backdrop: { paddingHorizontal: 24 },
  card: { width: '100%' }
})
