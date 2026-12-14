import { AchievementDefinition as BaseAchievementDefinition, DayStreakState, OutcomeRecord, RoundResult, WinStreakState } from '@tastic/achievements'

import type { FrictionLevel as IceFrictionLevel, MidSlideLevel } from '@/shared/ice'
import type { GoalSide, RinkLayout } from '@/shared/rink/types'

export type { GoalSide }

export type Player = 1 | 2

// Disc Hockey (2026-12-03): turn-based hockey, a puck and three discs a side. A side moves by
// flicking one of its own discs; everything slides and knocks about until it all stops, then it's
// the other side's turn. 'coinFlip' decides who moves first (only before the first goal); 'aiming'
// waits for the side to move (state.mover); 'simulating' runs until everything is at rest (or, with
// the Eager setting, until the other side flicks early); 'scored' is the beat after a goal before
// every disc goes back to formation.
export type GamePhase = 'coinFlip' | 'aiming' | 'simulating' | 'scored' | 'gameOver'

export type AiDifficulty = 'easy' | 'medium' | 'hard'

// How far everything glides (FRICTION_LEVELS and DISC_FRICTION_LEVELS in constants/game.ts), the
// hockeys' shared ice (src/shared/ice.ts).
export type FrictionLevel = IceFrictionLevel

// The puck's and the discs' radius tiers, as fractions of the rink's short edge (Air Hockey's puck
// and mallet sizes). Every disc is the same size, the goalie too (Jay, 2026-12-03).
export type PuckSizeLevel = 'small' | 'medium' | 'large'
export type DiscSizeLevel = 'small' | 'medium' | 'large'

// How slow everything has to be before the side waiting for its turn may flick early, without
// waiting for a full stop: Box Hockey's mid-slide play (Jay 2026-12-03), shared (src/shared/ice.ts).
export type EagerLevel = MidSlideLevel

// A player's control style, Box Hockey's controlScheme: Flick for now (swipe from a disc: it flies
// the way you swipe, harder the faster). Others may follow (Box Hockey's Stick, Pull and Push).
export type ShotStyle = 'flick'

export interface Settings {
  scoreToWin: number
  aiDifficulty: AiDifficulty
  // Rounded corners and a pocket behind each goal (the shared rink's), on by default. Nothing stops
  // behind a goal line: the puck and the discs are frictionless back there and drift out.
  rink: boolean
  friction: FrictionLevel
  puckSize: PuckSizeLevel
  discSize: DiscSizeLevel
  eager: EagerLevel
  // Seconds a person has to flick once it's their turn, 0 for no shot clock (the default, Jay
  // 2026-12-03). When it runs out the turn passes to the other side.
  shotClock: number
  controlScheme: Record<Player, ShotStyle>
}

// The shared rink plus the discs' radius.
export interface BoardLayout extends RinkLayout {
  discRadius: number
}

export interface Body {
  x: number
  y: number
  vx: number
  vy: number
}

// Six discs, three a side: player 1's at indexes 0 to 2 (goalie, left forward, right forward),
// player 2's at 3 to 5 (see discsOf).
export type DiscRole = 'goalie' | 'left' | 'right'

export interface GameState {
  phase: GamePhase
  scores: [number, number]
  // In 'aiming', the side to move; in 'simulating', the side that moved last.
  currentPlayer: Player
  // Who may flick right now: the side to move while aiming, the other side mid-slide once
  // everything is slow enough (the Eager setting), or nobody.
  mover: Player | null
  puck: Body
  discs: Body[]
  // Whose flick set each piece moving, the puck first and then the discs (physics.ts' TableState), for
  // own goals: the puck in your own net off your own flick. It was the side that flicked last until
  // 2026-12-14, so with Slap shot on, a late flick that missed took the blame for the other side's
  // shot going in.
  pushedBy: (Player | null)[]
  lastScoredGoal: GoalSide | null
  // Whether the last goal was an own goal (it still counts for the other side).
  lastGoalOwn: boolean
  // Counters the screen keys sounds off: a wall or post bounce, discs and the puck knocking.
  bounceCount: number
  knockCount: number
  goalDoorHitCount: number
  lastGoalDoorSide: GoalSide | null
  pocketDoorHit: GoalSide | null
  // Frames this slide has run, so one that somehow never settles still ends (MAX_SLIDE_FRAMES).
  slideFrames: number
  // Turns the shot clock has passed, so each turn is a new one to the clock and the CPU even when the
  // same side gets two in a row.
  shotClockPasses: number
  // This match, for stats: flicks taken and own goals put in, by side.
  shots: [number, number]
  ownGoals: [number, number]
}

// ─── Stats & achievements ───────────────────────────────────────────────────
export type { AchievementTier, UnlockedAchievementsState } from '@tastic/achievements'
export type AchievementDefinition = BaseAchievementDefinition<StatsState>

export type MatchRecord = OutcomeRecord
export type GameMode = 'twoPlayer' | 'vsCpu'

// The human is always seat 1 against the CPU. No draws (a match ends the moment a side reaches
// scoreToWin), so `draws` stays 0.
export interface VsCpuStats extends OutcomeRecord, WinStreakState {
  byDifficulty: Record<AiDifficulty, MatchRecord>
}

// Tallied by seat, not by person.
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
  // Flicks taken, and own goals put in (the puck into your own net on your own flick).
  shots: number
  ownGoals: number
  // Fewest flicks it took to win a match, 0 until a first win.
  fewestShotsWin: number
}

export interface StatsState extends ProfileStats {
  profiles: Record<string, ProfileStats>
  firstGameResult: RoundResult | null
}
