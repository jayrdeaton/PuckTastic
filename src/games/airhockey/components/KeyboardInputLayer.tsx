import { ControlScheme, Player } from '@/games/airhockey/types'
import { useKeySteering } from '@/shared/keySteering'
import { type BoardTurn, screenToLocalVector } from '@/shared/screenVector'

export interface KeyboardInputLayerProps {
  enabled: boolean
  humanPlayers: Player[]
  controlScheme: Record<Player, ControlScheme>
  // How far the rink is turned on the screen: a wide window lies it on its side.
  rotationDeg: BoardTurn
  // The rink's short side, in local px: a held key crosses it in KEY_CROSS_MS.
  tableWidth: number
  // Where each mallet is now (the live state's, useGameState's `live`), which held keys nudge from. A
  // getter, not a prop: a physics tick that only moves the mallets doesn't render.
  paddlePos: () => Record<Player, { x: number; y: number }>
  onPaddleTarget: (player: Player, x: number, y: number) => void
}

// Up on the keyboard is up on the screen, for both seats, however the rink is turned. It used to steer
// by the rink's own axes, so on a computer, where the rink lies on its side, Up went right and Left went
// up (Jay, 2026-12-30: "The keys dont even map correctly and its next to impossible to control").
export default function KeyboardInputLayer({ enabled, humanPlayers, controlScheme, rotationDeg, tableWidth, paddlePos, onPaddleTarget }: KeyboardInputLayerProps) {
  useKeySteering({
    enabled,
    humanPlayers,
    controlScheme,
    onSteer: (player, moved) => {
      const { x, y } = screenToLocalVector(moved.x, moved.y, rotationDeg)
      const at = paddlePos()[player]
      onPaddleTarget(player, at.x + x * tableWidth, at.y + y * tableWidth)
    }
  })
  return null
}
