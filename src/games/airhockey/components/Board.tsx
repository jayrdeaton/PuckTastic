import { useAutoPaperTheme } from '@rific/auto-paper'
import { Circle, Group } from '@shopify/react-native-skia'
import { CelebrationRings, Disc } from '@tastic/sprites/shapes'
import { memo, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { cancelAnimation, Easing, SharedValue, useDerivedValue, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'

import { BoardLayout, GamePhase, GoalSide } from '@/games/airhockey/types'
import { BoardCanvas } from '@/shared/BoardCanvas'
import { useDrawnPoint } from '@/shared/motion/useMotionReducer'
import { RinkMarkings } from '@/shared/rink/RinkMarkings'

export interface BoardProps {
  board: BoardLayout
  // Where the puck and paddles are drawn, on the UI thread (useGameState's `drawn`: the puck, player
  // 1's paddle, player 2's, [x, y] each). A tick that only moves them doesn't render (see
  // useMotionReducer).
  drawn: SharedValue<number[]>
  phase: GamePhase
  scores: [number, number]
  scoreToWin: number
  lastScoredGoal: GoalSide | null
  // Same "counter + kind" shape as useGameState's own bounceCount - bumped whenever the puck
  // struck the invisible one-way goal-mouth door (see physics.ts's goalDoorHit). Drives the
  // goal-door flash below; never resets between rounds, so that effect diffs against a ref rather
  // than expecting a return to 0.
  goalDoorHitCount: number
  lastGoalDoorSide: GoalSide | null
  // Perimeter walls (all four sides, rink off only) - see game.tsx's isDesktopWeb. On a phone
  // (native or mobile web) they'd sit redundantly right against the device's own physical edge,
  // which already reads as the boundary; only desktop web, with no such edge, gets them.
  showWalls: boolean
  // Whether the rink is turned (a wide window): its canvas can't be opaque then (see BoardCanvas).
  turned: boolean
}

// Memoized: a render of the play screen that changes nothing here (a bounce's sound) skips the board,
// and with it Skia recording the whole scene again.
export default memo(Board)

function Board({ board, drawn, phase, scores, scoreToWin, lastScoredGoal, goalDoorHitCount, lastGoalDoorSide, showWalls, turned }: BoardProps) {
  const { x, y, width, height, puckRadius, paddleRadius } = board
  const goalCX = x + width / 2

  const { colors: themeColors, dark } = useAutoPaperTheme()

  // Retro-vector palette - same convention as BoxHockey/LightCycles: the board's own structure
  // (walls/goal lines) is a literal black/white-by-appearance neutral, not a themed color, since
  // it's scaffolding rather than a gameplay signal; a player's own puck/paddle/goal accents are
  // the only saturated color on screen.
  const wallColor = dark ? '#FFFFFF' : '#000000'
  const lineColor = dark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.25)'
  const centerLineColor = dark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)'
  const p1Color = themeColors.primary
  const p2Color = themeColors.secondary

  // ─── Puck ring pulse ────────────────────────────────────────────────────────
  // A gentle "not live yet" breathe during the pre-game/post-goal pause - plain white and static
  // once play is actually live, unlike BoxHockey's per-player-colored idle ring (there's no
  // "whose turn" concept here to color it by).
  const waiting = phase !== 'live'
  const idlePulseT = useSharedValue(0)
  useEffect(() => {
    if (waiting) {
      idlePulseT.value = 0
      idlePulseT.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true)
    } else {
      cancelAnimation(idlePulseT)
      idlePulseT.value = 0
    }
  }, [waiting]) // eslint-disable-line react-hooks/exhaustive-deps
  const ringOpacity = useDerivedValue(() => (waiting ? 0.55 + idlePulseT.value * 0.35 : 1))

  // ─── Goal celebration rings ─────────────────────────────────────────────────
  // Timing/opacity/stroke-width machinery (850/160/320ms stagger, 0.75 peak opacity, 2.5/2/1.5
  // stroke widths) now lives in @tastic/sprites' CelebrationRings - see its render usage below.
  const celebCY = lastScoredGoal === 'top' ? y : y + height
  const celebColor = lastScoredGoal === 'top' ? p2Color : p1Color

  const paddleRingRadius = paddleRadius * 0.35

  // Each moving piece is drawn at (0, 0) inside a Group that puts it where it's drawn now.
  const puckTransform = useDrawnPoint(drawn, 0)
  const p1Transform = useDrawnPoint(drawn, 1)
  const p2Transform = useDrawnPoint(drawn, 2)

  return (
    <View style={styles.container}>
      <BoardCanvas background={dark ? '#000000' : '#FFFFFF'} turned={turned}>
        {/* The rink's markings, shared with Disc Hockey (src/shared/rink/RinkMarkings.tsx). */}
        <RinkMarkings board={board} scores={scores} scoreToWin={scoreToWin} goalDoorHitCount={goalDoorHitCount} lastGoalDoorSide={lastGoalDoorSide} showWalls={showWalls} p1Color={p1Color} p2Color={p2Color} wallColor={wallColor} lineColor={lineColor} centerLineColor={centerLineColor} />

        {/* Paddles - a live, finger-controlled disc (unlike BoxHockey's swing-animated stick):
            position follows each tick's committed paddle, no aim/swing state to preview. A smaller,
            lighter inner ring gives it a "mallet knob" read. */}
        <Group transform={p1Transform}>
          <Circle cx={0} cy={0} r={paddleRadius} color={p1Color} />
          <Circle cx={0} cy={0} r={paddleRingRadius} style='stroke' strokeWidth={2.5} color='#FFFFFF' />
        </Group>
        <Group transform={p2Transform}>
          <Circle cx={0} cy={0} r={paddleRadius} color={p2Color} />
          <Circle cx={0} cy={0} r={paddleRingRadius} style='stroke' strokeWidth={2.5} color='#FFFFFF' />
        </Group>

        {/* Puck - flat black fill + a white ring that softly breathes while waiting to go live. */}
        <Group transform={puckTransform}>
          <Disc x={0} y={0} radius={puckRadius} color='#000000' ringColor='#FFFFFF' ringOpacity={ringOpacity} />
        </Group>

        {/* Celebration rings */}
        {lastScoredGoal !== null && <CelebrationRings x={goalCX} y={celebCY} color={celebColor} baseRadius={puckRadius} maxExpansionRadius={board.goalWidth * 0.85} triggerKey={lastScoredGoal} />}
      </BoardCanvas>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 }
})
