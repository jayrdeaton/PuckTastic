import { Circle } from '@shopify/react-native-skia'

// A hand piece on the rink, drawn at (0, 0) for a board to place: Air Hockey's mallets and Disc
// Hockey's discs, one drawing since 2026-12-05 (Jay: the hockeys' repeated code shared; Disc Hockey's
// knob ring was 0.38 of the radius where Air Hockey's was 0.35). A disc in its player's color with a
// white knob ring, and a goalie's second ring. Only a board imports this file: it loads Skia.

export const MALLET_KNOB_RATIO = 0.35
export const GOALIE_RING_RATIO = 0.7

export function Mallet({ radius, color, goalie = false }: { radius: number; color: string; goalie?: boolean }) {
  return (
    <>
      <Circle cx={0} cy={0} r={radius} color={color} />
      <Circle cx={0} cy={0} r={radius * MALLET_KNOB_RATIO} style='stroke' strokeWidth={2.5} color='#FFFFFF' />
      {goalie && <Circle cx={0} cy={0} r={radius * GOALIE_RING_RATIO} style='stroke' strokeWidth={2} color='#FFFFFF' />}
    </>
  )
}
