// The App Store's product page header and search results art (iOS 27's creative assets, see store/README.md), and
// Google Play's feature graphic (store/google-play.md), drawn from the app's own board, never a lookalike. Board.tsx draws with Skia, which doesn't render outside the app (it
// needs CanvasKit, Reanimated and the theme provider), so the header redraws Board's own shapes as SVG from the app's
// real geometry and colors: computeBoardLayout on the iPhone 17 Pro Max layout (the screenshots' device), Classic,
// medium puck, Rink off, faceoffZoneCenters/faceoffZoneRadius for the circles, computeGoalWedges for the score arcs,
// and the dark theme's colors (the pack's seatColors from src/pack.ts, Board's white walls and 25% white lines). The
// puck's flight is a real shot played out frame by frame on the app's own stepPhysics. The search art fans the five
// games' screenshot captures out in phones (store/screenshots/raw/iphone/01-boxhockey, 03-airhockey, 04-dischockey,
// 05-paddles and 06-breaker, so take the screenshots first).
//
//   node store/creative/build.mjs
//
// Writes store/screenshots/header.png (3840 x 1646), store/screenshots/search.png (3840 x 2560) and
// store/screenshots/google-play/feature-graphic.png (1024 x 500), each with -safe and -384 previews, through the
// app-store-prep skill's creative.mjs (CREATIVE=/path/to/creative.mjs to override).
// Same bundling as store/seed/generate.mjs: esbuild with a react-native Platform stub.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(HERE, '../..')
const OUT_DIR = path.join(ROOT, 'store', 'screenshots')
const CREATIVE = process.env.CREATIVE ?? path.join(os.homedir(), '.claude/skills/app-store-prep/scripts/creative.mjs')
// The screenshots' caption font (store/screenshots.json), the closest file to the app's Menlo.
const FONT = '/System/Library/Fonts/SFNSMono.ttf'

const ENTRY = `
export { computeBoardLayout, faceoffZoneCenters, faceoffZoneRadius } from '@/games/boxhockey/utils/board'
export { stepPhysics } from '@/games/boxhockey/utils/physics'
export { computeGoalWedges, WEDGE_GAP_DEG } from '@/shared/rink/goalWedges'
export { FRICTION_LEVELS, GOAL_LINE_STROKE_WIDTH, MAX_SPEED } from '@/games/boxhockey/constants/game'
`
// The pack's seat colors, read from src/pack.ts's seatColors (importing the pack would pull in every game's screens).
const SEAT_COLORS = (() => {
  const match = fs.readFileSync(path.join(ROOT, 'src/pack.ts'), 'utf8').match(/seatColors:\s*\{\s*1:\s*'(#[0-9a-fA-F]{6})',\s*2:\s*'(#[0-9a-fA-F]{6})'\s*\}/)
  if (!match) throw new Error("couldn't read seatColors from src/pack.ts")
  return { 1: match[1], 2: match[2] }
})()
const RN_STUB = "export const Platform = { OS: 'ios', select: (o) => o.ios ?? o.native ?? o.default }"

