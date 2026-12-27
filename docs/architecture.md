# How Glasswake fits together

```
input / ai  -- RiderInput -->  sim  -- state, GameEvent -->  render, audio
                                ^
                        app (screens, fixed steps)
```

The simulation runs in fixed steps of 1/120 s. Each step takes one `RiderInput` per rider and returns the `GameEvent`s that happened. Drawing and sound read the state and listen to the events. They never change it.

| Folder       | Does                                   | Start at                                      |
| ------------ | -------------------------------------- | --------------------------------------------- |
| `src/sim`    | Rules, walls, crashes, scoring, arenas | `round.ts`, `match.ts`, `config.ts`           |
| `src/ai`     | Computer rivals                        | `levels.ts`, `rival.ts`, `space.ts`           |
| `src/input`  | Human players and menu presses         | `keyboard.ts`, `gamepad.ts`, `menu-action.ts` |
| `src/render` | Everything drawn                       | `renderer.ts`, `palette.ts`                   |
| `src/audio`  | Sound and music                        | `sound.ts`, `engine.ts`                       |
| `src/app`    | Screens and the running match          | `screen.ts`, `match-screen.ts`, `menu.ts`     |

## Coordinates

An arena is laid out on a 1600 x 900 stage. y grows downwards, heading 0 points right, and positive steering turns right. A rider's `x, y` is the rear axle, where the wall comes out; the front axle is `SIM.rider.length` ahead. All of the body between them can crash. The handlebars cannot.

## Walls

`WallField.segments` only grows. `cuts` gains an area whenever wall is shattered or a scrap is cleared. Each segment records how far its owner had ridden at both ends (`s0`, `s1`), and two segments join exactly when those match. `runs(owner)` gives unbroken stretches. `WallLayer` paints only new segments each frame and repaints only the area of each new cut.

## Where each part plugs in

**Computer rivals.** Implement `Controller.think(round, riderId)`. It runs every step, so do heavy thinking every few steps. Use a seeded `Rng`. `walls.distance`, `walls.touching`, `arena.distance` and `arena.contains` answer questions about space. `BasicBot` is a plain baseline for tests. The rivals people meet are `Rival`, one class with a set of numbers for each level (`RIVALS` in `config.ts`), listed for menus in `levels.ts`. `SpaceMap` tells them how much floor a ride leaves them. Each level is a `Choice` in `src/app/seats.ts`, whose `Seat` makes its own controller. `round.canHit` says whether a wall can crash a rider.

**Gamepads.** `main.ts` polls `Gamepads` once per frame and hands each `MenuAction` to `Screen.action`. A connected gamepad is a `Pad`; `padSeat(pad)` gives it a cycle. A `Pad` ends when it is unplugged, and the seat's `PadPlayer` is what moves on to the next one. `MatchScreen` stops while a player has none. Call `gamepads.hush()` when riding restarts, so a button held in a menu does not pinch. Tests use `tests/fake-gamepad.ts`.

**Arenas.** Add a file to `src/sim/arenas/` and list it in `index.ts`. An arena is an edge polygon, solid blocks, and starting places for 2, 3 and 4 riders. The helpers in `shapes.ts` keep it balanced. `npm run balance -- 300 kiln-walk` lets rivals ride 300 rounds of each size there and shows which places win and how many riders go out early. Add a level, such as `master`, to change the rivals. `drawArenaPreview` in `src/render/arena-preview.ts` draws the small map for menus.

**Art.** Colours and marks are in `palette.ts`, one drawing job per file beside it. `MatchRenderer` takes a `RenderOptions` object (`options.ts`) and reads it every frame. `MatchScreen` copies the settings into it. `drawChip` in `marks.ts` draws a rider's colour with their mark, for use beside a name. `Logo` draws the title. An arena's floor is picked in `FLOORS` (`floor-patterns.ts`). The app icon is `public/icon.svg`, with a large copy in `art/icon.png`.

**Sound.** Each screen says what is going on through `liveMatch`, `humans` and `paused`. `app.sound.setVolumes` is for the settings screen, which also saves them. `app.sound.menu` plays menu blips. New effects are recipes in `bank.ts`, played from `engine.ts`; the music is written out in `score.ts`. Browsers and Electron allow audio only after a key or button press, which `web-sound.ts` waits for. To hear changes, run `npm run dev` and open `/tools/listen.html`.

**Menus and settings.** Each menu is a `MenuScreen`: a title and a list of `MenuItem`s. `MatchSetup` is what the setup screen hands to a match. Choices live in `app.settings`, which saves every change. A new setting is a field in `src/app/settings.ts` and a row in `settings-screen.ts`. The match screen draws its own pause and result menus.

**Packaging.** `npm run build` writes a self-contained page to `dist/` that opens from disk. The desktop shell in [`desktop/`](../desktop/README.md) loads that.

## Tests

`tests/` runs the rules in plain Node. `tests/soak.test.ts` rides whole matches on every listed arena. CI asks it for many more with `SOAK_MATCHES`.

`npm run test:browser` runs `browser-tests/` (the first time, run `npx playwright install chromium`). `game.spec.ts` plays the built page on a clock the test controls. `startMatch` in `game.ts` gets every other test from the title to a match, and one test walks the menus row by row, so update both when the menus change. `pictures.spec.ts` compares what is drawn with what the simulation holds, so new art needs no new reference pictures.
