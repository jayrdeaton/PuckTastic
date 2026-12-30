import { useAutoPaperTheme } from '@rific/auto-paper'
import { Pressable, useVibration } from '@rific/feedback-press'
import { useToast } from '@rific/toaster'
import { useBackgroundPause } from '@tastic/core'
import { MONO_FONT, useQuitConfirmation } from '@tastic/hud'
import { humanSeatsFor, liveplayActions, safeBack, useActiveRound, useAtComputer, useBackBlock, useGuideCovering } from '@tastic/shell'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Text } from 'react-native-paper'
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
import { MatchChips, SettingsDialog } from '@/shared/matchChrome'
import { matchHasProgress } from '@/shared/matchHasProgress'
import { MatchDialogs, useScoreLine, VsCpuResultCard } from '@/shared/MatchOverlays'
import { DESKTOP_WEB_MIN_WIDTH } from '@/shared/rink/constants'
import { SeatResultCards } from '@/shared/SeatResultCards'
import { SeatToasters } from '@/shared/SeatToasters'
import { useGameSound } from '@/shared/useGameSound'
import { useMatchFeedback } from '@/shared/useMatchFeedback'

// Disc Hockey's match (2026-12-03): the rink always runs top to bottom, face to face (as Box
// Hockey's board), player 1 at the bottom. Turns pass by themselves, so nobody fights for the screen:
// the whole rink is the input of whichever side may flick.
export default function GameScreen() {
  const { mode, settings: roundSettings } = useActiveRound('dischockey', DEFAULT_SETTINGS)
  const dispatch = useDispatch<Dispatch<Action>>()
  const { recordMatchOutcome } = useGameStats()
  const { clear: clearToasts } = useToast()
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

  // ─── Sounds and haptics ────────────────────────────────────────────────────
  // Every hockey's (src/shared/useMatchFeedback.ts): a wall bounce, a goal, and at game over the win
  // fanfare, the match recorded and its unlocks toasted. Disc Hockey adds its knocks and Box Hockey's
  // flick feel (a click at touch-down, a tick across the cancel line). A flick sent makes no sound or
  // buzz of its own, as Box Hockey's doesn't: the slide's knocks and bounces speak for it.
  const record = useCallback((winner: Player, profileIds: { 1?: string; 2?: string }) => recordMatchOutcome({ winner, scores: [scores[0], scores[1]], shots: state.shots, ownGoals: state.ownGoals }, { gameMode, aiDifficulty, profileIds }), [recordMatchOutcome, scores, state.shots, state.ownGoals, gameMode, aiDifficulty])
  const { playSelect } = useMatchFeedback({ phase, scores, scoreToWin, bounceCount, twoPlayer: aiPlayer === null, record })
  const vibration = useVibration()
  const vibrationRef = useRef(vibration)
  const playKnock = useGameSound(require('../../../assets/sounds/bounce.wav'))
  const playKnockRef = useRef(playKnock)
  const playSelectRef = useRef(playSelect)
  useEffect(() => {
    vibrationRef.current = vibration
    playKnockRef.current = playKnock
    playSelectRef.current = playSelect
  })
  const firstKnock = useRef(true)
  useEffect(() => {
    if (firstKnock.current) {
      firstKnock.current = false
      return
    }
    vibrationRef.current.short()
    playKnockRef.current()
  }, [knockCount])
  const onTouchDown = useCallback(() => {
    vibrationRef.current.short()
    playSelectRef.current()
  }, [])
  const onCancelLineCross = useCallback(() => vibrationRef.current.short(), [])

  const onFlick = useCallback(
    (disc: number, dx: number, dy: number, vx: number, vy: number) => {
      const velocity = flickVelocity(dx, dy, vx, vy, MAX_DISC_SPEED)
      if (velocity === null) return
      flick(discOwner(disc), disc, velocity.vx, velocity.vy)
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
  // Who the coin lands on: the side to move first, while the coin flip is on. Player 1 the rest of the
  // match, so the turn passing doesn't render the board (see Board's `coinWinner`).
  const coinWinner: Player = phase === 'coinFlip' ? currentPlayer : 1
  // On touch-down with Box Hockey's click and haptic (its stableCoinFlipTap), played here, so the Pressable's own are off.
  const startCoinFlip = useCallback(() => {
    if (flippedMatch === matchIndex) return
    setFlippedMatch(matchIndex)
    vibrationRef.current.short()
    playSelectRef.current()
  }, [flippedMatch, matchIndex])

  const desktopBoard = Platform.OS === 'web' && width >= DESKTOP_WEB_MIN_WIDTH
  const atComputer = useAtComputer()
  const seatSpots = seatToastSpots(atComputer)
  // 2 Player's halves (its Game Over cards and unlock toasts) meet at center ice, not the window's middle.
  const seatSplit = { x: board.centerX, y: board.centerY }

  const { dark, colors: themeColors } = useAutoPaperTheme()
  const bg = dark ? '#000000' : '#FFFFFF'
  const playerColor: Record<Player, string> = useMemo(() => ({ 1: themeColors.primary, 2: themeColors.secondary }), [themeColors.primary, themeColors.secondary])
  const playerOnColor: Record<Player, string> = useMemo(() => ({ 1: themeColors.onPrimary, 2: themeColors.onSecondary }), [themeColors.onPrimary, themeColors.onSecondary])
  const winner: Player = scores[0] >= scoreToWin ? 1 : 2
  const scoreLine = useScoreLine(scores, playerColor)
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
        <Board board={board} drawn={drawn} aim={aim} mover={moverShared} shotClock={shotClock} scores={scores} scoreToWin={scoreToWin} lastScoredGoal={lastScoredGoal} scoredAt={lastScoredGoal !== null ? state.puck : null} goalDoorHitCount={goalDoorHitCount} lastGoalDoorSide={lastGoalDoorSide} coinFlipAwaiting={coinFlipAwaiting} coinFlipPlaying={phase === 'coinFlip' && coinFlipStarted} coinWinner={coinWinner} showWalls={desktopBoard} />
        <TouchInputLayer humanSeats={humanPlayers} enabled={!paused && phase !== 'coinFlip'} width={localSize.width} height={localSize.height} drawn={drawn} mover={moverShared} aim={aim} onFlick={onFlick} onTouchDown={onTouchDown} onCancelLineCross={onCancelLineCross} />
        {coinFlipAwaiting && !guideCovering && <Pressable accessibilityRole='button' accessibilityLabel='Flip the coin' hapticDisabled soundDisabled style={StyleSheet.absoluteFill} onPressIn={startCoinFlip} />}
      </View>

      {ownGoalSide !== null && (
        <View pointerEvents='none' style={[styles.ownGoal, ownGoalSide === 'top' ? { top: board.y + board.goalWidth * 0.6 } : { top: board.y + board.height - board.goalWidth * 0.6 - 40 }]}>
          <Text variant='titleLarge' style={[styles.ownGoalText, { color: playerColor[ownGoalSide === 'top' ? 1 : 2], fontFamily: MONO_FONT }, faceToFace && ownGoalSide === 'top' && styles.turned]}>
            Own Goal
          </Text>
        </View>
      )}

      {phase === 'gameOver' && aiPlayer === null && <SeatResultCards winner={winner} scores={scores} playerColor={playerColor} playerOnColor={playerOnColor} spots={seatSpots} split={seatSplit} onPlayAgain={playAgain} onQuit={safeBack} />}
      {aiPlayer === null && <SeatToasters spots={seatSpots} split={seatSplit} />}
      {phase === 'gameOver' && aiPlayer !== null && <VsCpuResultCard winner={winner} scoreLine={scoreLine} playerColor={playerColor} playerOnColor={playerOnColor} onPlayAgain={playAgain} onQuit={safeBack} />}

      <MatchDialogs scoreLine={scoreLine} confirmVisible={confirmVisible} onQuit={quitMatch} onCancel={cancelBack} paused={backgroundPaused} onResume={resume} />

      <MatchChips playing={sliding} faceToFace={faceToFace} centerLineY={board.centerY} onBack={requestBack} onSettings={openSettings} />
      <SettingsDialog visible={settingsOpen} onDismiss={closeSettings} />
    </View>
  )
}

const styles = StyleSheet.create({
  local: { left: 0, position: 'absolute', top: 0 },
  ownGoal: { alignItems: 'center', height: 40, justifyContent: 'center', left: 0, position: 'absolute', right: 0 },
  ownGoalText: { fontWeight: 'bold' },
  root: { flex: 1 },
  turned: { transform: [{ rotate: '180deg' }] }
})
