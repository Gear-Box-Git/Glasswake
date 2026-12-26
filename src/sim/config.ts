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
    /** Half the width that crashes: a wheel with its outline. The handlebars never crash. */
    radius: 8,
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
    gap: 110,
    cooldown: 2.5,
  },

  glow: {
    /** How far a wall's glow reaches, from the middle of the wall. The drawn glow matches it. */
    radius: 64,
    /** Glow is at full strength inside this share of the radius, then fades out. */
    core: 0.6,
    ownBoost: 0.45,
    rivalDrag: 0.3,
    /** Your newest wall gives you nothing, or you would always be sped up by your own tail. */
    ownGrace: 160,
  },

  break: {
    /** Seconds of riding right beside a wall to fill the meter. */
    fillTime: 1.5,
    /** A wall must lie across your path within this distance of the front wheel. */
    reach: 150,
    /** The cleared lane runs on past `reach`, so a wall met at a shallow angle is fully cut. */
    runOn: 120,
    halfWidth: 46,
    /** Scraps of wall shorter than this are cleared away with the rest. */
    minScrap: 14,
  },

  /** Late in a round everyone gradually speeds up, so a round always comes to an end. */
  surge: { start: 45, perSecond: 0.01, max: 1.5 },

  /** How a gamepad stick becomes steering. The middle does nothing and the rim is a full turn. */
  stick: {
    deadZone: 0.15,
    /** Worn sticks do not reach 1, so full steering comes a little earlier. */
    full: 0.92,
    /** Above 1, small pushes steer more gently than their share. */
    curve: 1.4,
  },

  /** `resume` is the count before riding on after a pause, `rejoin` after a lost controller is back. */
  match: { target: 3, countdown: 2.4, roundOver: 2.4, resume: 0.9, rejoin: 2.4 },
} as const;

/** What every computer rival has in common, whatever its level. */
export const RIVAL = {
  /** Nobody hunts during the opening, and riders keep apart, less and less as it goes on. */
  opening: 5,
  /** The first gap waits for a moment in this range, different for everyone. */
  pinchFrom: { min: 1, max: 4 },
  /** Everyone pays more attention then: this scales the time between decisions and the wobble. */
  openingSlack: 0.6,
  /** Riders further away than this are left alone, unless only two are left. */
  huntRange: 650,
  /** Riders leave each other this much space, and most of all in the opening. */
  elbowRoom: 260,
  crowding: { opening: 2, later: 0.5 },
  /** How much more it minds someone on its right, whom it gives way to. */
  giveWay: 1,
  /** How far to each side it expects others might turn during the opening. */
  fan: 0.6,
  /** The one being hunted still gets this share of it, or hunts would end in head-on crashes. */
  huntedRoom: 0.45,
  /** Floor this close to a wall is not counted as space: there is no room to turn. */
  tight: 34,
  /** Space is felt in multiples of this: a few seconds' worth of riding. */
  room: 30000,
  /** What one second less to live is worth, against everything else. */
  danger: 6,
  /** What changing its mind costs. Keeps it from twitching. */
  steady: 0.04,
  /** Extra room left around where a rider will be one second from now. */
  unsure: 25,
  /** Following a wall: how near it must be to start, and how far from it to ride. */
  followFrom: 130,
  followAt: 30,
  /** How gently it closes in, the sharpest angle it does so at, and how firmly it steers. */
  followEase: 70,
  followAngle: 0.6,
  followGrip: 2.5,
} as const;

/** How one difficulty level of computer rival rides. Times are seconds and distances arena units. */
export interface RivalSkill {
  /** How old its view of the other riders and their newest wall is. */
  reaction: number;
  /** Time between decisions. */
  thinkEvery: number;
  /** How far ahead it imagines riding. */
  foresight: number;
  /** How far away it can judge open space. */
  sight: number;
  /** How far its steering wanders, as a share of full lock. */
  wobble: number;
  /** How badly it can misjudge a choice. */
  misjudge: number;
  /** Extra room it likes to keep from anything deadly. */
  margin: number;
  /** How much it cares about keeping the most open floor for itself. */
  spaceLove: number;
  /** How much it wants to ride in its own glow, and to charge Break beside any wall. */
  glowLove: number;
  chargeLove: number;
  /** How much it wants to take space from the rider it is hunting, whom it also rides closer to. 0 never hunts. */
  aggression: number;
  /** A hunt lasts about this long, then it rests about as long as `huntRest`. */
  huntFor: number;
  huntRest: number;
  /** How much better Break or a gap must make things before it is used. Infinity never uses it. */
  breakAbove: number;
  pinchAbove: number;
}

export const RIVALS = {
  /** Keeps its distance and never picks a fight. Sees trouble late and near. */
  apprentice: {
    reaction: 0.45,
    thinkEvery: 0.3,
    foresight: 1.4,
    sight: 260,
    wobble: 0.4,
    misjudge: 0.6,
    margin: 9,
    spaceLove: 0.7,
    glowLove: 0,
    chargeLove: 0,
    aggression: 0,
    huntFor: 0,
    huntRest: 0,
    breakAbove: 3,
    pinchAbove: Infinity,
  },
  /** Races along its own glow, charges Break and spends it freely. Hunts in short bursts. */
  glazier: {
    reaction: 0.27,
    thinkEvery: 0.14,
    foresight: 2.8,
    sight: 1000,
    wobble: 0.1,
    misjudge: 0.07,
    margin: 5,
    spaceLove: 3,
    glowLove: 1.6,
    chargeLove: 1,
    aggression: 0.35,
    huntFor: 4,
    huntRest: 6,
    breakAbove: 0.35,
    pinchAbove: 0.3,
  },
  /** Weighs up the whole floor, boxes riders in, and leaves itself ways out. */
  master: {
    reaction: 0.2,
    thinkEvery: 0.05,
    foresight: 3.4,
    sight: 2000,
    wobble: 0.04,
    misjudge: 0.03,
    margin: 5,
    spaceLove: 4,
    glowLove: 0.6,
    chargeLove: 0.15,
    aggression: 0.8,
    huntFor: 8,
    huntRest: 3,
    breakAbove: 0.3,
    pinchAbove: 0.4,
  },
} as const satisfies Record<string, RivalSkill>;
