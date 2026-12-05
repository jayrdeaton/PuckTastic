import { AchievementDefinition as BaseAchievementDefinition, DayStreakState, OutcomeRecord, RoundResult, WinStreakState } from '@tastic/achievements'

import type { ControlScheme } from '@/shared/controlScheme'
import type { FrictionLevel as IceFrictionLevel } from '@/shared/ice'
import type { GoalSide, PuckState, RinkLayout } from '@/shared/rink/types'

export type Player = 1 | 2

// A seat's desktop input: the mouse or a key cluster (see the shared controlScheme.ts).
export type { ControlScheme }

// Dramatically simpler than BoxHockey's turn/faceoff/coinFlip machine - the puck and both
// paddles are always live simultaneously ('live'), a goal pauses briefly for a re-serve
// ('goalScored') then returns to 'live', with no possession/turn concept at all. 'idle' is the
// serve beat with the puck already on its spot: before the opening serve, and after a puck that
// came to rest behind a goal line is re-served (see useGameState's TICK).
export type GamePhase = 'idle' | 'live' | 'goalScored' | 'gameOver'

export type GameMode = 'twoPlayer' | 'vsCpu'

export type AiDifficulty = 'easy' | 'medium' | 'hard'

// Per-round puck deceleration tier, the hockeys' shared ice (src/shared/ice.ts): see
// FRICTION_LEVELS in constants/game.ts and stepPhysics in utils/physics.ts, where it's applied as
// frictionFactor = FRICTION_LEVELS[level] ** dt.
export type FrictionLevel = IceFrictionLevel

// Per-round puck radius tier, as a fraction of the board's short (goal) edge - see
// PUCK_SIZE_RATIOS in constants/game.ts. Puck size doubles as a difficulty tier: a bigger puck
// also widens the goal to match (goal width is DERIVED from puck+paddle radii - see
// GOAL_OPEN_FRACTION - not an independent ratio).
export type PuckSizeLevel = 'small' | 'medium' | 'large'

// Per-round paddle (mallet) radius tier, same short-edge-fraction convention as PuckSizeLevel -
// see PADDLE_SIZE_RATIOS in constants/game.ts. New relative to BoxHockey: the paddle now
// physically collides with the puck (see applyPaddleCollision in utils/physics.ts), so its size
// is a real gameplay knob, not just cosmetic.
export type PaddleSizeLevel = 'small' | 'medium' | 'large'

// Air Hockey's own settings, under its own store key (redux/settingsSlice.ts). Seat 2 and the
// pack-wide settings (Lock Orientation, Edge Guard) are the shell's.
export interface Settings {
  scoreToWin: number
  aiDifficulty: AiDifficulty
  // Same toggle as BoxHockey's Settings.rink, and the same geometry (see computeBoardLayout in
  // utils/board.ts, which takes it as its own `rink` parameter). On: rounded outer corners and a
  // real pocket behind each goal to skate around in (plus the one-way door guarding it), reaching
  // into the safe-area insets so the goal lines stay at the safe-area edge. Neither the corners nor
  // the pocket's boundary are drawn; the puck can just go there, all the way to the device's own
  // physical edge. Off: square corners and a permeable goal line at the safe-area edge, with no
  // depth behind it. On by default.
  rink: boolean
  friction: FrictionLevel
  puckSize: PuckSizeLevel
  paddleSize: PaddleSizeLevel
  // Web-only per-seat picker (see PlayerSetupPanel's ControlSchemePicker usage) - which physical
  // input drives each seat's paddle. 'mouse' (the default) keeps using TouchInputLayer's own drag
  // input unchanged; any KeyScheme routes that seat's paddle through KeyboardInputLayer instead.
  // Up/Down/Left/Right always drive local Y-/Y+/X-/X+ directly, the SAME absolute direction for
  // both seats (not flipped per player's own facing/goal side) - matches how any shared-screen
  // local-multiplayer game's controls read (screen-relative, not "forward" relative to each
  // player), and is the only convention that stays consistent for two people sitting side by side
  // sharing one keyboard, both looking at the same (possibly board-rotated) screen.
  controlScheme: Record<Player, ControlScheme>
}

// The rink's own shapes are shared with Disc Hockey (src/shared/rink, moved out of here 2026-12-03).
export type { GoalAxis, GoalPost, GoalSide, Obstacle, PuckState } from '@/shared/rink/types'

