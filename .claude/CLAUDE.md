# CLAUDE.md

This file provides guidance to Claude Code when working in this repository.

# PuckTastic

Five tabletop puck games in one app, for iPhone, iPad, Android and the web (`games.infinitetoken.com/pucktastic/`), against the CPU or a friend across the table. A `@tastic/shell` pack. In Home's order:

| Game | What it is | Id |
| --- | --- | --- |
| Box Hockey | The wooden table game, turn based. The star | `boxhockey` |
| Air Hockey | Both mallets live at once | `airhockey` |
| Disc Hockey | Three discs a side, one flick a turn | `dischockey` |
| Paddles | Pong with a puck | `paddles` |
| Breaker | Bricks between the paddles, or Solo against a whole field | `breaker` |

**It was the BoxHockey app until 2026-10-24.** The slug, URL scheme, bundle ids (`com.infinitetoken.BoxHockey`, Android `com.infinitetoken.boxhockey`), EAS project and npm name (`box-hockey`) are still BoxHockey's. The bundle ids can't change: Apple ties them to the store record. AirHockey and Pong are archived repos that became Air Hockey, Paddles and Breaker.

**Expo has changed.** This app is on SDK 58. Read https://docs.expo.dev/versions/v58.0.0/ before writing code that uses it.

**Other files:** `TODO.md` (open bugs from the 2026-12-24 code review, what's left for the stores, game ideas), `docs/three-on-three.md` (Disc Hockey's design and Jay's answers), `store/README.md` and `store/google-play.md` (the store checklists), and the pack's plan at https://claude.ai/artifact/NDpksPYUmoJrJ7dRjs3Aet. `PLAN.md` is the original Box Hockey idea list, not a plan to follow.

## How these notes work

This file holds the rules as they stand now. Why each rule exists, what was measured, what was tried and what was never checked is in `.claude/notes/`, one file per topic, and is **not** loaded by itself.

- **Before you change an area, read its notes file.** Each section below names it. Most rules here look arbitrary until you know which bug they fixed.
- **To add something new:** put the rule here in a line or two, and the story (what Jay said, the cause, the numbers, what was checked) in the notes file. If a rule changes, rewrite it here and leave the old story in the notes. Don't add dated sections to this file: that is how it reached 273 KB.
- **Citations:** code comments, tests, `TODO.md`, `docs/`, `store/`, DuelTastic, TiltTastic and others cite this file by section title (CLAUDE.md, Back mid-match). The titles are in the index at the end.
- **Old names in the notes:** entries before 2026-10-24 name Box Hockey's old paths (`src/app/game.tsx`, `src/components/...`). "Where the old paths went", in `pack-structure.md`, maps them.

## Commands

```bash
npm start              # Expo dev server
npm run client         # Expo dev server (dev client build)
npm run lint           # expo lint .
npm run fix            # expo lint . --fix
npm test               # Jest
npm run typecheck      # tsc
npm run verify         # lint + test + typecheck
npm run doctor         # expo install --fix && expo-doctor
npm run build:web      # verify, then the web export under /pucktastic
npm run fingerprint:compare
```

Run `npm run verify` before finishing any task. **`build` and `update` are plain EAS commands and check nothing first.** Jay runs every build.

Servers are in `.claude/launch.json`: `box-hockey-web` (8103) and `box-hockey-metro` (8081).

**Commits** carry no `Co-Authored-By` or `Claude-Session` lines, and are authored as Jay Deaton with the email `main`'s commits have, never as Claude. In a fresh cloud checkout, set `git config user.name` and `user.email` first.

## Pack structure

Notes: `notes/pack-structure.md`. DuelTastic, TiltTastic and the other packs copy this layout.

- `src/app/`: thin routes only, each rendering one of `@tastic/shell`'s screens. `index`, `profiles`, `profile/[id]`, `stats`, `loadout/[game]`, `play/[game]`.
- `src/pack.ts`: the pack's `PackDefinition` (names, seat colors, `games` in Home's order, the options the shell reads) and its one store.
- `src/games/<id>/`: each game, exported as one `GameDefinition` from its `index.ts`.
- `src/shared/`: what two or more games use. `rink/`, `motion/`, `paddleGame/` (Paddles' and Breaker's one engine) and the hockeys' shared files.
- `src/hero/`: Home's wordmark and the title font.

