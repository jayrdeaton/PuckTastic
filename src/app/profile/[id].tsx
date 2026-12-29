import { EditProfileRoute, PageTitle, screenMetadata } from '@tastic/shell'
import type { GenerateMetadataFunction } from 'expo-router/server'

import { pack } from '@/pack'

// Kept out of search results (pack.ts's seo). A client route: the static web export has no page per profile
export const generateMetadata: GenerateMetadataFunction = (_request, { id }) => screenMetadata(pack, 'Edit Profile', `/profile/${id}`)

// One profile's Edit Profile screen is @tastic/shell's (@tastic/profile's EditProfileScreen), pushed from Profiles with
// the profile's id or 'new', and from Settings' Profile row for seat 1's profile: Name, Tag and Color, saved as it's
// left by any way back. Deleting one takes its stats, achievements, settings, controls and color pick with it, through
// useProfiles' deleteProfile, which every game's reducers answer (onProfileRemoved).
export default function EditProfile() {
  return (
    <>
      <PageTitle name='Edit Profile' />
      <EditProfileRoute />
    </>
  )
}
