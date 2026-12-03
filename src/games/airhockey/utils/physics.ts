import { applyFriction, boardCornerQuadrant, circleVsCircle, circleVsRect, circleVsRoundedCorner, reflectOffNormal } from '@tastic/physics'

import { FRICTION_LEVELS, MAX_PADDLE_SPEED, PADDLE_COLLISION_RESTITUTION, PADDLE_FRICTION, PADDLE_MASS_RATIO, PADDLE_WALL_RESTITUTION, STOP_THRESHOLD, WALL_RESTITUTION } from '@/games/airhockey/constants/game'
import { BoardLayout, PaddleState, Player, PuckState } from '@/games/airhockey/types'
import { ownHalfBounds, playerGoalSide } from '@/games/airhockey/utils/board'

export interface PhysicsResult extends PuckState {
  scored: 1 | 2 | null
  stopped: boolean
  bounced: boolean
  // Set only when this step's bounce was against the invisible one-way door at the goal mouth -
  // see the door collision block below. Ported from BoxHockey unchanged: distinguishes a door hit
  // from every other kind of bounce (wall/post/corner) so Board.tsx can flash just that side, only
  // on that specific hit, instead of on every generic bounce.
  goalDoorHit: 'top' | 'bottom' | null
}

function stepPhysicsOnce(puck: PuckState, board: BoardLayout, dt: number, friction: number): PhysicsResult {
  let { x, y, vx, vy } = puck

  const r = board.puckRadius
  const goalAbsLeft = board.x + board.goalStart
  const goalAbsRight = board.x + board.goalEnd
  const wasBehindTop = puck.y + r < board.y
  const wasBehindBottom = puck.y - r > board.y + board.height

  // A puck already mid-crossing the front line at the START of this frame (leading edge already
  // past board.y/board.y+height, trailing edge not yet - scoring requires FULL clearance, by
  // design, so this is a real, reachable in-between state) skips friction this frame instead of
  // decaying normally. Without this, a puck that entered the goal mouth with only modest speed
  // could decay below STOP_THRESHOLD before its trailing edge ever cleared the line - at which
  // point nothing else acts on it there either (the flat wall is deliberately disabled for the
  // whole corridor once centerInGoalX is true), so it would simply sit there forever: not scored
  // (body not fully through) and not bounced back out. Skipping friction (rather than merely
  // exempting the `stopped` check) is what actually guarantees eventual full clearance.
  const centerInGoalX0 = x > goalAbsLeft && x < goalAbsRight
  const midCrossing = centerInGoalX0 && ((y - r < board.y && y + r >= board.y) || (y + r > board.y + board.height && y - r <= board.y + board.height))

  // A puck that's ALREADY fully behind a goal line gets the same exemption, for a related but
  // distinct reason: it can end up back there WITHOUT scoring by wrapping around a rounded outer
  // corner instead of crossing through the goal mouth (see boardCornerQuadrant below) - off to the
  // side of centerInGoalX entirely, where neither the score check nor the one-way door ever apply.
  // Until 2026-12-03 no mallet could follow it back there; a player's can now (confinePaddle), but
  // the CPU's never does, and one directly behind a goal too shallow for the mallet stays out of
  // reach, so friction decaying it to a stop could still strand it. Staying frictionless instead keeps it moving until it rides the corner's curve
  // back out the way it came in. Bounces back there still cost WALL_RESTITUTION, though, so one
  // that does come to rest behind the line is re-served by useGameState's TICK. This never lets an
  // actual score linger, since a legitimately scoring puck is already frozen by useGameState's own
  // goalScored transition before its very next tick would even reach here.
  const behindGoalLine = wasBehindTop || wasBehindBottom

  if (!midCrossing && !behindGoalLine) {
    const frictioned = applyFriction({ x: vx, y: vy }, friction, dt)
    vx = frictioned.x
    vy = frictioned.y
  }

  x += vx * dt
  y += vy * dt

  // Center-only, deliberately lenient (vs. a full-body-clearance test): "within the goal's own
  // x-range" for every purpose that cares about it below - the flat-wall skip, the score check,
  // the goalpost collision gate, and the rink pocket's one-way door.
  const centerInGoalX = x > goalAbsLeft && x < goalAbsRight
  let bounced = false
  let goalDoorHit: 'top' | 'bottom' | null = null

  // A puck that has ALREADY fully cleared the line this frame - BEFORE any corner/goalpost/wall
  // correction below ever touches it - is an unambiguous, already-complete score: return
  // immediately rather than risk a goalpost correction nudging the position back and un-scoring a
  // puck that had already made it all the way through.
  if (centerInGoalX && y + r < board.y && !wasBehindTop) return { x, y, vx, vy, scored: 1, stopped: false, bounced: false, goalDoorHit: null }
  if (centerInGoalX && y - r > board.y + board.height && !wasBehindBottom) return { x, y, vx, vy, scored: 2, stopped: false, bounced: false, goalDoorHit: null }

  // Near one of the 4 rounded outer corners, a single concave arc check replaces BOTH the flat
  // top/bottom and left/right wall checks below for this frame - this is also what opens the
  // wraparound path behind the goal, since within a corner's quadrant the flat front-wall check
  // (which would otherwise seal board.y everywhere outside the goal gap) simply doesn't run.
  const corner = boardCornerQuadrant(x, y, board)
  if (corner) {
    const col = circleVsRoundedCorner(x, y, r, corner.arcCenterX, corner.arcCenterY, board.cornerRadius)
    if (col.hit) {
      x = col.x
      y = col.y
      // col.nx/ny point OUTWARD from the arc center (toward the wall, away from the playable ice),
      // so a puck driving further into the wall has a velocity component ALONG that direction:
      // dot > 0 is the case to remove/reflect.
      const dot = vx * col.nx + vy * col.ny
      if (dot > 0) {
        vx -= (1 + WALL_RESTITUTION) * dot * col.nx
        vy -= (1 + WALL_RESTITUTION) * dot * col.ny
      }
      bounced = true
    }
  } else {
    // Checked BEFORE the flat wall below, and NOT gated on centerInGoalX at all - a post sits
    // EXACTLY at the corridor's own boundary, so circleVsCircle's own distance test is what
    // should decide this, not a same-threshold x-only proxy for it.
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

    // The TRUE outer boundary: board.y/board.height extended by board.behindGoalDepth. Whenever
    // there's a pocket behind the goal line (Settings.rink on), skipGoalGap makes
    // this wall solid across the FULL width outside the corners, goal mouth and post strips
    // included: the goal is a SLOT (a scoring position, not a wall opening), so a puck sails past
    // board.y there and meets this wall further back instead of leaving the rink. Pucks behind the
    // line skip friction (see behindGoalLine above), so a gap here would let one escape for good.
    // Only a pocketless board (behindGoalDepth 0, Settings.rink off) opens this wall, at the
    // goal mouth (centerInGoalX, the same center-only threshold the score check and the goalpost
    // check above use) and beside each post (nearPostX below), so clearing the line scores there.
    const skipGoalGap = board.behindGoalDepth > 0
    const outerTop = board.y - board.behindGoalDepth
    const outerBottom = board.y + board.height + board.behindGoalDepth
    // Widens the pocketless near-line wall's own permeable zone in X to also exclude any post's
    // real reach: the post's max reach in x is puckRadius + postRadius, but only at the post's own
    // y; everywhere else its reach shrinks (a circle), while the wall's reach stays a constant
    // puckRadius regardless of x, so without this the wall can fire first at some x-offsets
    // instead of the post's own round shape. Off whenever skipGoalGap is on: that wall sits well
    // behind every post, and a pure-x gap there is exactly the hole a puck used to escape through.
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

  // A one-way door at the goal mouth. Open front-to-back - entering (whether it scores on a
  // fresh crossing or continues past into the pocket) is always unobstructed - but solid
  // back-to-front within the goal's own x-range specifically: a puck that's already behind the
  // line and drifts into the goal's x-range (e.g. wandering over from the wider pocket via a
  // corner) can't just pass back out through the same slot it would otherwise score through.
  // Clamped a hair past the exact line (not flush to it) - landing exactly at y0+r === board.y
  // would make wasBehindTop's own strict "<" comparison false on the VERY NEXT step, which let a
  // puck that just bounced off this door immediately satisfy the score condition's !wasBehindTop
  // check while still moving in the wrong direction.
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

  // Same check as the early return above, run again here: the one-way door just above can push a
  // puck that was behind the line back toward (or past) it, which the early check couldn't have
  // seen yet.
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

  // Always empty (an open rink has no center divider) - kept so a future variant could add
  // obstacles without touching this loop, at zero runtime cost today.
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

// How far a single stepPhysicsOnce call is allowed to move the puck before sub-stepping kicks in
// - tightened well below the smallest features these checks need to catch cleanly (a goalpost's
// radius) rather than bounded by puckRadius itself, so a trajectory drifting almost exactly along
// a goal-line boundary doesn't get sampled a hair on the wrong side of it. A fast paddle strike is
// exactly the kind of large single-frame velocity change this protects against, so it's MORE
// load-bearing here than in BoxHockey, where the puck only ever got a fresh velocity from a
// discrete drag-release, not a live per-frame paddle contact.
const SUBSTEP_MAX_DISPLACEMENT_RATIO = 0.15
const SUBSTEP_MAX_COUNT = 30

export function stepPhysics(puck: PuckState, board: BoardLayout, dt = 1, friction: number = FRICTION_LEVELS.medium): PhysicsResult {
  const speed = Math.hypot(puck.vx, puck.vy)
  const safeMaxDisplacement = board.puckRadius * SUBSTEP_MAX_DISPLACEMENT_RATIO
  const substeps = speed * dt > safeMaxDisplacement ? Math.min(SUBSTEP_MAX_COUNT, Math.ceil((speed * dt) / safeMaxDisplacement)) : 1
  if (substeps <= 1) return stepPhysicsOnce(puck, board, dt, friction)

  const subDt = dt / substeps
  let current = puck
  let anyBounced = false
  let lastGoalDoorHit: 'top' | 'bottom' | null = null
  for (let i = 0; i < substeps; i++) {
    const result = stepPhysicsOnce(current, board, subDt, friction)
    anyBounced = anyBounced || result.bounced
    lastGoalDoorHit = result.goalDoorHit ?? lastGoalDoorHit
    // A score or a stop is final - stop sub-stepping immediately rather than continuing to
    // integrate a puck that's already been removed from play (or come to rest) this frame.
    if (result.scored !== null || result.stopped) return { ...result, bounced: anyBounced, goalDoorHit: lastGoalDoorHit }
    current = { x: result.x, y: result.y, vx: result.vx, vy: result.vy }
  }
  return { ...current, scored: null, stopped: false, bounced: anyBounced, goalDoorHit: lastGoalDoorHit }
}

// A paddle's velocity, for collision purposes, is derived from how far its committed position
// moved THIS tick divided by dt - not from a gesture's own cumulative translation delta (which is
// relative to touch-down, not per-frame). Called once per player per physics tick (see
// useGameState.ts's TICK handler); the caller is expected to smooth this over a few ticks (see
// PADDLE_VELOCITY_SMOOTHING_FRAMES) before using it, so a single jittery touch sample doesn't
// read as a wild instantaneous velocity.
export function computePaddleVelocity(prevX: number, prevY: number, x: number, y: number, dt: number): { vx: number; vy: number } {
  if (dt <= 0) return { vx: 0, vy: 0 }
  return { vx: (x - prevX) / dt, vy: (y - prevY) / dt }
}

export function clampPaddleSpeed(vx: number, vy: number, maxSpeed: number = MAX_PADDLE_SPEED): { vx: number; vy: number } {
  const speed = Math.hypot(vx, vy)
  if (speed <= maxSpeed || speed === 0) return { vx, vy }
  const scale = maxSpeed / speed
  return { vx: vx * scale, vy: vy * scale }
}

// Segment-vs-circle sweep - the FALLBACK path applyPaddleCollision below reaches for only when a
// plain endpoint check (puck vs. the paddle's position THIS tick) finds no overlap. A paddle's
// committed position can jump from p0 (last tick) to p1 (this tick) by more than a combined radius
// in a single tick - a fast swipe, or just a dropped frame's larger dt - clean over the puck
// without either endpoint ever overlapping it. Closed-form line-circle intersection (quadratic in
// t along the p0->p1 parametrization) rather than sampling, same as every other shape check in this
// file solves its geometry exactly instead of approximating it. Returns the paddle's own position
// at the first instant its circle would touch the (for this single sweep, stationary) puck, or
// null if the straight-line path never comes within combinedRadius at all.
function sweptCircleFirstContact(p0: { x: number; y: number }, p1: { x: number; y: number }, center: { x: number; y: number }, combinedRadius: number): { x: number; y: number } | null {
  const dx = p1.x - p0.x
  const dy = p1.y - p0.y
  const a = dx * dx + dy * dy
  if (a < 0.0001) return null // paddle didn't move this tick - no path to sweep

  const fx = p0.x - center.x
  const fy = p0.y - center.y
  const b = 2 * (fx * dx + fy * dy)
  const c = fx * fx + fy * fy - combinedRadius * combinedRadius

  const discriminant = b * b - 4 * a * c
  if (discriminant < 0) return null // path never comes within combinedRadius at all

  const sqrtDisc = Math.sqrt(discriminant)
  const tEnter = (-b - sqrtDisc) / (2 * a)
  const tExit = (-b + sqrtDisc) / (2 * a)
  if (tExit < 0 || tEnter > 1) return null // the in-range interval falls entirely outside this tick's [0,1]

  const t = Math.min(1, Math.max(0, tEnter))
  return { x: p0.x + dx * t, y: p0.y + dy * t }
}

// Live paddle-vs-puck collision - BoxHockey's paddle is purely decorative and never touches the
// physics engine at all; this is the one genuinely new collision primitive AirHockey needs.
//
// The paddle is treated as INFINITE MASS: its own vx/vy are never read back out of this function
// or modified by it - the live gesture in TouchInputLayer (or the AI) is the only thing that ever
// moves it, so a puck bouncing off it must never perturb next frame's finger-tracked position.
// @tastic/physics's resolveCircleCollision was considered and rejected for this: it's a
// SYMMETRIC, equal-mass exchange (verified by reading its source directly) that would also alter
// the paddle's own velocity - exactly the corruption this function exists to avoid.
//
// Instead this is the standard infinite-mass-vs-finite-mass elastic collision via a reference-
// frame shift, built from two already-exported, already-tested @tastic/physics primitives and no
// new physics math beyond the shift itself: transform into the paddle's own reference frame
// (subtract its velocity), reflect the puck's now-RELATIVE velocity off the contact normal
// exactly like reflectOffNormal already does against a stationary wall, then transform back (add
// the paddle's velocity back in). A fast-moving mallet imparts real velocity onto the puck (like
// a real strike, off a puck's own current motion); a paddle held still degenerates to an ordinary
// elastic wall bounce.
//
// `prevPaddle` is that same paddle's committed position from the START of this tick (before this
// tick's commitPaddle call moved it to `paddle`) - see sweptCircleFirstContact above for why a
// same-tick swept check, not just the two endpoints, is what actually catches a fast swipe.
export function applyPaddleCollision(puck: PuckState, prevPaddle: PaddleState, paddle: PaddleState, puckRadius: number, paddleRadius: number, restitution: number = PADDLE_COLLISION_RESTITUTION): PuckState {
  const col = circleVsCircle({ position: { x: puck.x, y: puck.y }, radius: puckRadius }, { position: { x: paddle.x, y: paddle.y }, radius: paddleRadius })

  let normal = col.normal
  let depth = col.depth

  if (!col.hit) {
    const contact = sweptCircleFirstContact(prevPaddle, paddle, { x: puck.x, y: puck.y }, puckRadius + paddleRadius)
    if (!contact) return puck

    const dx = puck.x - contact.x
    const dy = puck.y - contact.y
    const dist = Math.hypot(dx, dy)
    // dist is combinedRadius by construction (that's the point on the path sweptCircleFirstContact
    // solves for), modulo floating point - depth is correctly ~0 at this first instant of contact,
    // there's nothing yet to push the puck out of.
    normal = dist < 0.001 ? { x: 0, y: -1 } : { x: dx / dist, y: dy / dist }
    depth = 0
  }

  const x = puck.x + normal.x * depth
  const y = puck.y + normal.y * depth

  const relativeVelocity = { x: puck.vx - paddle.vx, y: puck.vy - paddle.vy }
  const reflected = reflectOffNormal(relativeVelocity, normal, restitution)

  return { x, y, vx: reflected.x + paddle.vx, vy: reflected.y + paddle.vy }
}

// Where a mallet that moved from `prev` to `next` can be (Jay, 2026-12-03: mallets can go behind the
// goal line, but never past the center line). In its own half, which with Rink reaches back into the
// pocket behind its goal line (ownHalfBounds with behindGoal), inside the rink's rounded corners, and
// off its goal mouth, which it can't pass through from either side: it gets behind the goal by going
// around the posts, as a player skates around the net. Where the pocket is too shallow for the mallet
// to fit behind the mouth (a big mallet, or a small puck: behindGoalDepth is sized off the puck), the
// space between the posts back to the pocket's wall is the goal's too, so it's held to the pocket's
// sides there. Returns where the mallet ends up and the inward normal of everything it was pushed off,
// for a sliding mallet to bounce on (stepFreePaddle). Without Rink it's the old rectangle, short of the
// goal line.
export function confinePaddle(prev: { x: number; y: number }, next: { x: number; y: number }, board: BoardLayout, player: Player): { x: number; y: number; normals: { x: number; y: number }[] } {
  const r = board.paddleRadius
  const normals: { x: number; y: number }[] = []
  const { minX, maxX, minY, maxY } = ownHalfBounds(board, player, r, true)
  let x = next.x
  let y = next.y
  if (x < minX || x > maxX) {
    normals.push({ x: x < minX ? 1 : -1, y: 0 })
    x = Math.min(maxX, Math.max(minX, x))
  }
  if (y < minY || y > maxY) {
    normals.push({ x: 0, y: y < minY ? 1 : -1 })
    y = Math.min(maxY, Math.max(minY, y))
  }

  if (board.cornerRadius > 0) {
    const corner = boardCornerQuadrant(x, y, board)
    if (corner) {
      const col = circleVsRoundedCorner(x, y, r, corner.arcCenterX, corner.arcCenterY, board.cornerRadius)
      if (col.hit) {
        x = col.x
        y = col.y
        normals.push({ x: -col.nx, y: -col.ny })
      }
    }
  }

  // The goal mouth, a segment along the goal line between the posts. `back` points behind the line.
  const bottom = playerGoalSide(player) === 'bottom'
  const lineY = bottom ? board.y + board.height : board.y
  const back = bottom ? 1 : -1
  const left = board.x + board.goalStart
  const right = board.x + board.goalEnd
  const behind = (py: number) => (py - lineY) * back
  const fromBehind = behind(prev.y) > 0
  const side = fromBehind ? back : -back
  if (board.behindGoalDepth >= 2 * r) {
    if (behind(y) > 0 !== fromBehind && x >= left && x <= right) {
      // Through the mouth this step: back on the side it came from.
      y = lineY + side * r
      normals.push({ x: 0, y: side })
    } else {
      const closestX = Math.min(right, Math.max(left, x))
      const dx = x - closestX
      const dy = y - lineY
      const distance = Math.hypot(dx, dy)
      if (distance < r) {
        const nx = distance > 0.001 ? dx / distance : 0
        const ny = distance > 0.001 ? dy / distance : side
        x = closestX + nx * r
        y = lineY + ny * r
        normals.push({ x: nx, y: ny })
      }
    }
  } else if (behind(y) > -r && x > left - r && x < right + r) {
    if (!fromBehind) {
      y = lineY - back * r
      normals.push({ x: 0, y: -back })
    } else if (prev.x < (left + right) / 2) {
      x = left - r
      normals.push({ x: -1, y: 0 })
    } else {
      x = right + r
      normals.push({ x: 1, y: 0 })
    }
  }
  return { x, y, normals }
}

// A mallet let go of, sliding on its own for `dt` frames (Jay, 2026-12-03: "on an actual table, the
// paddles continue to drift after letting go"): slowed by PADDLE_FRICTION, kept where a mallet can be
// (confinePaddle: its own half, the pocket behind its goal line, around the goal) and bouncing off
// whatever stops it at PADDLE_WALL_RESTITUTION, and stopped under STOP_THRESHOLD, as the puck is. It
// stays 'free'.
export function stepFreePaddle(paddle: PaddleState, board: BoardLayout, player: Player, dt: number, friction: number = PADDLE_FRICTION): PaddleState {
  const slowed = applyFriction({ x: paddle.vx, y: paddle.vy }, friction, dt)
  let vx = slowed.x
  let vy = slowed.y
  if (Math.hypot(vx, vy) < STOP_THRESHOLD) {
    vx = 0
    vy = 0
  }
  const { x, y, normals } = confinePaddle(paddle, { x: paddle.x + vx * dt, y: paddle.y + vy * dt }, board, player)
  for (const normal of normals) {
    const into = vx * normal.x + vy * normal.y
    if (into < 0) {
      vx -= (1 + PADDLE_WALL_RESTITUTION) * into * normal.x
      vy -= (1 + PADDLE_WALL_RESTITUTION) * into * normal.y
    }
  }
  return { x, y, vx, vy, grip: 'free' }
}

// The puck against a loose mallet, which it knocks as well as bounces off (Jay, 2026-12-03): two
// bodies, the mallet PADDLE_MASS_RATIO times the puck's mass. Overlapping, they're pushed apart along
// the line between their centers, each by its share of the overlap (the lighter puck more), and if
// they're closing, an impulse along that line with PADDLE_COLLISION_RESTITUTION moves both, keeping
// their momentum. The mallet is then kept where a mallet can be (confinePaddle). A held mallet is a
// hand's and doesn't move: see applyPaddleCollision.
export function collidePuckWithFreePaddle(puck: PuckState, paddle: PaddleState, board: BoardLayout, player: Player, massRatio: number = PADDLE_MASS_RATIO, restitution: number = PADDLE_COLLISION_RESTITUTION): { puck: PuckState; paddle: PaddleState } {
  const minDistance = board.puckRadius + board.paddleRadius
  const dx = puck.x - paddle.x
  const dy = puck.y - paddle.y
  const distance = Math.hypot(dx, dy)
  if (distance >= minDistance) return { puck, paddle }

  const nx = distance < 0.001 ? 0 : dx / distance
  const ny = distance < 0.001 ? -1 : dy / distance
  const puckShare = massRatio / (massRatio + 1)
  const paddleShare = 1 / (massRatio + 1)
  const overlap = minDistance - distance
  let nextPuck: PuckState = { ...puck, x: puck.x + nx * overlap * puckShare, y: puck.y + ny * overlap * puckShare }
  let nextPaddle: PaddleState = { ...paddle, x: paddle.x - nx * overlap * paddleShare, y: paddle.y - ny * overlap * paddleShare }

  // The puck's speed toward the mallet along the line between them: negative when closing.
  const closing = (puck.vx - paddle.vx) * nx + (puck.vy - paddle.vy) * ny
  if (closing < 0) {
    const impulse = (-(1 + restitution) * closing) / (1 + 1 / massRatio)
    nextPuck = { ...nextPuck, vx: puck.vx + nx * impulse, vy: puck.vy + ny * impulse }
    const kicked = clampPaddleSpeed(paddle.vx - (nx * impulse) / massRatio, paddle.vy - (ny * impulse) / massRatio)
    nextPaddle = { ...nextPaddle, vx: kicked.vx, vy: kicked.vy }
  }

  const kept = confinePaddle(paddle, nextPaddle, board, player)
  return { puck: nextPuck, paddle: { ...nextPaddle, x: kept.x, y: kept.y, grip: 'free' } }
}
