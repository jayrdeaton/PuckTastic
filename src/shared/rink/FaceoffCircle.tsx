import { Circle } from '@shopify/react-native-skia'

const RING_WIDTH = 1.5
// The center dot, as a share of the ring's radius.
const DOT_RADIUS_RATIO = 0.08

// A rink's faceoff circle at rest: a ring and its small center dot, in the player's color. Box Hockey draws its own,
// which pulse, light up and grow their dots during a face-off.
export function FaceoffCircle({ x, y, radius, color }: { x: number; y: number; radius: number; color: string }) {
  return (
    <>
      <Circle cx={x} cy={y} r={radius} style='stroke' strokeWidth={RING_WIDTH} color={color} />
      <Circle cx={x} cy={y} r={radius * DOT_RADIUS_RATIO} color={color} />
    </>
  )
}
