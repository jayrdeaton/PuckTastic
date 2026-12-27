# TODO

Open fixes from the 2026-10-15 review of the 2026-10-08 fleet audit. Line numbers are as of that date. The F042, F094 and F010 fixes and `@tastic/profile` 0.12.0 landed on 2026-10-15, and F037 (device-wide unlocks on the winner's card only) with `@tastic/achievements` 0.6.0.

## Before launch

Nothing open: back after the match (F094) was checked live on web 2026-10-16 (see CLAUDE.md).

## After launch

1. ✅ **Android hardware back and web browser back skip "Quit Match?"** (audit F093). Fixed in JS 2026-11-12 (CLAUDE.md, "Back mid-match"): `@tastic/shell`'s new `useBackBlock` holds all four games' play screens while Quit Match? would ask. On `@tastic/shell` ^0.9.0 (released 2026-11-12), so it goes out in the first Android build; iOS has no system back mid-match, so its 2.0.0 build needs nothing (the iOS fingerprint is unchanged, so the next OTA carries it anyway), and the web gets it with the next `jrd ship release`. Not checked on an Android device or emulator.
2. ✅ **The Update Available prompt and toasts stay portrait while the screen is turned** (audit F007). Moot since 2026-11-06 (CLAUDE.md, "The OS turns tablets"): nothing is drawn turned for the hold any more, the OS turns the interface, so the prompt and toasts turn with it; hud's `RotatedFrame` and every `rotation` prop are gone (core 0.18, hud 0.34).
3. ✅ **Home's hero animation keeps looping under `/loadout` and `/game`** (audit F016). Fixed 2026-11-29 (CLAUDE.md, "Android performance on the LG Stylo 6"): `HeroTitle` stops while the shell's `active` is false (Home covered, or the app in the background) and picks up where it stopped.

## Expo SDK 58 follow-ups (2026-10-16)

Deferred to ship SDK 58 the same day:

- **Check it on a device.** Verify, typecheck and an iOS prebuild pass, but nothing ran on hardware: launch (SDK 58's scene life cycle), swiping a toast away (`@rific/toaster` 0.8.1 only had its gesture-handler 3 peer range raised, and its tests mock gesture-handler), the board's aim arrows and chevrons (moved to Skia 2.14's `PathBuilder`), and the edge-gesture guard.
- **React Native 0.88 strict types.** `@infinitetoken/tsconfig` 0.6 resolves React Native 0.88's legacy types, and React Native drops them after 0.88. This app's own code is already clean under the strict types (checked 2026-10-16 with `customConditions: ["react-native"]` only); the errors it sees are all in package source it type-checks (`@tastic/hud` 15, `@tastic/split-screen` 6, `@rific/auto-paper` 3, `@tastic/profile` 3, `@tastic/core` 1, `@rific/updater` 1). Fix those packages first (their TODO.md files), then drop the deferral.
- ✅ **Web tab title in the static HTML.** Done 2026-11-11 (CLAUDE.md, "Search and link previews"): every route exports `generateMetadata()`, so each exported page has its title, description, canonical link and link preview, and draws its own title for after hydration. Left: `@tastic/shell`'s `Fonts.tsx` still renders `<Head>` with the app's name, which each page's own title overrides; drop it in the shell once every pack draws its own.

## Disc Hockey: the fifth game (built 2026-12-03)

Turn-based hockey with three discs a side, built from `docs/three-on-three.md` (CLAUDE.md, "Disc Hockey"). The Stylo's device check is done (2026-12-14, CLAUDE.md, "Disc Hockey on the LG Stylo 6"): 60 fps with seven bodies; what's slow is the JS thread. Left before it ships:

- ✅ **The two fixes from it** (made 2026-12-14 with Jay's yes): the board no longer renders at every turn change, and the CPU planner's slices run as soon as the JS thread is free (CLAUDE.md, "Release review since 2.2.0"). Measured on the Stylo the same day: the CPU's turn 0.7 to 1.1 s at Medium (was 3.4 to 7.8) and 1.5 to 2.0 s at Hard (was 6.8 to 11.3), 2 Player Aggressive 2 JS stalls a minute (was 25) and flicks showing a median 140 ms after the lift (was 181).
- **The flick's feel, by hand** (what to try is in that section), and an iPhone and an iPad device.
- ✅ **The icon:** the one drawn in code (six discs and the puck) is the icon for now (Jay, 2026-12-15); no art to wait for.
- New store screenshots and search art for five games, and Jay's calls on the CPU taking Eager play's early flicks and on turning the rink in a wide window (the plan doc's "Left").

## Next release (reviewed 2026-12-14)

The review since 2.2.0 is in CLAUDE.md ("Release review since 2.2.0"). Both fingerprints moved (React Native 0.88.2 and Expo's patches), so it's a native build on every platform before any over-the-air update. Left:

- ✅ **Jay's calls from the review** (2026-12-14, all yes, all made): the two Stylo fixes, Box Hockey's CPU steals planned for the moving puck, Disc Hockey's own goals blamed on whose flick set the puck moving, "disc" in the keywords, and a minor release, 2.3.0 (`apple.version` set).
- **Before submitting:** new screenshots for five games (Home lists five now, and a Disc Hockey shot); the search art redrawn ("Four Puck Games"); the App Review notes pasted from `store/README.md`.
- **Google Play's first review:** every step in `store/google-play.md` ("Jay's steps"), the first bundle uploaded by hand. PuckTastic hasn't been built with `gradle/eas.init.gradle` yet, so the first Android build is its first test.
- **Games-Web:** PuckTastic's card still says "Four tabletop puck games" and `android: 'soon'` (`Games-Web/src/constants/site.ts`); five games once this ships, and the Play link once it's live.
- **Upstream (web):** the loadout's dial gauges each hold a WebGL context and remount mid-match, which can blank a board in Chrome (CLAUDE.md, "Release review since 2.2.0"); the shell's or hud's to fix.

## Later: drop the BoxHockey 1.0 import (not before May 2027)

PuckTastic 2.0 copies a BoxHockey 1.0 save into its own store on its first launch (`src/importBoxHockey1.ts`; CLAUDE.md, "Pack structure" > "Saved data"). It only matters for a device that hasn't opened a 2.x build yet, so it can go once almost nobody is still on 1.0: **no earlier than six months after 2.0 is on the App Store, and not before May 2027.** Before deleting, check App Store Connect (App Analytics or Sales and Trends, by app version) that 1.x is down to nothing. Anyone still on 1.0 afterwards just starts fresh.

To remove it:
1. Delete `src/importBoxHockey1.ts`.
2. In `src/pack.ts`, drop the `migrate:` line and the `AsyncStorage` and `createBoxHockey1Import` imports.
3. In `src/__tests__/store.test.ts`, delete the "a BoxHockey 1.0 save" tests.
4. In CLAUDE.md's "Saved data", replace the import paragraph with a line saying 1.0 saves are no longer read (and when it was removed).
5. Run `npm run verify`.

## Game ideas (2026-10-24)

Just ideas, nothing decided. Suggested order: Curling, Soccer, the Mölkky remake, with Foosball as its own bigger project.

**First: puck-on-puck collisions.** Every game today has one puck (Breaker's only hits bricks), so nothing handles two moving pucks hitting each other. Curling, Soccer and the Mölkky remake all need it, so build it once, in shared code, with the first of them. Curling is the lightest case (a few stones, gentle bumps), Soccer the heaviest (7 bodies).

- **Curling.** Already on ice, so a puck sliding to the house is curling with a different stone. Reuses Box Hockey's flick, turn-taking and "wait until everything stops". New: the house (closest to the button scores), the stones knocking each other, and a long, predictable glide (its own friction, not Box Hockey's). Sweeping could be a later variant, giving the waiting player something to do. Picked over Shuffleboard, which is the same game on a table.
- **Soccer (button football).** A remake of a game Jay used to like: each side has 3 discs and there's one puck. Turn based but fast: flick one of your discs into the puck so it banks toward the goal. Needs choosing which disc to flick (tap one, or start the flick on it). The pack notes' "Soccer may come later" could be this.
- **Mölkky remake.** Pucks as the numbered pins and the thrown piece. Hit exactly 50 to win, go over and drop back to 25. Pins stay where they slide, which is Mölkky's "stand them up where they fell" for free. Open question: from above, what counts as a pin knocked over (moved some distance, pushed off its spot)? Prototype that first. Up to 12 pucks colliding. Mölkky is likely a trademark of its Finnish maker, so give it a plain name (like "Pins") and a blurb like "the Finnish throwing game", as with Paddles and Breaker. There's already a standalone Molkky project to borrow from.
- **Skittles.** A simple mode inside the Mölkky remake (knock down as many as you can, best of N), not its own game: two pin games would read as near-duplicates.
- **Foosball.** Real time, like Air Hockey, not turn based. Great face to face across one device. New input: drag a rod to slide it, swipe to kick. Four rods a side crowds a phone, so 2 or 3 each. The biggest build here.
- **Plinko (for little kids).** Mostly luck with one choice (where to drop), which is what makes it easy for little kids: anyone can play and win. Cheap to build: a puck bouncing off fixed pegs, no puck-on-puck collisions needed. Notes: the board is vertical, unlike the rest of the pack; take turns and compare scores for a head-to-head; Plinko is The Price Is Right's trademark, so give it a plain name and a blurb like "the classic peg drop game".

## Guest stats, upstream in every game (planned 2026-12-13)

Jay, 2026-12-13: "abstract that upstream and do it in every game", of the Stats screen's Guest entry, which only CardTastic has. The plan is in `../React-Native-Game-Shell/.claude/CLAUDE.md`, "Guest stats in every game": the shell keeps a guest's stats for every game and `guestStats` goes. Here: `matchStats` and each game's `statsEngine` (Box Hockey, Disc Hockey, Air Hockey, the paddle games) write a guest's bucket the way they write a profile's, so Stats gets a Guest entry here too. Not in the 2026-12 release round. Jay's call when it's built: one Guest entry for every guest at a table, or one per seat.

## Use the shell's `useUnlockToasts` (decided 2026-12-23)

Jay, in DragonHoard: "Yes, move it". The hook is in `@tastic/shell` (its README, "Achievement toasts") since 0.43.0. When this app moves up from shell 0.32: import `useUnlockToasts` and `SEAT_TOAST_STACKS` from `@tastic/shell`, delete `src/shared/useUnlockToasts.ts`, and cut `src/__tests__/useUnlockToasts.test.tsx` to its last test ("list no unlocks", which reads this app's source); the rest is in the shell. `SeatToasters` stays here.

## Code review (2026-12-24)

From the 2026-12-24 review of all eleven released apps. Everything here was found by reading the code, and none of it was reproduced on a device or a simulator. "Reported" marks an item from a reviewer pass that wasn't re-read line by line. `tsc`, ESLint and Jest pass locally (79 suites, 1076 tests). The `useUnlockToasts` decision (2026-12-23) is already in this file and isn't repeated.

### Bugs, worst first

- **Everyone's stats count every 2 Player match as a win and never as a loss (medium).** `getOverallTotals` (`src/shared/hockeyStats.ts:197-204`), with the same shape in `src/shared/HockeyStatsSections.tsx:35`, `src/games/boxhockey/utils/statsEngine.ts:103` and `src/shared/paddleGame/utils/statsEngine.ts:121`. DuelTastic's `statsEngine.ts:104-123` has the right shape.
- **The CPU's speed is per frame, not per second (medium).** `src/shared/paddleGame/utils/aiOpponent.ts:48-51` and `src/games/airhockey/utils/aiOpponent.ts:96-102` compute `maxStep = tuning.maxApproachSpeed * MAX_PADDLE_SPEED` with no dt, and `JITTER_HOLD_TICKS` and the wander smoothing count ticks (the hooks are `src/shared/paddleGame/hooks/useAIOpponent.ts:32-36` and `src/games/airhockey/hooks/useAIOpponent.ts:27-36`). On a 120 to 144 Hz display the CPU moves 2 to 2.4 times as fast. Whether the native app runs at 120 Hz wasn't checked on a device.
- **Air Hockey: a fast puck passes through a mallet (medium).** `src/games/airhockey/hooks/useGameState.ts:100-118` tests the puck once per tick at its start position and then moves it the full step. `MAX_SPEED = 22` (`src/games/airhockey/constants/game.ts:7`) is named only in a comment and never applied, and `capSpeed` exists only in `src/games/dischockey/utils/physics.ts`. Fix: cap the speed, and test the mallets inside the puck's substeps or sweep its segment.
- **Paddles: the re-center on each serve is undone on the next tick (low).** `POINT_SERVE` (`src/shared/paddleGame/hooks/useGameState.ts:232-241`) centers the paddles in state, but `commitPaddle` (`:62-68`) returns `targetY` from `paddleTargetsRef`, which the serve never resets (`:348` and `:378` are the only resets).
- **Box Hockey face-off: if neither player taps, player 2 always wins it (low).** `src/games/boxhockey/hooks/useFaceoff.ts:94-99` dispatches `faceoffTimeout(1)` first, though the reducer (`src/games/boxhockey/hooks/useGameState.ts:600-619`) calls it a "coin-flip default".

### Checked and clean, and not reached

- **Checked and clean.** The BoxHockey 1 import against the v1.1.0, v1.1.1 and v1.1.3 sources, and Box Hockey's `physics.ts`, `useGameState` reducer, `useTripleTap` and `useAIOpponent`.
- **Not bugs.** Device-wide goals counting seat 1's side only is documented (`src/games/boxhockey/utils/statsEngine.ts:85-87`). A shooter re-hitting their own slow puck is blocked by `canIntercept` (`src/games/boxhockey/PlayScreen.tsx:787`).
- **Not reached (not read in full).** Box Hockey's `PlayScreen.tsx`, `Board.tsx`, `board.ts`, `stick.ts`, `aiOpponent.ts` and `faceoff.ts`, `shared/rink`, `shared/motion`, `matchStats.tsx` and others.

### Copies of shared code

- **Achievements.** The standard achievement ids are shared with DuelTastic, and `beatCpuFamily` is defined five times. Both belong in `@tastic/achievements`.
- **Control scheme helpers, guide slice boilerplate, stats validation primitives and player rankings.** Each is shared with DuelTastic.
- **Gradle init script.** `gradle/eas.init.gradle` is carried per app (four apps have it). It should come from a package.
- **Jest mocks.** The reanimated, gesture-handler, expo-router and worklets mocks are written per app (seven to nine variants of each across the fleet). They belong in `@infinitetoken/jest-config`.
- **`lazySkia`.** `src/shared/lazySkia.tsx` is byte-identical to DuelTastic's and already exported by `@tastic/hud/skia` in the installed hud 0.45.0, so it can be deleted today.
- **`mulberry32`.** A copy lives in the test utils.
- **Pack routes and SEO.** The routes are identical to AtlasTastic's and DuelTastic's once comments are stripped, and `src/seo.tsx` differs from DuelTastic's in two description constants. Both belong in `@tastic/shell`.
- **`plugins/withOptionalFeatures.js`.** Identical in five apps. One config-plugin package would hold it.
- **`SeatToasters`.** Also in DuelTastic. "Use the shell's `useUnlockToasts` (decided 2026-12-23)" in this file records that it stays here.
- **`useUnlockToasts`.** Already decided on 2026-12-23. See that section of this file.
- **Versus stats engine.** About 900 lines across this pack and DuelTastic. `createVersusRecord` in `@tastic/achievements`, built on DuelTastic's shape, would also fix the Everyone's stats bug above.

### Drift from the fleet

- **CPU difficulty ids.** The two packs name the middle difficulty differently (`normal` and `medium`) (reported). See the decision below.
- **Deploy workflow.** `deploy.yml` comes in two variants across the seven apps that have one, runs the tests twice per deploy, and runs on Node 22 while Vercel builds on a newer Node (there is no `engines` field or `.nvmrc`). One reusable workflow would cover all seven.
- **`EXPO_PUBLIC_ENABLE_DEV_TOOLS`.** Set in `eas.json` and read nowhere.
- **`.gitignore`.** One of eleven variants across the fleet. It is a fingerprint input, so align it only alongside a native build.
- **Lint rules.** The feedback-press rule is off here. See the decision below.
- **Package name.** `package.json` still says `box-hockey`.
- **Packages behind.** `@rific/auto-paper` 0.15.2 (latest 0.19.1), `@rific/feedback-press` 0.15.0 (0.15.1), `@tastic/hud` 0.45.0 (0.53.0), `@tastic/profile` 0.35.0 (0.36.0), `@tastic/shell` 0.32.0 (0.45.0), expo `~58.1.3` (58.1.5 elsewhere).
- **Path alias.** `@/*` maps to `./src/*` here and in AtlasTastic and DuelTastic. The other eight apps map it to the repo root.
- **`test-renderer`.** Used by the tests but not declared in `package.json`.
- **`typescript` range.** `~6.0.3` here, `^6.0.3` in most apps.

### Decided by Jay (2026-12-27)

- **CPU difficulty ids stay as they are.** A shared stats engine takes them as a parameter, so no saved stats are migrated.
- **Feedback-press lint rule: on for every app, through `@infinitetoken/eslint-config`.** It is on in AtlasTastic and Lumber only today.
- **Play Again waits for both players in every 2 Player game.** Done 2026-12-27, not released: all in `src/shared/SeatResultCards.tsx`. Checked in a browser with Paddles, side by side; not on a phone or face to face.