// Inside the project, so the bundle's external requires resolve this app's node_modules.
const WORK = fs.mkdtempSync(path.join(HERE, '.build-'))
try {
  const stub = path.join(WORK, 'react-native.mjs')
  fs.writeFileSync(stub, RN_STUB)
  const bundleFile = path.join(WORK, 'bundle.cjs')
  await build({
    stdin: { contents: ENTRY, resolveDir: ROOT, loader: 'ts' },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: bundleFile,
    logLevel: 'error',
    alias: { '@': path.join(ROOT, 'src'), 'react-native': stub }
  })
  const m = createRequire(import.meta.url)(bundleFile)

  // The iPhone 17 Pro Max's screen and safe area, as in store/seed/generate.mjs.
  const board = m.computeBoardLayout(440, 956, { top: 62, bottom: 34, left: 0, right: 0 }, 'classic', 'medium', false)
  const { x, y, width, height, puckRadius, goalWidth } = board
  const p1 = SEAT_COLORS[1]
  const p2 = SEAT_COLORS[2]
  // Board.tsx's dark-mode wallColor and lineColor.
  const wall = '#FFFFFF'
  const line = 'rgba(255,255,255,0.25)'
  const goalCX = x + width / 2
  const goalAbsLeft = x + board.goalLeft
  const goalAbsRight = x + board.goalRight

  // A shot from P1's half: up and to the right, off the right wall, through the right divider hole and on into the
  // top goal (P2's, which P1 scores through), played out on stepPhysics at 60 Hz until it scores.
  const angle = (-66 * Math.PI) / 180
  let puck = { x: 380, y: 740, vx: Math.cos(angle) * m.MAX_SPEED, vy: Math.sin(angle) * m.MAX_SPEED }
  const flight = [puck]
  let scored = null
  for (let i = 0; i < 600 && scored === null; i++) {
    const r = m.stepPhysics(puck, board, 1, m.FRICTION_LEVELS.medium)
    puck = { x: r.x, y: r.y, vx: r.vx, vy: r.vy }
    flight.push(puck)
    scored = r.scored
    if (r.stopped) break
  }
  if (scored !== 1) throw new Error(`the header's shot no longer scores for P1 (scored ${scored}): the physics changed, pick a new one`)

  const arc = (cx, cy, r, startDeg, sweepDeg) => {
    const a0 = (startDeg * Math.PI) / 180
    const a1 = ((startDeg + sweepDeg) * Math.PI) / 180
    return `M ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 ${Math.abs(sweepDeg) > 180 ? 1 : 0} ${sweepDeg > 0 ? 1 : 0} ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}`
  }

  // Board.tsx's static layers, in its order, at a given score (scoreToWin 5).
  function rink(scores) {
    const out = []
    const r = goalWidth / 2
    // Crease tint (0.28) and the score arcs (ScoreWedges: 2.5 wide, round caps, 5 degree gaps).
    out.push(`<g opacity="0.28"><path d="${arc(goalCX, y + height, r, 180, 180)} Z" fill="${p1}"/><path d="${arc(goalCX, y, r, 0, 180)} Z" fill="${p2}"/></g>`)
    for (const [cy, base, score, color] of [
      [y + height, 180, scores[0], p1],
      [y, 0, scores[1], p2]
    ]) {
      for (const [i, w] of m.computeGoalWedges(5, base).entries()) out.push(`<path d="${arc(goalCX, cy, r, w.startAngle + m.WEDGE_GAP_DEG / 2, w.sweepAngle - m.WEDGE_GAP_DEG)}" fill="none" stroke="${i < score ? color : line}" stroke-width="2.5" stroke-linecap="round"/>`)
    }
    // Face-off circles at rest: the ring at its resting 0.3, 1.5 wide, and the small dot (0.08 of the radius).
    const fr = m.faceoffZoneRadius(board)
    for (const [player, color] of [
      [1, p1],
      [2, p2]
    ]) {
      for (const c of m.faceoffZoneCenters(board, player)) out.push(`<circle cx="${c.x}" cy="${c.y}" r="${fr}" fill="none" stroke="${color}" stroke-width="1.5" opacity="0.3"/><circle cx="${c.x}" cy="${c.y}" r="${fr * 0.08}" fill="${color}"/>`)
    }
    // Zone lines (ZoneLine: 4 wide at 0.5, 0.72 of each half from its goal line).
    const zone = 0.72
    out.push(`<g opacity="0.5" stroke-width="4"><line x1="${x}" x2="${x + width}" y1="${y + height - (height / 2) * zone}" y2="${y + height - (height / 2) * zone}" stroke="${p1}"/><line x1="${x}" x2="${x + width}" y1="${y + (height / 2) * zone}" y2="${y + (height / 2) * zone}" stroke="${p2}"/></g>`)
    // Goal lines (Rink off: white), the divider, its posts and the colored goal posts.
    const gl = m.GOAL_LINE_STROKE_WIDTH
    for (const [x1, x2, gy] of [
      [x, goalAbsLeft, y],
      [goalAbsRight, x + width, y],
      [x, goalAbsLeft, y + height],
      [goalAbsRight, x + width, y + height]
    ])
      out.push(`<line x1="${x1}" x2="${x2}" y1="${gy}" y2="${gy}" stroke="${wall}" stroke-width="${gl}"/>`)
    for (const o of board.obstacles) out.push(`<rect x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" fill="${wall}"/>`)
    for (const p of board.wallPosts) out.push(`<circle cx="${p.x}" cy="${p.y}" r="${p.radius}" fill="${wall}"/>`)
    for (const p of board.goalPosts) out.push(`<circle cx="${p.x}" cy="${p.y}" r="${p.radius}" fill="${p.player === 1 ? p1 : p2}"/>`)
    return out.join('\n')
  }

  // The puck in flight (Board's Disc: black, a white 2-wide ring while it moves), with fading copies of where it was
  // over the frames before, the motion a still can't show.
  function puckAt(frame, ghosts, stride) {
    const out = []
    for (let k = ghosts; k >= 1; k--) {
      const p = flight[Math.max(0, frame - k * stride)]
      out.push(`<circle cx="${p.x}" cy="${p.y}" r="${puckRadius}" fill="#000" stroke="${wall}" stroke-width="2" opacity="${(0.5 * (ghosts + 1 - k)) / (ghosts + 1)}"/>`)
    }
    const p = flight[frame]
    out.push(`<circle cx="${p.x}" cy="${p.y}" r="${puckRadius}" fill="#000" stroke="${wall}" stroke-width="2"/>`)
    return out.join('\n')
  }

  function page(name, w, h, body) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Caption'; src: url('${pathToFileURL(FONT).href}'); font-weight: 100 900; }
html, body { margin: 0; width: ${w}px; height: ${h}px; overflow: hidden; background: #000; }
.overlay { position: absolute; font-family: 'Caption', monospace; color: #fff; }
</style></head><body>${body}</body></html>`
    const file = path.join(WORK, `${name}.html`)
    fs.writeFileSync(file, html)
    return file
  }

  // Header, 3840 x 1646: one idea, the shot (its frame picked at the feature graphic's scale, s, below). The whole box on its side (the way it turns when the phone does), walled
  // the way Board draws it on desktop web, P1's red end on the left and P2's blue on the right, match point for red, and
  // the puck just through the divider, inside the safe area (x 1097-2743, y 493-1154), on its way into the blue goal. No
  // words: the name sits right under it. Portrait (px, py) turns 90 degrees: P1's bottom goes left, the left wall the top.
  const s = 3.2
  const toX = (p) => 1920 - (p.y - board.centerY) * s
  const toY = (p) => 823 + (p.x - board.centerX) * s
  const pr = puckRadius * s
  // The last frame with the whole puck in the safe area.
  const frame = flight.findLastIndex((p) => p.y < board.centerY && toX(p) - pr >= 1097 && toX(p) + pr <= 2743 && toY(p) - pr >= 493 && toY(p) + pr <= 1154)
  if (frame < 0) throw new Error("the header's shot never shows whole in the safe area: pick a new one")
  const wt = board.wallThickness
  const walls = [
    [x - wt, y - wt, wt, height + wt * 2],
    [x + width, y - wt, wt, height + wt * 2],
    [x, y - wt, goalAbsLeft - x, wt],
    [goalAbsRight, y - wt, x + width - goalAbsRight, wt],
    [x, y + height, goalAbsLeft - x, wt],
    [goalAbsRight, y + height, x + width - goalAbsRight, wt]
  ]
    .map(([rx, ry, rw, rh]) => `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="${wall}"/>`)
    .join('')
  // The board turned and drawn at `scale`, its center at (1920, cy).
  const turned = (scale, ex, ey) => `<rect width="3840" height="1646" fill="#000"/>
<g transform="matrix(0 ${scale} ${-scale} 0 ${ex} ${ey})">
${rink([4, 2])}
${walls}
${puckAt(frame, 8, 3)}
</g>`
  // The header's board fits inside what every device shows of the header in App Store Connect's Device Preview (about
  // x 330-3510 on the iPhone, y 190-1290 on iPad landscape; the app-store-prep skill's references/apple.md), 30 px clear
  // of the top and bottom: at 3.2 its long walls ran past both on iPad landscape and the rink looked open there
  // (2026-11-12). The same shot and frame, centered in that band (y 740). Google Play shows all of its feature graphic,
  // so that keeps the board at 3.2 (featureArt).
  const boxCX = x + width / 2
  const boxCY = y + height / 2
  const hs = (1290 - 190 - 60) / (width + wt * 2)
  const headerArt = turned(hs, 1920 + boxCY * hs, 740 - boxCX * hs)
  const headerFile = page('header', 3840, 1646, `<svg width="3840" height="1646" viewBox="0 0 3840 1646" xmlns="http://www.w3.org/2000/svg">${headerArt}</svg>`)

  // Google Play's feature graphic, 1024 x 500: the board as the first header drew it (3.2, centered on the 21:9), its
  // middle cut to Play's 2.048:1 (the whole 1646 tall, 3371 of its 3840 wide, centered), which keeps the board, both
  // goals and the shot. No words, no frame.
  const featureArt = turned(s, 1920 + board.centerY * s, 823 - board.centerX * s)
  const featureW = Math.round((1646 * 1024) / 500)
  const featureFile = page('feature', 1024, 500, `<svg width="1024" height="500" viewBox="${(3840 - featureW) / 2} 0 ${featureW} 1646" xmlns="http://www.w3.org/2000/svg">${featureArt}</svg>`)

  // Search results, 3840 x 2560: state the obvious, and fill the card. iOS 27's search card shows the whole 3:2 on
  // iPhone as on iPad, about 390pt wide on a phone (Jay's App Store screenshots, 2026-11-13; App Store Connect's preview
  // cropping it to the top 1500 was the preview's bug), so ten pixels here are about a point there. The first version,
  // kept to that strip and the template's middle (x 836-3004), read as mostly empty with a 15pt headline and Home's
  // menu. Now the headline runs across the top at 240px, and under it the five games fan out in phones running off the
  // bottom, in Home's order: Box Hockey, Air Hockey, Disc Hockey, Paddles and Breaker, on the app's black lit by the two
  // seats' colors. Phones from the app-store-prep skill's phone.mjs.
  const { fan } = await import(pathToFileURL(path.join(path.dirname(CREATIVE), 'phone.mjs')).href)
  const SHOTS = ['01-boxhockey', '03-airhockey', '04-dischockey', '05-paddles', '06-breaker'].map((name) => path.join(OUT_DIR, 'raw', 'iphone', `${name}.png`))
  const glow = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`
  const searchFile = page(
    'search',
    3840,
    2560,
    `
<div class="overlay" style="inset:0;background:radial-gradient(ellipse 1500px 1300px at 1100px 1750px, ${glow(p1, 0.2)} 0%, ${glow(p1, 0)} 100%), radial-gradient(ellipse 1500px 1300px at 2740px 1750px, ${glow(p2, 0.2)} 0%, ${glow(p2, 0)} 100%)"></div>
<div class="overlay" style="left:0;right:0;top:160px;display:flex;flex-direction:column;align-items:center;gap:40px;text-align:center">
  <div style="font-size:240px;line-height:1.05;font-weight:700;white-space:nowrap">Five Puck Games</div>
  <div style="font-size:112px;line-height:1.15;font-weight:700;opacity:0.85;white-space:nowrap">Play a Friend or the CPU</div>
  <div style="display:flex;gap:44px"><div style="width:260px;height:18px;border-radius:9px;background:${p1}"></div><div style="width:260px;height:18px;border-radius:9px;background:${p2}"></div></div>
</div>
${fan(SHOTS, { top: 900, scale: 0.53, gap: -50, turn: 3, drop: 70, ring: 'rgba(255,255,255,0.2)', shadow: '0 40px 140px rgba(0,0,0,0.8)' })}`
  )

  fs.mkdirSync(path.join(OUT_DIR, 'google-play'), { recursive: true })
  for (const [file, placement, out] of [
    [headerFile, 'header', 'header.png'],
    [searchFile, 'search', 'search.png'],
    [featureFile, 'feature', 'google-play/feature-graphic.png']
  ]) {
    execFileSync('node', [CREATIVE, file, placement, path.join(OUT_DIR, out)], { stdio: 'inherit' })
  }
} finally {
  fs.rmSync(WORK, { recursive: true, force: true })
}
