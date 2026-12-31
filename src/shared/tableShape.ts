import { Platform } from 'react-native'

// A browser window at least this wide takes the table's own shape, however tall it is.
export const DESKTOP_WEB_MIN_WIDTH = 768
// In the app: a window at least this wide (no phone held upright is), and wider for its height than a
// portrait tablet (3:4, up to 0.78 inside an iPad's safe area). So a landscape iPad and any wide
// window on a Mac.
export const WIDE_WINDOW_MIN_WIDTH = 600
export const WIDE_WINDOW_MIN_ASPECT = 0.8

// Whether a match draws a real table, in its own proportions with walls around it, centered in the
// window, rather than filling the window to its edges. A phone and a portrait tablet fill: the
// device's own edge reads as the wall. A wide window stretched the table out of shape (Jay,
// 2026-12-30, on a Mac: "This looks terrible"). One rule for every game's layout and its walls, read
// from the window as it is on screen, never from a turned board's own width and height.
export function hasTableShape(windowWidth: number, windowHeight: number): boolean {
  if (Platform.OS === 'web' && windowWidth >= DESKTOP_WEB_MIN_WIDTH) return true
  return windowWidth >= WIDE_WINDOW_MIN_WIDTH && windowWidth > windowHeight * WIDE_WINDOW_MIN_ASPECT
}
