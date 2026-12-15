import type { GameIconProps } from '@tastic/shell'
import Svg, { Circle, G } from 'react-native-svg'

// A disc: the seat's color with a white knob ring (the goalie with a second ring), as the board draws
// them.
function IconDisc({ cx, cy, color, goalie = false }: { cx: number; cy: number; color: string; goalie?: boolean }) {
  return (
    <G>
      <Circle cx={cx} cy={cy} r={112} fill={color} />
      <Circle cx={cx} cy={cy} r={42} fill='none' stroke='#F0F0F0' strokeWidth={14} />
      {goalie && <Circle cx={cx} cy={cy} r={78} fill='none' stroke='#F0F0F0' strokeWidth={10} />}
    </G>
  )
}

// Disc Hockey's icon, drawn here rather than from an Affinity export, and kept as is for now (Jay,
// 2026-12-15; if art comes later, it goes in art/icon.svg as the other games' icons): seat 2's
// triangle at the top, seat 1's at the bottom, each goalie nearest its own edge, and the puck between
// them.
export function GameIcon({ size, p1Color, p2Color }: GameIconProps) {
  return (
    <Svg width={size} height={size} viewBox='0 0 1024 1024'>
      <IconDisc cx={512} cy={150} color={p2Color} goalie />
      <IconDisc cx={290} cy={360} color={p2Color} />
      <IconDisc cx={734} cy={360} color={p2Color} />
      <IconDisc cx={290} cy={664} color={p1Color} />
      <IconDisc cx={734} cy={664} color={p1Color} />
      <IconDisc cx={512} cy={874} color={p1Color} goalie />
      <Circle cx={512} cy={512} r={80} fill='#0F0F0F' />
      <Circle cx={512} cy={512} r={72} fill='none' stroke='#F0F0F0' strokeWidth={16} />
    </Svg>
  )
}
