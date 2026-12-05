import { StatRow } from '@tastic/hud'

import { useStatsView } from '@/games/airhockey/hooks/useGameStats'
import { HockeyStatsSections } from '@/shared/HockeyStatsSections'

export { AchievementList } from '@/games/airhockey/hooks/useGameStats'

// Air Hockey's sections on the shared stats screen (@tastic/shell's StatsScreen): the hockeys' own
// (src/shared/HockeyStatsSections.tsx), with the goal door's hits under GOALS.
export function StatsSections({ profileId }: { profileId: string | null }) {
  const view = useStatsView(profileId)
  return <HockeyStatsSections profileId={profileId} {...view} goalRows={<StatRow label='Goal Door Hits' value={String(view.statsView.goalDoorHits)} />} />
}
