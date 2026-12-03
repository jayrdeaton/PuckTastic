import { applyFriction, boardCornerQuadrant, circleVsCircle, circleVsRect, circleVsRoundedCorner, reflectOffNormal } from '@tastic/physics'

import { STOP_THRESHOLD, WALL_RESTITUTION } from './constants'
import type { PuckState, RinkLayout } from './types'

// The puck on the rink (moved out of Air Hockey's physics, 2026-12-03, unchanged): walls, rounded
// corners, goal posts, the pocket behind each goal and its one-way door, and scoring.

export interface RinkPuckResult extends PuckState {
  // Who scored: 1 when the puck went into the top goal (player 2's), 2 into the bottom one.
  scored: 1 | 2 | null
  stopped: boolean
  bounced: boolean
  // Set only when this step's bounce was against the invisible one-way door at the goal mouth, so
  // the board can flash just that side.
  goalDoorHit: 'top' | 'bottom' | null
}

// `from`: where the puck was at the start of the step, before anything else moved it (Disc Hockey's
// collisions push it about before it steps), for the goal-line crossing checks. Its own position by
// default.
export function stepRinkPuckOnce(puck: PuckState, board: RinkLayout, dt: number, friction: number, from: { x: number; y: number } = puck): RinkPuckResult {
  let { x, y, vx, vy } = puck

  const r = board.puckRadius
  const goalAbsLeft = board.x + board.goalStart
  const goalAbsRight = board.x + board.goalEnd
  const wasBehindTop = from.y + r < board.y
  const wasBehindBottom = from.y - r > board.y + board.height

  // A puck already mid-crossing the front line at the START of this frame (leading edge past the
  // line, trailing edge not yet; scoring needs FULL clearance) skips friction this frame. Without
  // this, a puck that entered the goal mouth slowly could decay below STOP_THRESHOLD before its
  // trailing edge cleared the line, and sit there forever: not scored and not bounced back out.
  const centerInGoalX0 = x > goalAbsLeft && x < goalAbsRight
  const midCrossing = centerInGoalX0 && ((y - r < board.y && y + r >= board.y) || (y + r > board.y + board.height && y - r <= board.y + board.height))

  // A puck already fully behind a goal line is frictionless too: it can get back there without
  // scoring by wrapping around a rounded corner, and friction could strand it where nothing can
  // reach it. Bounces back there still cost WALL_RESTITUTION, so one can still come to rest there;
  // each game decides what happens then (Air Hockey re-serves it, Disc Hockey pushes it out).
  const behindGoalLine = wasBehindTop || wasBehindBottom

  if (!midCrossing && !behindGoalLine) {
    const frictioned = applyFriction({ x: vx, y: vy }, friction, dt)
    vx = frictioned.x
    vy = frictioned.y
  }

  x += vx * dt
  y += vy * dt

  // Center only, deliberately lenient: "within the goal's x-range" for the flat-wall skip, the score
  // check, the goalpost gate and the pocket's one-way door.
  const centerInGoalX = x > goalAbsLeft && x < goalAbsRight
  let bounced = false
  let goalDoorHit: 'top' | 'bottom' | null = null

  // A puck that has already fully cleared the line this frame, before any correction below touches
  // it, is a complete score: return at once rather than let a goalpost nudge un-score it.
  if (centerInGoalX && y + r < board.y && !wasBehindTop) return { x, y, vx, vy, scored: 1, stopped: false, bounced: false, goalDoorHit: null }
  if (centerInGoalX && y - r > board.y + board.height && !wasBehindBottom) return { x, y, vx, vy, scored: 2, stopped: false, bounced: false, goalDoorHit: null }

  // Near one of the 4 rounded outer corners, a single concave arc check replaces both flat wall
  // checks below for this frame; that's also what opens the way around behind the goal.
  const corner = boardCornerQuadrant(x, y, board)
  if (corner) {
    const col = circleVsRoundedCorner(x, y, r, corner.arcCenterX, corner.arcCenterY, board.cornerRadius)
    if (col.hit) {
      x = col.x
      y = col.y
      // col.nx/ny point outward from the arc center (toward the wall), so a puck driving into the
      // wall has a positive velocity component along it.
      const dot = vx * col.nx + vy * col.ny
      if (dot > 0) {
        vx -= (1 + WALL_RESTITUTION) * dot * col.nx
        vy -= (1 + WALL_RESTITUTION) * dot * col.ny
      }
      bounced = true
    }
  } else {
    // Before the flat wall, and not gated on centerInGoalX: a post sits exactly at the corridor's
    // edge, so circleVsCircle's own distance test decides.
    let postHit = false
    for (const post of board.goalPosts) {
      const col = circleVsCircle({ position: { x, y }, radius: r }, { position: { x: post.x, y: post.y }, radius: post.radius })
      if (col.hit) {
        x += col.normal.x * col.depth
        y += col.normal.y * col.depth
        const reflected = reflectOffNormal({ x: vx, y: vy }, col.normal, WALL_RESTITUTION)
        vx = reflected.x
        vy = reflected.y
        bounced = true
        postHit = true
      }
    }

    // The true outer boundary: the goal lines pushed back by behindGoalDepth. With a pocket (Rink on)
    // this wall is solid across the full width: the goal is a slot, not a hole, so a puck sails past
    // the line there and meets this wall further back. Without one (Rink off) it opens at the goal
    // mouth and beside each post (nearPostX), so clearing the line scores there.
    const skipGoalGap = board.behindGoalDepth > 0
    const outerTop = board.y - board.behindGoalDepth
    const outerBottom = board.y + board.height + board.behindGoalDepth
    // Widens the pocketless wall's open zone to each post's real reach, so the post's round shape,
    // not the flat wall, decides there.
    const nearPostX = !skipGoalGap && board.goalPosts.some((post) => Math.abs(x - post.x) < r + post.radius)
    if (!postHit && y - r < outerTop && (skipGoalGap || (!centerInGoalX && !nearPostX))) {
      y = outerTop + r
      vy = Math.abs(vy) * WALL_RESTITUTION
      bounced = true
    }

    if (!postHit && y + r > outerBottom && (skipGoalGap || (!centerInGoalX && !nearPostX))) {
      y = outerBottom - r
      vy = -Math.abs(vy) * WALL_RESTITUTION
      bounced = true
    }
  }

  // A one-way door at the goal mouth: open front to back, solid back to front within the goal's
  // x-range, so a puck already behind the line can't pass back out through the slot it would score
  // through. Clamped a hair past the line (DOOR_CLAMP_MARGIN), so the next step's strict "behind"
  // check stays true and a puck bouncing off the door can't read as a fresh crossing.
  const DOOR_CLAMP_MARGIN = 1
  if (centerInGoalX && wasBehindTop && y + r >= board.y) {
    y = board.y - r - DOOR_CLAMP_MARGIN
    vy = -Math.abs(vy) * WALL_RESTITUTION
    bounced = true
    goalDoorHit = 'top'
  }
  if (centerInGoalX && wasBehindBottom && y - r <= board.y + board.height) {
    y = board.y + board.height + r + DOOR_CLAMP_MARGIN
    vy = Math.abs(vy) * WALL_RESTITUTION
    bounced = true
    goalDoorHit = 'bottom'
  }

  // The same check as the early return above, again: the door can push a puck back toward the line.
  if (centerInGoalX && y + r < board.y && !wasBehindTop) return { x, y, vx, vy, scored: 1, stopped: false, bounced: false, goalDoorHit: null }
  if (centerInGoalX && y - r > board.y + board.height && !wasBehindBottom) return { x, y, vx, vy, scored: 2, stopped: false, bounced: false, goalDoorHit: null }

  if (!corner) {
    if (x - r < board.x) {
      x = board.x + r
      vx = Math.abs(vx) * WALL_RESTITUTION
      bounced = true
    }
    if (x + r > board.x + board.width) {
      x = board.x + board.width - r
      vx = -Math.abs(vx) * WALL_RESTITUTION
      bounced = true
    }
  }

  for (const obs of board.obstacles) {
    const col = circleVsRect({ position: { x, y }, radius: r }, obs)
    if (col.hit) {
      x += col.normal.x * col.depth
      y += col.normal.y * col.depth
      const reflected = reflectOffNormal({ x: vx, y: vy }, col.normal, WALL_RESTITUTION)
      vx = reflected.x
      vy = reflected.y
      bounced = true
    }
  }

  const stopped = Math.abs(vx) < STOP_THRESHOLD && Math.abs(vy) < STOP_THRESHOLD
  return { x, y, vx, vy, scored: null, stopped, bounced, goalDoorHit }
}

