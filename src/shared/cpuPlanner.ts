// The CPU's shot planner, shared by Box Hockey and Disc Hockey (2026-12-05, Jay: the hockeys'
// repeated code shared, Box Hockey's behavior where they drifted). Both find a shot the same way:
// play every candidate out with the game's own physics, score how each one ends, and pick from the
// best. Each game hands over its candidates, its playout (one physics step a call) and its scoring,
// and picks its shot from the ranked list; this works the search a slice at a time, so it never holds
// the JS thread for long. On an LG Stylo 6 a whole Box Hockey plan at Medium held it 0.6 to 0.8 s,
// and Hard several times that, with the board frozen meanwhile, a sliding puck included (2026-11-29).

// How many physics steps a slice plays between looks at the clock, inside a playout as well as
// between them: a few tenths of a ms of Box Hockey's one puck on a slow phone. Disc Hockey looked only
// between whole playouts until 2026-12-05, so a slice ran at least one whole playout of seven bodies,
// up to 600 frames on Hard, whatever its budget.
export const STEPS_PER_CLOCK_CHECK = 8

// How long one slice of a plan may hold the JS thread, in ms: longer with everything at rest, when
// nothing waits on the JS thread but the screen, than while the puck slides (Box Hockey's mid-slide
// intercept), when the game loop's physics steps have to keep landing every frame.
export const PLAN_SLICE_AT_REST_MS = 12
export const PLAN_SLICE_SLIDING_MS = 4

// The CPU's "thinking" pause before it plays, at least ([min, max] ms), counted from the start of its
// turn with the planning in it (planInSlices). Easy is the quickest and Hard the slowest: Box Hockey's
// ranges, Disc Hockey's too since 2026-12-05 (its Easy was 700 to 1100 and its Hard 400 to 700, the
// other way round).
export const CPU_THINK_MS = {
  easy: [300, 550],
  medium: [400, 650],
  hard: [500, 800]
} as const satisfies Record<string, readonly [number, number]>

export function randomCpuThinkDelayMs(difficulty: keyof typeof CPU_THINK_MS, rand: () => number = Math.random): number {
  const [min, max] = CPU_THINK_MS[difficulty]
  return min + rand() * (max - min)
}

// A plan worked a piece at a time: `work(budgetMs)` plays candidates out until that long has passed
// (always at least STEPS_PER_CLOCK_CHECK physics steps) and says whether the plan is done; `result()`
// is the shot once it is. A plan worked in slices is the same plan worked all at once: the same
// candidates in the same order, and the pick's chance is drawn only once every one has been played.
export interface ShotPlanner<Shot> {
  work: (budgetMs: number) => boolean
  result: () => Shot
}

export interface ScoredCandidate<Candidate> {
  candidate: Candidate
  score: number
}

export interface ShotSearch<Candidate, Outcome, Shot> {
  // Every shot to try, in the order they're tried.
  candidates: Candidate[]
  // Starts playing `candidate` out: each call of what it returns plays one physics step, and returns
  // how the play ended once it's over (a goal, everything at rest, out of steps), null until then.
  playOut: (candidate: Candidate) => () => Outcome | null
  // How good an ending is for the CPU: higher is better.
  score: (candidate: Candidate, outcome: Outcome) => number
  // The shot, from every candidate ranked best first (equal scores in the order tried), with whatever
  // chance the game adds (a pick among the best, the difficulty's noise). Called once, at the end.
  choose: (ranked: ScoredCandidate<Candidate>[]) => Shot
  // The clock, in ms: performance.now unless a test steps its own.
  now?: () => number
}

