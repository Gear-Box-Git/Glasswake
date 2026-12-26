import { STAGE } from '../render/view';
import { SIM } from '../sim/config';
import type { Match } from '../sim/match';
import type { Rider, Round } from '../sim/round';
import type { GameEvent } from '../sim/types';
import { type Bank, makeRoom, type SoundName } from './bank';
import { Mixer } from './mixer';
import { Group, Player, Track } from './player';
import {
  COUNT_STEPS,
  countNotes,
  MENU_STEP,
  menuNotes,
  RIDE_STEP,
  rideLevel,
  rideNotes,
  roundStartStep,
  SECTION,
} from './score';
import { DEFAULT_VOLUMES, type Sound, type SoundScene, type Volumes } from './sound';

/** How loud each kind of sound is. Tuned together, so four riders fit under the limit. */
const GAIN = {
  crash: 0.75,
  shatter: 0.62,
  pinch: 0.4,
  breakReady: 0.55,
  refused: 0.55,
  count: 0.5,
  go: 0.6,
  sting: 0.7,
  menu: 0.5,
  /** One person's cycle. Shared out when several people play. */
  ride: 0.19,
  rivalRide: 0.05,
  /** Every cycle, once nobody is left to follow. */
  watchedRide: 0.085,
  /** Things rivals do, next to the same thing done by a person. */
  rivalShare: 0.35,
} as const;

/** Notes start again from a chord change, so a chord is never missing after a pause. */
const CHORD_STEPS = SECTION / 4;

type Mood = 'quiet' | 'menu' | 'count' | 'ride' | 'over';

/** The sounds that follow one cycle: its hum, the ring of its own glow and the growl of a rival's. */
class RideVoice {
  private readonly parts: { source: AudioBufferSourceNode; amp: GainNode }[];
  private readonly panner: StereoPannerNode;
  /** A few hundredths of a semitone apart, so matching cycles do not cancel each other out. */
  private readonly tuning: number;

  constructor(
    private readonly player: Player,
    id: number,
    to: AudioNode,
  ) {
    const { ctx } = player;
    this.tuning = [1, 1.005, 0.995, 1.009][id]!;
    this.panner = ctx.createStereoPanner();
    this.panner.connect(to);
    this.parts = (['hum', 'sing', 'grind'] as const).map((name) => {
      const source = player.source(name);
      const amp = ctx.createGain();
      amp.gain.value = 0;
      source.connect(amp).connect(this.panner);
      source.start(ctx.currentTime, id * 0.37);
      return { source, amp };
    });
  }

  update(rider: Rider, loudness: number): void {
    const now = this.player.ctx.currentTime;
    const speed = rider.speed / SIM.rider.speed;
    // Pitch rises a little less than speed: enough to feel, without whining late in a round.
    const rate = speed ** 0.75 * this.tuning;
    const levels = [0.8 + 0.2 * speed, 0.55 * rider.ownGlow, 0.95 * rider.rivalGlow];
    this.parts.forEach(({ source, amp }, i) => {
      source.playbackRate.setTargetAtTime(rate, now, 0.04);
      amp.gain.setTargetAtTime(levels[i]! * loudness, now, 0.06);
    });
    this.panner.pan.setTargetAtTime(panAt(rider.x), now, 0.05);
  }

  stop(): void {
    const now = this.player.ctx.currentTime;
    for (const { source, amp } of this.parts) {
      amp.gain.cancelScheduledValues(now);
      amp.gain.setTargetAtTime(0, now, 0.025);
      source.stop(now + 0.2);
    }
  }
}

const panAt = (x: number) => Math.max(-0.6, Math.min(0.6, (x / STAGE.width - 0.5) * 1.2));

