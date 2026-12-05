import { STOP_THRESHOLD } from '@/shared/rink/constants'

// The hockeys' ice, one place for Box Hockey, Air Hockey and Disc Hockey since 2026-12-05 (Jay: "that
// should be shared code between disc, box, and air hockeys"). Each game re-exports these from its own
// constants under its own names.

// The loadout's Speed dial: 'high' friction is Slow, 'low' is Fast.
export type FrictionLevel = 'low' | 'medium' | 'high'

// The puck's speed kept per 60 Hz frame (each game's physics takes it to the frame's dt). Closer to 1
// glides farther. Slicker since 2026-12-05 (Jay: hockey "is played on ice and is slick"): a puck
// glides about a fifth farther at every speed than it did at 0.992, 0.986 and 0.976 (on Medium, 1,880
// px from a full-power 22 px a frame where it was 1,540, with no other drag). Disc Hockey's discs and
// its steady slide drag, and Air Hockey's loose mallets, keep their own.
export const PUCK_FRICTION_LEVELS: Record<FrictionLevel, number> = { low: 0.9935, medium: 0.9885, high: 0.98 }

// Mid-slide play, the loadout's Slap shot dial in Box Hockey and Disc Hockey: Patient, Alert or Aggressive.
export type MidSlideLevel = 'low' | 'medium' | 'high'

// How slow the puck (Disc Hockey: the fastest piece) must be, px per frame, before the side waiting
// for its turn may play into a slide that's still going. 'low' (Patient) is a full stop. Raised
// 2026-12-05 (Jay: Aggressive "should be practically immediate, and the alert one should bump up too";
// they were 1.0 and 2.5): Alert lets the waiting side in under 5 px a frame, about 2 s after a
// full-power Box Hockey shot on Medium, and Aggressive at any speed, from the slide's first frame.
export const MID_SLIDE_SPEED_THRESHOLDS: Record<MidSlideLevel, number> = { low: STOP_THRESHOLD, medium: 5, high: Infinity }
