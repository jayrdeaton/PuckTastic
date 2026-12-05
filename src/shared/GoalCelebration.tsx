import { Circle, Group, Line, Path, Rect, Skia, SkPath, vec } from '@shopify/react-native-skia'
import { computeGoalWedges } from '@tastic/physics'
import { CelebrationRings } from '@tastic/sprites/shapes'
import { useEffect, useMemo } from 'react'
import { Easing, interpolateColor, SharedValue, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'

import { GOAL_LINE_STROKE_WIDTH } from '@/shared/rink/constants'

// Box Hockey's goal celebration, every hockey's since 2026-12-05 (Jay: the hockeys' repeated code
// shared, matching Box Hockey's look and feel; Air Hockey and Disc Hockey had only the rings). On a
// goal, all at once and over within the goal pause (src/shared/matchTiming.ts):
// - a translucent wash over the field in the scored-on side's color, a punch, not a whiteout;
// - that goal's line, posts and crease flashing white and back;
// - three rings spreading from the goal mouth (@tastic/sprites' CelebrationRings);
// - the scorer's own crease sweeping a highlight through every score wedge it has earned, the newest
//   blinking three times before it settles;
// - the puck fading out while a burst of shards flies from where it went in (usePuckDeparture for
//   the board's own puck, the shards here).
// Skia nodes for inside a board's canvas, drawn over the pieces. Only a board imports this file: it
// loads Skia, which the web has only once a board has loaded CanvasKit.

export const GOAL_BOARD_FLASH_PEAK_OPACITY = 0.22
export const GOAL_BOARD_FLASH_DECAY_MS = 350
// The scored-on crease's light-up, over its own always-present tint: bright enough to read as lit,
// short of a flat disc that would hide the wedges under it.
export const GOAL_CREASE_FLASH_PEAK_OPACITY = 0.85
// The wedge sweep: each earned wedge flashes in turn, GOAL_WEDGE_FLASH_STEP_MS apart, the whole
// stagger capped at GOAL_WEDGE_SWEEP_BUDGET_MS so a long sweep (first to 10, 9 steps) compresses; the
// newest blinks GOAL_WEDGE_FLASH_FINAL_BLINKS times over GOAL_WEDGE_FLASH_FINAL_MS. Worst case about
// 900 ms.
export const GOAL_WEDGE_FLASH_STEP_MS = 50
export const GOAL_WEDGE_SWEEP_BUDGET_MS = 250
export const GOAL_WEDGE_FLASH_SEG_MS = 150
export const GOAL_WEDGE_FLASH_FINAL_MS = 650
export const GOAL_WEDGE_FLASH_FINAL_BLINKS = 3
// The puck's departure: still there for the first beat, then fading while its shards fly out to
// PUCK_BURST_MAX_DIST_RATIO puck radii.
export const PUCK_SCORE_FADE_DELAY_MS = 150
export const PUCK_SCORE_FADE_MS = 300
export const PUCK_BURST_DURATION_MS = 500
export const PUCK_BURST_SHARD_COUNT = 8
export const PUCK_BURST_MAX_DIST_RATIO = 4

// The gap between score wedges, degrees (the shared rink's and Box Hockey's ScoreWedges).
const WEDGE_GAP_DEG = 5

type GoalEnd = 'top' | 'bottom'

// The puck's departure, for the board to fade its own puck by (opacity) and to hand GoalCelebration
// (burst). Back to a whole puck when the goal is cleared for the next round.
export function usePuckDeparture(lastScoredGoal: GoalEnd | null): { opacity: SharedValue<number>; burst: SharedValue<number> } {
  const opacity = useSharedValue(1)
  const burst = useSharedValue(0)
  useEffect(() => {
    if (lastScoredGoal === null) {
      opacity.value = 1
      burst.value = 0
      return
    }
    opacity.value = withDelay(PUCK_SCORE_FADE_DELAY_MS, withTiming(0, { duration: PUCK_SCORE_FADE_MS, easing: Easing.in(Easing.quad) }))
    burst.value = 0
    burst.value = withDelay(PUCK_SCORE_FADE_DELAY_MS, withTiming(1, { duration: PUCK_BURST_DURATION_MS, easing: Easing.out(Easing.cubic) }))
  }, [lastScoredGoal]) // eslint-disable-line react-hooks/exhaustive-deps
  return { opacity, burst }
}

export interface GoalCelebrationProps {
  // Which goal the puck went into ('top' is player 2's), null between goals.
  lastScoredGoal: GoalEnd | null
  // Already counting this goal.
  scores: readonly number[]
  scoreToWin: number
  // The field, the goal mouth's ends (absolute x) and the goal's width (the crease is a half disc as
  // wide as the goal, on the goal line).
  x: number
  y: number
  width: number
  height: number
  goalLeft: number
  goalRight: number
  goalWidth: number
  posts: readonly { x: number; y: number; radius: number; player: 1 | 2 }[]
  puckRadius: number
  // Where the puck went in, the shards' center.
  scoredAt: { x: number; y: number } | null
  burst: SharedValue<number>
  p1Color: string
  p2Color: string
}

export function GoalCelebration({ lastScoredGoal, scores, scoreToWin, x, y, width, height, goalLeft, goalRight, goalWidth, posts, puckRadius, scoredAt, burst, p1Color, p2Color }: GoalCelebrationProps) {
  const goalCX = x + width / 2
  const creaseRadius = goalWidth / 2
  // The scored-on side's color: the goal at the top is player 2's.
  const celebColor = lastScoredGoal === 'top' ? p2Color : p1Color
  const celebCY = lastScoredGoal === 'top' ? y : y + height

  const boardFlashO = useSharedValue(0)
  const edgeFlashT = useSharedValue(0)
  useEffect(() => {
    if (lastScoredGoal === null) return
    boardFlashO.value = GOAL_BOARD_FLASH_PEAK_OPACITY
    boardFlashO.value = withTiming(0, { duration: GOAL_BOARD_FLASH_DECAY_MS, easing: Easing.out(Easing.quad) })
    edgeFlashT.value = 1
    edgeFlashT.value = withTiming(0, { duration: GOAL_BOARD_FLASH_DECAY_MS, easing: Easing.out(Easing.quad) })
  }, [lastScoredGoal]) // eslint-disable-line react-hooks/exhaustive-deps
  const edgeFlashColor = useDerivedValue(() => interpolateColor(edgeFlashT.value, [0, 1], [celebColor, '#FFFFFF']))

  // The scorer's own crease (the far end from the goal just scored on). scores already counts this
  // goal, so its newest wedge is scores[scorer - 1] - 1.
  const scorer: 1 | 2 | null = lastScoredGoal === 'top' ? 1 : lastScoredGoal === 'bottom' ? 2 : null
  const newestWedge = scorer !== null ? scores[scorer - 1] - 1 : -1
  const stepMs = newestWedge > 0 ? Math.min(GOAL_WEDGE_FLASH_STEP_MS, GOAL_WEDGE_SWEEP_BUDGET_MS / newestWedge) : 0
  const wedgeClockMs = useSharedValue(0)
  useEffect(() => {
    if (lastScoredGoal === null || newestWedge < 0) return
    const totalMs = newestWedge * stepMs + GOAL_WEDGE_FLASH_FINAL_MS
    wedgeClockMs.value = 0
    wedgeClockMs.value = withTiming(totalMs, { duration: totalMs, easing: Easing.linear })
  }, [lastScoredGoal]) // eslint-disable-line react-hooks/exhaustive-deps

  const creaseFill = useMemo(() => {
    if (lastScoredGoal === null) return null
    const r = creaseRadius
    const top = lastScoredGoal === 'top'
    return Skia.PathBuilder.Make()
      .addArc({ x: goalCX - r, y: (top ? y : y + height) - r, width: r * 2, height: r * 2 }, top ? 0 : 180, 180)
      .close()
      .detach()
  }, [lastScoredGoal, creaseRadius, goalCX, y, height])
  // The scorer's wedges: player 1's crease at the bottom (base angle 180), player 2's at the top (0).
  const wedges = useMemo(() => {
    if (scorer === null) return [] as SkPath[]
    const r = creaseRadius
    const cy = scorer === 1 ? y + height : y
    return computeGoalWedges(scoreToWin, scorer === 1 ? 180 : 0).map(({ startAngle, sweepAngle }) =>
      Skia.PathBuilder.Make()
        .addArc({ x: goalCX - r, y: cy - r, width: r * 2, height: r * 2 }, startAngle + WEDGE_GAP_DEG / 2, sweepAngle - WEDGE_GAP_DEG)
        .detach()
    )
  }, [scorer, scoreToWin, creaseRadius, goalCX, y, height])

  if (lastScoredGoal === null) return null
  const lineY = lastScoredGoal === 'top' ? y : y + height
  const scoredOn = lastScoredGoal === 'top' ? 2 : 1
  const shardR = puckRadius * 0.35
  const shardDist = puckRadius * PUCK_BURST_MAX_DIST_RATIO

  return (
    <>
      <Group opacity={boardFlashO}>
        <Rect x={x} y={y} width={width} height={height} color={celebColor} />
      </Group>

      <Group opacity={edgeFlashT}>
        {creaseFill && <Path path={creaseFill} color={edgeFlashColor} opacity={GOAL_CREASE_FLASH_PEAK_OPACITY} />}
        <Line p1={vec(x, lineY)} p2={vec(goalLeft, lineY)} color={edgeFlashColor} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
        <Line p1={vec(goalRight, lineY)} p2={vec(x + width, lineY)} color={edgeFlashColor} strokeWidth={GOAL_LINE_STROKE_WIDTH} />
        {posts
          .filter((post) => post.player === scoredOn)
          .map((post, i) => (
            <Circle key={i} cx={post.x} cy={post.y} r={post.radius} color={edgeFlashColor} />
          ))}
      </Group>

      <CelebrationRings x={goalCX} y={celebCY} color={celebColor} baseRadius={puckRadius} maxExpansionRadius={goalWidth * 0.85} triggerKey={lastScoredGoal} />

      {scorer !== null &&
        newestWedge >= 0 &&
        wedges.slice(0, newestWedge + 1).map((path, i) => {
          const newest = i === newestWedge
          return <WedgeFlash key={i} path={path} clockMs={wedgeClockMs} startMs={i * stepMs} durationMs={newest ? GOAL_WEDGE_FLASH_FINAL_MS : GOAL_WEDGE_FLASH_SEG_MS} peakOpacity={newest ? 1 : 0.65} color={scorer === 1 ? p1Color : p2Color} blinkCount={newest ? GOAL_WEDGE_FLASH_FINAL_BLINKS : undefined} />
        })}

      {scoredAt && Array.from({ length: PUCK_BURST_SHARD_COUNT }, (_, i) => <PuckShard key={i} cx={scoredAt.x} cy={scoredAt.y} angleRad={(i / PUCK_BURST_SHARD_COUNT) * Math.PI * 2} maxDist={shardDist} radius={shardR} color={celebColor} progress={burst} />)}
    </>
  )
}

// One wedge's flash in the sweep, on the sweep's one clock: its own window (startMs, durationMs)
// within it. The color goes to white and back, so it reads as brighter, not just more opaque over
// itself. With blinkCount (the newest wedge) it blinks that many times, each dimmer, before settling.
function WedgeFlash({ path, clockMs, startMs, durationMs, peakOpacity, color, blinkCount }: { path: SkPath; clockMs: SharedValue<number>; startMs: number; durationMs: number; peakOpacity: number; color: string; blinkCount?: number }) {
  const raw = useDerivedValue(() => {
    const t = (clockMs.value - startMs) / durationMs
    if (t < 0 || t >= 1) return 0
    return blinkCount ? Math.abs(Math.sin(t * Math.PI * blinkCount)) * (1 - t) : (1 - t) * (1 - t)
  })
  const flashColor = useDerivedValue(() => interpolateColor(raw.value, [0, 1], [color, '#FFFFFF']))
  const flashOpacity = useDerivedValue(() => raw.value * peakOpacity)
  return (
    <Group opacity={flashOpacity}>
      <Path path={path} style='stroke' strokeWidth={2.5} strokeCap='round' color={flashColor} />
    </Group>
  )
}

// One shard of the puck's burst, flying out at its own angle from where the puck went in, shrinking
// and fading to nothing as the burst ends.
function PuckShard({ cx, cy, angleRad, maxDist, radius, color, progress }: { cx: number; cy: number; angleRad: number; maxDist: number; radius: number; color: string; progress: SharedValue<number> }) {
  const shardCx = useDerivedValue(() => cx + Math.cos(angleRad) * maxDist * progress.value)
  const shardCy = useDerivedValue(() => cy + Math.sin(angleRad) * maxDist * progress.value)
  const shardR = useDerivedValue(() => radius * (1 - progress.value * 0.6))
  const shardO = useDerivedValue(() => 1 - progress.value)
  return <Circle cx={shardCx} cy={shardCy} r={shardR} color={color} opacity={shardO} />
}
