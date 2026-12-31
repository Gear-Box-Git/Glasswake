import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoundScene } from '../src/audio/sound';
import { WebSound } from '../src/audio/web-sound';
import { FakeAudio } from './fake-audio';

/** A page with sound that may start only after a press, like a real browser. */
function page() {
  const window = new EventTarget();
  const document = Object.assign(new EventTarget(), { hidden: false });
  const navigator = { userActivation: { hasBeenActive: false } };
  const audio = new FakeAudio();
  const state = { opened: 0, broken: false, stuck: false, deviceRate: 48000 };
  class FakeContext {
    state = 'suspended';
    constructor(options?: AudioContextOptions) {
      state.opened++;
      audio.sampleRate = options?.sampleRate ?? state.deviceRate;
      if (state.broken) throw new Error('no sound device');
      const own = Object.getOwnPropertyDescriptors(audio.context);
      Object.defineProperties(this, own);
      contexts.push(this);
    }
    async resume() {
      if (!state.stuck) this.state = 'running';
    }
    async close() {
      this.state = 'closed';
    }
    async suspend() {
      this.state = 'suspended';
    }
  }
  const contexts: FakeContext[] = [];
  let clock = 0;
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', document);
  vi.stubGlobal('navigator', navigator);
  vi.stubGlobal('AudioContext', FakeContext);
  vi.spyOn(performance, 'now').mockImplementation(() => clock);

  const sound = new WebSound();
  const scene: SoundScene = { match: null, humans: [], paused: false };
  const frame = () => {
    clock += 20;
    if (contexts[0]?.state === 'running') audio.advance(0.02);
    sound.update(scene);
  };
  const frames = (count: number) => {
    for (let i = 0; i < count; i++) frame();
  };
  const hide = (hidden: boolean) => {
    document.hidden = hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const loudest = () => Math.max(0, ...[...audio.sources].map((s) => s.loudness()));
  return { scene, window, navigator, state, contexts, sound, audio, frames, hide, loudest };
}

describe('sound in the page', () => {
  let p: ReturnType<typeof page>;
  beforeEach(() => {
    p = page();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens on the first press and not before', () => {
    p.frames(3);
    expect(p.state.opened).toBe(0);
    p.window.dispatchEvent(new Event('keydown'));
    p.frames(60);
    expect(p.state.opened).toBe(1);
    expect(p.loudest()).toBeGreaterThan(0);
  });

  it('opens for a gamepad press, which sends no event', () => {
    p.navigator.userActivation.hasBeenActive = true;
    p.frames(60);
    expect(p.state.opened).toBe(1);
    expect(p.loudest()).toBeGreaterThan(0);
  });

  it('tries again when there was no sound device', () => {
    p.state.broken = true;
    p.navigator.userActivation.hasBeenActive = true;
    p.frames(5);
    expect(p.loudest()).toBe(0);
    p.state.broken = false;
    p.frames(200);
    expect(p.loudest()).toBeGreaterThan(0);
  });

  it.each([44100, 48000, 96000, 192000])('plays on a sound device running at %i Hz', (rate) => {
    p.state.deviceRate = rate;
    p.window.dispatchEvent(new Event('keydown'));
    p.frames(60);
    expect(p.loudest()).toBeGreaterThan(0);
  });

  it('goes silent, and never throws, when the sound fails', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    p.audio.context.createConvolver = () => {
      throw new Error('broken');
    };
    p.window.dispatchEvent(new Event('keydown'));
    p.frames(60);
    p.sound.menu('move');
    p.sound.setVolumes({ music: 0.5 });
    expect(p.loudest()).toBe(0);
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it('starts at volumes set before the first press', () => {
    p.sound.setVolumes({ muted: true });
    p.window.dispatchEvent(new Event('keydown'));
    p.frames(60);
    expect(p.audio.sources.size).toBeGreaterThan(0);
    expect(p.loudest()).toBe(0);
    expect(p.sound.volumes.muted).toBe(true);
  });

  it('sleeps while the page is hidden and wakes with it', () => {
    p.window.dispatchEvent(new Event('keydown'));
    p.frames(60);
    p.hide(true);
    expect(p.contexts[0]!.state).toBe('suspended');
    p.hide(false);
    p.frames(1);
    expect(p.contexts[0]!.state).toBe('running');
  });

  it('learns that the game is paused before it wakes', () => {
    p.window.dispatchEvent(new Event('keydown'));
    p.frames(60);
    p.hide(true);
    p.scene.paused = true;
    p.hide(false);
    const { audio, contexts } = p;
    let loudAtWaking = -1;
    const wake = contexts[0]!.resume.bind(contexts[0]);
    contexts[0]!.resume = () => {
      loudAtWaking = Math.max(0, ...[...audio.sources].map((s) => s.loudness()));
      return wake();
    };
    p.frames(1);
    expect(loudAtWaking).toBe(0);
  });

  it('does not pile up sounds while it cannot wake', () => {
    p.window.dispatchEvent(new Event('keydown'));
    p.frames(60);
    p.state.stuck = true;
    p.hide(true);
    p.hide(false);
    p.frames(1);
    const waiting = p.audio.sources.size;
    for (let i = 0; i < 20; i++) {
      p.scene.paused = !p.scene.paused;
      p.frames(60);
    }
    expect(p.audio.sources.size).toBe(waiting);
  });
});
