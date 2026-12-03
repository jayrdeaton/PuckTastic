import { useAutoPaperTheme } from '@rific/auto-paper'
import { useKeepAwake } from '@rific/core'
import { Button, useVibration } from '@rific/feedback-press'
import { useToast } from '@rific/toaster'
import { broadcastDeviceUnlocks } from '@tastic/achievements'
import { useBackgroundPause } from '@tastic/core'
import { MONO_FONT, overlayActionStyles, OverlayBackdrop, OverlayCard, useOverlayCardColors, useQuitConfirmation } from '@tastic/hud'
import { humanSeatsFor, liveplayActions, safeBack, useActiveRound, useAtComputer, useBackBlock, useGuideCovering, useProfiles } from '@tastic/shell'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Icon, Text } from 'react-native-paper'
import { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useDispatch } from 'react-redux'
import type { Action, Dispatch } from 'redux'

import Board from '@/games/dischockey/components/BoardHost'
import TouchInputLayer from '@/games/dischockey/components/TouchInputLayer'
import { DISC_FRICTION_LEVELS, EAGER_SPEED_THRESHOLDS, FRICTION_LEVELS, MAX_DISC_SPEED } from '@/games/dischockey/constants/game'
import { useAIOpponent } from '@/games/dischockey/hooks/useAIOpponent'
import { GameRules, useGameState } from '@/games/dischockey/hooks/useGameState'
import { useGameStats } from '@/games/dischockey/hooks/useGameStats'
import { useShotClock } from '@/games/dischockey/hooks/useShotClock'
import { DEFAULT_SETTINGS } from '@/games/dischockey/redux/settingsSlice'
import { GameMode, Player } from '@/games/dischockey/types'
import { computeBoardLayout, computeLocalContainerSize, discOwner } from '@/games/dischockey/utils/board'
import { COIN_FLIP_TOTAL_MS } from '@/shared/coinFlipTiming'
import { seatToastSpots } from '@/shared/faceToFaceSeatSpots'
import { flickVelocity } from '@/shared/flick'
import { ConfirmDialog, MatchChips, SettingsDialog } from '@/shared/matchChrome'
import { matchHasProgress } from '@/shared/matchHasProgress'
import { DESKTOP_WEB_MIN_WIDTH } from '@/shared/rink/constants'
import { SeatResultCards } from '@/shared/SeatResultCards'
import { SeatToasters } from '@/shared/SeatToasters'
import { useGameSound } from '@/shared/useGameSound'
import { SEAT_TOAST_STACKS, useUnlockToasts } from '@/shared/useUnlockToasts'

const SEATS: readonly Player[] = [1, 2]
const SOLO_SEATS: readonly Player[] = [1]

