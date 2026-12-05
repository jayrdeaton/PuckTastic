import { Toaster } from '@rific/toaster'
import { type ReactNode, useCallback } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { type EdgeInsets, SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'

import { SEAT_TOAST_STACKS } from '@/shared/useUnlockToasts'

/** Where one 2 Player seat's toasts go: the half of the window that's theirs, and the angle they read it at (180 for the far seat face to
 * face, 0 otherwise). */
export interface SeatToastSpot {
  rotation: 0 | 180
  zone: 'bottom' | 'left' | 'right' | 'top'
}

/** Where the two seats' halves meet, in window points: the board's own center, so each half ends on the board's center line rather than
 * the window's middle. A board is laid out inside the safe area, so its center line sits off the window's middle (Paddles' court line on
 * an iPhone 18 Pro is 14pt below it), and the halves used to split the window there (Jay, 2026-12-05: "split there"). */
export interface SeatSplit {
  x: number
  y: number
}

/** One seat's half of the window, ending at `split`: face to face along its y, side by side along its x. */
export function seatHalfRect(zone: SeatToastSpot['zone'], width: number, height: number, split: SeatSplit) {
  switch (zone) {
    case 'bottom':
      return { height: height - split.y, left: 0, top: split.y, width }
    case 'top':
      return { height: split.y, left: 0, top: 0, width }
    case 'left':
      return { height, left: 0, top: 0, width: split.x }
    case 'right':
      return { height, left: split.x, top: 0, width: width - split.x }
  }
}

/** 2 Player's unlock toasts: one @rific/toaster Toaster per seat (its `stack`, SEAT_TOAST_STACKS), each laid in that seat's half of the
 * screen and turned to face them, so each player reads their own toasts the right way up, on their own side: at their end of the table face
 * to face, and on their own half side by side (Jay, 2026-10-20: three toasts for one player and one for the other are two stacks, one on each
 * side). The app's main Toaster keeps every other toast. Mounted on the game screen in 2 Player; each Toaster draws nothing until its stack
 * has a toast. */
export function SeatToasters({ split, spots }: { split: SeatSplit; spots: Record<1 | 2, SeatToastSpot> }) {
  return (
    <>
      <SeatToaster split={split} spot={spots[1]} stack={SEAT_TOAST_STACKS[1]} />
      <SeatToaster split={split} spot={spots[2]} stack={SEAT_TOAST_STACKS[2]} />
    </>
  )
}

function SeatToaster({ split: { x, y }, spot: { rotation, zone }, stack }: { split: SeatSplit; spot: SeatToastSpot; stack: string }) {
  // Inside the Toaster's own Portal, so the frame is drawn over the screen only while the stack has toasts.
  const renderFrame = useCallback(
    (toasts: ReactNode) => (
      <SeatFrame rotation={rotation} split={{ x, y }} stack={stack} zone={zone}>
        {toasts}
      </SeatFrame>
    ),
    [rotation, stack, x, y, zone]
  )
  // The main Toaster's settings (_layout.tsx), plus keyboardAware off: the keyboard rises from the screen's own bottom, not a turned frame's.
  return <Toaster clearButton={null} historyButton={null} keyboardAware={false} limit={1} renderFrame={renderFrame} stack={stack} />
}

// The edge each half shares with the other one, which has no safe-area inset of its own.
const INNER_EDGE: Record<SeatToastSpot['zone'], keyof EdgeInsets> = { bottom: 'top', left: 'right', right: 'left', top: 'bottom' }

// A frame turned 180 has its own top at the window's bottom and its own left at the window's right, so the window's insets swap edges.
function frameInsetsFor(insets: EdgeInsets, rotation: SeatToastSpot['rotation']): EdgeInsets {
  return rotation === 180 ? { bottom: insets.top, left: insets.right, right: insets.left, top: insets.bottom } : insets
}

// One half of the window (to the board's center line), turned to `rotation` about its own center, with the safe-area insets of the window edges it touches moved onto its
// own edges, so the stack sits at its seat's edge clear of the notch or home indicator there. Lets touches through, so only the toasts take
// them.
function SeatFrame({ children, rotation, split, stack, zone }: SeatToastSpot & { children: ReactNode; split: SeatSplit; stack: string }) {
  const window = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const rect = seatHalfRect(zone, window.width, window.height, split)
  const frameInsets = frameInsetsFor({ ...insets, [INNER_EDGE[zone]]: 0 }, rotation)
  return (
    <View pointerEvents='box-none' style={[styles.frame, { ...rect, transform: [{ rotate: `${rotation}deg` }] }]} testID={`${stack}-frame`}>
      <SafeAreaInsetsContext.Provider value={frameInsets}>{children}</SafeAreaInsetsContext.Provider>
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { position: 'absolute' }
})
