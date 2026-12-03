import { useEffect, useRef } from 'react'
import { cancelAnimation, Easing, type SharedValue, useSharedValue, withTiming } from 'react-native-reanimated'

// The shot clock (Jay, 2026-12-03, a loadout setting, off by default): `turn` names the person's turn
// it's running for (null when nobody's, so it stops), `seconds` how long they have (0 for no clock).
// A pause (a dialog, How to Play, the app in the background) stops it where it is, and it carries on
// from there; a new turn starts it full. When it runs out, `onExpire`. Returns how much of it is left
// (1 to 0, 0 when none runs), animated on the UI thread for the board to draw.
export function useShotClock(turn: string | null, seconds: number, paused: boolean, onExpire: () => void): SharedValue<number> {
  const left = useSharedValue(0)
  const onExpireRef = useRef(onExpire)
  const remainingRef = useRef(0)
  const turnRef = useRef<string | null>(null)
  useEffect(() => {
    onExpireRef.current = onExpire
  })

  useEffect(() => {
    const total = seconds * 1000
    if (turn === null || total <= 0) {
      turnRef.current = null
      cancelAnimation(left)
      left.set(0)
      return
    }
    if (turnRef.current !== turn) {
      turnRef.current = turn
      remainingRef.current = total
    }
    const remaining = remainingRef.current
    cancelAnimation(left)
    left.set(remaining / total)
    if (paused) return
    const startedAt = Date.now()
    left.set(withTiming(0, { duration: remaining, easing: Easing.linear }))
    const timer = setTimeout(() => onExpireRef.current(), remaining)
    return () => {
      clearTimeout(timer)
      remainingRef.current = Math.max(0, remaining - (Date.now() - startedAt))
    }
  }, [turn, seconds, paused, left])

  return left
}
