// The coin flip tip-off (moved out of Box Hockey's board, 2026-12-03, for Disc Hockey too): purely
// cosmetic, played over a winner that's already decided when it starts. It waits on a tap: until
// then the coin sits at the rink's center, swelling and rippling to be pressed (CoinFlip's invite),
// then:
//   1. Spin: rapid half-turns, squashing to a sliver and swapping face color each half-turn, landing
//      on the winner's face, swelling past its resting size and back like a tossed coin at the top
//      of its arc.
//   2. Hold: a beat to register the landed face.
//   3. Fade: the face color bleeds to black, the puck's own look (a white ring traces the coin's
//      edge throughout).
//   4. Depart: shrinks and slides from center to the puck's spot, landing exactly where the real
//      puck appears when the game's COIN_FLIP_TOTAL_MS timer (started on the same tap) ends the flip.
export const COIN_FLIP_SPIN_MS = 1100
export const COIN_FLIP_HOLD_MS = 200
export const COIN_FLIP_FADE_MS = 250
export const COIN_FLIP_TRAVEL_MS = 400
export const COIN_FLIP_TOTAL_MS = COIN_FLIP_SPIN_MS + COIN_FLIP_HOLD_MS + COIN_FLIP_FADE_MS + COIN_FLIP_TRAVEL_MS
// Half-turns before landing (plus one when player 2 wins), enough to read as a real spin.
export const COIN_FLIP_BASE_HALF_TURNS = 8
// Floor on the coin's horizontal squash, so the edge-on instant stays a thin sliver, not nothing.
export const COIN_FLIP_MIN_SCALE_X = 0.08
