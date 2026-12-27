# 5. How computer rivals ride

- **One rider, three sets of numbers.** `Rival` imagines a few rides several times a second and takes the best. The levels differ in what they want, not only in how fast they react. Apprentice keeps its distance and never hunts. Glazier rides beside walls for speed and charge, and hunts in short bursts. Master weighs up the whole floor, hunts for longer and leaves itself gaps. What they share is `RIVAL` and each level is in `RIVALS`, both in `src/sim/config.ts`.
- **They play fair.** They get no extra speed or charge. They see other riders, their new walls and what they shatter late, guess where those riders are now, and steer with a wobble. They cannot tell who is a person.
- **No ganging up.** A rival hunts only a rider that nobody else is closer to, rests between hunts, and leaves everyone alone for the first five seconds. It keeps some distance from everyone it is not hunting, most of all at the start. That caution fades over the opening, because ending it all at once left riders boxed in. The first gap comes at a different moment for each rival.
- **Any arena.** They ask the arena what is open and never use its name or shape. Floor too tight to turn in does not count as space.
- **Newcomers meet Apprentice.** `DEFAULT_LEVEL` is the easiest one, because three rivals at once are hard for a first game.
- **They are seeded.** The same seed and inputs give the same match.
