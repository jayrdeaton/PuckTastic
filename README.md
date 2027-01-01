# PuckTastic

Five tabletop puck games in one app: Box Hockey, Air Hockey, Disc Hockey, Paddles and Breaker. Play a friend face to face on one device, or the CPU.

PuckTastic is a pack of physics-driven puck games for iOS, Android, and web, and the 2.0 of BoxHockey on the App Store. Built with Expo, React Native, and React Native Skia, it's part of a family of games built on my open-source `@tastic` game-engine and `@rific` Expo utility packages.

<p align="center"><img src="docs/gameplay.gif" alt="Box Hockey gameplay: a face-off, then flick shots against the CPU" width="300"></p>

## The games

- **Box Hockey:** the classic wooden table game. Players take turns shooting the puck through the gaps and into the other player's goal.
  - Four ways to shoot, per player: Flick (power from swipe speed, the default), Pull (a slingshot: drag back, release to fire), Push (drag toward the shot), or Stick (swing your finger into the puck like a stick blade).
  - Three tip-offs: Face-Off (a reaction race: both players ready up, a 3-2-1 countdown runs, then one of each player's two circles lights after a random hold and the first correct tap wins the knock), Coin Flip, and Triple Tap (iOS and Android only: both players tap their own half three times in step, then race to swipe; a second swipe within a quarter second knocks the puck off its line).
  - Three boards: Classic (a center divider with two gaps), Gauntlet (three gapped walls) and Gravity (the divider plus a center attractor and four corner repellers). A Rink toggle adds rounded corners and a net pocket behind each goal.
  - Match options: puck speed, puck size, score to win, a shot preview that can draw predicted bank shots, and a Slap Shot setting for how early a player can hit a puck that's still sliding.
- **Air Hockey:** the arcade table classic. Both players play at once: your paddle goes straight to your finger, stays in your own half, and a faster swing hits harder. The score shows as arcs lit in front of each goal. Options: a Rink toggle (rounded corners and a pocket behind each goal), puck speed, puck size, paddle size, and score to win.
- **Disc Hockey:** the disc-flicking table game, made hockey. Each side has three discs, a goalie and two forwards, and the sides take turns flicking one disc at a time into the puck or each other. A coin flip picks who goes first, the side scored on starts after each goal, and an own goal (the puck in your own net off your own flick, however many knocks on) counts for the other side. Options: a Rink toggle (on by default), puck speed, puck size, disc size, Slap shot (whether the side waiting can flick before everything has stopped), score to win, and a shot clock (off by default, or 20, 10 or 5 seconds).
- **Paddles:** the arcade original, played with a puck. Your paddle lines up with your finger, and the puck speeds up a little with every hit. Options: paddle size, puck speed, score to win, and tilt steering when one person plays on a phone.
- **Breaker:** the classic brick breaker. Against the CPU or a friend, a block of bricks sits between the paddles and breaks when hit. Played Solo, it's you against a whole field of bricks: clear every one before your 3 lives run out.

## Features

- **One app, one Home:** pick a game from the list, and its loadout opens on who's playing (seat 1). Each game shows its How to Play cards over the board the first time it's played, and its rules button replays them.
- **Who's playing:** each loadout lists the game's options, then the Players button, then a seat button for each person. The Players button picks how many people play and, with one, the CPU's level (Easy, Medium, or Hard, set per game) or Solo (Breaker only). Each seat button picks who sits there: a saved profile or a guest, who reads P1 or P2 and shows as Guest in its menu. A second person is set up for the session: the next launch starts back on the CPU. In 2 Player on a phone, the loadout and the match seat the two players face to face.
- **Player profiles:** saved names, colors, and tags. On iOS the roster is shared with my other games through an App Group. A profile's color pick for a seat is kept for this pack only.
- **Stats and achievements:** each game keeps its own stats and its own achievements (175 in all: Box Hockey 33, Air Hockey 33, Disc Hockey 37, Paddles 33, Breaker 39). One stats screen, opening on player 1's profile, filters by player and by game, with per-profile and device-wide records, player rankings, and day streaks. Unlocks show as toasts; in 2 Player each player's toasts and Game Over card face them in their own half.
- **Desktop web:** in Air Hockey, Paddles and Breaker each seat plays with the mouse or a key cluster (WASD, the arrow keys, IJKL, or the numpad), picked in the loadout. Box Hockey shoots with the mouse and takes face-offs on the keys, and Disc Hockey flicks with the mouse.
- **Settings:** sound, haptics, appearance, blur, Keep Awake, Edge Guard (on by default: during play, the system's edge gestures need a second swipe), and Check for Updates. A match pauses when the app goes to the background and stays Paused until a player taps Resume.

## Under the hood

- **One pack, separate games:** `src/pack.ts` lists the games in Home's order and builds the one store. Each game in `src/games/<id>/` hands the app a single `GameDefinition` (its store slices, loadout options, play screen, stats sections, achievements, and How to Play), and the shared screens from `@tastic/shell` (Home, the loadout, stats, profiles, settings) draw every game from those. A lint rule keeps the shell and shared code from importing any game, and one game from importing another, so a game can join or leave the pack on its own.
- **Saved data:** Redux Toolkit with redux-persist, one store with each game's settings, stats, achievements, and How to Play state under its own keys beside the pack-wide settings, seat 2, profiles, and seat colors. A game's settings are saved per player: the match settings load with whoever is seat 1, and each seat's controls with the player in it. Per-round state is left out of persistence. A BoxHockey 1.0 save is imported once, on the first launch of a PuckTastic build, under the pack's key names. Over-the-air updates ship through `expo-updates`.
- **Box Hockey physics (`src/games/boxhockey/utils/physics.ts`):** a custom puck integrator built on `@tastic/physics` collision primitives (circle vs. rect, circle vs. circle, rounded corners, reflection, friction, gravity wells). Fast pucks are sub-stepped to avoid tunneling, a goal only counts once the puck's whole body has crossed the line, and goalposts are round so they deflect along a curve. With Rink on, the goal mouth is a one-way door: a puck can go in and around the pocket but can't come back out the front. A shot taken at a still-moving puck adds the puck's existing velocity to the shot.
- **Box Hockey's CPU plans by simulation:** it doesn't use an angle formula. It replays candidate shots through the same `stepPhysics` the game loop runs, over a grid of angles and power levels, and scores each result: a goal (fewer bounces and a straighter line rank higher), an own goal (discarded unless every candidate is one), or where the puck stops. Difficulty sets how wide it searches, whether it tries bank shots, how much it weighs defense, its aim and power noise, and its thinking time. It plays its turn through the same aim-and-shoot input path a human drag uses. A steal mid-slide is planned for the puck where it will be when the shot lands, still moving, with the shot added to its speed as a real strike adds it.
- **Face-off resolution (`src/games/boxhockey/utils/faceoff.ts`):** the winner's knock launches from center toward the loser's goal. The margin between the two presses sets the angle jitter (a close race gives a scrappier, wider knock), and the winner's own reaction time sets the power. Jitter is capped well under 90° so the knock can't head back toward the winner's own net, and the loser always takes the next real turn. The CPU's reaction times follow real human reaction-time ranges.
- **Turn-based reducer:** Box Hockey's `useGameState` reducer holds every phase (aiming, striking, simulating, scored, face-off, coin flip, triple tap, game over), driven by `@tastic/core`'s game loop. Random choices, timestamps, and the frame delta are all passed in by the caller, so the reducer stays deterministic and testable.
- **Air Hockey (`src/games/airhockey/`):** both paddles and the puck are live at once. A paddle's velocity comes from how far it moved since the last tick and is added to the puck on contact, capped at a top paddle speed. The CPU watches and adjusts instead of planning: it predicts the puck's straight-line position a short time ahead, blurs its aim by difficulty, caps how fast its paddle can get there (which alone gives it believable reaction lag), and eases back toward its own goal when the puck isn't a threat. With Rink on, a puck that comes to rest in the pocket behind a goal is served again.
- **Disc Hockey (`src/games/dischockey/`):** seven bodies on Air Hockey's rink (shared in `src/shared/rink/`): the puck and six discs, each disc three times the puck's mass, knocking each other with their momentum kept. Steps are sub-stepped by the fastest piece so nothing tunnels, the goal mouth is solid to a disc from both sides, and nothing can come to rest behind a goal line. The CPU plans the way Box Hockey's does: for each of its discs it plays candidate flicks out through the same physics and scores where the puck ends up, working a slice at a time so the board never stalls while it thinks, each slice as soon as the JS thread is free (React Native's runtime scheduler; a zero-delay timer waits a frame on Android).
- **The hockeys' shared ice and chrome (`src/shared/`):** Box Hockey, Air Hockey and Disc Hockey read one set of puck friction levels and one set of mid-slide speeds (`ice.ts`), and Box Hockey and Disc Hockey draw the same turn halo (`turnGlow.ts`), flick marker (`FlickAnchor.tsx`) and coin flip (`CoinFlip.tsx`).
- **Paddles and Breaker (`src/shared/paddleGame/`):** one engine for both. The puck has no friction: its speed tier sets the serve speed and how much each paddle hit adds, and its speed is tracked as one number so many hits in a row can't drift. Bricks bounce the puck with a little random jitter, so a partly cleared field can't trap it in a loop, and they don't speed it up. The CPU tracks the puck the same watch-and-adjust way as Air Hockey's.
- **Board geometry:** each game's board is sized from the screen and its puck and paddle settings, so every size stays playable. On native and mobile web a board fills the screen edge to edge; desktop web gives each board a fixed table shape. Phones stay in portrait; tablets turn with the OS, and Air Hockey, Paddles and Breaker turn their board to fit a wide window.
- **Skia rendering across platforms:** the boards, pucks, paddles, bricks, score wedges, goal celebrations, gravity-well swirls, and the coin flip are drawn with React Native Skia, the plain shapes and the swirl from `@tastic/sprites` and the rink's own markings from `src/shared/rink/`. On the web each board loads only once CanvasKit (WASM) is ready (`@rific/skia`); on native it draws on the first frame.
- **Tests:** 84 Jest suites with 1135 tests covering each game's physics and board geometry, the AI opponents, face-off knocks, the slap-shot and Stick paths, Triple Tap sequencing, a turn-alternation fuzz test, Disc Hockey's turns and shot clock, bricks and lives, stats and achievements for every game, the How to Play copy, the store and its migrations, background pause, and profile syncing.

## Built on

| Package | Used for |
| --- | --- |
| [`@tastic/shell`](https://www.npmjs.com/package/@tastic/shell) | The pack's frame: Home, loadouts, stats, profiles, settings, the store, and the contract each game fills in |
| [`@tastic/core`](https://github.com/jayrdeaton/React-Native-Game-Core) | Game loop, seat mode from the window's shape, background pause |
| [`@tastic/physics`](https://www.npmjs.com/package/@tastic/physics) | Circle/rect/rounded-corner collision, reflection, friction, gravity wells |
| [`@tastic/input`](https://www.npmjs.com/package/@tastic/input) | Drag-to-aim vector math, desktop key schemes, tilt in the screen's axes |
| [`@tastic/split-screen`](https://www.npmjs.com/package/@tastic/split-screen) | Two-player loadout zone layout (face-to-face vs side-by-side) |
| [`@tastic/hud`](https://www.npmjs.com/package/@tastic/hud) | Player setup panels, dropdowns, settings, stats screen sections, how-to-play guide |
| [`@tastic/sprites`](https://www.npmjs.com/package/@tastic/sprites) | Skia board shapes, gravity-well swirl |
| [`@tastic/profile`](https://www.npmjs.com/package/@tastic/profile) | Player profiles, pickers, roster screen, per-profile extensions, shared App Group sync |
| [`@tastic/achievements`](https://www.npmjs.com/package/@tastic/achievements) | Tiered achievement catalogs, streak tracking, Redux-backed persistence |
| [`@tastic/edge-guard`](https://www.npmjs.com/package/@tastic/edge-guard) | Optional guard against iOS edge system gestures during play |
| [`@rific/core`](https://www.npmjs.com/package/@rific/core) | Redux settings slice factory, safe back navigation, Keep Awake, settled window sizing for the web canvas |
| [`@rific/auto-paper`](https://www.npmjs.com/package/@rific/auto-paper) | React Native Paper theming from seed colors, light/dark appearance, and a shade of each player's color that reads as text |
| [`@rific/dialogs`](https://www.npmjs.com/package/@rific/dialogs) | The quit and pause dialogs, and the card, header and buttons the result cards are built from |
| [`@rific/feedback-press`](https://www.npmjs.com/package/@rific/feedback-press) | Buttons with haptic and sound feedback, vibration, game sounds |
| [`@rific/skia`](https://www.npmjs.com/package/@rific/skia) | Loads CanvasKit on the web before a board draws |
| [`@rific/review-prompt`](https://www.npmjs.com/package/@rific/review-prompt) | Asks for a store rating after a few wins |
| [`@rific/toaster`](https://www.npmjs.com/package/@rific/toaster) | Toast notifications (achievement unlocks, update errors) |
| [`@rific/splash-gate`](https://www.npmjs.com/package/@rific/splash-gate) | Keeps the splash screen up until the theme, fonts, and profiles are ready |
| [`@rific/updater`](https://www.npmjs.com/package/@rific/updater) | OTA update checks |
| [`@rific/focus-chain`](https://www.npmjs.com/package/@rific/focus-chain) | Peer dependency of `@tastic/profile` for form focus |
| [`@rific/gestures`](https://www.npmjs.com/package/@rific/gestures) | Peer dependency of `@tastic/profile` and `@rific/toaster` |
| [`@rific/scroll-view`](https://www.npmjs.com/package/@rific/scroll-view) | Peer dependency of `@rific/dialogs` and the `@tastic` screens, for their scrolling pages |

## Getting started

```bash
npm install
npm run ios        # or: npm run android / npm start (web)
```

The app uses native code that Expo Go doesn't include (`@tastic/edge-guard`'s config plugin and `@tastic/profile`'s native iOS shared-roster module), so iOS and Android run as a development build (`expo-dev-client`). `npm run ios` and `npm run android` build it locally (`expo run:*`), and `npm run client` starts the dev server for an already-installed build. `npm install` also runs `setup-skia-web` (the `postinstall` script), which copies Skia's CanvasKit WASM into `public/` for the web target.

### Checks

```bash
npm run verify     # lint (expo lint) + Jest + typecheck (tsc)
```

CI runs the same command on pushes and pull requests to `main`. `npm run build` and `npm run update` are plain `eas build` and `eas update` and don't run it, so run it first. `npm run build:web` runs it, then exports the web build.

## Project layout

```
src/
  app/          expo-router routes: home, stats, profiles, and each game's loadout and play screens
  pack.ts       the pack's name, its games in Home's order, and the store
  hero/         Home's wordmark and its bouncing puck
  shared/       code two or more games use: the rink, the coin flip, result cards, unlock toasts, and the paddle-game engine
  games/        one folder per game: boxhockey, airhockey, dischockey, paddles, breaker
  constants/    release info for over-the-air updates
  testUtils/    shared test helpers
  __tests__/    Jest suites for the pack and Box Hockey (each other game keeps its own beside its code)
  __mocks__/    manual mocks for native and Expo modules
```

## License

The code is released under the MIT License, see [LICENSE](LICENSE).

The game's name, logo, and icons, and the original artwork and audio in this repository, are not covered by that license and remain all rights reserved. If you fork it, please give your version its own name and look.
