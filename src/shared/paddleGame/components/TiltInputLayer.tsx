import { trackInterfaceOrientation } from '@tastic/input/interface-orientation'
import { DeviceMotion } from 'expo-sensors'
import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'

import { TILT_UPDATE_INTERVAL_MS } from '@/shared/paddleGame/constants/game'
import { BoardLayout, GamePhase, Player } from '@/shared/paddleGame/types'
import { calibrateTiltBaseline, computeTiltTargetY, TiltBaseline } from '@/shared/paddleGame/utils/tiltInput'

export interface TiltInputLayerProps {
  player: Player
  // tiltControlActiveFor(...) && !paused && phase !== 'gameOver' - same `enabled` convention as
  // Touch/KeyboardInputLayer's own prop of the same name.
  enabled: boolean
  // For detecting a FRESH entry into 'live' (every serve, not just the first) as a recalibration
  // trigger - see the phase effect below.
  phase: GamePhase
  // The court's own drawn turn (the play screen's `rotation`): -90 in a tall window, 0 in a wide one.
  // Read fresh each sample, since an iPad turning mid-round changes it.
  rotation: 0 | -90
  board: BoardLayout
  // Where this player's paddle is headed now (useGameState's paddleTargetY), read at the moment
  // (re)calibration fires. A getter, not a prop: a physics tick that only moves the paddle doesn't
  // render (see useMotionReducer), so a rendered Y would be stale, as KeyboardInputLayer's is too.
  paddleY: (player: Player) => number
  // Whether this player has a finger down (TouchInputLayer), read on every sample. A getter for the
  // same reason: a sample that lands before the render that would carry the touch mustn't steer.
  touching: (player: Player) => boolean
  onPaddleTargetY: (player: Player, y: number) => void
}

// Additive on top of TouchInputLayer's own always-on drag input - never disables it, same
// "adds a method, never removes one" precedent KeyboardInputLayer already established (see that
// component's own doc comment). Native-only: expo-sensors never populates DeviceMotionMeasurement's
// own `rotation` field on web (confirmed against ExponentDeviceMotion.web.js - an explicit
// "TODO: Bacon: Can rotation be calculated?" left where it emits everything except that field), so
// there is no tilt signal to read there at all - mirrors KeyboardInputLayer's own Platform gate,
// just inverted (that component is web-only; this one is native-only).
//
// Two independent effects, mirroring KeyboardInputLayer's own split: one owns the sensor
// subscription's lifecycle, the other only watches `phase` to flag a recalibration.
//
// Steering follows the interface orientation (@tastic/input's trackInterfaceOrientation, on
// expo-screen-orientation), since the OS turns the interface on a tablet. A turn mid-round
// recalibrates where the paddle is, as a fresh serve does, so the paddle never jumps; steering stays
// within TILT_MAX_DEG of the serve's hold, well short of what turns the interface. Phones are always
// portrait.
//
// A finger on the screen has the paddle to itself (Jay, 2026-12-03): while it's down tilt writes
// nothing, and the first sample after it lifts recalibrates from where the finger left the paddle, so
// the paddle stays there until the phone is tilted. Before, tilt kept writing every sample from the
// serve's baseline, so the paddle flicked between the finger and the tilt's spot while a finger was
// down (a finger held still sends no moves, so tilt had it) and went back to the tilt's spot, the
// middle for a phone held steady since the serve, as the finger lifted.
export default function TiltInputLayer({ player, enabled, phase, rotation, board, paddleY, touching, onPaddleTargetY }: TiltInputLayerProps) {
  const latestRef = useRef({ player, rotation, board, paddleY, touching, onPaddleTargetY })
  useEffect(() => {
    latestRef.current = { player, rotation, board, paddleY, touching, onPaddleTargetY }
  })

  const baselineRef = useRef<TiltBaseline | null>(null)
  // Starts true so the very first sample after enabling calibrates rather than steers from a
  // baseline of {0, 0} - see the listener below, which never moves the paddle on a calibrating
  // sample.
  const needsCalibrationRef = useRef(true)

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return

    needsCalibrationRef.current = true
    DeviceMotion.setUpdateInterval(TILT_UPDATE_INTERVAL_MS)
    const interfaceOrientation = trackInterfaceOrientation()

    const subscription = DeviceMotion.addListener((measurement) => {
      const { rotation: sensorRotation } = measurement
      if (!sensorRotation) return
      const { player, rotation, board, paddleY, touching, onPaddleTargetY } = latestRef.current
      if (touching(player)) {
        needsCalibrationRef.current = true
        return
      }
      const orientation = interfaceOrientation.current(measurement.orientation)

      if (needsCalibrationRef.current || baselineRef.current?.orientation !== orientation) {
        baselineRef.current = calibrateTiltBaseline(sensorRotation.beta, sensorRotation.gamma, paddleY(player), orientation)
        needsCalibrationRef.current = false
        return
      }

      const y = computeTiltTargetY(sensorRotation.beta, sensorRotation.gamma, baselineRef.current, rotation, board.paddleMinY, board.paddleMaxY)
      onPaddleTargetY(player, y)
    })

    return () => {
      subscription.remove()
      interfaceOrientation.remove()
    }
  }, [enabled])

  const prevPhaseRef = useRef(phase)
  useEffect(() => {
    // Every fresh transition into 'live' - the initial serve (idle->live) AND every point's re-serve
    // (pointScored->live) - flags a recalibration, giving the player a natural moment to resettle
    // their grip between points, mirroring the game's own SERVE_PAUSE_MS pause rhythm.
    if (phase === 'live' && prevPhaseRef.current !== 'live') needsCalibrationRef.current = true
    prevPhaseRef.current = phase
  }, [phase])

  return null
}
