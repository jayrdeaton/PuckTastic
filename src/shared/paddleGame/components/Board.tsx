import { useAutoPaperTheme } from '@rific/auto-paper'
import { DashPathEffect, Group, Line, Rect, RoundedRect, vec } from '@shopify/react-native-skia'
import { Disc, ObstacleRect } from '@tastic/sprites/shapes'
import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { cancelAnimation, Easing, SharedValue, useAnimatedReaction, useDerivedValue, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'

import { BoardCanvas } from '@/shared/BoardCanvas'
import { useDrawnPoint } from '@/shared/motion/useMotionReducer'
import { BoardLayout, Brick } from '@/shared/paddleGame/types'
import { sameBrickField } from '@/shared/paddleGame/utils/board'

export interface BoardProps {
  board: BoardLayout
  // Where the ball and paddles are drawn, on the UI thread (useGameState's `drawn`: the ball, player
  // 1's paddle, player 2's, [x, y] each). A tick that only moves them doesn't render (see
  // useMotionReducer).
  drawn: SharedValue<number[]>
  // Whether the ball waits for a serve (any phase but 'live'), for its pulse. A shared value, not the
  // phase: a prop that changes at every serve and every point rendered the board then, and Skia's
  // re-record held the drawing for 2 to 4 frames on an LG Stylo 6, freezing a paddle under a moving
  // finger right as the ball was served (2026-12-03).
  waiting: SharedValue<boolean>
  // Perimeter top/bottom walls - see game.tsx's isDesktopWeb. On a phone (native or mobile web)
  // they'd sit redundantly right against the device's own physical edge, which already reads as the
  // boundary; only desktop web, with no such edge, gets them drawn.
  showWalls: boolean
  // The brick field's layout. Which bricks are broken comes from brokenBricks, so a brick breaking
  // doesn't render the board: see the memo below.
  bricks: Brick[]
  brokenBricks: SharedValue<boolean[]>
  // Solo/Brickbreaker: no second paddle (see below), and the far edge renders as a solid wall -
  // unconditionally, unlike showWalls above, since without it the new bounce-instead-of-score
  // behavior at that edge would be inexplicable to the player.
  soloMode: boolean
  // Whether the court is turned (a tall window): its canvas can't be opaque then (see BoardCanvas).
  turned: boolean
}

// Solo's far wall on a touch screen: a thin line just inside the court's far edge, where the puck
// bounces, a little stronger than the dashed center line.
const FAR_LINE_WIDTH = 2

// Memoized: a render of the play screen that changes nothing here (a bounce's sound, a brick breaking:
// see brokenBricks) skips the board, and with it Skia recording the whole scene again. Each of those
// re-records held the JS thread for 5 to 40 ms on an LG Stylo 6, and froze the ball for 3 or 4 frames
// until Skia's mapper for the new scene started (2026-11-29).
export default memo(Board, (prev, next) => (Object.keys(next) as (keyof BoardProps)[]).every((key) => prev[key] === next[key] || (key === 'bricks' && sameBrickField(prev.bricks, next.bricks))))

// One brick of the field, drawn until it's broken: a plain Rect, as @tastic/sprites' ObstacleRect draws
// one, since its opacity takes no shared value.
function BrickRect({ brick, index, broken, color }: { brick: Brick; index: number; broken: SharedValue<boolean[]>; color: string }) {
  const opacity = useDerivedValue(() => (broken.value[index] ? 0 : 1))
  return <Rect x={brick.x} y={brick.y} width={brick.width} height={brick.height} color={color} opacity={opacity} />
}

function Board({ board, drawn, waiting, showWalls, bricks, brokenBricks, soloMode, turned }: BoardProps) {
  const { x, y, width, height, wallThickness, ballRadius, paddleWidth, paddleHeight } = board
  const { colors: themeColors, dark } = useAutoPaperTheme()

  // Retro-vector palette, same convention as the games this was cloned from: the board's own
  // structure (walls/centerline) is a literal black/white-by-appearance neutral, not a themed
  // color, since it's scaffolding rather than a gameplay signal - a player's own paddle color is the
  // only saturated color on screen. The puck is Air Hockey's black disc with a white ring.
  const wallColor = dark ? '#FFFFFF' : '#000000'
  const centerLineColor = dark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.25)'
  const farLineColor = dark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)'
  const p1Color = themeColors.primary
  const p2Color = themeColors.secondary

  // A gentle "not live yet" breathe during the pre-game/post-point pause - plain and static once
  // play is actually live. The whole puck pulses, not just its ring as Air Hockey's does, since a
  // white ring alone doesn't show on a light theme. Started and stopped on the UI thread as `waiting`
  // changes, so neither needs a render of the board.
  const idlePulseT = useSharedValue(0)
  useAnimatedReaction(
    () => waiting.value,
    (now, before) => {
      if (now === before) return
      if (now) {
        idlePulseT.value = 0
        idlePulseT.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true)
      } else {
        cancelAnimation(idlePulseT)
        idlePulseT.value = 0
      }
    }
  )
  const ballOpacity = useDerivedValue(() => (waiting.value ? 0.5 + idlePulseT.value * 0.5 : 1))

  // ~0.3x paddleWidth corner radius, per the design spec - a small, subtle round rather than a
  // fully pill-shaped bar.
  const paddleCornerRadius = paddleWidth * 0.3

  // Each moving piece is drawn around (0, 0) inside a Group that puts it where it's drawn now.
  const ballTransform = useDrawnPoint(drawn, 0)
  const p1Transform = useDrawnPoint(drawn, 1)
  const p2Transform = useDrawnPoint(drawn, 2)

  return (
    <View style={styles.container}>
      <BoardCanvas background={dark ? '#000000' : '#FFFFFF'} turned={turned}>
        {/* Dashed center line at board.centerX - Pong has no "own half" clamp the way AirHockey's
            solid centerline implied (see clampPaddleY in utils/board.ts, which spans the FULL board
            height for both paddles), so this is purely a classic-Pong visual cue, not a rule
            boundary. */}
        <Line p1={vec(board.centerX, y)} p2={vec(board.centerX, y + height)} color={centerLineColor} strokeWidth={2}>
          <DashPathEffect intervals={[10, 10]} />
        </Line>

        {/* Perimeter top/bottom walls - desktop web only, see BoardProps' showWalls doc comment. */}
        {showWalls && (
          <>
            <Rect x={x - wallThickness} y={y - wallThickness} width={width + wallThickness * 2} height={wallThickness} color={wallColor} />
            <Rect x={x - wallThickness} y={y + height} width={width + wallThickness * 2} height={wallThickness} color={wallColor} />
          </>
        )}

        {/* Solo/Brickbreaker's far wall - unconditional (not gated by showWalls above), since it
            replaces P2's own edge/paddle rather than being a cosmetic desktop-web extra: without it
            the far edge would look identical to a normal scoring edge and the new bounce behavior
            there would make no visual sense. Where the other walls are drawn (desktop web) it's one
            of them; on a touch screen, where the screen's own edges are the side walls, it's a thin
            line in the court markings' color (Jay, 2026-11-07: the full wall read as a giant black
            line across the top of a phone). */}
        {soloMode && (showWalls ? <ObstacleRect x={x + width} y={y - wallThickness} width={wallThickness} height={height + wallThickness * 2} color={wallColor} /> : <Rect x={x + width - FAR_LINE_WIDTH} y={y} width={FAR_LINE_WIDTH} height={height} color={farLineColor} />)}

        {/* Bricks - destructible: each one is drawn until brokenBricks says it's broken (see
            BrickRect), so a brick breaking doesn't render the board. Same fleet idiom AirHockey/
            BoxHockey use for their own (permanent) Obstacle arrays, reusing the neutral wallColor
            rather than a separate palette. */}
        {bricks.map((b, i) => (
          <BrickRect key={`${b.x}-${b.y}`} brick={b} index={i} broken={brokenBricks} color={wallColor} />
        ))}

        {/* Paddles - bars, not discs (see BoardLayout's own paddleWidth/paddleHeight doc comment in
            types/index.ts): each only ever moves on Y, drawn centered on its paddle's Y at its fixed
            board.paddleX[player]. P2 doesn't exist in solo - see soloMode above. */}
        <Group transform={p1Transform}>
          <RoundedRect x={-paddleWidth / 2} y={-paddleHeight / 2} width={paddleWidth} height={paddleHeight} r={paddleCornerRadius} color={p1Color} />
        </Group>
        {!soloMode && (
          <Group transform={p2Transform}>
            <RoundedRect x={-paddleWidth / 2} y={-paddleHeight / 2} width={paddleWidth} height={paddleHeight} r={paddleCornerRadius} color={p2Color} />
          </Group>
        )}

        {/* The ball, drawn as a puck (PuckTastic's paddle games): Air Hockey's flat black puck with
            a white ring, so it reads on either theme, softly pulsing while waiting to go live. The
            physics still call it the ball. */}
        <Group transform={ballTransform}>
          <Disc x={0} y={0} radius={ballRadius} color='#000000' ringColor='#FFFFFF' opacity={ballOpacity} />
        </Group>
      </BoardCanvas>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 }
})
