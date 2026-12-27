# Glasswake

A flat, top-down light cycle arena for 2 to 4 players, human or computer. Your cycle never stops and leaves a solid wall of stained glass. Hit a wall, the arena edge or another cycle and you are out. The last one riding wins the round, and the first to 3 rounds wins the match.

It has seven arenas, three levels of computer rival, play for up to four people on one computer, controller support and a colour-blind option.

## Download

Get the `.exe` or the `.zip` for 64-bit Windows from the [releases page](https://github.com/Gear-Box-Git/Glasswake/releases). Nothing is installed. Windows may warn that the game is unsigned: choose **More info**, then **Run anyway**.

See [how to play](docs/how-to-play.md).

## Play from source

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm ci
npm run dev
```

Open the address it prints.

## Work on it

`npm run check` runs the quick checks and `npm run test:browser` plays the game in a real browser. See [how it fits together](docs/architecture.md) and [the decisions so far](docs/decisions).
