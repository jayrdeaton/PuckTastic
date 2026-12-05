import { DiscSizeLevel, FrictionLevel, PuckSizeLevel } from '@/games/dischockey/types'

// Disc Hockey's numbers (2026-12-03). All first guesses, to tune by feel on a device.

export const SCORE_TO_WIN = 5

// The puck's and the discs' radius, as fractions of the rink's short edge: Air Hockey's puck and
// mallet tiers, so a medium disc is about 1.3 times a medium puck's radius (Jay, 2026-12-03).
export const PUCK_SIZE_RATIOS: Record<PuckSizeLevel, number> = { small: 0.045, medium: 0.058, large: 0.074 }
export const DISC_SIZE_RATIOS: Record<DiscSizeLevel, number> = { small: 0.06, medium: 0.075, large: 0.095 }

// How much of the goal stays open around a goalie sitting dead center in it (see the shared
// computeRinkLayout). More than Air Hockey's 0.3: a goalie here has two teammates to help, and the
// shooter can take all the time they want to line a shot up.
export const GOAL_OPEN_FRACTION = 0.4

// Long edge over short on desktop web.
export const TABLE_LONG_TO_SHORT_RATIO = 1.8

// A disc's mass, in pucks (Jay: discs heavier than the puck; Air Hockey's PADDLE_MASS_RATIO): a disc
// sent into a resting puck sends it off at about 1.4 times its own speed and follows it at a third.
export const DISC_MASS_RATIO = 3

// How much of the closing speed comes back when discs knock each other or the puck.
export const KNOCK_RESTITUTION = 0.85
// How much of its speed a disc keeps off a wall, a post or the net (the puck's is the rink's own).
export const DISC_WALL_RESTITUTION = 0.6

// Speed kept per 60 Hz frame (the shared rink's convention): the puck's is the hockeys' shared ice
// (src/shared/ice.ts); the discs drag a little more than the puck. Slicker since 2026-12-05 (Jay:
// "hockey, which is played on ice and is slick"): at every speed a full flick's disc glides about a
// sixth farther than it did (on Medium 695 px, was 596), and the puck about a fifth.
export { PUCK_FRICTION_LEVELS as FRICTION_LEVELS } from '@/shared/ice'
export const DISC_FRICTION_LEVELS: Record<FrictionLevel, number> = { low: 0.988, medium: 0.982, high: 0.973 }
// A steady drag on top (px per frame, per frame), so a slow slide stops crisply instead of creeping
// for seconds: a turn ends when everything is still.
export const SLIDE_DRAG = 0.022

// The fastest a flick sends a disc, and the fastest the puck goes (a full flick into a resting puck
// sends it off faster than the disc), px per 60 Hz frame.
export const MAX_DISC_SPEED = 16
export const MAX_PUCK_SPEED = 26

// Nothing stops behind a goal line (Jay, 2026-12-03): back there the puck and the discs are
// frictionless and drift out of the pocket, sideways away from the net and, clear of it, forward
// onto the ice, at this much px per frame per frame, up to POCKET_DRIFT_MAX_SPEED.
export const POCKET_DRIFT = 0.06
export const POCKET_DRIFT_MAX_SPEED = 2.5

// How slow everything must be (the fastest piece, px per frame) before the waiting side may flick
// early: Box Hockey's steal speeds, the hockeys' shared ice (src/shared/ice.ts). Once let in, the
// waiting side stays in until it flicks or everything stops, even if a knock speeds a piece back up
// past the line (the reducer's STEP).
export { MID_SLIDE_SPEED_THRESHOLDS as EAGER_SPEED_THRESHOLDS } from '@/shared/ice'

// A knock at least this hard (closing speed, px per frame) clacks.
export const KNOCK_SOUND_MIN_IMPACT = 0.8

// A slide that hasn't settled after this many frames (20 s) ends anyway, everything stopped where it
// is, so a turn can't hang.
export const MAX_SLIDE_FRAMES = 60 * 20

// The beat after a goal before every disc goes back to formation: every hockey's since 2026-12-05
// (src/shared/matchTiming.ts; it was 1400 here).
export { GOAL_PAUSE_MS } from '@/shared/matchTiming'

export const DEFAULT_P1_COLOR = '#f44336'
export const DEFAULT_P2_COLOR = '#2196f3'
