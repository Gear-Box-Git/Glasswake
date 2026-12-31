/**
 * Stands in for the browser's audio, so tests can see what is playing and how loud it would be.
 * It makes no sound. Fades are treated as reaching their end at once.
 */
export class FakeParam {
  private readonly changes: { at: number; to: number }[] = [];

  constructor(
    private readonly audio: FakeAudio,
    private first: number,
  ) {}

  get value(): number {
    let value = this.first;
    let latest = -1;
    for (const { at, to } of this.changes)
      if (at <= this.audio.now && at >= latest) {
        latest = at;
        value = to;
      }
    return value;
  }

  set value(to: number) {
    this.changes.length = 0;
    this.first = to;
  }

  setValueAtTime(to: number, at: number): void {
    this.changes.push({ at, to });
  }

  setTargetAtTime(to: number, at: number): void {
    this.changes.push({ at, to });
  }

  linearRampToValueAtTime(to: number, at: number): void {
    this.changes.push({ at, to });
  }

  cancelScheduledValues(from: number): void {
    const kept = this.changes.filter((c) => c.at < from);
    this.changes.splice(0, this.changes.length, ...kept);
  }
}

/** A node of any kind. Every setting it might have is there. */
class FakeNode {
  readonly next: FakeNode[] = [];
  readonly gain: FakeParam;
  readonly pan: FakeParam;
  readonly delayTime: FakeParam;
  readonly frequency: FakeParam;
  readonly threshold: FakeParam;
  readonly knee: FakeParam;
  readonly ratio: FakeParam;
  readonly attack: FakeParam;
  readonly release: FakeParam;

  constructor(protected readonly audio: FakeAudio) {
    const param = (value: number) => new FakeParam(audio, value);
    this.gain = param(1);
    this.pan = param(0);
    this.delayTime = param(0);
    this.frequency = param(0);
    this.threshold = param(0);
    this.knee = param(0);
    this.ratio = param(0);
    this.attack = param(0);
    this.release = param(0);
  }

  connect(to: FakeNode): FakeNode {
    this.next.push(to);
    return to;
  }

  disconnect(): void {
    this.next.length = 0;
  }

  /** The gain from here to the speakers, along the loudest way. */
  loudness(seen: readonly FakeNode[] = []): number {
    if (this === this.audio.speakers) return 1;
    if (seen.includes(this)) return 0;
    const onward = this.next.map((n) => n.loudness([...seen, this]));
    return this.gain.value * Math.max(0, ...onward);
  }
}

/** Like a real one, it refuses a sound made at any rate but the context's own. */
class FakeConvolver extends FakeNode {
  private sound: AudioBuffer | null = null;

  get buffer(): AudioBuffer | null {
    return this.sound;
  }

  set buffer(sound: AudioBuffer | null) {
    if (sound && sound.sampleRate !== this.audio.sampleRate) throw new Error('NotSupportedError');
    this.sound = sound;
  }
}

class FakeSource extends FakeNode {
  buffer: AudioBuffer | null = null;
  loop = false;
  readonly playbackRate = new FakeParam(this.audio, 1);
  onended: (() => void) | null = null;
  end = Infinity;

  start(at = 0): void {
    const length = this.buffer!.length / this.buffer!.sampleRate / this.playbackRate.value;
    if (!this.loop) this.end = Math.max(at, this.audio.now) + length;
    this.audio.sources.add(this);
  }

  stop(at = 0): void {
    this.end = Math.min(this.end, Math.max(at, this.audio.now));
  }
}

export class FakeAudio {
  now = 0;
  sampleRate = 44100;
  readonly sources = new Set<FakeSource>();
  readonly speakers: FakeNode = new FakeNode(this);

  /** Only what the engine uses, so the rest of the real type is waved through. */
  readonly context = this.make() as unknown as BaseAudioContext;

  private make() {
    const audio = this;
    const node = () => new FakeNode(audio);
    return {
      get currentTime() {
        return audio.now;
      },
      destination: this.speakers,
      createBuffer: (count: number, length: number, sampleRate: number) => {
        const channels = Array.from({ length: count }, () => new Float32Array(length));
        return { length, sampleRate, getChannelData: (i: number) => channels[i] };
      },
      createBufferSource: () => new FakeSource(audio),
      createGain: node,
      createStereoPanner: node,
      createDelay: node,
      createBiquadFilter: node,
      createConvolver: () => new FakeConvolver(audio),
      createWaveShaper: node,
      createDynamicsCompressor: node,
    };
  }

  /** Let time pass and end the sounds that are over. */
  advance(seconds: number): void {
    this.now += seconds;
    for (const source of this.sources) {
      if (source.end > this.now) continue;
      this.sources.delete(source);
      source.onended?.();
    }
  }
}
