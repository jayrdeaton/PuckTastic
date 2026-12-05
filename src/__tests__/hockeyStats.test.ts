import { Profile } from '@tastic/profile'

import { applyHockeyMatch, beatCpuFamily, createHockeyBucket, createHockeyStats, getOverallTotals, getProfileRankings, getProfileStatsView, type HockeyMatchContext, type HockeyMatchOutcome, type HockeyRecord, type HockeyStats, isValidHockeyBucket, isValidHockeyStats } from '@/shared/hockeyStats'

// The record every hockey keeps (src/shared/hockeyStats.ts, 2026-12-05): defaults, validation, a match
// onto it, reading it back, and the beat-the-CPU family. Air Hockey's and Disc Hockey's own suites
// cover their counters on top of it.

type Bucket = HockeyRecord & { taps: number; lastSeat: number }
type Stats = HockeyStats<Bucket>

const DEFAULT_BUCKET: Bucket = createHockeyBucket({ taps: 0, lastSeat: 0 })
const FRESH: Stats = createHockeyStats({ taps: 0, lastSeat: 0 })
const VS_CPU: HockeyMatchContext = { gameMode: 'vsCpu', aiDifficulty: 'medium' }
const TWO_PLAYER: HockeyMatchContext = { gameMode: 'twoPlayer', aiDifficulty: 'medium' }
const DAY = new Date(2026, 11, 5)

function win(scores: [number, number]): HockeyMatchOutcome {
  return { winner: scores[0] > scores[1] ? 1 : 2, scores }
}

// A game's counters: every bucket gets a tap, and the seat it was bumped from.
function play(prev: Stats, outcome: HockeyMatchOutcome, context: HockeyMatchContext = VS_CPU, now = DAY): Stats {
  return applyHockeyMatch<Bucket>(prev, outcome, context, now, DEFAULT_BUCKET, (bucket, seat, won) => ({ taps: bucket.taps + (won ? 10 : 1), lastSeat: seat }))
}

describe('createHockeyBucket and createHockeyStats', () => {
  it("keep each game's counters after bestWinMargin and before the day streak, the order every game saves", () => {
    expect(Object.keys(DEFAULT_BUCKET)).toEqual(['vsCpu', 'twoPlayer', 'goals', 'shutouts', 'bestWinMargin', 'taps', 'lastSeat', 'distinctDaysPlayed', 'currentDayStreak', 'bestDayStreak', 'lastPlayedDate'])
    expect(Object.keys(FRESH)).toEqual([...Object.keys(DEFAULT_BUCKET), 'profiles', 'firstGameResult'])
  })

  it('zero everything', () => {
    expect(getOverallTotals(FRESH)).toEqual({ played: 0, wins: 0, losses: 0 })
    expect(Object.values(FRESH.vsCpu.byDifficulty).every((record) => record.played === 0)).toBe(true)
    expect(FRESH).toMatchObject({ shutouts: 0, bestWinMargin: 0, taps: 0, lastPlayedDate: null, profiles: {}, firstGameResult: null })
  })

  it('never share a nested object between calls', () => {
    const other = createHockeyBucket({ taps: 0, lastSeat: 0 })
    expect(other.vsCpu).not.toBe(DEFAULT_BUCKET.vsCpu)
    expect(other.vsCpu.byDifficulty.easy).not.toBe(DEFAULT_BUCKET.vsCpu.byDifficulty.easy)
    expect(other.twoPlayer).not.toBe(DEFAULT_BUCKET.twoPlayer)
    expect(other.goals).not.toBe(DEFAULT_BUCKET.goals)
    expect(FRESH.vsCpu).not.toBe(DEFAULT_BUCKET.vsCpu)
  })
})

describe('isValidHockeyBucket and isValidHockeyStats', () => {
  const isValidBucket = (value: unknown) => isValidHockeyBucket(value, ['taps', 'lastSeat'])
  const isValid = (value: unknown) => isValidHockeyStats(value, isValidBucket)

  it('accept the defaults, a played blob and one saved without profiles', () => {
    expect(isValid(FRESH)).toBe(true)
    expect(isValid(play(FRESH, win([5, 2]), { ...TWO_PLAYER, profileIds: { 1: 'a', 2: 'b' } }))).toBe(true)
    const { profiles: _dropped, ...withoutProfiles } = FRESH
    expect(isValid(withoutProfiles)).toBe(true)
  })

  it("reject a missing or non-numeric counter of the game's", () => {
    expect(isValid({ ...FRESH, taps: undefined })).toBe(false)
    expect(isValid({ ...FRESH, lastSeat: '1' })).toBe(false)
    expect(isValidHockeyBucket({ ...DEFAULT_BUCKET, taps: undefined }, [])).toBe(true)
  })

  it('reject a malformed record, profile bucket or first result', () => {
    for (const value of [null, undefined, [], '{}']) expect(isValid(value)).toBe(false)
    expect(isValid({ ...FRESH, vsCpu: { ...FRESH.vsCpu, byDifficulty: { easy: FRESH.vsCpu.byDifficulty.easy } } })).toBe(false)
    expect(isValid({ ...FRESH, vsCpu: { ...FRESH.vsCpu, bestWinStreak: null } })).toBe(false)
    expect(isValid({ ...FRESH, twoPlayer: { played: 0, p1Wins: 0 } })).toBe(false)
    expect(isValid({ ...FRESH, goals: { scored: 1 } })).toBe(false)
    expect(isValid({ ...FRESH, shutouts: '3' })).toBe(false)
    expect(isValid({ ...FRESH, lastPlayedDate: 3 })).toBe(false)
    expect(isValid({ ...FRESH, profiles: { a: { vsCpu: 1 } } })).toBe(false)
    expect(isValid({ ...FRESH, profiles: [] })).toBe(false)
    expect(isValid({ ...FRESH, firstGameResult: 'forfeit' })).toBe(false)
    expect(isValid({ ...FRESH, firstGameResult: undefined })).toBe(false)
    expect(isValid({ ...FRESH, firstGameResult: 'draw' })).toBe(true)
  })
})