Rules:

- **Every piece of code lives in one place.** Shared code never imports a game, and a game never imports another game. `eslint.config.cjs` enforces it. Code two games need moves to `src/shared/`.
- **The shell is a package** (`../React-Native-Game-Shell`: read its README and CLAUDE.md). A change to a shell screen goes there, is released, and reaches every pack with a version bump. To try one here first: `npm run build` and `yalc publish` in the package, `yalc link` here, `yalc update` after each change, and unlink before committing. Never `yalc push`.
- **A game's id comes second in a route, never first** (`loadout/boxhockey`). expo-router strips the web's base path off the front of in-app links, so an id that matches the path breaks them.
- **Never name Pong or Breakout** (Atari's marks), in the app or the stores. Paddles is "the arcade original", Breaker "the classic brick breaker". Copy says puck, never ball (tested); the physics code still says ball.
- **A game's blurb says what it is,** the classic it remakes, in plain words, never mechanics only a player would know.
- **Game icons** are react-native-svg components drawn in the seats' colors. Each except Disc Hockey's is hand-copied from Jay's Affinity export beside it (`art/*.svg`): when the art changes, re-export it there and copy the paths over.

### Saved data

**Never change the prefix or a key: every player would start over.** The store is `pucktastic:root`. Pinned by `store.test.ts`.

- Each game keeps `<id>Settings`, `<id>Controls`, `<id>Achievements` and `<id>Guide`. Everything else is the pack's (`appSettings`, `opponent`, `profileSelection`, `seatColors`, profiles, theme and the rest). `liveplay` is never saved.
- **Settings follow the player** (Jay): match settings load with whoever is seat 1, controls with the player in either seat. A profile is one player; `guest:1` and `guest:2` are two more. Where two seats can't share a control, seat 2 moves to the next free one for that match, unsaved.
- A new settings field needs only its default in the game's `DEFAULT_SETTINGS`. A new stats field must be optional, or `isValidStats` rejects old saves and that player's stats start over.
- **Never prune stats or settings because the profile roster looks empty.** A failed native read also reports an empty roster.
- **Seats:** seat 1 is one pick for the whole pack. Seat 2 (`opponent`) is the CPU, Solo (Breaker only, saved as `'nobody'`) or a person, and a person lasts only until the app closes. The CPU's level is per game.
- `src/importBoxHockey1.ts` copies a BoxHockey 1.0 save over once. It's temporary: `TODO.md` has when and how to remove it (not before May 2027).
- `store/seed/write-store.py` writes the same keys for the store screenshots. Keep it in step.

## Tooling

Notes: `notes/project-and-tooling.md`, `notes/package-releases.md` (what each round of updates changed here), `notes/fleet-audits.md` (the 2026-09 and 2026-10 audits).

- **Shared configs:** `@infinitetoken/eslint-config`, `jest-config` and `tsconfig`. Keep local files to what's truly this app's.
- **`metro.config.js` is not boilerplate.** It keys Metro's cache on this app's config, or the web build can be served another app's name and settings. Don't delete it.
- **The web draws its icons from `assets/fonts/icons.woff2`,** a font of just the ones in use, in place of the full 573 KB one (2027-01-01). `metro.config.js` swaps it in with `withIconFont` from `@infinitetoken/metro-config`. A new icon, or a package update that brings one, fails `iconFont.test.ts` until you run `npm run icon-font` and keep both files it writes. Write icon names out whole: one put together as the app runs is found only as `` `arrow-${way}-bold` `` or `` `${name}-outline` ``. iPhone and Android have the full font.
- **Held back:** TypeScript 7 (typescript-eslint), ESLint 10 (eslint-plugin-react) and Babel 8 (Expo's toolchain), plus what the SDK pins. Recheck at each update. The three typescript-eslint packages stay on one version, or lint fails with "Cannot redefine plugin".
- **npm never adds a missing peer** (the fleet's `legacy-peer-deps`): when the shell gains one, add it here. `react-native-sortables` and `@react-native/jest-preset` are here for that. `npx expo install @types/react` writes to `dependencies`; move it to `devDependencies`.
- **Pods after an Expo update:** if `pod install` refuses, `pod update --no-repo-update` with all the Expo pods named together. CocoaPods needs `LANG=en_US.UTF-8`.
- **Import icons from `@expo/vector-icons/MaterialCommunityIcons`,** never the package's barrel, which bundles every icon set.
- **The web dev server** re-runs the server bundle on every page load. If its memory climbs again, look for something that loads Skia, or keeps a reference between runs, during the server render.
- **Refs are mirrored in an effect** (`useEffect(() => { ref.current = value })`), never during render.

**Tests** are in `src/__tests__/` and each game's or shared folder's own `__tests__/`. The shell's screens are tested in the shell. Native mocks are one file per module in `src/__mocks__/`, picked up without a `jest.mock()`; `jest.setup.cjs` holds only setup. Several tests scan the source to pin a rule (`boardRendering`, `backBlock`, `uprightDialogs`, `lettering`, `statusBar`, `guideHold`, `loadoutDials`): when one fails, the rule is in this file.

## The loadout and settings

Notes: `notes/loadout-and-settings.md`.

- **One description, drawn two ways.** Each game's `LoadoutSharedControls` draws its `SectionedDropdown`s inside `<OptionGroup compact={compact}>`: a captioned, scrolling list with one person, bare dials when two or more share the screen. Hand on the shell's `compact`; never build a second layout.
- **One row per dial, never split** (Jay: "The whole point is to make the next screen more intuitive"). A dial with two sections stays one row, the second named in its caption. A single on/off option is a toggle row.
- **A dial's menu is titled by its `accessibilityLabel`,** so word it as a title. Puck speed and each size are dials of their own.
- **The hockeys' dials share their names and lists** (`src/shared/hockeyOptions.ts`): Puck speed, Slap shot, Match rules, "First to N". Disc Hockey's Slap shot is still saved as `eager`.
- Box Hockey's and Disc Hockey's dial rows use a gap of 14 so six fit a 375pt phone. A seventh dial wraps.
- Box Hockey keeps Flick (the default), Stick, Pull, Push and its Shot preview (Jay: "Keep them"). Disc Hockey is Flick only.
- **Colors:** a color pick belongs to the profile, not the seat, and is for this pack only.
- Settings on a play screen pass no `showProfile`.

### Player colors

Notes: `notes/loadout-and-settings.md`, "A pale color reads as text".

- **Text takes the theme's shade, fills take the color as picked** (`usePlayerColors()` in `src/shared/playerColors.ts`: `text`, `fill` and `onFill`). Words, scores and arrows on a card use `text`; a paddle, a disc, a crease, a board's lines and a button use `fill`, with `onFill` for what's written on it. Jay turned down a "mustard" yellow, so never fill anything with `text` or `colors.primary`.
- **Keep `seatTheme` beside `paletteTone` in `src/pack.ts`.** Without it the shell reads the seats' colors back from the theme and saves the darker shade as the player's pick. `playerColors.test.tsx` covers both.
- `PackProviders` (`src/providers.tsx`) gives every dialog's main button player 1's color as picked.

## How to Play

Notes: `notes/how-to-play.md`. In code it's `guide`, never "onboarding".

- **The cards open over the board the first time a match starts** (`atStart` on every game's `guide`), upright, at player 1's end, in 2 Player too. Every play screen's `paused` takes the shell's `useGuideCovering()`, and anything that listens without checking `paused` (Box Hockey's taps, drags and face-off keys) checks it too.
- **`getGuideSteps` is pure and built from the live settings,** so a replay always describes the next match. Check every claim against the engine.
- **Copy:** Title Case titles, one-word buttons, bodies of 90 characters or less, no rhetorical questions, every sentence true for everyone who can see it. Never "the far goal" (on a desktop both players face the same way). Touch and desktop get their own words. Tested.
- `GuideShotArt` reads `CONTROL_SCHEME_SIGN`, so the drawn drag can't drift from the engine.
- **Bump a game's `GUIDE_VERSION` only for a real change to its controls or rules:** everyone sees the cards again.

## The match screen

Notes: `notes/match-screen.md`.

- **Back:** each play screen calls `useBackBlock(hasProgress, requestBack)`, so a system back asks "Quit Match?" exactly when the back chip would. Quit in Quit Match? and Paused is the hook's `quit`; `safeBack` would be stopped by the block. At 0-0 and at Game Over, back leaves at once, and Game Over's Quit uses `safeBack`. `hasProgress` is `shared/matchHasProgress.ts` for the hockeys; the paddle screen's also counts a lost life or a broken brick alone.
- **Leaving the app pauses the match until a player taps Resume** (`useBackgroundPause`), Control Center and call banners included. Everything timed (physics, serves, face-offs, the CPU, the shot clock) must follow `paused`, and a CPU caught mid-windup is cancelled so it plans again.
- **The chips** are the shell's `MatchChips`: top corners for one person, on the line between the players face to face, the page's corners and always up at a computer. A game passes only `playing`, `faceToFace` and, off-center boards, `centerLineY`. **`playing` must leave time to back out** (Jay): false until the puck actually moves (Air Hockey's `puckInPlay`) or the serve goes.
- **Dialogs are always upright.** Never pass a dialog a `rotation`: only a board turns.
- **Cards and dialogs over a match** are `@rific/dialogs`' (`OverlayCard`, `OverlayBackdrop`, `useOverlayCardColors()`, `DialogHeader`), through `src/shared/MatchOverlays.tsx` and `SeatResultCards.tsx`. Never hand-roll a card, a scrim or its colors. The primary button is filled, the other outlined, side by side.
- **2 Player's Game Over is one card per seat,** in that player's half, facing them. Quit acts at once; Play Again waits for both players (Jay).
- **Unlocks are toasts, never lines on a card.** In 2 Player each seat's stack sits in that player's half, turned to face them (`SeatToasters`), at the same spots as the result cards.
- **The hockeys' sounds, haptics and results go through `src/shared/useMatchFeedback.ts`:** the bounce, the goal (only when a score goes up, or Play Again cheers), the fanfare, the recorded match, the unlocks.
- The shell's `PlayRoute` keeps the screen on during a match, unless Settings turns it off. A play screen never calls `useKeepAwake` itself.

## Rotation, tablets and computers

Notes: `notes/screen-and-device.md`.

- **The OS turns the interface.** Nothing reads the accelerometer for the hold, and nothing is drawn turned for it. Seat modes come from the window's shape.
- **Phones stay portrait, tablets turn.** `app.json` lists Portrait alone in `infoPlist.UISupportedInterfaceOrientations` by hand, since Expo's own portrait list adds upside down. Don't add `requireFullScreen` or an iPad orientation list.
- **Who sits where:**

| | Phone or tablet | At a computer |
| --- | --- | --- |
| Box Hockey, Disc Hockey | Face to face in any window; the board never turns | Side by side, upright |
| Air Hockey | Face to face in a tall window, side by side in a wide one, the rink turned +90 (player 1 on the left) | Side by side, upright |
| Paddles, Breaker | The same, the court turned -90 in a tall window | Side by side, upright |

- **"At a computer" is the shell's `useAtComputer()`** (the web without a touch-first screen), never the window's width. The board's shape is a separate check, next.
- **A wide window keeps the table's own proportions,** centered, with walls drawn and the corner chips beside it, on every platform: `hasTableShape(window width, window height)` in `src/shared/tableShape.ts`, the one rule for every game's layout and walls. A phone and a portrait tablet fill the window. Pass it the window, never a turned board's own size.
- **With Rink on, those walls are the whole outline:** sides, rounded corners and the back wall behind each goal (`GoalLines`). Without the back wall the goal is an open gap (Jay). On a phone the pocket ends at the screen's edge, so nothing is drawn.
- **Every game rescales its pieces when the board changes** (`useRinkResize`, or the paddle games' own `RESCALE`): a Mac's window is resized mid-match.
- **Nothing floating over a turned board turns with it.** Only player 2's own things turn, by 180, face to face. Keep them inside the safe area with `keepOnScreen`, and a table-shaped board clear of the corner chips with `fitClearOfCornerChips`.
- **The status bar is set only through screen options.** Nothing may mount a `StatusBar` (tested), and it only hides in a Release build, not a dev client.

## The three hockeys

Notes: `notes/hockeys-shared.md`. Jay: "shared code and chrome". Look in `src/shared/` before writing anything one of them already has.

- `ice.ts`: puck friction and the mid-slide speeds, one set for all three. `flick.ts`, `FlickAnchor.tsx` and `turnGlow.ts`: one flick and one turn halo. `matchTiming.ts`: one goal pause. Also `CoinFlip.tsx`, `GoalCelebration.tsx`, `cpuPlanner.ts`, `hockeyStats.ts`, `matchStats.tsx`, `rink/Mallet.tsx`.
- Each game re-exports these from its own constants under its own names.
- **Only a board may import `CoinFlip`, `RinkMarkings` or the markings it's drawn from** (`FaceoffCircle`, `GoalDoorFlash`, `ScoreWedges`, `ZoneLine`, the app's own since 2026-12-31). They load Skia, and a play screen that imports them breaks the web. Timings live in their own files (`coinFlipTiming.ts`).
- **Still per game on purpose:** Box Hockey's face-off circles, dividers, gravity wells and aiming; each game's How to Play art; Disc Hockey's own-goal and flick achievements; Box Hockey's and the paddle games' stats engines.
- Every speed, friction and size constant is a first guess to tune by feel, and is Jay's call.

### Box Hockey

Notes: `notes/box-hockey.md`.

- **`stepPhysics` splits every frame into steps of at most dt 1.** The wells, friction and `STOP_THRESHOLD` are tuned per 60 Hz frame; a longer step can hold a puck forever on Gravity.
- **A puck that was behind the goal line beside the net can't score by sliding out** (`cameFromBehindTop`, `cameFromBehindBottom`). The CPU finds any such hole, because it plans with the real physics.
- **A puck launched from the center spot starts inside the divider** and slides out the way it's headed (`exitObstacle`), never shoved.
- **Triple Tap:** both tap their own half three times in step, then race to swipe. The swipe is judged as a Flick. A zone's detector is remounted after every release, counted or not. Touch only.
- **Stick** is contact, not a release: `utils/stick.ts` sweeps the blade against the puck, and a miss is free. The blade stays inside the walls (`clampBladeToBoard`).
- **The CPU plans a mid-slide steal for where the puck will be,** still moving, with the shot added to its speed as a strike does.

### Air Hockey

Notes: `notes/air-hockey.md`.

- **The keys go by the screen, not the rink:** Up is up for both seats, however the board is turned (`screenToLocalVector`), and a held key's speed is a share of the table's short side, eased in so a tap is a nudge (`src/shared/keySteering.ts`, which Paddles and Breaker use too). Never steer keys at `MAX_PADDLE_SPEED`.
- **A mallet has a grip:** held (follows the finger, the keys or the CPU; the puck can't move it), reaching (called back to a finger put down elsewhere) or free (slides on, bounces, gets knocked). It stays where it is after a goal.
- **A mallet can go behind its goal line with Rink, never past the center line,** and the goal mouth is shut to it from both sides (`confinePaddle`). The CPU's stays in front, or it wedges itself.
- **Touch layers send the finger's spot at touch-down** (`onBegin`): on Android `onStart` waits for the finger to move.
- After a goal the puck is served at the scored-on player's other faceoff spot if a mallet covers the first.
- Edge Guard is on by default (`edgeGuardDefault`) because the pocket behind player 1's goal sits in Android's gesture strip.

### Disc Hockey

Notes: `notes/disc-hockey.md`, and `docs/three-on-three.md`.

- **The coin flip is the only tip-off.** Every disc is Air Hockey's medium mallet's size, the goalie too. After a goal everything returns to formation and the scored-on side moves first. The shot clock is a setting, off by default, and runs only on a person's turn.
- **Nothing may come to rest behind a goal line** (`pocketDrift`), the goal mouth is solid to a disc from both sides, and a slide ends after `MAX_SLIDE_FRAMES` whatever happens.
- **An own goal is blamed on whose flick set the puck moving** (`pushedBy`), however many knocks on.
- **The turn passing must not render the board.** The board gets `coinWinner` (which changes only during the coin flip) and `moverShared`, never `currentPlayer`.
- The CPU flicks only once everything has stopped, even on Aggressive.
- It doesn't use the shell's pass and play: it's two sides across one board.

## Paddles and Breaker

Notes: `notes/paddles-and-breaker.md`. Both are `createPaddleGame` in `src/shared/paddleGame/`; Breaker is Paddles with `hasBricks`.

- **Scores** sit small and faded against the wall beside the center line, never in line with a paddle or out in play (Jay: "too in your face"). At a computer they grow with the court (`scoreLabelSize`), always short of Breaker's bricks. Breaker's Solo shows none.
- **Only a paddle's face plays the ball.** Past the face it's a miss: a paddle's end pushing it against a wall froze the match for good.
- **The serve waits for every human's finger** (`serveHeld`), except at a computer or with Tilt Control.
- **Breaker serves from a paddle:** player 1 first, then whoever lost the ball. Paddles serves from the middle.
- **Bricks** are wide and thin, sized off the court's width across, and a resize lays the field out again, keeping what's broken.
- **Tilt steers by how far the right edge dips** (`@tastic/input`'s `edgeDip`), never by `gamma`, which jumps when the phone is held upright. **A finger down has the paddle to itself,** and tilt recalibrates from where it lifted. `TiltInputLayer` is the app's only `DeviceMotion` listener.
- Pass `computeBoardLayout` the play screen's own `desktopBoard`: a turned court's width is the screen's height.

## Motion and performance

Notes: `notes/motion-and-performance.md`. Measured on Jay's LG Stylo 6 with the `android-perf-usb` skill.

- **Physics runs on the JS thread; the render doesn't follow it.** Every game's reducer runs in `src/shared/motion/useMotionReducer.ts`. A `step` that only moves pieces doesn't render: the UI thread draws them, about 24 ms behind. `renders` picks what does (a score, a phase, a broken brick).
- **Anything that acts on where the pieces are reads the live state** (`live()`, `onStep`, getters), never the rendered `state`.
- A step that puts a piece somewhere new is a `jumps` step. `redraws` says which renders make Skia record the board again, so the drawing waits only for those.
- **Keep the board from rendering during play.** Each render makes Skia record the whole scene: 5 to 40 ms on the Stylo, up to 330 in Disc Hockey. Pass what changes often as a shared value (`waiting`, `brokenBricks`, `moverShared`). The React Compiler is off, so boards are memoized by hand, and the chips and dialogs come from `shared/matchChrome.ts` and need stable props. Pinned by `boardRendering.test.ts`.
- **Every board draws on `src/shared/BoardCanvas.tsx`** (opaque on Android unless the board is turned).
- **The CPU plans in slices** (`planInSlices`) on `createTurnTimers()`, never a plain `setTimeout(0)`, which waits a frame on Android. `planAIShot` is for tests and the screenshot seed.
- **Gestures never hand `scheduleOnRN` (or `runOnJS`) the component's own callback:** it leaks the whole screen. Use `useWorkletCallback(fn)` for a key and `scheduleOnRN(callWorkletCallback, key, ...)`.
- **Import `BoardHost`, never `Board`.** On the web the host loads the board only once CanvasKit is ready (`@rific/skia`'s `lazySkia`).
- `HeroTitle` stops while `active` is false: on Android, a hidden animation costs every frame of a match.
- Test performance on a Release build, with over-the-air updates off, or a relaunch runs the published update.

## Titles and fonts

Notes: `notes/titles-and-fonts.md`.

- **Titles are the wordmark's monospace** (hud's `MONO_FONT`, through `titleType` in `src/hero/fonts.ts`). Labels, body text and rows are Paper's font, so there is no `labelStyle`.
- Every `display`, `headline` or `title` Text this repo draws names `MONO_FONT` or `titleType`, and nothing keeps its own copy of the font (tested).
- How to Play's card titles are Paper's font (Jay, 2026-12-21); only the dialog's own title is the monospace. Hud decides both.

## Web

Notes: `notes/web.md`.

- **Hosting:** Vercel project `pucktastic` on the Infinite Token team. Git deploys are off; pushing a `v*` tag deploys through `.github/workflows/deploy.yml`. To redo the site at the version it's at, run that workflow by hand on `main` (`gh workflow run deploy.yml`), when Jay asks. The hub (Games-Web) proxies `/pucktastic/*` to it.
- `WEB_BASE_URL` sets the base path in `app.config.ts`, for the web only: in `app.json` it would reach native bundles and updates.
- `/_expo/static` and `/assets` are cached for a year. **`canvaskit.wasm` must keep revalidating:** its name has no hash, and a stale copy breaks every board.
- **Every route exports `generateMetadata()`**, made with `homeMetadata`, `gameMetadata` or `screenMetadata` from `@tastic/shell`, and draws `PageTitle` or `GamePageTitle`. The copy is `seo` in `src/pack.ts`. Only the route's own file counts, never `_layout`. Titles read name first; Stats, Profiles and Edit Profile are `noindex`.
- **Known:** each loadout dial on the web holds a WebGL context, and enough of them can blank a board in Chrome. The fix belongs in the shell or hud.

## Icons, stores and releases

Notes: `notes/icon-and-stores.md`, `notes/release-reviews.md`. Checklists: `store/README.md`, `store/google-play.md`.

- **One version everywhere** (Jay): a release is both apps and the web at the same number. `store.config.json`'s `apple.version` is set by hand to match.
- **Before an over-the-air update,** run `npm run fingerprint:compare`: a changed fingerprint needs a new build. An update also bumps `otaVersion` in `src/constants/release.ts`, committed first.
- **Achievement counts in the stores are floors** ("over 130"), so an update can add more. Recheck the floor, the tip-offs, boards and shot styles named there when a catalog or an option changes.
- Both stores declare expo-updates' random client ID and failed-update reports. The App Store age rating is set by hand.
- **Icons:** `icon-light`, `icon-dark`, `splash-light` and `splash-dark`, on `#FAFAFA` and `#050505`. The favicon is `splash-dark`, so it must read on light and dark tabs. The Android splash is 170 wide, not 200, or the system's circle crops it. `store/creative/android-icons.py` makes the Android icon's layers from `splash-dark`.
- `plugins/withOptionalFeatures.js` keeps a portrait screen optional on Google Play. It's the same file in DuelTastic, HexFleet, AlphaTastic and Expo-Starter; its line in `app.json` moves both fingerprints.
- `gradle/eas.init.gradle` compiles Skia one file at a time, to fit the cloud Android machine's memory.

## Open for Jay

Questions the notes left with Jay that `TODO.md` doesn't list. When one is answered, move it to its section.

- **Paddles and Breaker's serve:** nothing on the board says to put a finger down (`paddles-and-breaker.md`).
- **Breaker's versus bricks:** a shared middle field, as built, or a wall per player (`pack-structure.md`).
- **Breaker's server:** the loser of each point, with player 1 opening (`paddles-and-breaker.md`).
- **Home's bouncing puck** redraws the whole window for as long as Home is up, about two thirds of a core on the Stylo. Stop it after a few bounces? (`motion-and-performance.md`)
- **Edge Guard** is on only for new installs. Older players keep their saved off (`air-hockey.md`).
- **Box Hockey's face-off card** says "your own half", which hud's README keeps for two-player cards (`how-to-play.md`).
- **Disc Hockey and pass and play:** left off, and put to Jay as a question (`package-releases.md`).

## Sounds

- **The match sounds are PuckTastic's own set** (Jay, 2027-01-01, picked by ear): clear ringing notes and clicks off the boards, "Ice", 12 dB quieter than what they replaced, which Jay called "overly loud". HexFleet's lighter touch is the reference. DuelTastic has its own set, so the two no longer share a win or a tap.
- The level is in the files, and nothing in the code turns them up or down. Draw a new one as quiet: about -43 LUFS for a bounce or a tap, -38 for a goal or GO, -34 for a win (the loudest 400 ms).
- They're drawn in code, with nothing to license, by `~/Developer/Sounds/audition-2027-01/generate.mjs` (only on Jay's Mac, not in git).
- Button presses aren't these: they're `@tastic/shell`'s.

## Asking for a rating

`@rific/review-prompt` asks for a store rating after three good moments, three days after the first launch, once a version and 120 days apart. Not released yet, and not seen in a build of this app.

- **What counts here:** a match a person won (`SeatResultCards` for 2 Player, `VsCpuResultCard` against the CPU), and a wall cleared alone in Breaker (`paddleGame/PlayScreen.tsx`).
- **`useGoodMoment` (`src/shared/reviewPrompt.ts`) waits a beat first,** and leaving or playing again before then drops it, so the prompt can't come up over the next game.
- **Never from a button, and never a question first** ("Do you like this game?"): Google Play doesn't allow the question, and the system may show nothing.
- **The root layout imports `src/shared/reviewPrompt.ts`,** since creating the prompt is what notes the day the app was first opened. On the web it does nothing.
- **`expo-store-review` is native,** so this needs a new build: an over-the-air update made after it doesn't reach the builds before it.

## Index of the notes

Every section title this file had before 2026-12-29, by the file in `.claude/notes/` that has it now.

- **`air-hockey.md`:** Air Hockey's mallets slide, get knocked and come back
- **`box-hockey.md`:** Triple Tap tip-off; Stick control; Rink and Gravity physics
- **`disc-hockey.md`:** Disc Hockey; Disc Hockey on the LG Stylo 6
- **`fleet-audits.md`:** Bug fixes; Fleet-wide drift audit round 2; Fleet-wide drift audit round 3; Fleet package extraction round 2; Audit fixes and `@tastic/profile` 0.12
- **`hockeys-shared.md`:** Slicker ice, sooner steals, the coin's invite and one flick look; The hockeys share their code; The rink's markings came home
- **`how-to-play.md`:** How-to-play guide; How to Play over the board
- **`icon-and-stores.md`:** Icons and splash; App Store; Release prep; Portrait screen optional on Google Play
- **`loadout-and-settings.md`:** Settings and Lock Orientation; The seat button; Titled dials, and the speed dials split; Seat buttons name their seats; Settings as a list with one person, dials in 2 Player; A pale color reads as text
- **`match-screen.md`:** Background pause and stale seat profiles; Achievement toasts; Overlay cards and Blur; In-game back/settings on desktop web; Keep Awake; Unlock toasts; 2 Player Game Over, a card per seat; Result card buttons side by side; In-match chips: the shell's MatchChips; Dialogs are upright; Time to back out before play starts; Back mid-match
- **`motion-and-performance.md`:** Skia on web; Gesture callbacks leaked the game screen; Smooth puck on slower phones; Android performance on the LG Stylo 6
- **`pack-structure.md`:** Overview as it stood; Pack structure; Architecture; Saved data (in Pack structure); Seat 1 and seat 2 (in Pack structure); Loadouts follow the player (in Pack structure); Where the old paths went (in Pack structure)
- **`package-releases.md`:** `@tastic/profile` 0.14 and the scroll fade; Dependencies for 2.0.0; The 2026-11-17 `@tastic` releases; The 2026-11-20 `@tastic` releases: Edit Profile and Settings' Profile row; Shell 0.26 and the rest; Shell 0.30 and the rest; Shell 0.31; On the 2026-12-13 package releases; Shell 0.45.1; Shell 0.46.0; The 2026-12-31 package round
- **`paddles-and-breaker.md`:** Paddle labels and chips on screen; Paddles' speed ramp and scores; Breaker's bricks, serve and far wall; Tilt steering held upright; Breaker's paddle: tilt, the serve and tilt's rate
- **`project-and-tooling.md`:** Commands; Commits; Tooling; Testing; CI; Expo SDK 58; Web dev server memory; Metro cache key
- **`release-reviews.md`:** Before 2.1.1; Release review since 2.2.0
- **`screen-and-device.md`:** The OS turns tablets; OS portrait lock; Status bar: per-screen options; At a computer, side by side; A table's own shape in a wide window
- **`titles-and-fonts.md`:** Every title in the wordmark's monospace; One pass for every font, and a new profile picked for its seat
- **`web.md`:** Web on games.infinitetoken.com; Search and link previews