// How far a single stepRinkPuckOnce may move the puck before the step is split, well below a goal
// post's radius, so a puck sliding almost along a goal line isn't sampled on the wrong side of it.
const SUBSTEP_MAX_DISPLACEMENT_RATIO = 0.15
const SUBSTEP_MAX_COUNT = 30

// One frame of `dt` for the puck alone (Air Hockey's stepPhysics), split into substeps when it's fast.
export function stepRinkPuck(puck: PuckState, board: RinkLayout, dt: number, friction: number): RinkPuckResult {
  const speed = Math.hypot(puck.vx, puck.vy)
  const safeMaxDisplacement = board.puckRadius * SUBSTEP_MAX_DISPLACEMENT_RATIO
  const substeps = speed * dt > safeMaxDisplacement ? Math.min(SUBSTEP_MAX_COUNT, Math.ceil((speed * dt) / safeMaxDisplacement)) : 1
  if (substeps <= 1) return stepRinkPuckOnce(puck, board, dt, friction)

  const subDt = dt / substeps
  let current = puck
  let anyBounced = false
  let lastGoalDoorHit: 'top' | 'bottom' | null = null
  for (let i = 0; i < substeps; i++) {
    const result = stepRinkPuckOnce(current, board, subDt, friction)
    anyBounced = anyBounced || result.bounced
    lastGoalDoorHit = result.goalDoorHit ?? lastGoalDoorHit
    // A score or a stop is final.
    if (result.scored !== null || result.stopped) return { ...result, bounced: anyBounced, goalDoorHit: lastGoalDoorHit }
    current = { x: result.x, y: result.y, vx: result.vx, vy: result.vy }
  }
  return { ...current, scored: null, stopped: false, bounced: anyBounced, goalDoorHit: lastGoalDoorHit }
}
