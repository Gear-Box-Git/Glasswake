import { changeVolumes, DEFAULT_VOLUMES, type Volumes } from './sound';

/** Loudness follows the square of a slider, which is close to how ears judge it. */
const loudness = (slider: number) => slider ** 2;

/** The loudest sample that can ever leave the game. */
export const CEILING = 0.95;
/** Below this, the safety curve changes nothing. */
const KNEE = 0.7;
/** The curve covers inputs up to this. The limiter keeps the mix far below it. */
const REACH = 4;

/** Straight up to the knee, then bending gently towards the ceiling. */
export function safetyCurve(points = 4097): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const x = ((i / (points - 1)) * 2 - 1) * REACH;
    const over = Math.abs(x) - KNEE;
    const room = CEILING - KNEE;
    curve[i] = over <= 0 ? x : Math.sign(x) * (KNEE + room * Math.tanh(over / room));
  }
  return curve;
}

/**
 * ```
 * effects, ride, menu --> effects volume --+--> limiter --> safety curve --> out
 * music, echo --> duck --> music volume ---+
 * ```
 * Effects and music also feed a small shared room. The ride does not: a drone would only blur.
 */
export class Mixer {
  readonly effects: GainNode;
  readonly ride: GainNode;
  readonly menu: GainNode;
  readonly music: GainNode;
  readonly echo: GainNode;
  volumes: Volumes = { ...DEFAULT_VOLUMES };

  private readonly effectsVolume: GainNode;
  private readonly rideVolume: GainNode;
  private readonly musicVolume: GainNode;
  private readonly ducker: GainNode;
  private readonly master: GainNode;

  constructor(
    private readonly ctx: BaseAudioContext,
    roomSound: AudioBuffer,
  ) {
    const gain = (value: number, ...to: AudioNode[]) => {
      const node = ctx.createGain();
      node.gain.value = value;
      for (const next of to) node.connect(next);
      return node;
    };

    const safety = ctx.createWaveShaper();
    safety.curve = safetyCurve();
    safety.connect(ctx.destination);
    // Undoes the boost that browsers add to a compressor, and scales the mix to the curve.
    const trim = gain(LIMITER_TRIM / REACH, safety);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = LIMITER.threshold;
    limiter.knee.value = LIMITER.knee;
    limiter.ratio.value = LIMITER.ratio;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;
    limiter.connect(trim);
    this.master = gain(1, limiter);

    const room = ctx.createConvolver();
    room.buffer = roomSound;
    room.connect(gain(0.5, this.master));
    const effectsRoom = gain(0.35, room);
    const musicRoom = gain(0.3, room);

    this.effectsVolume = gain(0, this.master, effectsRoom);
    this.rideVolume = gain(0, this.master);
    this.musicVolume = gain(0, this.master, musicRoom);
    this.effects = gain(1, this.effectsVolume);
    this.menu = gain(1, this.effectsVolume);
    this.ride = gain(1, this.rideVolume);
    this.ducker = gain(1, this.musicVolume);
    this.music = gain(1, this.ducker);

    // Echoes three steps of riding music apart, each duller than the last.
    this.echo = gain(0.4);
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.3;
    const dull = ctx.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = 2400;
    this.echo.connect(delay).connect(dull).connect(this.music);
    dull.connect(gain(0.38, delay));

    this.apply(0);
  }

  setVolumes(change: Partial<Volumes>): void {
    this.volumes = changeVolumes(this.volumes, change);
    this.apply(0.02);
  }

  private apply(glide: number): void {
    const { effects, music, muted } = this.volumes;
    const set = ({ gain }: GainNode, value: number) => {
      if (glide === 0) gain.value = value;
      else gain.setTargetAtTime(value, this.ctx.currentTime, glide);
    };
    set(this.effectsVolume, loudness(effects) * FULL);
    set(this.rideVolume, loudness(effects) * FULL);
    set(this.musicVolume, loudness(music) * FULL);
    set(this.master, muted ? 0 : 1);
  }

  /** Silence the game, but not menu blips. */
  setQuiet(quiet: boolean): void {
    for (const { gain } of [this.effects, this.ride, this.music])
      gain.setTargetAtTime(quiet ? 0 : 1, this.ctx.currentTime, 0.03);
  }

  /** Dip the music for a moment so a big sound comes through. */
  duck(to: number, seconds: number): void {
    const { gain } = this.ducker;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(to, now, 0.012);
    gain.setTargetAtTime(1, now + 0.12, seconds / 3);
  }
}

/** Lifts a slider at its default back to a good level. */
const FULL = 1.35;

const LIMITER = { threshold: -9, knee: 6, ratio: 12 } as const;
const LIMITER_TRIM = 1;
