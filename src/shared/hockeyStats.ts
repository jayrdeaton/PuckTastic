import { type AchievementDefinition, type AchievementTier, applyDayPlayed, applyResult, applyResultToBucket, applyWinStreak, type DayStreakState, DEFAULT_DAY_STREAK, DEFAULT_OUTCOME_RECORD, DEFAULT_WIN_STREAK, type OutcomeRecord, resultFor, type RoundResult, type WinStreakState } from '@tastic/achievements'
import type { Profile } from '@tastic/profile'

import { type ProfileRanking, rankProfiles } from '@/shared/PlayerRankings'

// The record every hockey keeps for a player (2026-12-05: moved here from Air Hockey's and Disc
// Hockey's statsEngine.ts and statsValidation.ts, the same code with each game's own counters beside
// it): its CPU and 2 Player results, goals, shutouts, best win margin and days played. A game's
// ProfileStats is this plus its own counters, and its StatsState that plus `profiles` and
// `firstGameResult`. The saved shapes are each game's, unchanged: its counters sit after
// bestWinMargin and before the day streak, as they always have.

export type HockeySeat = 1 | 2
export type HockeyDifficulty = 'easy' | 'medium' | 'hard'

export interface HockeyRecord extends DayStreakState {
  // The human is always seat 1 against the CPU. No draws (a match ends the moment a side reaches its
  // score to win), so `draws` stays 0; it rides along because applyResult keeps the whole record.
  vsCpu: OutcomeRecord & WinStreakState & { byDifficulty: Record<HockeyDifficulty, OutcomeRecord> }
  // Tallied by seat device-wide, by person in a profile's bucket (see bumpSeat).
  twoPlayer: { played: number; p1Wins: number; p2Wins: number }
  goals: { scored: number; conceded: number }
  shutouts: number
  bestWinMargin: number
}

// The device-wide stats: a bucket of the device's own, one per profile, and how the device's very
// first match went (seat 1's side).
export type HockeyStats<TBucket> = TBucket & { profiles: Record<string, TBucket>; firstGameResult: RoundResult | null }

// One finished match, as the stats layer sees it: built by the play screen the moment phase flips to
// 'gameOver', from state already on screen. A game's own MatchOutcome adds its counters.
export interface HockeyMatchOutcome {
  winner: HockeySeat
  // Final score, seat-indexed: [seat 1, seat 2].
  scores: [number, number]
}

export interface HockeyMatchContext {
  gameMode: 'twoPlayer' | 'vsCpu'
  aiDifficulty: HockeyDifficulty
  // Seat -> profile id, present only for seats with a saved profile selected. The CPU's seat never
  // has one, so against the CPU only the human's bucket is bumped.
  profileIds?: Partial<Record<HockeySeat, string>>
}

// A game's own counters after a match, from the bucket before it: `won` is whether `seat` won.
export type HockeyCounters<TBucket extends HockeyRecord> = (prev: TBucket, seat: HockeySeat, won: boolean) => Omit<TBucket, keyof HockeyRecord>

// ─── Defaults ───────────────────────────────────────────────────────────────

// A fresh bucket: the record zeroed, then the game's own counters (`counters`, zeroed by the
// caller), then the day streak. Every nested object is new on each call, so a game's
// DEFAULT_PROFILE_STATS and DEFAULT_STATS never share one (a shared reference is a standing
// invitation for a future in-place mutation to corrupt both at once).
export function createHockeyBucket<TCounters extends object>(counters: TCounters): HockeyRecord & TCounters {
  return {
    vsCpu: {
      ...DEFAULT_OUTCOME_RECORD,
      byDifficulty: { easy: { ...DEFAULT_OUTCOME_RECORD }, medium: { ...DEFAULT_OUTCOME_RECORD }, hard: { ...DEFAULT_OUTCOME_RECORD } },
      ...DEFAULT_WIN_STREAK
    },
    twoPlayer: { played: 0, p1Wins: 0, p2Wins: 0 },
    goals: { scored: 0, conceded: 0 },
    shutouts: 0,
    bestWinMargin: 0,
    ...counters,
    ...DEFAULT_DAY_STREAK
  }
}

// A fresh device-wide stats blob: a fresh bucket, no profiles yet, no first match.
export function createHockeyStats<TCounters extends object>(counters: TCounters): HockeyStats<HockeyRecord & TCounters> {
  const profiles: Record<string, HockeyRecord & TCounters> = {}
  return { ...createHockeyBucket(counters), profiles, firstGameResult: null }
}

// ─── Validation ─────────────────────────────────────────────────────────────
// Pure, so a game's statsValidation.ts stays testable without the store's AsyncStorage.

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function isValidOutcomeRecord(value: unknown): value is OutcomeRecord {
  if (!isRecord(value)) return false
  return typeof value.played === 'number' && typeof value.wins === 'number' && typeof value.losses === 'number' && typeof value.draws === 'number'
}

