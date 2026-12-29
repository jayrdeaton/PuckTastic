import type { Metadata } from 'expo-router/server'

import * as homeRoute from '@/app/index'
import * as loadoutRoute from '@/app/loadout/[game]'
import * as playRoute from '@/app/play/[game]'
import * as editProfileRoute from '@/app/profile/[id]'
import * as profilesRoute from '@/app/profiles'
import * as statsRoute from '@/app/stats'
import { games } from '@/pack'
import { APP_STORE_ID, GAME_DESCRIPTION, gameMetadata, gamePath, homeMetadata, PACK_DESCRIPTION, screenMetadata } from '@/seo'

// The web build's titles, descriptions, canonical links and link previews (src/seo.tsx). build:web serves the export
// under /pucktastic, which Expo inlines as EXPO_BASE_URL.

const ORIGIN = 'https://games.infinitetoken.com/pucktastic'
const savedBase = process.env.EXPO_BASE_URL

beforeAll(() => {
  process.env.EXPO_BASE_URL = '/pucktastic'
})

afterAll(() => {
  if (savedBase === undefined) delete process.env.EXPO_BASE_URL
  else process.env.EXPO_BASE_URL = savedBase
})

const metadataOf = (route: { generateMetadata?: unknown }, params: Record<string, string> = {}) => (route.generateMetadata as (request: undefined, params: Record<string, string>) => Metadata)(undefined, params)

describe('the web pages', () => {
  it("give Home the pack's title, description, canonical link and link preview", () => {
    const home = homeMetadata()
    expect(home).toMatchObject({
      title: 'PuckTastic | Infinite Token Games',
      description: PACK_DESCRIPTION,
      alternates: { canonical: `${ORIGIN}/` },
      openGraph: { title: 'PuckTastic | Infinite Token Games', description: PACK_DESCRIPTION, url: `${ORIGIN}/`, siteName: 'Infinite Token Games', images: [{ url: 'https://games.infinitetoken.com/images/og.png', width: 1200, height: 630 }] },
      twitter: { card: 'summary_large_image', title: 'PuckTastic | Infinite Token Games' }
    })
    expect(home.robots).toBeUndefined()
  })

  it('name every game in the pack, and count them right', () => {
    expect(games).toHaveLength(5)
    for (const game of games) expect(PACK_DESCRIPTION).toContain(game.title)
    expect(PACK_DESCRIPTION).toMatch(/^Five /)
    expect(GAME_DESCRIPTION).toContain(' five ')
  })

  it.each(games.map((g) => [g.title, g]))('give %s a page of its own, canonical at the screen Home opens', (title, game) => {
    const path = game.useLoadout ? `/loadout/${game.id}` : `/play/${game.id}`
    expect(gamePath(game)).toBe(path)
    expect(gameMetadata(game.id)).toMatchObject({
      title: `${title} | PuckTastic | Infinite Token Games`,
      description: `${game.blurb} ${GAME_DESCRIPTION}`,
      alternates: { canonical: `${ORIGIN}${path}` },
      openGraph: { url: `${ORIGIN}${path}` }
    })
    // Its loadout and play pages carry the same, so the two count as one
    expect(metadataOf(loadoutRoute, { game: game.id })).toEqual(gameMetadata(game.id))
    expect(metadataOf(playRoute, { game: game.id })).toEqual(gameMetadata(game.id))
  })

  it("give an id the pack doesn't have Home's", () => {
    expect(gameMetadata('[game]')).toEqual(homeMetadata())
    expect(gameMetadata(undefined)).toEqual(homeMetadata())
  })

  it('keep Stats, Profiles and Edit Profile out of search results', () => {
    expect(metadataOf(statsRoute)).toMatchObject({ title: 'Stats | PuckTastic | Infinite Token Games', robots: 'noindex', alternates: { canonical: `${ORIGIN}/stats` } })
    expect(metadataOf(profilesRoute)).toMatchObject({ title: 'Profiles | PuckTastic | Infinite Token Games', robots: 'noindex', alternates: { canonical: `${ORIGIN}/profiles` } })
    expect(metadataOf(editProfileRoute, { id: 'new' })).toMatchObject({ title: 'Edit Profile | PuckTastic | Infinite Token Games', robots: 'noindex', alternates: { canonical: `${ORIGIN}/profile/new` } })
    expect(screenMetadata('Stats', '/stats')).toEqual(metadataOf(statsRoute))
  })

  it('export Home from its route', () => {
    expect(metadataOf(homeRoute)).toEqual(homeMetadata())
  })

  it("offer the App Store's PuckTastic on every page (Safari's Smart App Banner)", () => {
    expect(APP_STORE_ID).toBe('6824717751')
    for (const meta of [homeMetadata(), ...games.map((g) => gameMetadata(g.id)), screenMetadata('Stats', '/stats')]) expect(meta.itunes).toEqual({ appId: APP_STORE_ID })
  })

  it('use no em or en dashes', () => {
    const copy = JSON.stringify([homeMetadata(), ...games.map((g) => gameMetadata(g.id)), screenMetadata('Stats', '/stats')])
    expect(copy).not.toMatch(/[–—]/)
  })
})