// Disc Hockey's match (2026-12-03): the rink always runs top to bottom, face to face (as Box
// Hockey's board), player 1 at the bottom. Turns pass by themselves, so nobody fights for the screen:
// the whole rink is the input of whichever side may flick.
export default function GameScreen() {
  const { mode, settings: roundSettings } = useActiveRound('dischockey', DEFAULT_SETTINGS)
  const dispatch = useDispatch<Dispatch<Action>>()
  const { recordMatchOutcome } = useGameStats()
  const { profiles, lastSelected } = useProfiles()
  const { clear: clearToasts } = useToast()
  const showUnlockToasts = useUnlockToasts()
  const { scoreToWin, aiDifficulty } = roundSettings
  const aiPlayer: Player | null = mode === 'vsCpu' ? 2 : null
  const gameMode: GameMode = mode === 'twoPlayer' ? 'twoPlayer' : 'vsCpu'
  const humanPlayers = humanSeatsFor(mode) as Player[]

  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const board = useMemo(() => computeBoardLayout(width, height, insets, roundSettings.puckSize, roundSettings.discSize, roundSettings.rink), [width, height, insets, roundSettings.puckSize, roundSettings.discSize, roundSettings.rink])
  const localSize = useMemo(() => computeLocalContainerSize(width, height, 'vertical'), [width, height])
  const rules: GameRules = useMemo(() => ({ scoreToWin, friction: { puck: FRICTION_LEVELS[roundSettings.friction], disc: DISC_FRICTION_LEVELS[roundSettings.friction] }, eagerSpeed: EAGER_SPEED_THRESHOLDS[roundSettings.eager] }), [scoreToWin, roundSettings.friction, roundSettings.eager])

  // Dialogs pause play; useQuitConfirmation reads the progress lazily (hasProgressRef, mirrored
  // below), since `paused` has to reach the game's state before its scores exist.
  const [settingsOpen, setSettingsOpen] = useState(false)
  const hasProgressRef = useRef(false)
  const { confirmVisible, requestBack, cancelBack } = useQuitConfirmation(() => hasProgressRef.current, safeBack)
  const guideCovering = useGuideCovering()
  const { backgroundPaused, resume } = useBackgroundPause(() => phase !== 'gameOver' && !settingsOpen && !confirmVisible && !guideCovering)
  useKeepAwake('game')
  const paused = settingsOpen || confirmVisible || backgroundPaused || guideCovering

  const { state, live, onStep, drawn, flick, coinFlipDone, shotClockOut, resetGame } = useGameState(board, rules, paused)
  const { phase, scores, currentPlayer, mover, lastScoredGoal, lastGoalOwn, bounceCount, knockCount, goalDoorHitCount, lastGoalDoorSide } = state
  const hasProgress = matchHasProgress(phase, scores)
  useEffect(() => {
    hasProgressRef.current = hasProgress
  })
  const quitMatch = useBackBlock(hasProgress, requestBack)

  // Edge Guard holds while a slide runs (Providers' EdgeGuardBridge reads it).
  useEffect(() => {
    dispatch(liveplayActions.setActivelyPlaying(phase === 'simulating' && !paused))
    return () => {
      dispatch(liveplayActions.setActivelyPlaying(false))
    }
  }, [phase, paused, dispatch])

  // No toast stays up into a new match.
  useEffect(() => {
    if (phase === 'coinFlip') clearToasts()
  }, [phase, clearToasts])

  // Who may flick, for the board's turn cue and the flick input (both on the UI thread); nobody while
  // paused. Only a person's turn shows in the input; the board cues the CPU's turn too.
  const moverShared = useSharedValue(0)
  useEffect(() => {
    moverShared.set(paused || mover === null ? 0 : mover)
  }, [mover, paused, moverShared])
  const aim = useSharedValue([0, 0, 0, 0, 0, 0])

  const vibration = useVibration()
  const vibrationRef = useRef(vibration)
  useEffect(() => {
    vibrationRef.current = vibration
  })

  const onFlick = useCallback(
    (disc: number, dx: number, dy: number, vx: number, vy: number) => {
      const velocity = flickVelocity(dx, dy, vx, vy, MAX_DISC_SPEED)
      if (velocity === null) return
      flick(discOwner(disc), disc, velocity.vx, velocity.vy)
      vibrationRef.current.short()
    },
    [flick]
  )

  useAIOpponent({ state, live, onStep, board, aiPlayer, difficulty: aiDifficulty, rules, paused, flick })

  // ─── The shot clock ────────────────────────────────────────────────────────
  // Off by default (the loadout's Match rules). It runs on a person's turn only (the CPU flicks well
  // within any clock, and a slow phone's planning shouldn't cost it turns), from the moment everything
  // has stopped, and passes the turn when it runs out. A finger still aiming then lets go to nothing.
  const clockTurn = phase === 'aiming' && mover !== null && humanPlayers.includes(mover) ? `${mover}:${scores[0]}-${scores[1]}:${state.shots[0]}-${state.shots[1]}:${state.shotClockPasses}` : null
  const shotClockExpired = useCallback(() => {
    const now = live()
    if (now.phase !== 'aiming' || now.mover === null) return
    aim.set([0, 0, 0, 0, 0, 0])
    shotClockOut(now.mover)
    vibrationRef.current.notification()
  }, [live, aim, shotClockOut])
  const shotClock = useShotClock(clockTurn, roundSettings.shotClock, paused, shotClockExpired)

  // ─── The coin flip ─────────────────────────────────────────────────────────
  // Before the first goal: a tap anywhere flips it (Box Hockey's ceremony, shared), and its winner
  // moves first. Cleared for each new match.
  // Which match's coin was tapped (matchIndex, bumped by Play Again), so a new match waits for a new tap.
  const [matchIndex, setMatchIndex] = useState(0)
  const [flippedMatch, setFlippedMatch] = useState<number | null>(null)
  const coinFlipStarted = flippedMatch === matchIndex
  useEffect(() => {
    if (phase !== 'coinFlip' || !coinFlipStarted || paused) return
    const timer = setTimeout(coinFlipDone, COIN_FLIP_TOTAL_MS)
    return () => clearTimeout(timer)
  }, [phase, coinFlipStarted, paused, coinFlipDone])
  const coinFlipAwaiting = phase === 'coinFlip' && !coinFlipStarted
  const startCoinFlip = useCallback(() => setFlippedMatch(matchIndex), [matchIndex])

  // ─── Sounds and haptics ────────────────────────────────────────────────────
  const playBounce = useGameSound(require('../../../assets/sounds/bounce.wav'))
  const playKnock = useGameSound(require('../../../assets/sounds/select.wav'))
  const playGoal = useGameSound(require('../../../assets/sounds/goal.wav'))
  const playWin = useGameSound(require('../../../assets/sounds/win.wav'))
  const soundRef = useRef({ playBounce, playKnock, playGoal, playWin })
  useEffect(() => {
    soundRef.current = { playBounce, playKnock, playGoal, playWin }
  })
  const firstBounce = useRef(true)
  useEffect(() => {
    if (firstBounce.current) {
      firstBounce.current = false
      return
    }
    soundRef.current.playBounce()
  }, [bounceCount])
  const firstKnock = useRef(true)
  useEffect(() => {
    if (firstKnock.current) {
      firstKnock.current = false
      return
    }
    vibrationRef.current.short()
    soundRef.current.playKnock()
  }, [knockCount])
  const prevScoresRef = useRef(scores)
  useEffect(() => {
    const [prev1, prev2] = prevScoresRef.current
    prevScoresRef.current = scores
    if (scores[0] !== prev1 || scores[1] !== prev2) {
      vibrationRef.current.notification()
      soundRef.current.playGoal()
    }
  }, [scores])

  // ─── Game over: stats and unlocks ──────────────────────────────────────────
  const prevPhaseRef = useRef(phase)
  useEffect(() => {
    if (prevPhaseRef.current !== 'gameOver' && phase === 'gameOver') {
      soundRef.current.playWin()
      const matchWinner: Player = scores[0] >= scoreToWin ? 1 : 2
      const profileIds = { 1: lastSelected[1] ?? undefined, 2: aiPlayer === null ? (lastSelected[2] ?? undefined) : undefined }
      const result = recordMatchOutcome({ winner: matchWinner, scores: [scores[0], scores[1]], shots: state.shots, ownGoals: state.ownGoals }, { gameMode, aiDifficulty, profileIds })
      if (aiPlayer === null) {
        const broadcast = broadcastDeviceUnlocks(SEATS, result.profiles, result.device, profileIds, { winners: [matchWinner] })
        showUnlockToasts(broadcast, SEATS, { 1: profiles.find((p) => p.id === profileIds[1])?.name, 2: profiles.find((p) => p.id === profileIds[2])?.name }, SEAT_TOAST_STACKS)
      } else {
        showUnlockToasts(broadcastDeviceUnlocks(SOLO_SEATS, result.profiles, result.device, profileIds), SOLO_SEATS, { 1: profiles.find((p) => p.id === profileIds[1])?.name })
      }
    }
    prevPhaseRef.current = phase
  }, [phase, scores, scoreToWin, aiPlayer, aiDifficulty, lastSelected, gameMode, recordMatchOutcome, profiles, showUnlockToasts, state.shots, state.ownGoals])

  const desktopBoard = Platform.OS === 'web' && width >= DESKTOP_WEB_MIN_WIDTH
  const atComputer = useAtComputer()
  const seatSpots = seatToastSpots(atComputer)

  const { dark, colors: themeColors } = useAutoPaperTheme()
  const bg = dark ? '#000000' : '#FFFFFF'
  const { fg: cardFg, fgMuted } = useOverlayCardColors()
  const playerColor: Record<Player, string> = useMemo(() => ({ 1: themeColors.primary, 2: themeColors.secondary }), [themeColors.primary, themeColors.secondary])
  const playerOnColor: Record<Player, string> = useMemo(() => ({ 1: themeColors.onPrimary, 2: themeColors.onSecondary }), [themeColors.onPrimary, themeColors.onSecondary])
  const winner: Player = scores[0] >= scoreToWin ? 1 : 2
  const loser: Player = winner === 1 ? 2 : 1

  const progressMessage = useMemo(
    () => (
      <>
        <Text style={{ color: playerColor[1] }}>{scores[0]}</Text>
        <Text style={{ color: fgMuted }}> - </Text>
        <Text style={{ color: playerColor[2] }}>{scores[1]}</Text>
      </>
    ),
    [scores, playerColor, fgMuted]
  )
  const openSettings = useCallback(() => setSettingsOpen(true), [setSettingsOpen])
  const closeSettings = useCallback(() => setSettingsOpen(false), [setSettingsOpen])
  const playAgain = useCallback(() => {
    setMatchIndex((index) => index + 1)
    resetGame(board)
  }, [resetGame, board])

  // The chips stay up while it's someone's turn (time to back out or open Settings), and go while
  // the pieces slide. 2 Player sits face to face, so they go to the side edges at center ice.
  const faceToFace = humanPlayers.length === 2 && !atComputer
  const sliding = phase === 'simulating'
  // "Own goal" over the scored-on end for the goal's beat.
  const ownGoalSide = phase === 'scored' && lastGoalOwn ? lastScoredGoal : null

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <View style={[styles.local, { width: localSize.width, height: localSize.height }]}>
        <Board board={board} drawn={drawn} aim={aim} mover={moverShared} shotClock={shotClock} scores={scores} scoreToWin={scoreToWin} lastScoredGoal={lastScoredGoal} goalDoorHitCount={goalDoorHitCount} lastGoalDoorSide={lastGoalDoorSide} coinFlipAwaiting={coinFlipAwaiting} coinFlipPlaying={phase === 'coinFlip' && coinFlipStarted} firstPlayer={currentPlayer} showWalls={desktopBoard} />
        <TouchInputLayer humanSeats={humanPlayers} enabled={!paused && phase !== 'coinFlip'} width={localSize.width} height={localSize.height} drawn={drawn} mover={moverShared} aim={aim} onFlick={onFlick} />
        {coinFlipAwaiting && !guideCovering && <Pressable accessibilityRole='button' accessibilityLabel='Flip the coin' style={StyleSheet.absoluteFill} onPress={startCoinFlip} />}
      </View>

      {ownGoalSide !== null && (
        <View pointerEvents='none' style={[styles.ownGoal, ownGoalSide === 'top' ? { top: board.y + board.goalWidth * 0.6 } : { top: board.y + board.height - board.goalWidth * 0.6 - 40 }]}>
          <Text variant='titleLarge' style={[styles.ownGoalText, { color: playerColor[ownGoalSide === 'top' ? 1 : 2], fontFamily: MONO_FONT }, faceToFace && ownGoalSide === 'top' && styles.turned]}>
            Own Goal
          </Text>
        </View>
      )}

      {phase === 'gameOver' && aiPlayer === null && <SeatResultCards winner={winner} scores={scores} playerColor={playerColor} playerOnColor={playerOnColor} spots={seatSpots} onPlayAgain={playAgain} onQuit={safeBack} />}
      {aiPlayer === null && <SeatToasters spots={seatSpots} />}
      {phase === 'gameOver' && aiPlayer !== null && (
        <OverlayBackdrop style={styles.resultBackdrop}>
          <OverlayCard style={styles.resultCard}>
            <Icon source='trophy' size={64} color={playerColor[winner]} />
            <Text variant='headlineLarge' style={[styles.overlayTitle, { color: playerColor[winner], fontFamily: MONO_FONT }]}>
              {winner === 1 ? 'You Win!' : 'CPU Wins!'}
            </Text>
            <Text variant='bodyLarge' style={{ fontFamily: MONO_FONT }}>
              <Text style={{ color: playerColor[1] }}>{scores[0]}</Text>
              <Text style={{ color: fgMuted }}> - </Text>
              <Text style={{ color: playerColor[2] }}>{scores[1]}</Text>
            </Text>
            <View style={overlayActionStyles.actions}>
              <Button mode='outlined' onPress={safeBack} style={overlayActionStyles.actionButton} textColor={cardFg}>
                Quit
              </Button>
              <Button mode='contained' onPress={playAgain} style={overlayActionStyles.actionButton} buttonColor={playerColor[loser]} textColor={playerOnColor[loser]}>
                Play Again
              </Button>
            </View>
          </OverlayCard>
        </OverlayBackdrop>
      )}

      <ConfirmDialog visible={confirmVisible} title='Quit Match?' message={progressMessage} confirmLabel='Quit' cancelLabel='Cancel' icon='alert-circle-outline' destructive={false} onConfirm={quitMatch} onCancel={cancelBack} />
      <ConfirmDialog visible={backgroundPaused} title='Paused' message={progressMessage} confirmLabel='Resume' cancelLabel='Quit' icon='pause-circle-outline' destructive={false} onConfirm={resume} onCancel={quitMatch} />

      <MatchChips playing={sliding} faceToFace={faceToFace} centerLineY={board.centerY} onBack={requestBack} onSettings={openSettings} />
      <SettingsDialog visible={settingsOpen} onDismiss={closeSettings} />
    </View>
  )
}

const styles = StyleSheet.create({
  local: { left: 0, position: 'absolute', top: 0 },
  overlayTitle: { fontWeight: 'bold' },
  ownGoal: { alignItems: 'center', height: 40, justifyContent: 'center', left: 0, position: 'absolute', right: 0 },
  ownGoalText: { fontWeight: 'bold' },
  resultBackdrop: { paddingHorizontal: 24 },
  resultCard: { width: '100%' },
  root: { flex: 1 },
  turned: { transform: [{ rotate: '180deg' }] }
})