// Air Hockey's rink: the shared rink plus its mallets' radius. Board/physics/AI all work in the
// shared canonical LOCAL space (always as if the device were face-to-face portrait: player 1 defends
// the local bottom, player 2 the local top - see playerGoalSide); the play screen turns the whole
// rink and its input by +90 when goalAxis is 'horizontal'.
export interface BoardLayout extends RinkLayout {
  paddleRadius: number
}

// A paddle's vx/vy are DERIVED each physics tick from how far its position moved since the last
// tick (see computePaddleVelocity in utils/physics.ts) - never driven directly by input. Needed
// only so applyPaddleCollision can impart a moving paddle's own motion onto the puck.
export interface PaddleState {
  x: number
  y: number
  vx: number
  vy: number
  // What holds the mallet (Jay, 2026-12-03): 'held' follows its target exactly (a finger, keys, the
  // CPU); 'reaching' races to a finger put down away from it (PADDLE_RECALL_SPEED); 'free' slides on
  // its own, let go of, and the puck knocks it (PADDLE_MASS_RATIO). Absent reads as 'held'.
  grip?: PaddleGrip
}

export type PaddleGrip = 'held' | 'reaching' | 'free'

export type PaddleStates = Record<Player, PaddleState>

export interface GameState {
  phase: GamePhase
  scores: [number, number]
  puck: PuckState
  paddles: PaddleStates
  lastScoredGoal: GoalSide | null
  // Bumped on every TICK where stepPhysics reports a wall/goalpost/corner bounce - an ever-
  // incrementing counter (not a plain boolean) so game.tsx's own bounce SFX/haptic effect gets a
  // reliable "did a NEW bounce just happen" edge to key off of, the same reason BoxHockey's
  // identical bounceCount exists: a boolean alone can't tell "just became true" apart from
  // "already was true a tick ago" across renders.
  bounceCount: number
  // Same "counter + kind" shape as bounceCount above, ported from BoxHockey unchanged - bumped
  // whenever the puck struck the invisible one-way goal-mouth door (see physics.ts's goalDoorHit).
  // Drives Board.tsx's goal-door flash; never resets between rounds, so that effect diffs against
  // a ref rather than expecting a return to 0.
  goalDoorHitCount: number
  lastGoalDoorSide: GoalSide | null
  // The pocket whose door the puck has already hit since it last went fully behind that goal line,
  // or null. A puck rattling between the door and the pocket's back wall hits the door on every lap,
  // and only the first hit of each visit counts toward goalDoorHitCount (see useGameState's TICK).
  pocketDoorHit: GoalSide | null
  // Whether the puck has moved since it was last placed at rest (the opening faceoff at center, a
  // faceoff after a goal, a stranded puck re-served): false until a paddle first strikes it. The
  // back and settings chips stay up until then (Jay, 2026-11-07: time to back out before play starts),
  // since 'live' starts the moment a goal's faceoff puck lands, at rest.
  puckInPlay: boolean
}

// ─── Stats & achievements ───────────────────────────────────────────────────
// Tier, unlock-map and definition types come from @tastic/achievements; the shapes below are
// AirHockey's own.
export type { AchievementTier, UnlockedAchievementsState } from '@tastic/achievements'
export type AchievementDefinition = BaseAchievementDefinition<StatsState>

export type MatchRecord = OutcomeRecord

// The human is always seat 1 in vsCpu mode. A draw is impossible (a match ends the instant one
// side reaches scoreToWin), so `draws` stays 0 forever - it rides along because
// @tastic/achievements' applyResult maintains the whole quadruple.
export interface VsCpuStats extends OutcomeRecord, WinStreakState {
  byDifficulty: Record<AiDifficulty, MatchRecord>
}

// Tallied by SEAT, not by person - so this deliberately isn't an OutcomeRecord.
export interface TwoPlayerStats {
  played: number
  p1Wins: number
  p2Wins: number
}

export interface GoalTotals {
  scored: number
  conceded: number
}

export interface ProfileStats extends DayStreakState {
  vsCpu: VsCpuStats
  twoPlayer: TwoPlayerStats
  goals: GoalTotals
  shutouts: number
  bestWinMargin: number
  // Cumulative one-way goal-door hits (see GameState's own goalDoorHitCount) - the puck rattling
  // the door instead of going in. Already tracked during play, so it costs nothing to persist.
  goalDoorHits: number
}

export interface StatsState extends ProfileStats {
  profiles: Record<string, ProfileStats>
  firstGameResult: RoundResult | null
}
