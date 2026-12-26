# Glasswake

A flat, top-down light cycle arena for 2 to 4 players, human or computer. Your cycle never stops and leaves a solid wall of stained glass. Hit a wall, the arena edge or another cycle and you are out. The last one riding wins the round, and the first to 3 rounds wins the match.

**In development.** There is no release to download yet. You can already play a match from source.

## Play from source

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm ci
npm run dev
```

Open the address it prints, then press 1 to 4 for the number of people playing. Computer rivals ride the other cycles.

|        | Left       | Right       | Pinch    | Break      |
| ------ | ---------- | ----------- | -------- | ---------- |
| Pink   | A          | D           | W        | S          |
| Yellow | Left arrow | Right arrow | Up arrow | Down arrow |
| Mint   | J          | L           | I        | K          |
| Lilac  | Keypad 4   | Keypad 6    | Keypad 8 | Keypad 5   |

Playing alone, you can use either of the first two sets. Press P to pause.

With a controller, press the bottom face button on the title screen to join, then Start to ride. Up to four can join, and keyboard players can ride too.

| Steer               | Pinch                                              | Break                                             | Pause |
| ------------------- | -------------------------------------------------- | ------------------------------------------------- | ----- |
| Left stick or d-pad | Left bumper or trigger, bottom or left face button | Right bumper or trigger, right or top face button | Start |

- **Pinch** briefly stops your wall, leaving a gap to ride through.
- **Glow** beside your own wall makes you faster. A rival's glow slows you down.
- **Break** charges while you ride close to walls. When it is full, use it to shatter the wall ahead.

## Work on it

`npm run check` runs the quick checks and `npm run test:browser` plays the game in a real browser. See [how it fits together](docs/architecture.md) and [the decisions so far](docs/decisions).
