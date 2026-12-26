# 2. How the rules are read

The brief gives the rules. These are the gaps it leaves and how they are filled. Numbers are in `src/sim/config.ts`.

- **Steering.** A cycle moves from its rear axle, like a real one, so the wall always leaves the wheel cleanly and the back never swings into anything.
- **Cycle against cycle.** Whoever's front wheel hits the other is out. A head-on crash puts both out. A sideways scrape that involves neither front wheel puts both out.
- **Draws.** If the last riders go out in the same step, nobody scores and another round is ridden.
- **Walls outlive their riders**, and keep their glow.
- **Pinch** leaves a gap of a fixed length, not a fixed time, so a gap is always wide enough to ride through. It then rests for a moment.
- **Glow.** Your newest stretch of wall gives no speed, or you would always be boosted by your own tail.
- **Break** needs a full meter. Any wall charges it, your own or a rival's, but not the arena edge. It clears a lane straight ahead through every wall in reach, including yours. It only fires when a wall really lies across your path within reach; otherwise it costs nothing. The lane runs on a little further, so a wall met at a shallow angle is fully cut. The edge and solid blocks never break.
- **Late surge.** After 45 seconds everyone slowly speeds up, so rounds end.
- **Starting places** are shuffled every round.
- **HUD.** The concept art overlaps the HUD with the arena corners. Here the arena is slightly shorter, so nothing ever covers a wall.
- **Numbers after the first playtest.** The glow and the pinch gap were made wider, because keyboard steering could not hold the narrow fast lane, and shallow angles did not fit through a gap. The crash width was raised to the outlined wheel, so a cycle no longer overlaps a wall it survives.
- **Three riders.** One side of an arena holds two of them. Places are shuffled each round, so this evens out over a match.
