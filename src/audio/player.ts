import { type Bank, LOOPS, makeSound, ROOTS, SOUND_NAMES, type SoundName } from './bank';
import type { Note } from './score';
import { RATE } from './synth';

/**
 * Makes the sounds a few at a time, over the first frames of the title screen. The longest single
 * sound takes a few frames' worth of time, so this is done before anyone is riding.
 */
export class BankMaker {
  private readonly made: Partial<Bank> = {};
  private readonly todo = [...SOUND_NAMES];

  /** Work until this many milliseconds have passed, and finish the sound in hand. Returns the bank once it is finished. */
  work(ms: number): Bank | null {
    const stop = performance.now() + ms;
    while (this.todo.length > 0) {
      const name = this.todo.shift()!;
      this.made[name] = makeSound(name);
      if (performance.now() >= stop) break;
    }
    return this.todo.length === 0 ? (this.made as Bank) : null;
  }
}

export interface PlayOptions {
  to: AudioNode;
  at?: number;
  gain?: number;
  /** Playback speed. 2 is an octave up and half as long. */
  rate?: number;
  pan?: number;
  /** Also send it here. */
  echo?: AudioNode;
  /** Fade it out from this many seconds after it starts. */
  length?: number;
  attack?: number;
}

/** Plays sounds from the bank and keeps track of every one that is still going. */
export class Player {
  readonly playing = new Set<AudioBufferSourceNode>();
  private readonly buffers: Record<SoundName, AudioBuffer>;

  constructor(
    readonly ctx: BaseAudioContext,
    bank: Bank,
  ) {
    const buffers = {} as Record<SoundName, AudioBuffer>;
    for (const name of SOUND_NAMES) buffers[name] = this.buffer(bank[name]);
    this.buffers = buffers;
  }

  buffer(...channels: Float32Array[]): AudioBuffer {
    const buffer = this.ctx.createBuffer(channels.length, channels[0]!.length, RATE);
    channels.forEach((data, i) => {
      buffer.getChannelData(i).set(data);
    });
    return buffer;
  }

  /** A source that is not yet started. It tidies itself away when it ends. */
  source(name: SoundName, rate = 1): AudioBufferSourceNode {
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffers[name];
    source.loop = LOOPS.includes(name);
    source.playbackRate.value = rate;
    this.playing.add(source);
    source.onended = () => {
      this.playing.delete(source);
      source.disconnect();
    };
    return source;
  }

  play(name: SoundName, options: PlayOptions): AudioBufferSourceNode {
    const { ctx } = this;
    const { to, gain = 1, rate = 1, pan = 0, echo, length, attack = 0 } = options;
    const at = Math.max(ctx.currentTime, options.at ?? 0);
    const source = this.source(name, rate);
    const amp = ctx.createGain();
    if (attack > 0) {
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(gain, at + attack);
    } else amp.gain.setValueAtTime(gain, at);
    source.connect(amp);
    let end: AudioNode = amp;
    if (pan !== 0) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      end = amp.connect(panner);
    }
    end.connect(to);
    if (echo) end.connect(echo);
    source.start(at);
    if (length !== undefined) {
      const off = at + Math.max(length, attack);
      const release = source.loop ? Math.min(0.5, 0.05 + length * 0.12) : 0.08;
      amp.gain.setValueAtTime(gain, off);
      amp.gain.linearRampToValueAtTime(0, off + release);
      source.stop(off + release);
    }
    return source;
  }
}

/** Take over a level that may be in the middle of a ramp, without a jump. */
function hold(param: AudioParam, now: number): void {
  // Firefox lacks the exact way, but reports where the ramp has got to.
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
  else {
    const { value } = param;
    param.cancelScheduledValues(now);
    param.setValueAtTime(value, now);
  }
}

/** Sounds that can be faded out and ended together, through one or more outputs. */
export class Group {
  readonly outs: readonly GainNode[];
  private sources: AudioBufferSourceNode[] = [];

  constructor(
    private readonly player: Player,
    to: readonly AudioNode[],
    fadeIn = 0,
  ) {
    const { ctx } = player;
    this.outs = to.map((next) => {
      const node = ctx.createGain();
      node.gain.setValueAtTime(fadeIn > 0 ? 0 : 1, ctx.currentTime);
      if (fadeIn > 0) node.gain.linearRampToValueAtTime(1, ctx.currentTime + fadeIn);
      node.connect(next);
      return node;
    });
  }

  add(source: AudioBufferSourceNode): void {
    this.sources.push(source);
    if (this.sources.length > 100)
      this.sources = this.sources.filter((s) => this.player.playing.has(s));
  }

  /** Fade out and end every sound, including any that are due but not yet heard. */
  stop(fade: number): void {
    const now = this.player.ctx.currentTime;
    for (const { gain } of this.outs) {
      hold(gain, now);
      gain.setTargetAtTime(0, now, fade / 4);
    }
    for (const source of this.sources)
      if (this.player.playing.has(source)) source.stop(now + fade * 1.5);
    this.sources = [];
  }
}

/** How far ahead notes are handed over. Longer than any frame the game allows. */
const AHEAD = 0.15;

/** One piece of music playing from a list of notes, step by step. */
export class Track {
  /** The next step to hand over. */
  step: number;
  private readonly group: Group;
  private nextTime: number;

  constructor(
    private readonly player: Player,
    private readonly notes: (step: number) => Note[],
    private readonly stepTime: number,
    to: AudioNode,
    echo: AudioNode,
    { from = 0, fadeIn = 0 } = {},
  ) {
    const { ctx } = player;
    this.step = from;
    this.nextTime = ctx.currentTime;
    this.group = new Group(player, [to, echo], fadeIn);
  }

  /** Hand over the notes that are due soon. Call every frame. */
  update(): void {
    const now = this.player.ctx.currentTime;
    for (; this.nextTime < now + AHEAD; this.step++, this.nextTime += this.stepTime) {
      // After a stall, drop the notes that were missed instead of playing them in a heap.
      if (this.nextTime < now - 0.05) continue;
      for (const note of this.notes(this.step)) this.play(note);
    }
  }

  private play(note: Note): void {
    const tuned = 'midi' in note;
    const loops = LOOPS.includes(note.play);
    const [out, echo] = this.group.outs;
    const source = this.player.play(note.play, {
      to: out!,
      echo: note.echo ? echo : undefined,
      at: this.nextTime,
      gain: note.gain,
      pan: note.pan,
      rate: tuned ? 2 ** ((note.midi - ROOTS[note.play]) / 12) : 1,
      length: tuned ? note.length * this.stepTime * 0.95 : undefined,
      attack: note.play === 'pad' ? 0.25 : loops ? 0.02 : 0,
    });
    this.group.add(source);
  }

  stop(fade: number): void {
    this.group.stop(fade);
  }
}
