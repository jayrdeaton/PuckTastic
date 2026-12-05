import { StatRow, StatSection } from '@tastic/hud'

import { useStatsView } from '@/games/dischockey/hooks/useGameStats'
import { HockeyStatsSections } from '@/shared/HockeyStatsSections'

export { AchievementList } from '@/games/dischockey/hooks/useGameStats'

// Disc Hockey's sections on the shared stats screen (@tastic/shell's StatsScreen): the hockeys' own
// (src/shared/HockeyStatsSections.tsx), with own goals under GOALS and its flicks after it.
export function StatsSections({ profileId }: { profileId: string | null }) {
  const view = useStatsView(profileId)
  const { statsView } = view
  return (
    <HockeyStatsSections
      profileId={profileId}
      {...view}
      goalRows={<StatRow label='Own Goals' value={String(statsView.ownGoals)} />}
      afterGoals={
        <StatSection label='FLICKS'>
          <StatRow label='Taken' value={String(statsView.shots)} />
          <StatRow label='Fewest to Win' value={statsView.fewestShotsWin > 0 ? String(statsView.fewestShotsWin) : '-'} />
        </StatSection>
      }
    />
  )
}
