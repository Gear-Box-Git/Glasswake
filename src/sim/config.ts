/**
 * Every number that shapes how the game plays. Units are arena units (an arena is about 1600 wide),
 * seconds and radians. Tune here, never in the code that uses a value.
 */
export const SIM = {
  /** Fixed simulation step. The simulation never sees a variable frame time. */
  dt: 1 / 120,

  rider: {
    speed: 200,
    /** Seconds for the speed to close about two thirds of the way to its target. */
    speedResponse: 0.35,
    turnRate: 2.9,
    /** How fast the bars follow the input, per second. Keeps on/off keys feeling smooth. */
    steerRate: 12,
    /** Rear axle to front axle. The rear axle is where the wall comes out. */
    length: 64,
    /** Half the width of the wheels. The handlebars never crash into anything. */
    radius: 5,
  },

  wall: {
    /** Half the thickness that crashes you. The drawn wall, outline included, matches it. */
    halfWidth: 6.5,
    /** Distance between the points of a wall. */
    spacing: 6,
    /** The last stretch of your own wall cannot crash you: it is still attached to your wheel. */
    ownGrace: 40,
  },

  /** Half the thickness of the arena edge and of solid blocks. */
  edgeHalfWidth: 4,

  pinch: {
    /** A gap is measured in distance, so it is always the same size however fast you ride. */
    gap: 90,
    cooldown: 2.5,
  },

  glow: {
    /** How far a wall's glow reaches, from the middle of the wall. The drawn glow matches it. */
    radius: 42,
    /** Glow is at full strength inside this share of the radius, then fades out. */
    core: 0.5,
    ownBoost: 0.45,
    rivalDrag: 0.3,
    /** Your newest wall gives you nothing, or you would always be sped up by your own tail. */
    ownGrace: 160,
  },

  break: {
    /** Seconds of riding right beside a wall to fill the meter. */
    fillTime: 3,
    /** How far ahead of the front wheel the shatter reaches, and half its width. */
    reach: 150,
    halfWidth: 46,
    /** Scraps of wall shorter than this are cleared away with the rest. */
    minScrap: 14,
  },

  /** Late in a round everyone gradually speeds up, so a round always comes to an end. */
  surge: { start: 45, perSecond: 0.01, max: 1.5 },

  match: { target: 3, countdown: 2.4, roundOver: 2.4 },
} as const;
