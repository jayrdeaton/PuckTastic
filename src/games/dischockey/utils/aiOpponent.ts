import { MAX_DISC_SPEED } from '@/games/dischockey/constants/game'
import { AiDifficulty, BoardLayout, Body, Player } from '@/games/dischockey/types'
import { discsOf, formationSpot, goalLine } from '@/games/dischockey/utils/board'
import { stepTable, TableFriction, TableState } from '@/games/dischockey/utils/physics'

// The CPU (2026-12-03): Box Hockey's simulate-and-pick. It tries flicks of each of its discs (aimed to
// send the puck at the other goal, straight at the puck, and a few at random), plays each out with the
// real physics until everything stops or a goal, and keeps the one that leaves it best off. Worked a
// slice at a time (createShotPlanner's work), since each flick plays out hundreds of frames of seven
// bodies.

export interface PlannedFlick {
  disc: number
  vx: number
  vy: number
}

interface DifficultyProfile {
  // Aim points along the other goal's mouth, as shares of half its width either side of center.
  targets: number[]
  // Flick speeds, as shares of MAX_DISC_SPEED.
  powers: number[]
  // Random flicks per disc, for variety and the odd clearance.
  randomPerDisc: number
  // How many frames a flick is played out for (it's usually over long before).
  simFrames: number
  // Noise on the chosen flick: its angle (radians) and its speed (a share).
  angleNoise: number
  powerNoise: number
  // Picks at random among this many of the best flicks.
  pickAmong: number
  // How long the CPU looks at the table before it flicks, at least (ms, either end).
  thinkMs: [number, number]
}

const PROFILES: Record<AiDifficulty, DifficultyProfile> = {
  easy: { targets: [0], powers: [0.6, 0.9], randomPerDisc: 2, simFrames: 240, angleNoise: 0.1, powerNoise: 0.15, pickAmong: 4, thinkMs: [700, 1100] },
  medium: { targets: [-0.45, 0, 0.45], powers: [0.55, 0.8, 1], randomPerDisc: 3, simFrames: 420, angleNoise: 0.035, powerNoise: 0.08, pickAmong: 2, thinkMs: [550, 900] },
  hard: { targets: [-0.6, -0.3, 0, 0.3, 0.6], powers: [0.45, 0.65, 0.85, 1], randomPerDisc: 4, simFrames: 600, angleNoise: 0.01, powerNoise: 0.03, pickAmong: 1, thinkMs: [400, 700] }
}

export function thinkDelayMs(difficulty: AiDifficulty, rand: () => number = Math.random): number {
  const [min, max] = PROFILES[difficulty].thinkMs
  return min + rand() * (max - min)
}

function flickToward(from: { x: number; y: number }, to: { x: number; y: number }, speed: number): { vx: number; vy: number } | null {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const distance = Math.hypot(dx, dy)
  if (distance < 1) return null
  return { vx: (dx / distance) * speed, vy: (dy / distance) * speed }
}

// Every flick to try: for each of the side's discs, aimed at the spot behind the puck that sends it at
// each target along the other goal's mouth (where the disc has to meet it), straight at the puck, and
// at random.
function candidateFlicks(state: TableState, board: BoardLayout, player: Player, profile: DifficultyProfile, rand: () => number): PlannedFlick[] {
  const flicks: PlannedFlick[] = []
  const goal = goalLine(board, player === 1 ? 2 : 1)
  const goalCX = board.x + (board.goalStart + board.goalEnd) / 2
  const contact = board.puckRadius + board.discRadius
  for (const disc of discsOf(player)) {
    const from = state.discs[disc]
    for (const share of profile.targets) {
      const target = { x: goalCX + share * (board.goalWidth / 2), y: goal.y }
      const toGoal = flickToward(state.puck, target, 1)
      if (!toGoal) continue
      const ghost = { x: state.puck.x - toGoal.vx * contact, y: state.puck.y - toGoal.vy * contact }
      for (const power of profile.powers) {
        const v = flickToward(from, ghost, power * MAX_DISC_SPEED)
        if (v) flicks.push({ disc, ...v })
      }
    }
    for (const power of profile.powers) {
      const v = flickToward(from, state.puck, power * MAX_DISC_SPEED)
      if (v) flicks.push({ disc, ...v })
    }
    for (let i = 0; i < profile.randomPerDisc; i++) {
      const angle = rand() * Math.PI * 2
      const speed = (0.4 + rand() * 0.6) * MAX_DISC_SPEED
      flicks.push({ disc, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed })
    }
  }
  return flicks
}

