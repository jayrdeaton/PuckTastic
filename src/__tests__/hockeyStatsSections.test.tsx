import { configureStore, type Reducer } from '@reduxjs/toolkit'
import type { Profile } from '@tastic/profile'
import { act, render, renderHook, screen } from '@testing-library/react-native'
import type { ComponentType, ReactNode } from 'react'
import { Provider as ReduxProvider } from 'react-redux'

import * as airHockeyStats from '@/games/airhockey/hooks/useGameStats'
import { StatsSections as AirHockeyStatsSections } from '@/games/airhockey/StatsSections'
import * as discHockeyStats from '@/games/dischockey/hooks/useGameStats'
import { StatsSections as DiscHockeyStatsSections } from '@/games/dischockey/StatsSections'

// The hockeys' shared stats sections (src/shared/HockeyStatsSections.tsx, 2026-12-05), drawn through
// Air Hockey's and Disc Hockey's own StatsSections, stats hooks and store slices: every section in its
// place, each game's own rows where they always were.

const PROFILES = [{ id: 'bea', name: 'Bea', color: '#f44336', tag: 'BEA' }] as Profile[]

jest.mock('@tastic/shell', () => ({ ...jest.requireActual('@tastic/shell'), useProfiles: () => ({ profiles: PROFILES }) }))

const SECTION = /^(OVERALL|GOALS|FLICKS|VS CPU|TWO PLAYER \(LOCAL\)|PLAYER RANKINGS|ACTIVITY)$/

function sectionsShown(): string[] {
  return screen.getAllByText(SECTION).map((node) => String(node.props.children))
}

function wrapperFor<S>(key: string, reducer: Reducer<S>, Provider: ComponentType<{ children: ReactNode }>) {
  const store = configureStore({ reducer: { [key]: reducer } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <ReduxProvider store={store}>
        <Provider>{children}</Provider>
      </ReduxProvider>
    )
  }
}

describe("Air Hockey's stats sections", () => {
  async function played() {
    const wrapper = wrapperFor('airhockeyAchievements', airHockeyStats.achievementsReducer, airHockeyStats.GameStatsProvider)
    const { result } = await renderHook(() => airHockeyStats.useGameStats(), { wrapper })
    await act(async () => {
      result.current.recordMatchOutcome({ winner: 1, scores: [7, 2], goalDoorHits: 4 }, { gameMode: 'twoPlayer', aiDifficulty: 'medium', profileIds: { 1: 'bea' } })
    })
    return wrapper
  }

  it("shows every section for everyone, the goal door's hits under GOALS", async () => {
    await render(<AirHockeyStatsSections profileId={null} />, { wrapper: await played() })
    expect(sectionsShown()).toEqual(['OVERALL', 'GOALS', 'VS CPU', 'TWO PLAYER (LOCAL)', 'PLAYER RANKINGS', 'ACTIVITY'])
    expect(screen.getByText('Goal Door Hits')).toBeTruthy()
    expect(screen.getByText('Seat 1 Wins')).toBeTruthy()
    expect(screen.getByText('+5')).toBeTruthy()
  })

  it('shows a profile its own 2 Player record and no rankings', async () => {
    await render(<AirHockeyStatsSections profileId='bea' />, { wrapper: await played() })
    expect(sectionsShown()).toEqual(['OVERALL', 'GOALS', 'VS CPU', 'TWO PLAYER (LOCAL)', 'ACTIVITY'])
    expect(screen.queryByText('Seat 1 Wins')).toBeNull()
    expect(screen.getAllByText('Wins').length).toBeGreaterThan(1)
  })
})

describe("Disc Hockey's stats sections", () => {
  it('shows own goals under GOALS and its flicks right after it', async () => {
    const wrapper = wrapperFor('dischockeyAchievements', discHockeyStats.achievementsReducer, discHockeyStats.GameStatsProvider)
    await render(<DiscHockeyStatsSections profileId={null} />, { wrapper })
    expect(sectionsShown()).toEqual(['OVERALL', 'GOALS', 'FLICKS', 'VS CPU', 'TWO PLAYER (LOCAL)', 'PLAYER RANKINGS', 'ACTIVITY'])
    expect(screen.getByText('Own Goals')).toBeTruthy()
    expect(screen.getByText('Taken')).toBeTruthy()
    expect(screen.getByText('-')).toBeTruthy()
  })
})
