import { homeMetadata, HomeScreen, PageTitle } from '@tastic/shell'
import type { GenerateMetadataFunction } from 'expo-router/server'

import { pack } from '@/pack'

// The web page's title, description and link preview (pack.ts's seo)
export const generateMetadata: GenerateMetadataFunction = () => homeMetadata(pack)

export default function Home() {
  return (
    <>
      <PageTitle />
      <HomeScreen />
    </>
  )
}
