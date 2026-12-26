/** Stands in for the browser's audio so tests can see what is playing. It makes no sound. */
class FakeSource {
  buffer: AudioBuffer | null = null;
  loop = false;
  playbackRate = param(1);
  onended: (() => void) | null = null;
  end = Infinity;

  constructor(private readonly audio: FakeAudio) {}

  start(at = 0): void {
    const length = this.buffer!.length / this.buffer!.sampleRate / this.playbackRate.value;
    if (!this.loop) this.end = Math.max(at, this.audio.now) + length;
    this.audio.sources.add(this);
  }

  stop(at = 0): void {
    this.end = Math.min(this.end, Math.max(at, this.audio.now));
  }

  connect<T>(to: T): T {
    return to;
  }

  disconnect(): void {}
}

function param(value: number) {
  const same = () => {};
  return {
    value,
    setValueAtTime: same,
    setTargetAtTime: same,
    linearRampToValueAtTime: same,
    cancelScheduledValues: same,
  };
}

/** A node of any kind. Every setting it might have is there. */
const node = () => ({
  gain: param(1),
  pan: param(0),
  delayTime: param(0),
  frequency: param(0),
  threshold: param(0),
  knee: param(0),
  ratio: param(0),
  attack: param(0),
  release: param(0),
  connect: <T>(to: T) => to,
  disconnect: () => {},
});

export class FakeAudio {
  now = 0;
  readonly sources = new Set<FakeSource>();

  /** Only what the engine uses, so the rest of the real type is waved through. */
  readonly context = this.make() as unknown as BaseAudioContext;

  private make() {
    const audio = this;
    return {
      get currentTime() {
        return audio.now;
      },
      destination: node(),
      createBuffer: (count: number, length: number, sampleRate: number) => {
        const channels = Array.from({ length: count }, () => new Float32Array(length));
        return { length, sampleRate, getChannelData: (i: number) => channels[i] };
      },
      createBufferSource: () => new FakeSource(audio),
      createGain: node,
      createStereoPanner: node,
      createDelay: node,
      createBiquadFilter: node,
      createConvolver: node,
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
