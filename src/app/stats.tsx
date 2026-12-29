import { PageTitle, screenMetadata, StatsScreen } from '@tastic/shell'
import type { GenerateMetadataFunction } from 'expo-router/server'

import { pack } from '@/pack'

// Kept out of search results (pack.ts's seo)
export const generateMetadata: GenerateMetadataFunction = () => screenMetadata(pack, 'Stats', '/stats')

export default function Stats() {
  return (
    <>
      <PageTitle name='Stats' />
      <StatsScreen />
    </>
  )
}
