import { type GuideStep, SwipeHint } from '@tastic/hud/guide'

import { GuideFormationArt } from '@/games/dischockey/components/GuideArt'
import type { EagerLevel } from '@/games/dischockey/types'
import { GuideCoinArt } from '@/shared/GuideCoinArt'
import { GuideScoreArcs } from '@/shared/GuideScoreArcs'

interface GuideStepsInput {
  // A touch screen (swipe) or a computer (drag with the mouse).
  touch: boolean
  scoreToWin: number
  // Whether the waiting side may flick before everything stops (the loadout's Slap shot).
  eager: EagerLevel
  // Seconds a person has to flick on their turn, 0 for no shot clock.
  shotClock: number
}

// The Take Turns card: who moves (the cue, or with a shot clock how long they have) and when the other
// side does. Kept to 90 characters with the clock's sentence, so the eager line is shorter then.
function turnsBody(eager: EagerLevel, shotClock: number): string {
  const first = shotClock > 0 ? `Flick within ${shotClock} seconds or your turn passes.` : 'Your discs glow on your turn.'
  if (eager === 'low') return `${first} Once everything stops, the other side goes.`
  if (eager === 'high') return `${first} The other side may flick back right away.`
  return `${first} ${shotClock > 0 ? 'Once it slows' : 'Once things slow down'}, the other side may go.`
}

// Disc Hockey's How to Play, over the board the first time a match starts, upright at player 1's
// end. What a first-time player can't work out alone: you flick one of your own discs, not the puck
// (TouchInputLayer picks the nearest of the side that may move, and the swipe as it lifts sends it:
// flickVelocity); turns pass when everything stops, the moving side's discs ringed (the board's turn
// cue), or sooner with Slap shot, and with a shot clock a turn not taken in time passes; own goals count; and the coin flip, waiting for a tap at center
// ice, decides who starts. Copy rules (Jay, 2026-09-24): Title Case titles, bodies of 90 characters
// or less, no em dashes or questions, every sentence true for whoever can see it.
export function getGuideSteps({ touch, scoreToWin, eager, shotClock }: GuideStepsInput): GuideStep[] {
  return [
    {
      title: 'Flick a Disc',
      body: touch ? 'Swipe from one of your discs. It flies the way you swipe, harder the faster.' : 'Drag from one of your discs and let go. It flies that way, harder the faster.',
      art: touch ? <SwipeHint direction='up' /> : <SwipeHint pointer='mouse' direction='up' />
    },
    {
      title: 'Take Turns',
      body: turnsBody(eager, shotClock),
      art: <GuideFormationArt />
    },
    {
      title: `First to ${scoreToWin} Goals Wins`,
      body: 'Each goal lights one arc at your end. A puck in your own net counts for the other side.',
      art: <GuideScoreArcs count={scoreToWin} filled={Math.min(2, scoreToWin - 1)} />
    },
    {
      title: 'Flip to Go First',
      body: 'Tap the coin to flip it. After a goal, the side scored on moves first.',
      art: <GuideCoinArt />
    }
  ]
}
