# Working on Glasswake

Read [docs/architecture.md](docs/architecture.md) before changing code. It says where each part plugs in.

- `npm ci`, then `npm run dev` to play and `npm run check` before every push (lint, types, tests, build). Run `npm run test:browser` too when a change affects drawing, screens or keys.
- `src/sim/` imports nothing from outside itself. No DOM, no clock, no `Math.random`. Same seed and inputs, same match.
- Gameplay numbers live only in `src/sim/config.ts`. What is drawn must match what crashes you: the wall's outline and glow sizes come from there too.
- Rule changes need a test. New arenas are tested by being listed in `src/sim/arenas/index.ts`.
- Walls stay the brightest thing on screen, completely flat, with a dark outline. Nothing may hide a wall during a round.
- Art, names, lettering and sound are original. Add no outside assets.
- Work on a branch, open a pull request, and have someone other than its author review it before merging.
- Write down choices that others must live with in `docs/decisions/`, one short file each.
- Never commit secrets.
