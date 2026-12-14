import { applyFriction, boardCornerQuadrant, circleVsRoundedCorner } from '@tastic/physics'

import { DISC_MASS_RATIO, DISC_WALL_RESTITUTION, KNOCK_RESTITUTION, KNOCK_SOUND_MIN_IMPACT, MAX_PUCK_SPEED, POCKET_DRIFT, POCKET_DRIFT_MAX_SPEED, SLIDE_DRAG } from '@/games/dischockey/constants/game'
import { BoardLayout, Body, Player } from '@/games/dischockey/types'
import { behindGoalLine } from '@/games/dischockey/utils/board'
import { collideBodies } from '@/shared/rink/bodies'
import { STOP_THRESHOLD } from '@/shared/rink/constants'
import { stepRinkPuckOnce } from '@/shared/rink/puck'

// The table: the puck and six discs on the shared rink, knocking each other about (Jay, 2026-12-03:
// discs heavier than the puck, nothing able to stop behind a goal line).

export interface TableState {
  puck: Body
  discs: Body[]
  // Whose flick set each piece moving, the puck first and then the discs in order, for own goals (the
  // puck in your own net off your own flick, Jay 2026-12-14). Each knock hands the faster piece's to
  // the slower one, so a flick blames only what it set going, however many knocks on. Left out, as in
  // the CPU's playouts, nothing is tracked.
  pushedBy?: (Player | null)[]
}

export interface TableFriction {
  // Speed kept per 60 Hz frame (FRICTION_LEVELS, DISC_FRICTION_LEVELS).
  puck: number
  disc: number
}

export interface TableStep extends TableState {
  // Who scored: 1 when the puck went into the top goal (player 2's), 2 the bottom one, whoever's
  // flick put it there (own goals count).
  scored: 1 | 2 | null
  // The puck off a wall, a post or the door, or a disc off a wall, a post or the net.
  bounced: boolean
  // Pieces knocked each other hard enough to hear (KNOCK_SOUND_MIN_IMPACT).
  knocked: boolean
  goalDoorHit: 'top' | 'bottom' | null
  // Everything still, and nothing behind a goal line: the slide is over.
  atRest: boolean
  // The fastest piece's speed, px per frame.
  topSpeed: number
}

function speedOf(body: Body): number {
  return Math.hypot(body.vx, body.vy)
}

// The steady drag on top of friction (SLIDE_DRAG), so a slow slide stops crisply.
function slideDrag(body: Body, dt: number): Body {
  const speed = speedOf(body)
  if (speed === 0) return body
  const kept = Math.max(0, speed - SLIDE_DRAG * dt) / speed
  return { ...body, vx: body.vx * kept, vy: body.vy * kept }
}

function capSpeed(body: Body, max: number): Body {
  const speed = speedOf(body)
  return speed <= max ? body : { ...body, vx: (body.vx / speed) * max, vy: (body.vy / speed) * max }
}

// Behind a goal line nothing may stop (Jay, 2026-12-03), so a piece back there drifts out of the
// pocket: sideways, away from the net, and once it's clear of the net and its posts, forward onto the
// ice. The puck sitting on the goal line in the mouth goes into the net (it's more than halfway over;
// it scores).
export function pocketDrift(body: Body, board: BoardLayout, radius: number, isPuck: boolean, dt: number): Body {
  const top = body.y < board.y
  if (!top && body.y <= board.y + board.height) return body
  const toIce = top ? 1 : -1
  const lineY = top ? board.y : board.y + board.height
  const goalCX = board.x + (board.goalStart + board.goalEnd) / 2
  const half = board.goalWidth / 2
  const offset = body.x - goalCX
  const push = POCKET_DRIFT * dt
  let { vx, vy } = body
  if (isPuck && Math.abs(offset) < half && Math.abs(body.y - lineY) < radius) {
    if (-vy * toIce < POCKET_DRIFT_MAX_SPEED) vy -= toIce * push
    return { ...body, vx, vy }
  }
  const side = offset >= 0 ? 1 : -1
  const postRadius = board.goalPosts[0]?.radius ?? 0
  if (Math.abs(offset) <= half + postRadius + radius) {
    if (vx * side < POCKET_DRIFT_MAX_SPEED) vx += side * push
  } else if (vy * toIce < POCKET_DRIFT_MAX_SPEED) {
    vy += toIce * push
  }
  return { ...body, vx, vy }
}

