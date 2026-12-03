import { useAutoPaperTheme } from '@rific/auto-paper'
import { Circle, Group, Line, Path, Skia, vec } from '@shopify/react-native-skia'
import { CelebrationRings, Disc } from '@tastic/sprites/shapes'
import { memo, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { cancelAnimation, Easing, SharedValue, useAnimatedReaction, useDerivedValue, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'

import { BoardLayout, GoalSide, Player } from '@/games/dischockey/types'
import { discOwner, discRole } from '@/games/dischockey/utils/board'
import { BoardCanvas } from '@/shared/BoardCanvas'
import { CoinFlip } from '@/shared/CoinFlip'
import { useDrawnPoint } from '@/shared/motion/useMotionReducer'
import { RinkMarkings } from '@/shared/rink/RinkMarkings'

// The aim, written by the flick input on the UI thread (see TouchInputLayer): [held (0 or 1), the
// disc's index, where the finger went down x and y, where it is now x and y].
export const AIM_FIELDS = 6

export interface BoardProps {
  board: BoardLayout
  // Where the pieces are drawn, on the UI thread: the puck, then the six discs, [x, y] each.
  drawn: SharedValue<number[]>
  aim: SharedValue<number[]>
  // Who may flick now (0 for nobody), for the turn cue: a shared value, so the turn passing
  // mid-slide (the Eager setting) doesn't render the board.
  mover: SharedValue<number>
  // How much of the shot clock is left (1 to 0, 0 when none runs): a ring drains around the moving
  // side's discs.
  shotClock: SharedValue<number>
  scores: [number, number]
  scoreToWin: number
  lastScoredGoal: GoalSide | null
  goalDoorHitCount: number
  lastGoalDoorSide: GoalSide | null
  // The coin flip before the first goal: waiting for its tap, then playing, landing on `firstPlayer`.
  coinFlipAwaiting: boolean
  coinFlipPlaying: boolean
  firstPlayer: Player
  showWalls: boolean
}

// Memoized: a render of the play screen that changes nothing here (a bounce's sound, the turn
// passing) skips the board, and with it Skia recording the scene again.
export default memo(Board)

const DISC_INDEXES = [0, 1, 2, 3, 4, 5]

function Board({ board, drawn, aim, mover, shotClock, scores, scoreToWin, lastScoredGoal, goalDoorHitCount, lastGoalDoorSide, coinFlipAwaiting, coinFlipPlaying, firstPlayer, showWalls }: BoardProps) {
  const { x, y, width, height, puckRadius, discRadius } = board
  const { colors: themeColors, dark } = useAutoPaperTheme()
  const wallColor = dark ? '#FFFFFF' : '#000000'
  const lineColor = dark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.25)'
  const centerLineColor = dark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)'
  const seatColor: Record<Player, string> = { 1: themeColors.primary, 2: themeColors.secondary }

  // The turn cue: a ring breathing around each disc of the side that may flick, running only while
  // somebody may.
  const pulse = useSharedValue(0)
  useAnimatedReaction(
    () => mover.value !== 0,
    (waiting, was) => {
      if (waiting === was) return
      if (waiting) {
        pulse.value = 0
        pulse.value = withRepeat(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.sin) }), -1, true)
      } else {
        cancelAnimation(pulse)
        pulse.value = 0
      }
    }
  )
  const p1CueOpacity = useDerivedValue(() => (mover.value === 1 ? 0.35 + pulse.value * 0.55 : 0))
  const p2CueOpacity = useDerivedValue(() => (mover.value === 2 ? 0.35 + pulse.value * 0.55 : 0))

  // The shot clock: a ring outside the turn cue, from the top clockwise, draining as time runs out.
  const clockRadius = discRadius + 10
  const clockRing = useMemo(
    () =>
      Skia.PathBuilder.Make()
        .addArc({ x: -clockRadius, y: -clockRadius, width: clockRadius * 2, height: clockRadius * 2 }, -90, 359.9)
        .detach(),
    [clockRadius]
  )
  const p1ClockOpacity = useDerivedValue(() => (mover.value === 1 && shotClock.value > 0 ? 0.9 : 0))
  const p2ClockOpacity = useDerivedValue(() => (mover.value === 2 && shotClock.value > 0 ? 0.9 : 0))

  const puckTransform = useDrawnPoint(drawn, 0)
  const discTransforms = [useDrawnPoint(drawn, 1), useDrawnPoint(drawn, 2), useDrawnPoint(drawn, 3), useDrawnPoint(drawn, 4), useDrawnPoint(drawn, 5), useDrawnPoint(drawn, 6)]

  // The flick being aimed: the chosen disc ringed, and a line from it the way the finger is swiping.
  const aimOpacity = useDerivedValue(() => (aim.value[0] === 1 ? 1 : 0))
  const aimFrom = useDerivedValue(() => {
    const index = aim.value[1] + 1
    return vec(drawn.value[index * 2], drawn.value[index * 2 + 1])
  })
  const aimTo = useDerivedValue(() => {
    const index = aim.value[1] + 1
    const dx = aim.value[4] - aim.value[2]
    const dy = aim.value[5] - aim.value[3]
    const distance = Math.hypot(dx, dy)
    const length = Math.min(distance * 1.4, discRadius * 4)
    const fx = drawn.value[index * 2]
    const fy = drawn.value[index * 2 + 1]
    return distance < 1 ? vec(fx, fy) : vec(fx + (dx / distance) * length, fy + (dy / distance) * length)
  })
  const aimColor = useDerivedValue(() => (aim.value[1] < 3 ? seatColor[1] : seatColor[2]))

  const celebCY = lastScoredGoal === 'top' ? y : y + height
  const celebColor = lastScoredGoal === 'top' ? seatColor[2] : seatColor[1]
  const inCoinFlip = coinFlipAwaiting || coinFlipPlaying

  return (
    <View style={styles.container}>
      <BoardCanvas background={dark ? '#000000' : '#FFFFFF'} turned={false}>
        <RinkMarkings board={board} scores={scores} scoreToWin={scoreToWin} goalDoorHitCount={goalDoorHitCount} lastGoalDoorSide={lastGoalDoorSide} showWalls={showWalls} p1Color={seatColor[1]} p2Color={seatColor[2]} wallColor={wallColor} lineColor={lineColor} centerLineColor={centerLineColor} />

        {/* The aim line, under the pieces. */}
        <Group opacity={aimOpacity}>
          <Line p1={aimFrom} p2={aimTo} color={aimColor} strokeWidth={4} strokeCap='round' />
        </Group>

        {/* The discs: each side's in its seat's color, a white ring for a knob, the goalie with a
            second ring. The turn cue breathes around the side that may flick. */}
        {DISC_INDEXES.map((index) => {
          const owner = discOwner(index)
          return (
            <Group key={index} transform={discTransforms[index]}>
              <Group opacity={owner === 1 ? p1CueOpacity : p2CueOpacity}>
                <Circle cx={0} cy={0} r={discRadius + 5} style='stroke' strokeWidth={3} color={seatColor[owner]} />
              </Group>
              <Group opacity={owner === 1 ? p1ClockOpacity : p2ClockOpacity}>
                <Path path={clockRing} style='stroke' strokeWidth={3} strokeCap='round' start={0} end={shotClock} color={wallColor} />
              </Group>
              <Circle cx={0} cy={0} r={discRadius} color={seatColor[owner]} />
              <Circle cx={0} cy={0} r={discRadius * 0.38} style='stroke' strokeWidth={2.5} color='#FFFFFF' />
              {discRole(index) === 'goalie' && <Circle cx={0} cy={0} r={discRadius * 0.7} style='stroke' strokeWidth={2} color='#FFFFFF' />}
            </Group>
          )
        })}

        {/* The chosen disc's ring while a flick is aimed. */}
        <Group opacity={aimOpacity}>
          <Circle c={aimFrom} r={discRadius + 6} style='stroke' strokeWidth={3} color={wallColor} />
        </Group>

        {/* The puck, hidden while the coin flip stands in for it. */}
        {!inCoinFlip && (
          <Group transform={puckTransform}>
            <Disc x={0} y={0} radius={puckRadius} color='#000000' ringColor='#FFFFFF' />
          </Group>
        )}

        {lastScoredGoal !== null && <CelebrationRings x={x + width / 2} y={celebCY} color={celebColor} baseRadius={puckRadius} maxExpansionRadius={board.goalWidth * 0.85} triggerKey={lastScoredGoal} />}

        {/* The coin flip, over everything: it spins at center ice and shrinks into the puck. */}
        <CoinFlip awaitingTap={coinFlipAwaiting} playing={coinFlipPlaying} winner={firstPlayer} center={{ x: board.centerX, y: board.centerY }} landing={{ x: board.centerX, y: board.centerY }} puckRadius={puckRadius} p1Color={seatColor[1]} p2Color={seatColor[2]} wallColor={wallColor} />
      </BoardCanvas>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 }
})
