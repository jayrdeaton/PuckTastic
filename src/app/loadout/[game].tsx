import { gameMetadata, GamePageTitle, LoadoutRoute } from '@tastic/shell'
import type { GenerateMetadataFunction } from 'expo-router/server'

import { games, pack } from '@/pack'

// The web build is a static export, so every game's loadout page is listed here.
export function generateStaticParams(): { game: string }[] {
  return games.map((g) => ({ game: g.id }))
}

// The game's own title, description and link preview (pack.ts's seo)
export const generateMetadata: GenerateMetadataFunction = (_request, { game }) => gameMetadata(pack, game)

export default function Loadout() {
  return (
    <>
      <GamePageTitle />
      <LoadoutRoute />
    </>
  )
}