/** Turns the game into sound on one audio context, live or offline. */
export class SoundEngine implements Sound {
  readonly player: Player;
  private readonly mixer: Mixer;
  private readonly voices = new Map<number, RideVoice>();
  private readonly recent = new Map<string, { at: number; count: number }>();
  private scene: SoundScene = { match: null, humans: [], paused: false };
  private mood: Mood = 'quiet';
  private track: Track | null = null;
  private level = 0;
  /** Where the music had got to in the round being ridden, to carry on after a pause. */
  private place: { round: Round; step: number } | null = null;
  private counted: { round: Round; left: number } | null = null;
  private match: Match | null = null;
  /** One-off sounds of the match being ridden. */
  private effects: Group;
  /** Menu music waits for a match's closing tune to finish. */
  private menuFrom = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    bank: Bank,
    volumes: Readonly<Volumes> = DEFAULT_VOLUMES,
  ) {
    this.player = new Player(ctx, bank);
    this.mixer = new Mixer(ctx, this.player.buffer(...makeRoom()), volumes);
    this.effects = new Group(this.player, [this.mixer.effects]);
  }

  get volumes(): Readonly<Volumes> {
    return this.mixer.volumes;
  }

  setVolumes(change: Partial<Volumes>): void {
    this.mixer.setVolumes(change);
  }

  menu(action: 'move' | 'accept' | 'back'): void {
    const name = ({ move: 'menuMove', accept: 'menuAccept', back: 'menuBack' } as const)[action];
    this.player.play(name, { to: this.mixer.menu, gain: GAIN.menu });
  }

  handle(events: readonly GameEvent[]): void {
    const decided = events.some((e) => e.type === 'matchOver');
    for (const event of events) if (!decided || event.type !== 'roundOver') this.react(event);
  }

  private react(event: GameEvent): void {
    switch (event.type) {
      case 'roundStart':
        this.effect('go', GAIN.go);
        break;
      case 'crash': {
        const pick = (event.rider % 3) + 1;
        this.effect(`crash${pick}` as SoundName, GAIN.crash, event.x, 'crash');
        this.mixer.duck(0.45, 0.5);
        break;
      }
      case 'break': {
        const pick = (event.rider % 2) + 1;
        // A lane through a lot of wall sounds bigger than a nick.
        const size = Math.min(1, 0.7 + event.pieces.length * 0.02);
        this.effect(`shatter${pick}` as SoundName, GAIN.shatter * size, event.x, 'shatter');
        this.mixer.duck(0.6, 0.35);
        break;
      }
      case 'pinchStart':
      case 'pinchEnd':
        this.byRider(event.type, GAIN.pinch, event.rider, event.x);
        break;
      case 'breakReady':
        this.byRider('breakReady', GAIN.breakReady, event.rider);
        break;
      case 'pinchRefused':
      case 'breakRefused':
        if (this.scene.humans.includes(event.rider)) this.effect('refused', GAIN.refused);
        break;
      case 'roundOver':
        this.effect(this.good(event.winner) ? 'roundWin' : 'roundLost', GAIN.sting);
        break;
      case 'matchOver': {
        const name = this.good(event.winner) ? 'matchWin' : 'matchLost';
        this.effect(name, GAIN.sting);
        this.menuFrom = this.ctx.currentTime + 4.5;
        break;
      }
    }
  }

  /** Whether a result deserves the happy tune. With nobody playing, any winner does. */
  private good(winner: number | null): boolean {
    const { humans } = this.scene;
    return winner !== null && (humans.length === 0 || humans.includes(winner));
  }

  /** Rivals are quieter, and are counted apart so that they never turn a person's sound down. */
  private byRider(name: SoundName, gain: number, rider: number, x?: number): void {
    const { humans } = this.scene;
    if (humans.length === 0 || humans.includes(rider)) this.effect(name, gain, x);
    else this.effect(name, gain * GAIN.rivalShare, x, `rival ${name}`);
  }

  /** Play a one-off. Several of a `kind` at once are each made quieter, so a pile-up never blares. */
  private effect(name: SoundName, gain: number, x?: number, kind: string = name): void {
    const now = this.ctx.currentTime;
    const last = this.recent.get(kind);
    const count = last && now - last.at < 0.3 ? last.count + 1 : 1;
    this.recent.set(kind, { at: now, count });
    this.effects.add(
      this.player.play(name, {
        to: this.effects.outs[0]!,
        gain: gain / count,
        pan: x === undefined ? 0 : panAt(x),
      }),
    );
  }

  update(scene: SoundScene): void {
    this.scene = scene;
    const { match } = scene;
    if (match && match !== this.match) {
      this.match = match;
      this.endEffects();
    }
    const mood = this.moodOf(scene);
    if (this.mood === 'quiet' && mood === 'menu') this.endEffects();
    if (match && mood === 'ride') this.level = this.nextLevel(match.round);
    if (mood !== this.mood) this.changeMood(mood, match);
    if (match && mood === 'count') this.count(match);
    this.track?.update();
    if (match && mood === 'ride' && this.track)
      this.place = { round: match.round, step: this.track.step };
    this.followRiders(mood === 'ride' ? match : null);
  }

  /** Cut short what is left of an earlier match, such as its closing tune. */
  private endEffects(): void {
    this.effects.stop(0.15);
    this.effects = new Group(this.player, [this.mixer.effects]);
    this.menuFrom = 0;
  }

  private moodOf({ match, paused }: SoundScene): Mood {
    if (paused) return 'quiet';
    if (!match || match.phase === 'matchOver')
      return this.ctx.currentTime < this.menuFrom ? 'over' : 'menu';
    return ({ countdown: 'count', riding: 'ride', roundOver: 'over' } as const)[match.phase];
  }

  /** The music fills out on the next half bar, never in the middle of a figure. */
  private nextLevel(round: Round): number {
    const wanted = rideLevel(round);
    const settled = this.mood === 'ride' && this.track && this.track.step % 8 !== 0;
    return settled ? this.level : wanted;
  }

  private changeMood(mood: Mood, match: Match | null): void {
    const { mixer } = this;
    this.track?.stop(this.mood === 'menu' ? 0.5 : 0.25);
    this.track = null;
    mixer.setQuiet(mood === 'quiet');
    const start = (notes: typeof menuNotes, step: number, from: number, fadeIn = 0) => {
      this.track = new Track(this.player, notes, step, mixer.music, mixer.echo, { from, fadeIn });
    };
    if (mood === 'menu') start(menuNotes, MENU_STEP, 0, 0.8);
    if (mood === 'count' && match) {
      const left = Math.round(match.timer / RIDE_STEP);
      start(countNotes, RIDE_STEP, Math.max(0, COUNT_STEPS - left));
    }
    if (mood === 'ride' && match) {
      const { place } = this;
      const from =
        place?.round === match.round
          ? Math.floor(place.step / CHORD_STEPS) * CHORD_STEPS
          : roundStartStep(match.roundNumber);
      start((step) => rideNotes(step, this.level), RIDE_STEP, from);
    }
    this.mood = mood;
  }

  private count(match: Match): void {
    // Each count of each round is heard once, even if the game is paused in the middle of it.
    const left = Math.ceil((match.timer / SIM.match.countdown) * 3);
    const { round } = match;
    if (left === 0 || (this.counted?.round === round && this.counted.left === left)) return;
    this.effect('count', GAIN.count);
    this.counted = { round, left };
  }

  private followRiders(match: Match | null): void {
    const { humans } = this.scene;
    const riders = match?.round.riders ?? [];
    for (const [id, voice] of this.voices) {
      if (riders[id]?.alive) continue;
      voice.stop();
      this.voices.delete(id);
    }
    const people = riders.filter((r) => r.alive && humans.includes(r.id)).length;
    for (const rider of riders) {
      if (!rider.alive) continue;
      let voice = this.voices.get(rider.id);
      if (!voice) {
        voice = new RideVoice(this.player, rider.id, this.mixer.ride);
        this.voices.set(rider.id, voice);
      }
      const loudness =
        people === 0
          ? GAIN.watchedRide
          : humans.includes(rider.id)
            ? GAIN.ride / Math.sqrt(people)
            : GAIN.rivalRide;
      voice.update(rider, loudness);
    }
  }
}
