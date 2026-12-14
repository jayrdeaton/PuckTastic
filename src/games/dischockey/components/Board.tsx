import { useAutoPaperTheme } from '@rific/auto-paper'
import { Circle, Group, Path, Skia, vec } from '@shopify/react-native-skia'
import { Disc } from '@tastic/sprites/shapes'
import { memo, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { SharedValue, useAnimatedReaction, useDerivedValue, useSharedValue } from 'react-native-reanimated'

import { BoardLayout, GoalSide, Player } from '@/games/dischockey/types'
import { discOwner, discRole } from '@/games/dischockey/utils/board'
import { BoardCanvas } from '@/shared/BoardCanvas'
import { CoinFlip } from '@/shared/CoinFlip'
import { FLICK_ANCHOR_OPACITY, FlickAnchor } from '@/shared/FlickAnchor'
import { GoalCelebration, usePuckDeparture } from '@/shared/GoalCelebration'
import { useDrawnPoint } from '@/shared/motion/useMotionReducer'
import { Mallet } from '@/shared/rink/Mallet'
import { RinkMarkings } from '@/shared/rink/RinkMarkings'
import { startTurnPulse, stopTurnPulse, turnGlowColor, turnGlowRadius } from '@/shared/turnGlow'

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
  // Where the puck went in, while a goal is celebrated (the shared celebration's shards); null
  // otherwise.
  scoredAt: { x: number; y: number } | null
  goalDoorHitCount: number
  lastGoalDoorSide: GoalSide | null
  // The coin flip before the first goal: waiting for its tap, then playing, landing on `coinWinner`.
  // The coin reads its winner only as it starts to play, and the play screen hands player 1 outside
  // the coin flip, so the turn passing changes no prop here: each render makes Skia record the whole
  // scene again, 180 to 330 ms of the JS thread on an LG Stylo 6 (2026-12-14).
  coinFlipAwaiting: boolean
  coinFlipPlaying: boolean
  coinWinner: Player
  showWalls: boolean
}

// Memoized: a render of the play screen that changes nothing here (a bounce's sound, the turn
// passing) skips the board, and with it Skia recording the scene again.
export default memo(Board)

const DISC_INDEXES = [0, 1, 2, 3, 4, 5]