// A disc kept on the rink: off the side and end walls (behind the pocket with Rink, on the goal line
// without), the rounded corners, the goal posts and the net, the goal mouth, which a disc can't pass
// from either side (it gets behind the net around the posts, as a skater does). Bounces at
// DISC_WALL_RESTITUTION. `from` is where it was at the start of the step, to catch one crossing the
// mouth.
export function confineDisc(from: { x: number; y: number }, body: Body, board: BoardLayout): { body: Body; bounced: boolean } {
  const r = board.discRadius
  let { x, y, vx, vy } = body
  let bounced = false
  // nx, ny: the inward normal of what it hit.
  const bounce = (nx: number, ny: number) => {
    const into = vx * nx + vy * ny
    if (into < 0) {
      vx -= (1 + DISC_WALL_RESTITUTION) * into * nx
      vy -= (1 + DISC_WALL_RESTITUTION) * into * ny
    }
    bounced = true
  }

  const corner = boardCornerQuadrant(x, y, board)
  if (corner) {
    const col = circleVsRoundedCorner(x, y, r, corner.arcCenterX, corner.arcCenterY, board.cornerRadius)
    if (col.hit) {
      x = col.x
      y = col.y
      bounce(-col.nx, -col.ny)
    }
  } else {
    if (x - r < board.x) {
      x = board.x + r
      bounce(1, 0)
    }
    if (x + r > board.x + board.width) {
      x = board.x + board.width - r
      bounce(-1, 0)
    }
    const outerTop = board.y - board.behindGoalDepth
    const outerBottom = board.y + board.height + board.behindGoalDepth
    if (y - r < outerTop) {
      y = outerTop + r
      bounce(0, 1)
    }
    if (y + r > outerBottom) {
      y = outerBottom - r
      bounce(0, -1)
    }
  }

  for (const post of board.goalPosts) {
    const dx = x - post.x
    const dy = y - post.y
    const distance = Math.hypot(dx, dy)
    const min = r + post.radius
    if (distance < min) {
      const nx = distance > 0.001 ? dx / distance : 0
      const ny = distance > 0.001 ? dy / distance : post.y === board.y ? 1 : -1
      x = post.x + nx * min
      y = post.y + ny * min
      bounce(nx, ny)
    }
  }

  // The net: the goal mouth, a segment along each goal line between the posts. Without a pocket the
  // end walls above already sit on the goal lines.
  if (board.behindGoalDepth > 0) {
    const left = board.x + board.goalStart
    const right = board.x + board.goalEnd
    for (const [lineY, back] of [
      [board.y, -1],
      [board.y + board.height, 1]
    ] as const) {
      const wasBehind = (from.y - lineY) * back > 0
      const isBehind = (y - lineY) * back > 0
      if (wasBehind !== isBehind && x >= left && x <= right) {
        // Through the mouth this step: back on the side it came from.
        const side = wasBehind ? back : -back
        y = lineY + side * r
        bounce(0, side)
        continue
      }
      const closestX = Math.min(right, Math.max(left, x))
      const dx = x - closestX
      const dy = y - lineY
      const distance = Math.hypot(dx, dy)
      if (distance < r) {
        const nx = distance > 0.001 ? dx / distance : 0
        const ny = distance > 0.001 ? dy / distance : isBehind ? back : -back
        x = closestX + nx * r
        y = lineY + ny * r
        bounce(nx, ny)
      }
    }
  }
  return { body: { x, y, vx, vy }, bounced }
}

// How far one substep may move the fastest piece, as a share of the smaller radius, so nothing passes
// through anything (a post, a disc, the net).
const SUBSTEP_MAX_DISPLACEMENT_RATIO = 0.15
const SUBSTEP_MAX_COUNT = 60

