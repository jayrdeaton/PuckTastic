import { type Vec2 } from '@tastic/core/math'
import { type Direction, rampHeldKeyTilt, resolveHeldKeyTilt } from '@tastic/input'
import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'

import { type ControlScheme, resolveControlSchemeDirection } from '@/shared/controlScheme'

type Player = 1 | 2

// How long a held key takes to carry a paddle or mallet across the table's short side. By the table,
// not in pixels: at MAX_PADDLE_SPEED, which keys used to jump straight to, a tap threw a mallet a third
// of the way across a small window's table.
export const KEY_CROSS_MS = 600
// A press eases up to full speed, so a tap is a nudge; letting go stops nearly at once.
export const KEY_START_MS = 150
export const KEY_STOP_MS = 50
// A longer gap than this is a stalled page, not a held key.
const MAX_FRAME_MS = 42

const REST: Vec2 = { x: 0, y: 0 }

// The next frame's steering from the last one's: toward the held keys, at 0 (rest) to 1 (full speed). A
// turn straight back starts from rest, not from full speed the other way.
export function nextKeySteer(current: Vec2, held: Iterable<Direction>, dtMs: number): Vec2 {
  const wanted = resolveHeldKeyTilt(held)
  if (wanted.x === 0 && wanted.y === 0) return rampHeldKeyTilt(current, wanted, dtMs, KEY_STOP_MS)
  const reversing = current.x * wanted.x + current.y * wanted.y < 0
  return rampHeldKeyTilt(reversing ? REST : current, wanted, dtMs, KEY_START_MS)
}

export interface KeySteering {
  enabled: boolean
  humanPlayers: readonly Player[]
  controlScheme: Record<Player, ControlScheme>
  // Every frame a seat's keys move it: how far, in the screen's own directions (+x right, +y down), as
  // a share of the table's short side.
  onSteer: (player: Player, moved: Vec2) => void
}

// Held keys, for a paddle or mallet that moves as long as a key is down: on the web, on top of the
// pointer, which always works. A seat on 'mouse' has no keys. Its own animation frames, since a tick
// that only moves the paddles doesn't render. What a direction means on a turned board is the caller's
// (screenToLocalVector): Up is up on the screen for both seats, who sit side by side at one keyboard.
export function useKeySteering({ enabled, humanPlayers, controlScheme, onSteer }: KeySteering): void {
  const latest = useRef({ humanPlayers, controlScheme, onSteer })
  useEffect(() => {
    latest.current = { humanPlayers, controlScheme, onSteer }
  })

  useEffect(() => {
    if (!enabled || Platform.OS !== 'web') return

    const held: Record<Player, Set<Direction>> = { 1: new Set(), 2: new Set() }
    const steer: Record<Player, Vec2> = { 1: REST, 2: REST }

    const seatKey = (e: KeyboardEvent) => {
      const { humanPlayers, controlScheme } = latest.current
      for (const player of humanPlayers) {
        const direction = resolveControlSchemeDirection(e, controlScheme[player])
        if (direction) return { player, direction }
      }
      return null
    }
    const onDown = (e: KeyboardEvent) => {
      const key = seatKey(e)
      if (!key) return
      e.preventDefault()
      held[key.player].add(key.direction)
    }
    const onUp = (e: KeyboardEvent) => {
      const key = seatKey(e)
      if (key) held[key.player].delete(key.direction)
    }
    // Leaving the page loses the keyup, and the key would stay held for good.
    const onBlur = () => {
      held[1].clear()
      held[2].clear()
    }

    let last: number | null = null
    let frame = requestAnimationFrame(function step(now: number) {
      const dtMs = last === null ? 0 : Math.min(MAX_FRAME_MS, Math.max(0, now - last))
      last = now
      for (const player of latest.current.humanPlayers) {
        const { x, y } = (steer[player] = nextKeySteer(steer[player], held[player], dtMs))
        const share = dtMs / KEY_CROSS_MS
        if (x !== 0 || y !== 0) latest.current.onSteer(player, { x: x * share, y: y * share })
      }
      frame = requestAnimationFrame(step)
    })

    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [enabled])
}
