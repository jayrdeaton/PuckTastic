import { ActivityStatSection, StatRow, StatSection } from '@tastic/hud'
import { useProfiles } from '@tastic/shell'
import { type ReactNode, useMemo } from 'react'

import { getOverallTotals, getProfileRankings, type HockeyRecord, type HockeyStats } from '@/shared/hockeyStats'
import { PlayerRankingsSection } from '@/shared/PlayerRankings'

interface Props<TBucket extends HockeyRecord> {
  profileId: string | null
  // The game's useStatsView: the device-wide stats, the profile's own bucket (null for Everyone),
  // and the one shown.
  stats: HockeyStats<TBucket>
  profileBucket: TBucket | null
  statsView: HockeyStats<TBucket>
  // The game's own rows at the end of GOALS, and its own sections right after it.
  goalRows?: ReactNode
  afterGoals?: ReactNode
}

// A hockey's sections on the shared stats screen (@tastic/shell's StatsScreen), from the record every
// hockey keeps (hockeyStats.ts): moved here from Air Hockey's and Disc Hockey's StatsSections.tsx on
// 2026-12-05, where they were the same sections around each game's own rows.
export function HockeyStatsSections<TBucket extends HockeyRecord>({ profileId, stats, profileBucket, statsView, goalRows, afterGoals }: Props<TBucket>) {
  const { profiles } = useProfiles()

  const overall = useMemo(() => getOverallTotals(statsView), [statsView])
  const rankings = useMemo(() => getProfileRankings(profiles, stats.profiles), [profiles, stats.profiles])
  const goalDiff = statsView.goals.scored - statsView.goals.conceded

  return (
    <>
      <StatSection label='OVERALL'>
        <StatRow label='Played' value={String(overall.played)} />
        <StatRow label='Wins' value={String(overall.wins)} />
        <StatRow label='Losses' value={String(overall.losses)} />
      </StatSection>

      <StatSection label='GOALS'>
        <StatRow label='Scored' value={String(statsView.goals.scored)} />
        <StatRow label='Conceded' value={String(statsView.goals.conceded)} />
        <StatRow label='Difference' value={goalDiff > 0 ? `+${goalDiff}` : String(goalDiff)} />
        <StatRow label='Shutouts' value={String(statsView.shutouts)} />
        <StatRow label='Best Win Margin' value={String(statsView.bestWinMargin)} />
        {goalRows}
      </StatSection>

      {afterGoals}

      <StatSection label='VS CPU'>
        <StatRow label='Record (W-L)' value={`${statsView.vsCpu.wins}-${statsView.vsCpu.losses}`} />
        <StatRow label='Current Streak' value={String(statsView.vsCpu.currentWinStreak)} />
        <StatRow label='Best Streak' value={String(statsView.vsCpu.bestWinStreak)} />
      </StatSection>

      {/* Everyone keeps the seat framing (whoever sat where); a selected profile switches to that
      profile's own record, where p1Wins+p2Wins is always THIS profile's own win count. */}
      <StatSection label='TWO PLAYER (LOCAL)'>
        {profileBucket ? (
          <>
            <StatRow label='Played' value={String(statsView.twoPlayer.played)} />
            <StatRow label='Wins' value={String(statsView.twoPlayer.p1Wins + statsView.twoPlayer.p2Wins)} />
            <StatRow label='Losses' value={String(statsView.twoPlayer.played - statsView.twoPlayer.p1Wins - statsView.twoPlayer.p2Wins)} />
          </>
        ) : (
          <>
            <StatRow label='Played' value={String(stats.twoPlayer.played)} />
            <StatRow label='Seat 1 Wins' value={String(stats.twoPlayer.p1Wins)} />
            <StatRow label='Seat 2 Wins' value={String(stats.twoPlayer.p2Wins)} />
          </>
        )}
      </StatSection>

      {/* A leaderboard across profiles is inherently a cross-profile question, so it only appears on
      "Everyone": once you've drilled into one profile it answers a different question. */}
      {profileId === null && <PlayerRankingsSection rankings={rankings} />}

      <ActivityStatSection stats={statsView} />
    </>
  )
}
