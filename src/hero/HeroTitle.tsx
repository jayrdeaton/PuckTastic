import { getStaggeredWordDuration, MONO_FONT, StaggeredWord } from '@tastic/hud'
import type { HeroTitleProps } from '@tastic/shell'
import { useEffect, useRef, useState } from 'react'
import { Animated as NativeAnimated, Easing as NativeEasing, Platform, StyleSheet, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'

const LINE_DURATION_MS = 280
// The puck's vertical position is one continuous chain, not a separate drop-in followed by a
// separate idle animation: it eases down from PUCK_DROP_OFFSET to the top of its bounce range,
// then keeps ping-ponging between top and bottom forever, chained directly onto the entrance so
// there's no hand-off moment where it visibly "starts" bouncing.
const PUCK_DROP_MS = 220
const PUCK_DROP_OFFSET = -18
const BOUNCE_DURATION_MS = 550
const BOUNCE_HEIGHT = 8
// Points on the bounce's curve (see puckStyle).
const BOUNCE_SAMPLES = 24
// The web has no native driver (react-native-web warns and runs it in JS).
const NATIVE_DRIVER = Platform.OS !== 'web'

// PuckTastic's hero (PackDefinition.HeroTitle, as opposed to DuelTastic's light-trail wordmark): the
// wordmark's two words as two staggered lines of letters, then a goal-line accent - two colored bars sliding in from each side to meet
// in the middle, echoing the two goals on the real board - with a small puck dropping onto the
// seam between them once the bars land, then bouncing there for as long as the screen exists (see
// puckStyle below) as one continuous motion rather than a drop-in that hands off to a separate idle
// loop. The wordmark and bars themselves are a one-time entrance, not part of the loop. The bars are
// in the players' live colors (p1Color/p2Color), so they always match the real in-game colors. The
// bounce stops while Home is covered or the app is in the background (`active` false) and picks up
// from where it stopped when Home is back.
//
// The puck is React Native's own Animated, on the native driver, not Reanimated: on Android a
// Reanimated style change commits the whole view tree every frame, which for this bounce was about
// 3 ms of the main thread's every frame on Home on an LG Stylo 6, and the same again through a whole
// match while Home sat covered beneath it (2026-11-29). The native driver sets the puck's own view
// directly. The bars' one-time slide-in stays on Reanimated.
export function HeroTitle({ words, color, p1Color, p2Color, active }: HeroTitleProps) {
  const [wordTop, wordBottom] = words
  // The goal-line accent (and the puck that drops onto it) stay hidden until the wordmark has mostly
  // landed - one "power on" beat once the letters settle, rather than motion competing with letters
  // still flying in.
  const lineDelayMs = Math.round(getStaggeredWordDuration(wordTop.length + wordBottom.length) * 0.7)
  const puckDelayMs = lineDelayMs + LINE_DURATION_MS + 60
  const reducedMotion = useReducedMotion()

  const lineProgress = useSharedValue(reducedMotion ? 1 : 0)
  useEffect(() => {
    if (reducedMotion) return
    lineProgress.value = withDelay(lineDelayMs, withTiming(1, { duration: LINE_DURATION_MS, easing: Easing.out(Easing.cubic) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion])

  // The puck's drop-in (0 to 1: fading in, growing from 0.6), how far above the top of its bounce it
  // still is (PUCK_DROP_OFFSET up there to begin with, 0 once it has dropped), and where in its bounce it
  // is (0 to 1, one trip down and back up). Rest is translateY 0, the bounce range -BOUNCE_HEIGHT/2
  // (top) to +BOUNCE_HEIGHT/2 (bottom), so the drop-in lands on the top of the bounce and the bounce
  // just carries on from there.
  const [puckIn] = useState(() => new NativeAnimated.Value(reducedMotion ? 1 : 0))
  const [dropY] = useState(() => new NativeAnimated.Value(reducedMotion ? 0 : PUCK_DROP_OFFSET + BOUNCE_HEIGHT / 2))
  const [bounce] = useState(() => new NativeAnimated.Value(0))
  // Where the bounce stopped while Home was covered, to pick up from there.
  const bounceAtRef = useRef(0)
  const droppedRef = useRef(false)
  useEffect(() => {
    if (reducedMotion || !active) return
    // One trip of the bounce at an even pace, looped. A single timing loops on the native side by itself,
    // and starts every trip from whatever the value was as the loop began, so the loop has to begin at 0:
    // begun where the last trip ended it would go from 1 to 1, a puck that never moves again (a looped
    // sequence would be run from JS and put back to the value's first value every trip).
    const trip = (from: number) => NativeAnimated.timing(bounce, { toValue: 1, duration: (1 - from) * 2 * BOUNCE_DURATION_MS, easing: NativeEasing.linear, useNativeDriver: NATIVE_DRIVER })
    const loop = NativeAnimated.loop(trip(0))
    // The drop-in until it has landed once (from where it was, if Home was covered partway), then, back on
    // Home, the rest of the trip the puck was on.
    let lead: NativeAnimated.CompositeAnimation
    if (!droppedRef.current) {
      lead = NativeAnimated.parallel([NativeAnimated.timing(puckIn, { toValue: 1, duration: PUCK_DROP_MS, delay: puckDelayMs, easing: NativeEasing.out(NativeEasing.cubic), useNativeDriver: NATIVE_DRIVER }), NativeAnimated.timing(dropY, { toValue: 0, duration: PUCK_DROP_MS, delay: puckDelayMs, easing: NativeEasing.out(NativeEasing.cubic), useNativeDriver: NATIVE_DRIVER })])
    } else {
      bounce.setValue(bounceAtRef.current)
      lead = trip(bounceAtRef.current)
    }
    lead.start(({ finished }) => {
      if (!finished) return
      droppedRef.current = true
      bounce.setValue(0)
      loop.start()
    })
    return () => {
      lead.stop()
      loop.stop()
      bounce.stopAnimation((value) => {
        bounceAtRef.current = value >= 1 ? 0 : value
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion, active])

  const leftBarStyle = useAnimatedStyle(() => ({ opacity: lineProgress.value, transform: [{ scaleX: lineProgress.value }] }))
  const rightBarStyle = useAnimatedStyle(() => ({ opacity: lineProgress.value, transform: [{ scaleX: lineProgress.value }] }))
  // The bounce eases in and out at each end (sin, as the drop-in hands over at the top): its height at
  // each point of the trip, -cos, sampled finely enough to read as a curve.
  const [puckStyle] = useState(() => {
    const inputRange = Array.from({ length: BOUNCE_SAMPLES + 1 }, (_, i) => i / BOUNCE_SAMPLES)
    const bounceY = bounce.interpolate({ inputRange, outputRange: inputRange.map((t) => (-BOUNCE_HEIGHT / 2) * Math.cos(2 * Math.PI * t)) })
    return { opacity: puckIn, transform: [{ translateY: NativeAnimated.add(dropY, bounceY) }, { scale: puckIn.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }
  })

  return (
    <View style={styles.wrapper}>
      <StaggeredWord word={wordTop} startIndex={0} color={color} fontFamily={MONO_FONT} fontSize={40} lineHeight={48} letterSpacing={4} reducedMotion={reducedMotion} />
      <StaggeredWord word={wordBottom} startIndex={wordTop.length} color={color} fontFamily={MONO_FONT} fontSize={40} lineHeight={48} letterSpacing={4} reducedMotion={reducedMotion} />

      <View style={styles.lineRow}>
        <Animated.View style={[styles.bar, styles.barLeft, { backgroundColor: p1Color }, leftBarStyle]} />
        {/* Black fill + white ring, fixed regardless of theme - matches the real in-game puck
            (see Board.tsx's puck Circle/stroke) rather than the screen's own black/white fg. */}
        <NativeAnimated.View pointerEvents='none' style={[styles.puck, puckStyle]} />
        <Animated.View style={[styles.bar, styles.barRight, { backgroundColor: p2Color }, rightBarStyle]} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    borderRadius: 2,
    height: 4,
    width: 44
  },
  barLeft: {
    transformOrigin: 'right center'
  },
  barRight: {
    transformOrigin: 'left center'
  },
  lineRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    marginTop: 14
  },
  puck: {
    backgroundColor: '#000000',
    borderColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 2,
    height: 16,
    width: 16
  },
  wrapper: {
    alignItems: 'center'
  }
})
