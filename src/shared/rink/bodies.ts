// Two round bodies with mass knocking each other (2026-12-03): Air Hockey's puck and a loose mallet,
// and Disc Hockey's puck and six discs. Momentum is kept; how much of the closing speed comes back
// is the restitution.

export interface MovingBody {
  x: number
  y: number
  vx: number
  vy: number
}

export interface BodyCollision<A extends MovingBody, B extends MovingBody> {
  a: A
  b: B
  hit: boolean
  // How hard they met: the closing speed along the line between them, 0 when they only touched.
  impact: number
}

// `a` and `b` overlapping are pushed apart along the line between their centers, each by its share
// of the overlap (the lighter one more); if they're closing, an impulse along that line with
// `restitution` moves both. Bodies that don't touch come back as they were (the same objects).
// Exactly on top of each other, `a` is pushed up the board.
export function collideBodies<A extends MovingBody, B extends MovingBody>(a: A, b: B, radiusA: number, radiusB: number, massA: number, massB: number, restitution: number): BodyCollision<A, B> {
  const minDistance = radiusA + radiusB
  const dx = a.x - b.x
  const dy = a.y - b.y
  const distance = Math.hypot(dx, dy)
  if (distance >= minDistance) return { a, b, hit: false, impact: 0 }

  const nx = distance < 0.001 ? 0 : dx / distance
  const ny = distance < 0.001 ? -1 : dy / distance
  const total = massA + massB
  const overlap = minDistance - distance
  let nextA: A = { ...a, x: a.x + nx * overlap * (massB / total), y: a.y + ny * overlap * (massB / total) }
  let nextB: B = { ...b, x: b.x - nx * overlap * (massA / total), y: b.y - ny * overlap * (massA / total) }

  // a's speed toward b along the line between them: negative when closing.
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
  if (closing >= 0) return { a: nextA, b: nextB, hit: true, impact: 0 }
  const impulse = (-(1 + restitution) * closing) / (1 / massA + 1 / massB)
  nextA = { ...nextA, vx: a.vx + (nx * impulse) / massA, vy: a.vy + (ny * impulse) / massA }
  nextB = { ...nextB, vx: b.vx - (nx * impulse) / massB, vy: b.vy - (ny * impulse) / massB }
  return { a: nextA, b: nextB, hit: true, impact: -closing }
}
