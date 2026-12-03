// The rink's own constants (moved out of Air Hockey, 2026-12-03; Air Hockey's constants re-export
// them). A wall bounce, "at rest" and the rink's lines mean the same on every rink.

// How much of its speed the puck keeps off a wall, a goal post, a corner or the one-way door.
export const WALL_RESTITUTION = 0.72
// Speed (px per 60 Hz frame, on each axis) under which the puck is at rest.
export const STOP_THRESHOLD = 0.12

// Width of the drawn walls on desktop web, and part of the pocket's depth behind each goal (see
// computeRinkLayout).
export const WALL_THICKNESS = 10
// Goal line stroke width, and the rink's wallThickness (walls as thin as the goal line).
export const GOAL_LINE_STROKE_WIDTH = 4

// Radius of each rink faceoff circle, as a fraction of the rink's width.
export const FACEOFF_ZONE_RADIUS_RATIO = 0.15

// A browser window at least this wide is "desktop": the rink keeps a real table's shape there, with
// drawn walls, since there's no device edge to lean on.
export const DESKTOP_WEB_MIN_WIDTH = 768
