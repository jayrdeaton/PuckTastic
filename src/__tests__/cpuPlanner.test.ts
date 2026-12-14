import { After, CPU_THINK_MS, createSlicedPlanner, createTurnTimers, planInSlices, randomCpuThinkDelayMs, ScoredCandidate, STEPS_PER_CLOCK_CHECK } from '@/shared/cpuPlanner'
import { mulberry32 } from '@/testUtils/mulberry32'

// The hockeys' shared CPU planner (2026-12-05): Box Hockey and Disc Hockey each hand it candidates, a
// playout a step at a time and a scoring, and it works the search a slice at a time.

interface Candidate {
  id: number
  // How many physics steps this candidate's playout takes.
  length: number
}

// A search over made-up candidates: each "plays out" for its length, then ends with a value made from
// its id, and the shot is a seeded pick among the best three. `onStep` sees every step played.
function search(candidates: Candidate[], seed: number, onStep: () => void = () => {}, now?: () => number) {
  const rand = mulberry32(seed)
  return createSlicedPlanner({
    candidates,
    playOut: (candidate: Candidate) => {
      let step = 0
      return () => {
        onStep()
        step++
        return step >= candidate.length ? (candidate.id * 37) % 11 : null
      }
    },
    score: (candidate: Candidate, outcome: number) => outcome - candidate.length / 1000,
    choose: (ranked: ScoredCandidate<Candidate>[]) => ({ pick: ranked[Math.floor(rand() * Math.min(3, ranked.length))].candidate.id, noise: rand() }),
    now
  })
}

const CANDIDATES: Candidate[] = Array.from({ length: 40 }, (_, id) => ({ id, length: 1 + ((id * 53) % 300) }))

describe('createSlicedPlanner', () => {
  it('picks the same shot worked in slices as worked all at once', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const whole = search(CANDIDATES, seed)
      expect(whole.work(Infinity)).toBe(true)
      let clock = 0
      const sliced = search(CANDIDATES, seed, undefined, () => (clock += 1))
      let slices = 0
      while (!sliced.work(2)) slices++
      expect(slices).toBeGreaterThan(CANDIDATES.length)
      expect(sliced.result()).toEqual(whole.result())
    }
  })

  // Disc Hockey looked at the clock only between whole playouts, so one 600-frame Hard playout of
  // seven bodies could run far past its 12 ms slice.
  it('looks at the clock inside a long playout, and carries on from where it stopped', () => {
    let time = 0
    let steps = 0
    const planner = search(
      [{ id: 1, length: 1000 }],
      1,
      () => {
        steps++
        time += 0.1
      },
      () => time
    )
    expect(planner.work(2)).toBe(false)
    // 2 ms at 0.1 ms a step is 20 steps, and the clock is read every STEPS_PER_CLOCK_CHECK.
    expect(steps).toBeGreaterThanOrEqual(20)
    expect(steps).toBeLessThanOrEqual(20 + STEPS_PER_CLOCK_CHECK)
    while (!planner.work(2)) {
      // the rest of it
    }
    expect(steps).toBe(1000)
  })

  it('plays at least STEPS_PER_CLOCK_CHECK steps a slice, even with no time at all', () => {
    let steps = 0
    const planner = search(
      CANDIDATES,
      1,
      () => steps++,
      () => 0
    )
    expect(planner.work(-1)).toBe(false)
    expect(steps).toBe(STEPS_PER_CLOCK_CHECK)
  })

  it('never reads the clock worked all at once', () => {
    const now = jest.fn(() => 0)
    expect(search(CANDIDATES, 1, undefined, now).work(Infinity)).toBe(true)
    expect(now).not.toHaveBeenCalled()
  })

  it('has no shot before the plan is done, and keeps the one it chose', () => {
    const planner = search(CANDIDATES, 1, undefined, () => 0)
    expect(planner.work(-1)).toBe(false)
    expect(() => planner.result()).toThrow()
    expect(planner.work(Infinity)).toBe(true)
    const shot = planner.result()
    expect(planner.work(0)).toBe(true)
    expect(planner.result()).toBe(shot)
  })

  it('ranks best first, equal scores in the order tried, and chooses once', () => {
    const choose = jest.fn((ranked: ScoredCandidate<string>[]) => ranked.map((r) => r.candidate).join(''))
    const scores: Record<string, number> = { a: 1, b: 3, c: 1, d: 3, e: 2 }
    const planner = createSlicedPlanner({
      candidates: ['a', 'b', 'c', 'd', 'e'],
      playOut: (candidate: string) => () => candidate,
      score: (_candidate: string, outcome: string) => scores[outcome],
      choose
    })
    planner.work(Infinity)
    expect(planner.result()).toBe('bdeac')
    expect(choose).toHaveBeenCalledTimes(1)
  })

  it('hands an empty ranking to choose when there is nothing to try', () => {
    const planner = createSlicedPlanner({ candidates: [] as number[], playOut: () => () => 0, score: () => 0, choose: (ranked) => ranked.length })
    expect(planner.work(0)).toBe(true)
    expect(planner.result()).toBe(0)
  })
})

