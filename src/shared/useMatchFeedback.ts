import { useVibration } from '@rific/feedback-press'
import { type AchievementDefinition, broadcastDeviceUnlocks } from '@tastic/achievements'
import { useProfiles } from '@tastic/shell'
import { useEffect, useRef } from 'react'

import { useGameSound } from '@/shared/useGameSound'
import { SEAT_TOAST_STACKS, useUnlockToasts } from '@/shared/useUnlockToasts'

// What a hockey match plays and buzzes the same way in every hockey, one copy since 2026-12-05 (Jay:
// the hockeys' repeated code shared, matching Box Hockey's look and feel). Box Hockey, Air Hockey and
// Disc Hockey each wrote these until then, nearly word for word, and Disc Hockey's wall bounce had no
// haptic. Each game still adds its own on top (Box Hockey's face-off and gravity wells, Disc Hockey's
// knocks), with its own useVibration.
//
// - A wall bounce: a short haptic and the bounce sound.
// - A goal: the notification haptic and the goal sound.
// - Game over: the win fanfare, the match recorded (each game's own stats), and its unlocks as toasts:
//   in 2 Player on each seat's own stack (SeatToasters, in their half and facing them), the winner's
//   seat also getting the device-wide unlocks that are its own (broadcastDeviceUnlocks, audit F037);
//   against the CPU on the app's one Toaster.
// - playSelect plays the select click: a touch-down on a shot and the coin tap.

type Seat = 1 | 2

const SEATS: readonly Seat[] = [1, 2]
const SOLO_SEATS: readonly Seat[] = [1]

export interface MatchProfileIds {
  1?: string
  2?: string
}

// What recording a finished match hands back (useGameStats' recordMatchOutcome): each seat's new
// unlocks and the device's.
export interface RecordedMatch<TStats> {
  profiles: Partial<Record<Seat, AchievementDefinition<TStats>[]>>
  device: AchievementDefinition<TStats>[]
}

export interface MatchFeedbackInput<TStats> {
  phase: string
  scores: readonly number[]
  scoreToWin: number
  // A count that goes up with every wall bounce (the reducer's).
  bounceCount: number
  // Seat 2 is a person (2 Player), not the CPU.
  twoPlayer: boolean
  // Records the finished match with the game's own stats, once, as it ends.
  record: (winner: Seat, profileIds: MatchProfileIds) => RecordedMatch<TStats>
}

export interface MatchFeedback {
  playSelect: () => void
}

export function useMatchFeedback<TStats>({ phase, scores, scoreToWin, bounceCount, twoPlayer, record }: MatchFeedbackInput<TStats>): MatchFeedback {
  const { profiles, lastSelected } = useProfiles()
  const showUnlockToasts = useUnlockToasts()

  const vibration = useVibration()
  const vibrationRef = useRef(vibration)
  const playBounce = useGameSound(require('../../assets/sounds/bounce.wav'))
  const playGoal = useGameSound(require('../../assets/sounds/goal.wav'))
  const playWin = useGameSound(require('../../assets/sounds/win.wav'))
  const playSelect = useGameSound(require('../../assets/sounds/select.wav'), { poolSize: 8 })
  const latest = useRef({ playBounce, playGoal, playWin, record, profiles, lastSelected, showUnlockToasts, scores, scoreToWin, twoPlayer })
  useEffect(() => {
    vibrationRef.current = vibration
    latest.current = { playBounce, playGoal, playWin, record, profiles, lastSelected, showUnlockToasts, scores, scoreToWin, twoPlayer }
  })

  const firstBounce = useRef(true)
  useEffect(() => {
    if (firstBounce.current) {
      firstBounce.current = false
      return
    }
    vibrationRef.current.short()
    latest.current.playBounce()
  }, [bounceCount])

  // Only a score going up is a goal: Play Again puts both back to 0, which is no goal to cheer.
  const [score1, score2] = scores
  const prevScores = useRef([score1, score2])
  useEffect(() => {
    const [prev1, prev2] = prevScores.current
    prevScores.current = [score1, score2]
    if (score1 > prev1 || score2 > prev2) {
      vibrationRef.current.notification()
      latest.current.playGoal()
    }
  }, [score1, score2])

  // Once per match, on the step into game over (the reducer has no notion of "this is new").
  const prevPhase = useRef(phase)
  useEffect(() => {
    const ended = prevPhase.current !== 'gameOver' && phase === 'gameOver'
    prevPhase.current = phase
    if (!ended) return
    const now = latest.current
    now.playWin()
    const winner: Seat = now.scores[0] >= now.scoreToWin ? 1 : 2
    const profileIds: MatchProfileIds = { 1: now.lastSelected[1] ?? undefined, 2: now.twoPlayer ? (now.lastSelected[2] ?? undefined) : undefined }
    const result = now.record(winner, profileIds)
    const nameOf = (id?: string) => now.profiles.find((p) => p.id === id)?.name
    if (now.twoPlayer) {
      const broadcast = broadcastDeviceUnlocks(SEATS, result.profiles, result.device, profileIds, { winners: [winner] })
      now.showUnlockToasts(broadcast, SEATS, { 1: nameOf(profileIds[1]), 2: nameOf(profileIds[2]) }, SEAT_TOAST_STACKS)
    } else {
      now.showUnlockToasts(broadcastDeviceUnlocks(SOLO_SEATS, result.profiles, result.device, profileIds), SOLO_SEATS, { 1: nameOf(profileIds[1]) })
    }
  }, [phase])

  return { playSelect }
}
