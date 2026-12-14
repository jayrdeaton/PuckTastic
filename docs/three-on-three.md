# Disc Hockey (was 3 on 3): PuckTastic's fifth game (planned 2026-12-03)

Turn-based hockey on one phone: a puck and three discs a side, and players take turns flicking one of
their own discs to knock the puck into the other goal. Jay's idea, from a disc-flicking soccer game he
used to play, made into hockey. It builds on Air Hockey's sliding, knockable mallets (CLAUDE.md, "Air
Hockey's mallets slide, get knocked and come back") and Box Hockey's turns, flick and coin flip.

## The game (Jay's decisions)

- **Pieces:** the puck and three discs a side, starting in a triangle: a goalie in the crease, two
  forwards ahead of it.
- **A turn:** flick one of your own discs, Box Hockey's Flick (swipe from the disc; it flies the way
  you swipe, harder the faster). Flick is the first control style, not the slingshot; others may
  follow (Box Hockey's Stick, Pull and Push), so the input takes a style as Box Hockey's does. Everything slides and collides until it all
  stops, then it's the other side's turn.
- **Who goes first:** a tip-off before the first goal (start with Box Hockey's coin flip), then after
  every goal the scored-on side moves first, with every disc back in formation.
- **The goalie is free to leave the crease.** It's on you if you move it out of the goal.
- **Own goals count** for the other side.
- **Discs are heavier than the puck** (start at Air Hockey's `PADDLE_MASS_RATIO`, 3).
- **No rule for a puck wedged between discs:** hit it with another disc to break it up, as in
  billiards.
- **Rink is an option from the first version:** rounded corners, the pockets behind the goals and
  the one-way door, Air Hockey's rink. It's what makes this hockey rather than soccer. **Discs never
  stop behind a goal line, as the puck doesn't** (frictionless back there), so nothing gets trapped.
- **Modes:** 2 Player, face to face on one phone (turn-based, so nobody fights for the screen), and
  against the CPU, which is needed before review (App Review plays alone, and a fresh install starts
  on the CPU).
- **Winning:** first to N goals (the pack's score-to-win dial).

## Decided (Jay, 2026-12-03)

- **The name is Disc Hockey**, naming the equipment as Box and Air do ("3 on 3" is out). Jay chose it
  here, and again in the session that planned the game ("Yes, Disc Hockey"). Its id is `dischockey`
  (store keys `dischockeySettings` and the rest, routes `/loadout/dischockey`, `/play/dischockey`).
- **Coin flip only** for the tip-off: Box Hockey's ceremony, with no tip-off dial in the loadout.
- **Sizes:** every disc the size of Air Hockey's medium mallet (about 1.3 times the medium puck's
  radius), the goalie the same, with puck size and disc size dials as Air Hockey's.
- **Flick only, and no shot preview** (Jay, the same day): Flick feels best, and a shot preview would go
  with more control styles, which he isn't sure he wants. Neither is planned; the settings still keep a
  control style per player, so one could be added later without moving saved data. Box Hockey keeps its
  Stick, Pull and Push and its Shot preview as they are ("Keep them").
- **The shot clock is a setting, off by default** (Jay, the same day: "just make shot clock a setting").
  The loadout's Match rules dial holds it under the score to win: Off, 20, 10 or 5 seconds. It runs on
  a person's turn once everything has stopped, pauses under a dialog, and passes the turn when it runs
  out.

## Building it

1. **Shared physics** (a game never imports another game, so out of Air Hockey into `src/shared`,
   or `@tastic/physics` for the generic pieces): the rink (Air Hockey's `computeBoardLayout` with Rink,
   goal posts, the one-way door, rounded corners), the puck's step, the loose mallet's slide
   (`stepFreePaddle`) and the weighted knock (`collidePuckWithFreePaddle`), generalized to N bodies:
   disc on disc (equal mass) and disc on puck (3 to 1), substeps so a hard flick can't pass through
   anything, and every body frictionless behind a goal line. Scoring when the puck crosses a goal line
   through the mouth, own goals included.
2. **State:** a reducer through `useMotionReducer` (seven moving pieces, 14 positions): the tip-off,
   aiming, simulating until everything is at rest, scored, game over; whose turn it is; the
   scored-on side first; the formation reset. Only a change that redraws the board holds the drawing
   (`redraws`, as the paddle games).
3. **Input:** a control style per player, as Box Hockey's `controlScheme`, Flick first: a flick that
   starts on (or nearest) one of the current side's discs, resolved as Box Hockey's Flick is (`resolveStrikeVelocity` in its `hooks/useGameState.ts`, with its minimum drag and
   speed), the whole board the player's whose turn it is.
4. **Board:** Skia on `BoardCanvas`, Air Hockey's rink drawing, the discs in the seats' colors, a turn
   cue on the side that moves.
5. **The coin flip:** Box Hockey's ceremony (its `Board.tsx`, the `'coinFlip'` phase in its
   `useGameState.ts`) moved to `src/shared` for both games.
6. **The CPU:** Box Hockey's simulate-and-pick planner (`createShotPlanner` in its
   `utils/aiOpponent.ts`, sliced by `planInSlices` in its `useAIOpponent.ts`): each disc times aims
   times powers, simulated to rest with the real physics, scored on goals for and against and where
   the puck ends up. Several times Box Hockey's work, so slice it; expect a second or two of thinking
   at Medium on the LG Stylo 6.
7. **The rest of a game:** its `GameDefinition` (loadout: score to win, Rink, CPU difficulty), stats
   and achievements, How to Play, Home's fifth row, an icon from Jay's art, and the store text (the game
   count, and recheck the "over 130 achievements" floor).
8. **Tests and checks:** physics (momentum kept, N bodies, behind the line), the reducer (turns,
   scored-on first, own goals, the reset), the flick; then the Stylo (seven bodies at 60 fps) and the
   simulators.

Rough size: a playable 2 Player game in a session or two, then the CPU, achievements and polish over
another couple.

## Built (2026-12-03)

Steps 1 to 7 are in, in one session, uncommitted for Jay to look at (`.claude/CLAUDE.md`, "Disc Hockey", has how it works): the shared rink, coin flip and flick (`src/shared/rink`, `CoinFlip.tsx`, `coinFlipTiming.ts`, `flick.ts`), the physics and turns, the flick input, the board, the CPU at three levels, 37 achievements, How to Play, the loadout (with Eager play, Jay's mid-turn ask) and the store text for five games. `npm run verify` passes (72 suites, 921 tests). Checked on the web dev server; not on a device.

Left:

- **On a device:** the Stylo's check is done (2026-12-14, `.claude/CLAUDE.md`, "Disc Hockey on the LG Stylo 6": 60 fps; its two JS fixes made and measured the same day, "Release review since 2.2.0"); left: the flick's feel (`MAX_DISC_SPEED`, the friction and `SLIDE_DRAG`, `DISC_MASS_RATIO`, `GOAL_OPEN_FRACTION` 0.4), iPhone and iPad.
- **The icon:** a placeholder drawn in code (`components/GameIcon.tsx`) until Jay's art (`art/icon.svg`, as the other games).
- **Store screenshots and art:** Home now shows five games and the search art says "Four Puck Games"; both need redoing before the listing goes up with "Five Puck Games".
- **For Jay to decide:** whether the CPU should take Eager play's early flicks (it waits for a full stop now); whether a wide window (an iPad in landscape, a desktop browser) should turn the rink as Air Hockey's does (it stays top to bottom, letterboxed on desktop).

