import { applyFriction, boardCornerQuadrant, circleVsCircle, circleVsRoundedCorner, reflectOffNormal } from '@tastic/physics'

import { FRICTION_LEVELS, MAX_PADDLE_SPEED, PADDLE_COLLISION_RESTITUTION, PADDLE_FRICTION, PADDLE_MASS_RATIO, PADDLE_WALL_RESTITUTION, STOP_THRESHOLD } from '@/games/airhockey/constants/game'
import { BoardLayout, PaddleState, Player, PuckState } from '@/games/airhockey/types'
import { ownHalfBounds, playerGoalSide } from '@/games/airhockey/utils/board'
import { collideBodies } from '@/shared/rink/bodies'
import { type RinkPuckResult, stepRinkPuck } from '@/shared/rink/puck'

// The puck on the rink is shared with Disc Hockey (src/shared/rink/puck.ts, moved out of here
// 2026-12-03, unchanged): walls, rounded corners, posts, the pocket and its one-way door, scoring.
export type PhysicsResult = RinkPuckResult

export function stepPhysics(puck: PuckState, board: BoardLayout, dt = 1, friction: number = FRICTION_LEVELS.medium): PhysicsResult {
  return stepRinkPuck(puck, board, dt, friction)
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
  const hit = collideBodies(puck, paddle, board.puckRadius, board.paddleRadius, 1, massRatio, restitution)
  if (!hit.hit) return { puck, paddle }
  const kicked = hit.impact > 0 ? clampPaddleSpeed(hit.b.vx, hit.b.vy) : { vx: paddle.vx, vy: paddle.vy }
  const kept = confinePaddle(paddle, hit.b, board, player)
  return { puck: hit.a, paddle: { ...hit.b, vx: kicked.vx, vy: kicked.vy, x: kept.x, y: kept.y, grip: 'free' } }
}
