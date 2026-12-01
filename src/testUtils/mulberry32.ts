// A seeded stand-in for Math.random (mulberry32), so a test with chance in it plays out the same every run and a
// failure can be repeated from its seed.
export function mulberry32(seed: number): () => number {
  let s = seed
  return function (): number {
    s |= 0
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