describe('planInSlices', () => {
  // A turn's timers, run by hand: each `after` is queued, and run() plays them in time order.
  function timers() {
    const now = jest.spyOn(performance, 'now').mockReturnValue(0)
    const queue: { at: number; fn: () => void }[] = []
    let time = 0
    const after: After = (ms, fn) => {
      queue.push({ at: time + ms, fn })
    }
    const run = () => {
      let tasks = 0
      while (queue.length > 0) {
        queue.sort((a, b) => a.at - b.at)
        const next = queue.shift()!
        time = Math.max(time, next.at)
        now.mockReturnValue(time)
        next.fn()
        tasks++
      }
      return tasks
    }
    return { after, run, elapsed: () => time, advance: (ms: number) => now.mockReturnValue((time += ms)) }
  }

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('works each slice in its own task, and hands the shot on once the think delay has passed', () => {
    const { after, run, elapsed } = timers()
    let worked = 0
    const done = jest.fn()
    const planner = { work: () => ++worked >= 4, result: () => 'shot' }
    planInSlices(planner, { sliceMs: 12, after, thinkMs: 500, done })
    expect(worked).toBe(0)
    const tasks = run()
    expect(worked).toBe(4)
    expect(tasks).toBe(5)
    expect(done).toHaveBeenCalledWith('shot')
    expect(elapsed()).toBe(500)
  })

  it('counts the planning in the think delay, and shoots as soon as a long plan is done', () => {
    const { after, run, elapsed, advance } = timers()
    const done = jest.fn()
    // Each slice takes 200 ms of the clock: four of them are past a 500 ms think delay.
    let worked = 0
    const planner = {
      work: () => {
        advance(200)
        return ++worked >= 4
      },
      result: () => 'shot'
    }
    planInSlices(planner, { sliceMs: 12, after, thinkMs: 500, done })
    run()
    expect(done).toHaveBeenCalledTimes(1)
    expect(elapsed()).toBe(800)
  })

  it('hands the shot on in the last slice with no think delay', () => {
    const { after, run } = timers()
    const done = jest.fn()
    planInSlices({ work: () => true, result: () => 'shot' }, { sliceMs: 4, after, done })
    expect(run()).toBe(1)
    expect(done).toHaveBeenCalledWith('shot')
  })
})

describe('createTurnTimers', () => {
  // React Native's runtime scheduler, stood in for: each task queued with its priority, cancellable.
  function fakeScheduler() {
    const tasks: { priority: number; callback: (() => void) | null }[] = []
    const scheduler = {
      unstable_LowPriority: 4,
      unstable_scheduleCallback: jest.fn((priority: number, callback: () => void) => {
        const task = { priority, callback: callback as (() => void) | null }
        tasks.push(task)
        return task
      }),
      unstable_cancelCallback: jest.fn((task: { callback: (() => void) | null }) => {
        task.callback = null
      })
    }
    const runAll = () => tasks.splice(0).forEach((task) => task.callback?.())
    return { scheduler, runAll }
  }

  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    delete (globalThis as { nativeRuntimeScheduler?: unknown }).nativeRuntimeScheduler
    jest.useRealTimers()
  })

  it("runs a zero delay through the runtime scheduler at low priority, where there is one, and a timer's delay on a timer", () => {
    const { scheduler, runAll } = fakeScheduler()
    ;(globalThis as { nativeRuntimeScheduler?: unknown }).nativeRuntimeScheduler = scheduler
    const { after } = createTurnTimers()
    const soon = jest.fn()
    const later = jest.fn()
    after(0, soon)
    after(300, later)
    expect(scheduler.unstable_scheduleCallback).toHaveBeenCalledTimes(1)
    expect(scheduler.unstable_scheduleCallback.mock.calls[0][0]).toBe(scheduler.unstable_LowPriority)
    runAll()
    expect(soon).toHaveBeenCalledTimes(1)
    expect(later).not.toHaveBeenCalled()
    jest.advanceTimersByTime(300)
    expect(later).toHaveBeenCalledTimes(1)
  })

  it("hands the scheduler a callback that returns nothing, so it's never taken for more of the task", () => {
    const { scheduler } = fakeScheduler()
    ;(globalThis as { nativeRuntimeScheduler?: unknown }).nativeRuntimeScheduler = scheduler
    createTurnTimers().after(0, () => () => undefined)
    const callback = scheduler.unstable_scheduleCallback.mock.calls[0][1] as () => unknown
    expect(callback()).toBeUndefined()
  })

  it('cancels every call still waiting, on the scheduler and on timers', () => {
    const { scheduler, runAll } = fakeScheduler()
    ;(globalThis as { nativeRuntimeScheduler?: unknown }).nativeRuntimeScheduler = scheduler
    const { after, cancel } = createTurnTimers()
    const fn = jest.fn()
    after(0, fn)
    after(100, fn)
    cancel()
    runAll()
    jest.advanceTimersByTime(100)
    expect(fn).not.toHaveBeenCalled()
    expect(scheduler.unstable_cancelCallback).toHaveBeenCalledTimes(1)
  })

  it('keeps a zero-delay timer without a runtime scheduler (the web)', () => {
    const { after, cancel } = createTurnTimers()
    const fn = jest.fn()
    after(0, fn)
    jest.advanceTimersByTime(0)
    expect(fn).toHaveBeenCalledTimes(1)
    after(0, fn)
    cancel()
    jest.advanceTimersByTime(0)
    expect(fn).toHaveBeenCalledTimes(1)
  })
})

describe('randomCpuThinkDelayMs', () => {
  it("stays within each difficulty's range, Easy the quickest and Hard the slowest", () => {
    expect(CPU_THINK_MS).toEqual({ easy: [300, 550], medium: [400, 650], hard: [500, 800] })
    const rand = mulberry32(3)
    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const [min, max] = CPU_THINK_MS[difficulty]
      for (let i = 0; i < 20; i++) {
        const delay = randomCpuThinkDelayMs(difficulty, rand)
        expect(delay).toBeGreaterThanOrEqual(min)
        expect(delay).toBeLessThanOrEqual(max)
      }
    }
  })
})
