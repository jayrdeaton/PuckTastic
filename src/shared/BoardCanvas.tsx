import { Canvas, Fill } from '@shopify/react-native-skia'
import { type ReactNode, useEffect } from 'react'
import { AppState, Platform, StyleSheet, View } from 'react-native'
import Animated, { measure, type SharedValue, useAnimatedRef, useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated'

interface BoardCanvasProps {
  // The play screen's background, which the canvas paints itself where it's opaque.
  background: string
  // Whether the canvas sits in a turned view (the paddle court in a tall window, Air Hockey's rink
  // in a wide one): it can't be opaque then.
  turned?: boolean
  children: ReactNode
}

// Frames the cover stays up once the canvas is laid out and Skia has its scene, for the canvas's
// surface to draw it.
const COVER_FRAMES = 3

// Every board's Skia canvas, filling its container.
//
// On Android it's opaque, painting the screen's background before the board, so Skia draws it on a
// SurfaceView, which the system composes by itself. A see-through canvas is a TextureView, and every
// frame it draws makes Android redraw the whole window around it: on an LG Stylo 6 that was about a
// third of a CPU core through a whole match, the RenderThread's 4 to 5 ms a frame (2026-11-29). A
// SurfaceView can't be turned with the view it sits in, so a turned board stays see-through; iOS and
// the web are unchanged.
//
// A SurfaceView is black until Skia first draws on it, and Skia records a canvas's scene a while after
// the screen commits (its own renderer, after the JS thread is done opening the match: about 2 s on the
// Stylo, the board blank until then whatever the canvas), and the surface is black again for a moment
// when the app comes back to the front (it goes while the app is away). So an opaque canvas sits under
// a cover in the screen's background, which the UI thread lifts COVER_FRAMES after the canvas is laid
// out and Skia has recorded the scene (SceneProbe).
export function BoardCanvas({ background, turned = false, children }: BoardCanvasProps) {
  const opaque = Platform.OS === 'android' && !turned
  return opaque ? <CoveredCanvas background={background}>{children}</CoveredCanvas> : <Canvas style={StyleSheet.absoluteFill}>{children}</Canvas>
}

function CoveredCanvas({ background, children }: { background: string; children: ReactNode }) {
  const viewRef = useAnimatedRef<View>()
  // Set once Skia has the scene: a task after Skia's renderer first commits the canvas's children
  // (SceneProbe), so after its recording (a microtask after that commit) and its request for a mapper,
  // which the UI thread then runs first.
  const recorded = useSharedValue(false)
  // Frames counted down once the canvas is laid out and recorded; the cover is up while it's above 0.
  const coverFrames = useSharedValue(COVER_FRAMES)

  useEffect(() => {
    // Back from the background, the surface is new and black until Skia draws on it again.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') coverFrames.set(COVER_FRAMES)
    })
    return () => subscription.remove()
  }, [coverFrames])

  useFrameCallback(() => {
    'worklet'
    const frames = coverFrames.get()
    if (frames <= 0 || !recorded.get()) return
    const size = measure(viewRef)
    if (size === null || size.width === 0) return
    coverFrames.set(frames - 1)
  })

  const coverStyle = useAnimatedStyle(() => ({ opacity: coverFrames.get() > 0 ? 1 : 0 }))

  return (
    <View ref={viewRef} style={StyleSheet.absoluteFill} collapsable={false}>
      <Canvas style={StyleSheet.absoluteFill} opaque>
        <Fill color={background} />
        {children}
        <SceneProbe recorded={recorded} />
      </Canvas>
      <Animated.View pointerEvents='none' style={[StyleSheet.absoluteFill, { backgroundColor: background }, coverStyle]} />
    </View>
  )
}

// Drawn last in the canvas, by Skia's own renderer: its effect runs once that renderer has committed
// the scene, and a task later Skia has recorded it (see `recorded` above). It draws nothing.
function SceneProbe({ recorded }: { recorded: SharedValue<boolean> }) {
  useEffect(() => {
    const timer = setTimeout(() => recorded.set(true), 0)
    return () => clearTimeout(timer)
  }, [recorded])
  return null
}