function isValidVsCpu(value: unknown): boolean {
  if (!isValidOutcomeRecord(value)) return false
  const v = value as Partial<HockeyRecord['vsCpu']>
  const byDifficulty = v.byDifficulty as Partial<Record<HockeyDifficulty, OutcomeRecord>> | undefined
  return typeof v.currentWinStreak === 'number' && typeof v.bestWinStreak === 'number' && isRecord(byDifficulty) && isValidOutcomeRecord(byDifficulty.easy) && isValidOutcomeRecord(byDifficulty.medium) && isValidOutcomeRecord(byDifficulty.hard)
}

function isValidTwoPlayer(value: unknown): boolean {
  if (!isRecord(value)) return false
  return typeof value.played === 'number' && typeof value.p1Wins === 'number' && typeof value.p2Wins === 'number'
}

function isValidGoals(value: unknown): boolean {
  if (!isRecord(value)) return false
  return typeof value.scored === 'number' && typeof value.conceded === 'number'
}

// A saved bucket: the record, and each of the game's own `counters` a number.
export function isValidHockeyBucket(value: unknown, counters: readonly string[]): boolean {
  if (!isRecord(value)) return false
  return isValidVsCpu(value.vsCpu) && isValidTwoPlayer(value.twoPlayer) && isValidGoals(value.goals) && typeof value.shutouts === 'number' && typeof value.bestWinMargin === 'number' && counters.every((counter) => typeof value[counter] === 'number') && typeof value.distinctDaysPlayed === 'number' && typeof value.currentDayStreak === 'number' && typeof value.bestDayStreak === 'number' && (value.lastPlayedDate === null || typeof value.lastPlayedDate === 'string')
}

// Saved stats: a valid bucket, every profile's bucket valid (none saved is fine: the shell's
// createGameStats backfills `profiles`), and a known first result.
export function isValidHockeyStats(value: unknown, isValidBucket: (value: unknown) => boolean): boolean {
  if (!isValidBucket(value)) return false
  const v = value as { profiles?: unknown; firstGameResult?: unknown }
  const profilesOk = v.profiles === undefined || (isRecord(v.profiles) && Object.values(v.profiles).every(isValidBucket))
  return profilesOk && (v.firstGameResult === null || v.firstGameResult === 'win' || v.firstGameResult === 'loss' || v.firstGameResult === 'draw')
}

// ─── A finished match ───────────────────────────────────────────────────────

// A match ends the moment one side reaches its score to win, so this is only ever 'win' or 'loss'.
// Routed through resultFor so the rule lives in one place.
export function seatResult(outcome: HockeyMatchOutcome, seat: HockeySeat): RoundResult {
  return resultFor(outcome.winner, seat)
}

// One seat's update, shared by the device-wide pass and each profile's bucket.
//
// `deviceWide` is not cosmetic: twoPlayer.p1Wins/p2Wins mean two different things. Device-wide
// they're a SEAT tally ("how often has seat 1 won"), the only well-defined framing on a shared
// device where seat 2 is a different person each match. In a profile's bucket they're that PERSON's
// own wins split by the seat they earned them from, so p1Wins + p2Wins is always their own win count
// regardless of where they sat.
function bumpSeat<TBucket extends HockeyRecord>(prev: TBucket, outcome: HockeyMatchOutcome, context: HockeyMatchContext, seat: HockeySeat, now: Date, deviceWide: boolean, counters: HockeyCounters<TBucket>): TBucket {
  const result = seatResult(outcome, seat)
  const won = result === 'win'
  const scored = outcome.scores[seat - 1]
  const conceded = outcome.scores[seat === 1 ? 1 : 0]

  const vsCpu =
    context.gameMode === 'vsCpu'
      ? {
          ...applyResult(prev.vsCpu, result),
          byDifficulty: applyResultToBucket(prev.vsCpu.byDifficulty, context.aiDifficulty, result) as Record<HockeyDifficulty, OutcomeRecord>,
          ...applyWinStreak(prev.vsCpu, result)
        }
      : prev.vsCpu

  const twoPlayer =
    context.gameMode === 'vsCpu'
      ? prev.twoPlayer
      : {
          played: prev.twoPlayer.played + 1,
          p1Wins: prev.twoPlayer.p1Wins + (deviceWide ? (outcome.winner === 1 ? 1 : 0) : seat === 1 && won ? 1 : 0),
          p2Wins: prev.twoPlayer.p2Wins + (deviceWide ? (outcome.winner === 2 ? 1 : 0) : seat === 2 && won ? 1 : 0)
        }

  // The record's fields, the game's counters, then the day streak: every key in the order the game
  // has always saved them. A cast, since TypeScript can't see the three parts make the whole bucket.
  return {
    vsCpu,
    twoPlayer,
    goals: { scored: prev.goals.scored + scored, conceded: prev.goals.conceded + conceded },
    // A shutout is a win where the loser never scored at all.
    shutouts: prev.shutouts + (won && conceded === 0 ? 1 : 0),
    bestWinMargin: won ? Math.max(prev.bestWinMargin, scored - conceded) : prev.bestWinMargin,
    ...counters(prev, seat, won),
    ...applyDayPlayed(prev, now)
  } as TBucket
}