// How good the table is for `player` once a flick has played out: a goal for it is the best there is,
// one against it (an own goal) the worst; otherwise the puck near the other goal is good and near its
// own bad, with its goalie still minding the net and a disc between the puck and its goal.
export function scoreOutcome(end: TableState, scored: 1 | 2 | null, board: BoardLayout, player: Player): number {
  if (scored === player) return 100000
  if (scored !== null) return -100000
  const theirGoal = goalLine(board, player === 1 ? 2 : 1)
  const ourGoal = goalLine(board, player)
  const goalCX = board.x + (board.goalStart + board.goalEnd) / 2
  const length = board.height
  const toTheirs = Math.hypot(end.puck.x - goalCX, end.puck.y - theirGoal.y)
  const toOurs = Math.hypot(end.puck.x - goalCX, end.puck.y - ourGoal.y)
  let score = (1 - toTheirs / length) * 400 - Math.max(0, 1 - toOurs / (length * 0.35)) * 600

  // The goalie still in front of the net.
  const [goalieIndex, ...forwards] = discsOf(player)
  const home = formationSpot(board, player, 'goalie')
  const goalie = end.discs[goalieIndex]
  score -= Math.hypot(goalie.x - home.x, goalie.y - home.y) * 0.4

  // A disc in the puck's way to our goal.
  const lane = (body: Body) => {
    const ax = end.puck.x
    const ay = end.puck.y
    const bx = goalCX
    const by = ourGoal.y
    const t = Math.max(0, Math.min(1, ((body.x - ax) * (bx - ax) + (body.y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)))
    return Math.hypot(body.x - (ax + t * (bx - ax)), body.y - (ay + t * (by - ay))) < board.discRadius + board.puckRadius
  }
  if ([goalieIndex, ...forwards].some((index) => lane(end.discs[index]))) score += 120
  return score
}

export function playOut(start: TableState, flick: PlannedFlick, board: BoardLayout, friction: TableFriction, frames: number): { end: TableState; scored: 1 | 2 | null } {
  const discs = start.discs.slice()
  discs[flick.disc] = { ...discs[flick.disc], vx: flick.vx, vy: flick.vy }
  let state: TableState = { puck: start.puck, discs }
  for (let i = 0; i < frames; i++) {
    const result = stepTable(state, board, 1, friction)
    state = { puck: result.puck, discs: result.discs }
    if (result.scored !== null) return { end: state, scored: result.scored }
    if (result.atRest) break
  }
  return { end: state, scored: null }
}

export interface ShotPlanner {
  // Plays out flicks for up to `budgetMs`; true once every flick has been tried.
  work: (budgetMs: number) => boolean
  // The chosen flick, with the difficulty's noise.
  result: () => PlannedFlick
}

export function createShotPlanner(start: TableState, board: BoardLayout, player: Player, difficulty: AiDifficulty, friction: TableFriction, rand: () => number = Math.random, now: () => number = Date.now): ShotPlanner {
  const profile = PROFILES[difficulty]
  const flicks = candidateFlicks(start, board, player, profile, rand)
  const scored: { flick: PlannedFlick; score: number }[] = []
  let next = 0
  return {
    work(budgetMs) {
      const until = now() + budgetMs
      while (next < flicks.length) {
        const flick = flicks[next++]
        const { end, scored: goal } = playOut(start, flick, board, friction, profile.simFrames)
        scored.push({ flick, score: scoreOutcome(end, goal, board, player) })
        if (now() >= until) break
      }
      return next >= flicks.length
    },
    result() {
      const ranked = scored.slice().sort((a, b) => b.score - a.score)
      // A sure goal is always taken; otherwise pick among the best few.
      const pool = ranked[0] && ranked[0].score >= 100000 ? ranked.slice(0, 1) : ranked.slice(0, profile.pickAmong)
      const chosen = pool[Math.floor(rand() * pool.length)]?.flick ?? { disc: discsOf(player)[1], vx: 0, vy: player === 1 ? -MAX_DISC_SPEED * 0.6 : MAX_DISC_SPEED * 0.6 }
      const angle = Math.atan2(chosen.vy, chosen.vx) + (rand() * 2 - 1) * profile.angleNoise
      const speed = Math.min(MAX_DISC_SPEED, Math.hypot(chosen.vx, chosen.vy) * (1 + (rand() * 2 - 1) * profile.powerNoise))
      return { disc: chosen.disc, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }
    }
  }
}