describe('applyHockeyMatch', () => {
  it('records the CPU match by difficulty, with goals, a shutout, the margin and the day', () => {
    const s = play(FRESH, win([5, 0]), { ...VS_CPU, aiDifficulty: 'hard' })
    expect(s.vsCpu).toMatchObject({ played: 1, wins: 1, losses: 0, currentWinStreak: 1, bestWinStreak: 1 })
    expect(s.vsCpu.byDifficulty.hard.wins).toBe(1)
    expect(s.twoPlayer).toEqual({ played: 0, p1Wins: 0, p2Wins: 0 })
    expect(s).toMatchObject({ goals: { scored: 5, conceded: 0 }, shutouts: 1, bestWinMargin: 5, distinctDaysPlayed: 1, firstGameResult: 'win' })
  })

  it("adds the game's counters from seat 1's side device-wide, and from each profile's own seat", () => {
    const s = play(FRESH, win([2, 5]), { ...TWO_PLAYER, profileIds: { 1: 'a', 2: 'b' } })
    expect(s).toMatchObject({ taps: 1, lastSeat: 1 })
    expect(s.profiles.a).toMatchObject({ taps: 1, lastSeat: 1 })
    expect(s.profiles.b).toMatchObject({ taps: 10, lastSeat: 2, goals: { scored: 5, conceded: 2 }, bestWinMargin: 3 })
    expect(Object.keys(s.profiles.b)).toEqual(Object.keys(DEFAULT_BUCKET))
  })

  it("tallies 2 Player by seat device-wide and by person in a profile's bucket", () => {
    let s = play(FRESH, win([5, 1]), { ...TWO_PLAYER, profileIds: { 1: 'a', 2: 'b' } })
    s = play(s, win([1, 5]), { ...TWO_PLAYER, profileIds: { 1: 'b', 2: 'a' } })
    expect(s.twoPlayer).toEqual({ played: 2, p1Wins: 1, p2Wins: 1 })
    expect(s.profiles.a.twoPlayer).toEqual({ played: 2, p1Wins: 1, p2Wins: 1 })
    expect(s.profiles.b.twoPlayer).toEqual({ played: 2, p1Wins: 0, p2Wins: 0 })
  })

  it("keeps the device's first result and leaves unseated profiles alone", () => {
    let s = play(FRESH, win([1, 5]), { ...VS_CPU, profileIds: { 1: 'a' } })
    s = play(s, win([5, 1]))
    expect(s.firstGameResult).toBe('loss')
    expect(s.profiles.a.vsCpu).toMatchObject({ played: 1, losses: 1 })
    expect(Object.keys(s.profiles)).toEqual(['a'])
  })
})

describe('reading the record', () => {
  const s = play(play(FRESH, win([5, 1]), { ...VS_CPU, profileIds: { 1: 'a' } }), win([1, 5]), { ...TWO_PLAYER, profileIds: { 1: 'b', 2: 'a' } })

  it('totals CPU and 2 Player matches, a 2 Player match a win for one seat device-wide', () => {
    expect(getOverallTotals(s)).toEqual({ played: 2, wins: 2, losses: 0 })
    expect(getOverallTotals(s.profiles.a)).toEqual({ played: 2, wins: 2, losses: 0 })
  })

  it("views a profile's bucket as a whole blob with no profiles and no first result", () => {
    const view = getProfileStatsView(s.profiles.a)
    expect(view).toEqual({ ...s.profiles.a, profiles: {}, firstGameResult: null })
  })

  it('ranks every profile, one with nothing recorded at played 0', () => {
    const profiles = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase(), color: '#000', tag: id }) as Profile)
    expect(getProfileRankings(profiles, s.profiles).map((ranking) => [ranking.profile.id, ranking.wins, ranking.played])).toEqual([
      ['a', 2, 2],
      ['b', 0, 1],
      ['c', 0, 0]
    ])
  })
})

describe('beatCpuFamily', () => {
  const family = beatCpuFamily<Stats>({ easy: 'One', medium: 'Two', hard: 'Three' })

  it("is beat_cpu_easy, _medium and _hard under the game's titles, bronze to gold", () => {
    expect(family.map(({ id, title, tier, icon, description }) => ({ id, title, tier, icon, description }))).toEqual([
      { id: 'beat_cpu_easy', title: 'One', tier: 'bronze', icon: 'robot', description: 'Beat the CPU on Easy difficulty.' },
      { id: 'beat_cpu_medium', title: 'Two', tier: 'silver', icon: 'robot', description: 'Beat the CPU on Medium difficulty.' },
      { id: 'beat_cpu_hard', title: 'Three', tier: 'gold', icon: 'robot', description: 'Beat the CPU on Hard difficulty.' }
    ])
  })

  it('unlocks a difficulty with one win on it', () => {
    const s = play(FRESH, win([5, 3]), { ...VS_CPU, aiDifficulty: 'medium' })
    expect(family.map((achievement) => achievement.isUnlocked(s))).toEqual([false, true, false])
    expect(family.every((achievement) => achievement.progress === undefined)).toBe(true)
  })
})