// One finished match onto a game's stats: the device-wide totals from seat 1's side (the only
// well-defined framing on a shared device), each seated profile's own bucket from its seat, and
// whether the device's very first match was won. `now` is the game's (tests drive day boundaries).
export function applyHockeyMatch<TBucket extends HockeyRecord>(prev: HockeyStats<TBucket>, outcome: HockeyMatchOutcome, context: HockeyMatchContext, now: Date, defaultBucket: TBucket, counters: HockeyCounters<TBucket>): HockeyStats<TBucket> {
  const isFirstGameEver = prev.vsCpu.played + prev.twoPlayer.played === 0
  const firstGameResult = isFirstGameEver ? seatResult(outcome, 1) : prev.firstGameResult
  const base = bumpSeat<TBucket>(prev, outcome, context, 1, now, true, counters)

  let profiles = prev.profiles
  if (context.profileIds) {
    for (const seat of [1, 2] as HockeySeat[]) {
      const profileId = context.profileIds[seat]
      if (!profileId) continue
      profiles = { ...profiles, [profileId]: bumpSeat(profiles[profileId] ?? defaultBucket, outcome, context, seat, now, false, counters) }
    }
  }

  return { ...base, profiles, firstGameResult }
}

// ─── Reading the record ─────────────────────────────────────────────────────

export function getOverallTotals(stats: Pick<HockeyRecord, 'vsCpu' | 'twoPlayer'>): { played: number; wins: number; losses: number } {
  const twoPlayerWins = stats.twoPlayer.p1Wins + stats.twoPlayer.p2Wins
  return {
    played: stats.vsCpu.played + stats.twoPlayer.played,
    wins: stats.vsCpu.wins + twoPlayerWins,
    losses: stats.vsCpu.losses + (stats.twoPlayer.played - twoPlayerWins)
  }
}

// One profile's bucket seen as a whole stats blob, so the same achievement predicates read it
// unchanged. firstGameResult is never read through this view: the one achievement that touches it
// is scope:'device'.
export function getProfileStatsView<TBucket>(profileStats: TBucket): HockeyStats<TBucket> {
  const profiles: Record<string, TBucket> = {}
  return { ...profileStats, profiles, firstGameResult: null }
}

// Every saved profile's record in this game, most wins first (see the shared rankProfiles). A
// profile with nothing recorded yet still appears at played: 0, so a new one shows up at once.
export function getProfileRankings(profiles: Profile[], profileStats: Record<string, Pick<HockeyRecord, 'vsCpu' | 'twoPlayer'>>): ProfileRanking[] {
  return rankProfiles(profiles, (profileId) => {
    const bucket = profileStats[profileId]
    return bucket ? getOverallTotals(bucket) : { played: 0, wins: 0, losses: 0 }
  })
}

// ─── Achievements ───────────────────────────────────────────────────────────

const DIFFICULTIES: readonly HockeyDifficulty[] = ['easy', 'medium', 'hard']
const DIFFICULTY_TIER: Record<HockeyDifficulty, AchievementTier> = { easy: 'bronze', medium: 'silver', hard: 'gold' }
const DIFFICULTY_LABEL: Record<HockeyDifficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }

// Beat the CPU once on each difficulty (beat_cpu_easy, _medium, _hard), under the game's own
// titles. Three different predicates, not one value against three thresholds: hand-written, and with
// no `progress`, since "40% of the way to beating Hard once" isn't a meaningful fraction.
export function beatCpuFamily<TStats extends Pick<HockeyRecord, 'vsCpu'>>(titles: Record<HockeyDifficulty, string>): AchievementDefinition<TStats>[] {
  return DIFFICULTIES.map((difficulty) => ({
    id: `beat_cpu_${difficulty}`,
    title: titles[difficulty],
    description: `Beat the CPU on ${DIFFICULTY_LABEL[difficulty]} difficulty.`,
    tier: DIFFICULTY_TIER[difficulty],
    icon: 'robot',
    isUnlocked: (stats: TStats) => stats.vsCpu.byDifficulty[difficulty].wins >= 1
  }))
}