export function createSlicedPlanner<Candidate, Outcome, Shot>({ candidates, playOut, score, choose, now = () => performance.now() }: ShotSearch<Candidate, Outcome, Shot>): ShotPlanner<Shot> {
  const scored: ScoredCandidate<Candidate>[] = []
  // The candidate being played out, between slices.
  let playing: (() => Outcome | null) | null = null
  let shot: { value: Shot } | null = null

  const work = (budgetMs: number): boolean => {
    if (shot) return true
    const deadline = budgetMs === Infinity ? Infinity : now() + budgetMs
    let steps = 0
    while (scored.length < candidates.length) {
      if (steps > 0 && steps % STEPS_PER_CLOCK_CHECK === 0 && deadline !== Infinity && now() >= deadline) return false
      const candidate = candidates[scored.length]
      if (!playing) playing = playOut(candidate)
      const outcome = playing()
      steps++
      if (outcome !== null) {
        scored.push({ candidate, score: score(candidate, outcome) })
        playing = null
      }
    }
    shot = { value: choose(scored.slice().sort((a, b) => b.score - a.score)) }
    return true
  }

  return {
    work,
    result: () => {
      if (!shot) throw new Error('createSlicedPlanner: result() before the plan is done')
      return shot.value
    }
  }
}

// A delayed call on the turn's own timers, so the turn's cleanup cancels every slice and the shot too.
// A zero delay means the JS thread's next free moment (createTurnTimers).
export type After = (ms: number, fn: () => void) => void

// React Native's runtime scheduler, on the global where the app runs on native (the new architecture).
interface RuntimeScheduler {
  unstable_scheduleCallback: (priority: number, callback: () => void) => unknown
  unstable_cancelCallback: (task: unknown) => void
  unstable_LowPriority: number
}

// A CPU turn's timers: `after` for each delayed call, `cancel` in the turn's cleanup for every one
// still waiting. A zero delay (each slice of a plan) goes through React Native's runtime scheduler at
// low priority, which runs it as soon as the JS thread is free, frames and touches first. A zero-delay
// setTimeout waits for the next frame on Android, so a plan's 12 ms slices ran 20 to 37 ms apart and
// a Medium turn took 3.4 to 7.8 s on an LG Stylo 6, about 1 s through the scheduler (2026-12-14). The
// web and the tests have no runtime scheduler, and keep the timer.
export function createTurnTimers(): { after: After; cancel: () => void } {
  const cancels: (() => void)[] = []
  const after: After = (ms, fn) => {
    const scheduler = ms <= 0 ? (globalThis as { nativeRuntimeScheduler?: RuntimeScheduler }).nativeRuntimeScheduler : undefined
    if (scheduler) {
      // Wrapped, so the callback returns nothing: a function returned to the scheduler is run as more of the same task.
      const task = scheduler.unstable_scheduleCallback(scheduler.unstable_LowPriority, () => {
        fn()
      })
      cancels.push(() => scheduler.unstable_cancelCallback(task))
      return
    }
    const timer = setTimeout(fn, ms)
    cancels.push(() => clearTimeout(timer))
  }
  return { after, cancel: () => cancels.splice(0).forEach((cancel) => cancel()) }
}

interface PlanInSlicesOptions<Shot> {
  // How long each slice may hold the JS thread (PLAN_SLICE_AT_REST_MS, PLAN_SLICE_SLIDING_MS).
  sliceMs: number
  after: After
  // The least time from now to the shot (randomCpuThinkDelayMs; none for a mid-slide intercept, which
  // has had its reaction delay already).
  thinkMs?: number
  done: (shot: Shot) => void
}

// Works `planner` out a slice at a time, each slice its own JS task (a zero-delay `after`, the JS
// thread's next free moment with createTurnTimers), then hands the shot on once `thinkMs` has passed
// since the start, planning included: a plan that takes longer than that (a slow phone, Hard) plays as
// soon as it's done.
export function planInSlices<Shot>(planner: ShotPlanner<Shot>, { sliceMs, after, thinkMs = 0, done }: PlanInSlicesOptions<Shot>): void {
  const startedAt = performance.now()
  const slice = () => {
    if (!planner.work(sliceMs)) {
      after(0, slice)
      return
    }
    const shot = planner.result()
    const wait = thinkMs - (performance.now() - startedAt)
    if (wait > 0) after(wait, () => done(shot))
    else done(shot)
  }
  after(0, slice)
}
