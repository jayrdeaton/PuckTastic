import { createReviewPrompt } from '@rific/review-prompt'
import { useEffect } from 'react'

// Asks for a store rating after a few good moments. The good moments here are a match a person won
// (shared/SeatResultCards.tsx, shared/MatchOverlays.tsx) and a wall cleared alone (shared/paddleGame/PlayScreen.tsx).
// The package decides when: three of them, three days after the app was first opened, once a version and 120 days apart.
// Never on the web, and never from a button. The root layout imports this file, since creating it notes that first day.
export const reviewPrompt = createReviewPrompt()

// How long a result stays up before it counts: long enough to read it.
const SETTLE_MS = 1000

// Reports a good moment once `good` has held for `settleMs`. Leaving or playing again first cancels it, so the prompt
// never comes up over the next game.
export function useGoodMoment(good: boolean, settleMs: number = SETTLE_MS): void {
  useEffect(() => {
    if (!good) return
    const timer = setTimeout(() => void reviewPrompt.goodMoment(), settleMs)
    return () => clearTimeout(timer)
  }, [good, settleMs])
}
