# 5. How computer rivals ride

- **One rider, three sets of numbers.** `Rival` imagines a few rides several times a second and takes the best. The levels differ in what they want, not only in how fast they react. Apprentice keeps its distance and never hunts. Glazier rides beside walls for speed and charge, and hunts in short bursts. Master weighs up the whole floor, hunts for longer and leaves itself gaps. The numbers are `RIVALS` in `src/sim/config.ts`.
- **They play fair.** They get no extra speed or charge. They see other riders and their new walls late, guess where those riders are now, and steer with a wobble. They cannot tell who is a person.
- **No ganging up.** A rival hunts only a rider that nobody else is closer to, rests between hunts, and never hunts in the first five seconds. It keeps some distance from everyone it is not hunting.
- **Any arena.** They ask the arena what is open and never use its name or shape. Floor too tight to turn in does not count as space.
- **They are seeded.** The same seed and inputs give the same match.