function Board({ board, drawn, aim, mover, shotClock, scores, scoreToWin, lastScoredGoal, scoredAt, goalDoorHitCount, lastGoalDoorSide, coinFlipAwaiting, coinFlipPlaying, coinWinner, showWalls }: BoardProps) {
  const { x, y, width, height, puckRadius, discRadius } = board
  const { colors: themeColors, dark } = useAutoPaperTheme()
  const wallColor = dark ? '#FFFFFF' : '#000000'
  const lineColor = dark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.25)'
  const centerLineColor = dark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)'
  const seatColor: Record<Player, string> = { 1: themeColors.primary, 2: themeColors.secondary }

  // The turn cue, Box Hockey's puck glow (src/shared/turnGlow.ts): a halo swelling and easing back
  // under each disc of the side that may flick, running only while somebody may. While a flick is
  // aimed only the chosen disc keeps it, holding still and a little bigger, as Box Hockey's puck does
  // while aimed: no outline and no aim line (Jay, 2026-12-05: Box Hockey's Flick draws neither).
  const glowColor = turnGlowColor(dark)
  const pulse = useSharedValue(0)
  useAnimatedReaction(
    () => mover.value !== 0,
    (waiting, was) => {
      if (waiting === was) return
      if (waiting) startTurnPulse(pulse)
      else stopTurnPulse(pulse)
    }
  )
  const aiming = useDerivedValue(() => aim.value[0] === 1)
  const waitingGlowR = useDerivedValue(() => turnGlowRadius(discRadius, pulse.value, false))
  const aimedGlowR = turnGlowRadius(discRadius, 0, true)
  const p1GlowOpacity = useDerivedValue(() => (mover.value === 1 && !aiming.value ? 1 : 0))
  const p2GlowOpacity = useDerivedValue(() => (mover.value === 2 && !aiming.value ? 1 : 0))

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

  // The disc being aimed, for its steady halo, and Box Hockey's faint marker where the finger went
  // down (src/shared/FlickAnchor.tsx).
  const aimOpacity = useDerivedValue(() => (aiming.value ? 1 : 0))
  const anchorOpacity = useDerivedValue((): number => (aiming.value ? FLICK_ANCHOR_OPACITY : 0))
  const anchorX = useDerivedValue(() => aim.value[2])
  const anchorY = useDerivedValue(() => aim.value[3])
  const aimFrom = useDerivedValue(() => {
    const index = aim.value[1] + 1
    return vec(drawn.value[index * 2], drawn.value[index * 2 + 1])
  })

  // Box Hockey's goal celebration (src/shared/GoalCelebration.tsx, 2026-12-05; only the rings until
  // then), with the puck fading as its shards fly.
  const puckDeparture = usePuckDeparture(lastScoredGoal)
  const inCoinFlip = coinFlipAwaiting || coinFlipPlaying

  return (
    <View style={styles.container}>
      <BoardCanvas background={dark ? '#000000' : '#FFFFFF'} turned={false}>
        <RinkMarkings board={board} scores={scores} scoreToWin={scoreToWin} goalDoorHitCount={goalDoorHitCount} lastGoalDoorSide={lastGoalDoorSide} showWalls={showWalls} p1Color={seatColor[1]} p2Color={seatColor[2]} wallColor={wallColor} lineColor={lineColor} centerLineColor={centerLineColor} />

        {/* The aimed disc's halo and the touch-down marker, under the pieces (as Box Hockey draws its
            phantom puck under the puck). */}
        <Group opacity={aimOpacity}>
          <Circle c={aimFrom} r={aimedGlowR} color={glowColor} />
        </Group>
        <FlickAnchor cx={anchorX} cy={anchorY} r={discRadius} opacity={anchorOpacity} />

        {/* The discs: each side's in its seat's color, a white ring for a knob, the goalie with a
            second ring. The turn cue's halo swells under the side that may flick. */}
        {DISC_INDEXES.map((index) => {
          const owner = discOwner(index)
          return (
            <Group key={index} transform={discTransforms[index]}>
              <Group opacity={owner === 1 ? p1GlowOpacity : p2GlowOpacity}>
                <Circle cx={0} cy={0} r={waitingGlowR} color={glowColor} />
              </Group>
              <Group opacity={owner === 1 ? p1ClockOpacity : p2ClockOpacity}>
                <Path path={clockRing} style='stroke' strokeWidth={3} strokeCap='round' start={0} end={shotClock} color={wallColor} />
              </Group>
              <Mallet radius={discRadius} color={seatColor[owner]} goalie={discRole(index) === 'goalie'} />
            </Group>
          )
        })}

        {/* The puck, hidden while the coin flip stands in for it. */}
        {!inCoinFlip && (
          <Group opacity={puckDeparture.opacity} transform={puckTransform}>
            <Disc x={0} y={0} radius={puckRadius} color='#000000' ringColor='#FFFFFF' />
          </Group>
        )}

        <GoalCelebration lastScoredGoal={lastScoredGoal} scores={scores} scoreToWin={scoreToWin} x={x} y={y} width={width} height={height} goalLeft={x + board.goalStart} goalRight={x + board.goalEnd} goalWidth={board.goalWidth} posts={board.goalPosts} puckRadius={puckRadius} scoredAt={scoredAt} burst={puckDeparture.burst} p1Color={seatColor[1]} p2Color={seatColor[2]} />

        {/* The coin flip, over everything: it spins at center ice and shrinks into the puck. */}
        <CoinFlip awaitingTap={coinFlipAwaiting} playing={coinFlipPlaying} winner={coinWinner} center={{ x: board.centerX, y: board.centerY }} landing={{ x: board.centerX, y: board.centerY }} puckRadius={puckRadius} p1Color={seatColor[1]} p2Color={seatColor[2]} wallColor={wallColor} />
      </BoardCanvas>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 }
})
