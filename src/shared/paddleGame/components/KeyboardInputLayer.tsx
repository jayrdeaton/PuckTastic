import { useKeySteering } from '@/shared/keySteering'
import { ControlScheme, Player } from '@/shared/paddleGame/types'
import { type BoardTurn, screenToLocalVector } from '@/shared/screenVector'

export interface KeyboardInputLayerProps {
  enabled: boolean
  humanPlayers: Player[]
  controlScheme: Record<Player, ControlScheme>
  // How far the court is turned on the screen: a tall window stands it on end.
  rotation: BoardTurn
  // The court's short side, in local px: a held key crosses it in KEY_CROSS_MS.
  courtHeight: number
  // Where each paddle is now (the live state's, useGameState's `live`), which a held key nudges from. A
  // getter, not a prop: a physics tick that only moves the paddles doesn't render.
  paddleY: (player: Player) => number
  onPaddleTargetY: (player: Player, y: number) => void
}

// A paddle slides one way. In a wide window that's up and down; in a tall one, where the court stands
// on end, it's left and right, and Up and Down still work there too (up is left), since the How to Play
// card and each seat's phrase name those two keys.
export default function KeyboardInputLayer({ enabled, humanPlayers, controlScheme, rotation, courtHeight, paddleY, onPaddleTargetY }: KeyboardInputLayerProps) {
  useKeySteering({
    enabled,
    humanPlayers,
    controlScheme,
    onSteer: (player, moved) => {
      const along = screenToLocalVector(moved.x, moved.y, rotation).y || (rotation === 0 ? 0 : moved.y)
      if (along !== 0) onPaddleTargetY(player, paddleY(player) + along * courtHeight)
    }
  })
  return null
}