// One frame of `dt` for the whole table. Each substep: the pieces knock each other (equal-mass discs,
// discs DISC_MASS_RATIO times the puck), then each slides on (friction and SLIDE_DRAG in front of the
// goal lines, frictionless and drifting out behind them) and is kept on the rink. A goal ends the step
// at once. Then anything slower than STOP_THRESHOLD in front of the goal lines stops.
export function stepTable(state: TableState, board: BoardLayout, dt: number, friction: TableFriction): TableStep {
  const pieces = [state.puck, ...state.discs]
  const topSpeed0 = Math.max(...pieces.map(speedOf))
  const minRadius = Math.min(board.puckRadius, board.discRadius)
  const substeps = Math.max(1, Math.min(SUBSTEP_MAX_COUNT, Math.ceil((topSpeed0 * dt) / (minRadius * SUBSTEP_MAX_DISPLACEMENT_RATIO))))
  const subDt = dt / substeps
  const pr = board.puckRadius
  const dr = board.discRadius

  let puck = state.puck
  const discs = state.discs.slice()
  // Copied only when a knock changes it, so a step that hands nothing on keeps the same array.
  let pushedBy = state.pushedBy
  // A knock between pieces `a` and `b` (indexes into pushedBy), at their speeds before it.
  const handOn = (a: number, b: number, speedA: number, speedB: number) => {
    if (!pushedBy) return
    const [from, to] = speedA >= speedB ? [a, b] : [b, a]
    if (pushedBy[from] === null || pushedBy[to] === pushedBy[from]) return
    if (pushedBy === state.pushedBy) pushedBy = pushedBy.slice()
    pushedBy[to] = pushedBy[from]
  }
  let bounced = false
  let knocked = false
  let goalDoorHit: 'top' | 'bottom' | null = null

  for (let step = 0; step < substeps; step++) {
    const puckFrom = { x: puck.x, y: puck.y }
    const discFrom = discs.map((d) => ({ x: d.x, y: d.y }))

    // Two still pieces can't have come together, so they're skipped (most of the table, mid-slide),
    // and so is a pair too far apart on either axis to touch, before the distance is worked out.
    const reach = (a: Body, b: Body, distance: number) => (a.vx !== 0 || a.vy !== 0 || b.vx !== 0 || b.vy !== 0) && Math.abs(a.x - b.x) < distance && Math.abs(a.y - b.y) < distance
    for (let a = 0; a < discs.length; a++) {
      for (let b = a + 1; b < discs.length; b++) {
        if (!reach(discs[a], discs[b], dr * 2)) continue
        const hit = collideBodies(discs[a], discs[b], dr, dr, 1, 1, KNOCK_RESTITUTION)
        if (!hit.hit) continue
        if (hit.impact > 0) handOn(a + 1, b + 1, speedOf(discs[a]), speedOf(discs[b]))
        discs[a] = hit.a
        discs[b] = hit.b
        if (hit.impact >= KNOCK_SOUND_MIN_IMPACT) knocked = true
      }
    }
    for (let a = 0; a < discs.length; a++) {
      if (!reach(puck, discs[a], pr + dr)) continue
      const hit = collideBodies(puck, discs[a], pr, dr, 1, DISC_MASS_RATIO, KNOCK_RESTITUTION)
      if (!hit.hit) continue
      if (hit.impact > 0) handOn(0, a + 1, speedOf(puck), speedOf(discs[a]))
      puck = capSpeed(hit.a, MAX_PUCK_SPEED)
      discs[a] = hit.b
      if (hit.impact >= KNOCK_SOUND_MIN_IMPACT) knocked = true
    }

    puck = pocketDrift(puck, board, pr, true, subDt)
    if (!behindGoalLine(board, puck.y)) puck = slideDrag(puck, subDt)
    const moved = stepRinkPuckOnce(puck, board, subDt, friction.puck, puckFrom)
    bounced = bounced || moved.bounced
    goalDoorHit = moved.goalDoorHit ?? goalDoorHit
    puck = { x: moved.x, y: moved.y, vx: moved.vx, vy: moved.vy }
    if (moved.scored !== null) return { puck, discs, pushedBy, scored: moved.scored, bounced, knocked, goalDoorHit, atRest: false, topSpeed: speedOf(puck) }

    for (let k = 0; k < discs.length; k++) {
      // A still disc in front of the goal lines that nothing nudged stays where it is.
      if (discs[k].vx === 0 && discs[k].vy === 0 && discs[k].x === discFrom[k].x && discs[k].y === discFrom[k].y && !behindGoalLine(board, discs[k].y)) continue
      let disc = pocketDrift(discs[k], board, dr, false, subDt)
      if (!behindGoalLine(board, disc.y)) {
        const slowed = applyFriction({ x: disc.vx, y: disc.vy }, friction.disc, subDt)
        disc = slideDrag({ ...disc, vx: slowed.x, vy: slowed.y }, subDt)
      }
      const kept = confineDisc(discFrom[k], { ...disc, x: disc.x + disc.vx * subDt, y: disc.y + disc.vy * subDt }, board)
      discs[k] = kept.body
      bounced = bounced || kept.bounced
    }
  }

  const settle = (body: Body): Body => ((body.vx !== 0 || body.vy !== 0) && speedOf(body) < STOP_THRESHOLD && !behindGoalLine(board, body.y) ? { ...body, vx: 0, vy: 0 } : body)
  puck = settle(puck)
  for (let k = 0; k < discs.length; k++) discs[k] = settle(discs[k])
  const all = [puck, ...discs]
  const atRest = all.every((body) => body.vx === 0 && body.vy === 0 && !behindGoalLine(board, body.y))
  return { puck, discs, pushedBy, scored: null, bounced, knocked, goalDoorHit, atRest, topSpeed: Math.max(...all.map(speedOf)) }
}
