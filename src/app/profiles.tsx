import { PageTitle, ProfilesRoute, screenMetadata } from '@tastic/shell'
import type { GenerateMetadataFunction } from 'expo-router/server'

import { pack } from '@/pack'

// Kept out of search results (pack.ts's seo)
export const generateMetadata: GenerateMetadataFunction = () => screenMetadata(pack, 'Profiles', '/profiles')

export default function Profiles() {
  return (
    <>
      <PageTitle name='Profiles' />
      <ProfilesRoute />
    </>
  )
}
