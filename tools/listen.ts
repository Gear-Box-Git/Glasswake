import { BasicBot } from '../src/ai/basic-bot';
import { type Bank, makeSound, SOUND_NAMES } from '../src/audio/bank';
import { SoundEngine } from '../src/audio/engine';
import type { Volumes } from '../src/audio/sound';
import { RATE } from '../src/audio/synth';
import { ARENAS } from '../src/sim/arenas';
import { SIM } from '../src/sim/config';
import { Match } from '../src/sim/match';

interface Mix {
  seconds: number;
  /** Riders in the match, or 0 for the menus. */
  riders: number;
  /** How many of them the sound treats as people. Rivals steer them all. */
  people: number;
  seed: number;
  volumes?: Partial<Volumes>;
  /** Pause between these times. */
  pause?: readonly [from: number, to: number];
  /** Wear every rider out at once after this many seconds of the match, for the worst case. */
  pileUpAt?: number;
}

const bank = Object.fromEntries(SOUND_NAMES.map((n) => [n, makeSound(n)])) as Bank;

/** Play the game with nobody watching and record what it sounds like. */
async function record(mix: Mix) {
  const ctx = new OfflineAudioContext(2, Math.round(mix.seconds * RATE), RATE);
  const engine = new SoundEngine(ctx, bank);
  engine.setVolumes(mix.volumes ?? {});
  const { riders, people, seed } = mix;
  const match = riders ? new Match({ arena: ARENAS[0]!, riders, seed }) : null;
  const bots = Array.from({ length: riders }, (_, i) => new BasicBot(seed * 10 + i));
  const humans = Array.from({ length: people }, (_, i) => i);
  const log: { at: number; type: string }[] = [];
  let owed = 0;
  let last = 0;
  let most = 0;
  const frame = () => {
    const now = ctx.currentTime;
    const paused = !!mix.pause && now >= mix.pause[0] && now < mix.pause[1];
    if (match && !paused) {
      for (owed += now - last; owed >= SIM.dt; owed -= SIM.dt) {
        const riding = match.phase === 'riding';
        if (riding && mix.pileUpAt && match.round.time > mix.pileUpAt)
          for (const r of match.round.riders) r.x = -100;
        const events = match.step(riding ? bots.map((b, i) => b.think(match.round, i)) : []);
        engine.handle(events);
        for (const e of events) log.push({ at: now, type: e.type });
      }
    }
    last = now;
    engine.update({ match, humans, paused });
    most = Math.max(most, engine.player.playing.size);
  };
  frame();
  for (let t = 1 / 60; t < mix.seconds - 0.02; t += 1 / 60)
    ctx.suspend(t).then(() => {
      frame();
      ctx.resume();
    });
  const audio = await ctx.startRendering();
  return { audio, log, most, scores: match?.scores };
}

function wav(audio: AudioBuffer): Blob {
  const channels = [audio.getChannelData(0), audio.getChannelData(1)] as const;
  const view = new DataView(new ArrayBuffer(44 + audio.length * 4));
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + audio.length * 4, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, audio.length * 4, true);
  for (let i = 0; i < audio.length; i++)
    channels.forEach((c, n) => {
      view.setInt16(44 + i * 4 + n * 2, Math.max(-1, Math.min(1, c[i]!)) * 32767, true);
    });
  return new Blob([view.buffer], { type: 'audio/wav' });
}

const button = (parent: string, label: string, act: () => void) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = act;
  document.querySelector(parent)!.append(b);
};

let live: AudioContext | undefined;
for (const name of SOUND_NAMES)
  button('#sounds', name, () => {
    live ??= new AudioContext();
    const source = live.createBufferSource();
    source.buffer = live.createBuffer(1, bank[name].length, RATE);
    source.buffer.getChannelData(0).set(bank[name]);
    source.connect(live.destination);
    source.start();
  });

const MIXES: Record<string, Mix> = {
  'Menu music': { seconds: 60, riders: 0, people: 0, seed: 1 },
  'A match, one person and three rivals': { seconds: 90, riders: 4, people: 1, seed: 5 },
  'A match, four people': { seconds: 90, riders: 4, people: 4, seed: 5 },
};
for (const [label, mix] of Object.entries(MIXES))
  button('#mixes', label, async () => {
    const player = document.createElement('audio');
    player.controls = true;
    player.src = URL.createObjectURL(wav((await record(mix)).audio));
    document.querySelector('#players')!.append(label, player);
  });

declare global {
  interface Window {
    /** For driving this page from a script. */
    listen: { record: typeof record; wav: typeof wav; bank: Bank };
  }
}
window.listen = { record, wav, bank };
