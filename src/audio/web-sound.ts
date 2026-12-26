import type { GameEvent } from '../sim/types';
import type { Bank } from './bank';
import { SoundEngine } from './engine';
import { BankMaker } from './player';
import { changeVolumes, DEFAULT_VOLUMES, type Sound, type SoundScene, type Volumes } from './sound';

/** How often to try again when sound will not start. */
const RETRY_MS = 1000;

/**
 * Sound for the running game. Browsers allow none until a key or button is pressed, so the sounds
 * are prepared first and the audio is opened on the first press.
 */
export class WebSound implements Sound {
  private ctx: AudioContext | null = null;
  private engine: SoundEngine | null = null;
  private bank: Bank | null = null;
  private readonly maker = new BankMaker();
  /** When to next try to get sound going, in the page's milliseconds. */
  private nextTry = 0;
  /** The page was hidden, so the engine does not know what is showing now. */
  private outOfDate = false;
  volumes: Readonly<Volumes> = DEFAULT_VOLUMES;

  constructor() {
    // Capture, so audio is already opening when the game acts on the same press.
    for (const type of ['keydown', 'pointerdown', 'touchend'])
      window.addEventListener(type, () => this.open(), { capture: true });
    document.addEventListener('visibilitychange', () => {
      // Waking is left to `update`, which first tells the engine what is showing now.
      this.nextTry = 0;
      this.outOfDate = true;
      if (document.hidden) this.wakeOrSleep();
    });
  }

  private open(): void {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      try {
        this.ctx = new AudioContext({ latencyHint: 'interactive' });
      } catch {
        // No sound device. The game plays on in silence, and `update` tries again.
        return;
      }
    }
    this.wakeOrSleep();
  }

  /** Frames stop while the page is hidden, so the sound must too. */
  private wakeOrSleep(): void {
    const { ctx } = this;
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  /** The engine, once it can be heard. Anything sent to a sleeping one would pile up. */
  private get live(): SoundEngine | null {
    return this.ctx?.state === 'running' ? this.engine : null;
  }

  setVolumes(change: Partial<Volumes>): void {
    this.volumes = changeVolumes(this.volumes, change);
    this.engine?.setVolumes(this.volumes);
  }

  handle(events: readonly GameEvent[]): void {
    if (events.length > 0) this.live?.handle(events);
  }

  menu(action: 'move' | 'accept' | 'back'): void {
    this.live?.menu(action);
  }

  update(scene: SoundScene): void {
    this.bank ??= this.maker.work(4);
    if (this.ctx && this.bank && !this.engine)
      this.engine = new SoundEngine(this.ctx, this.bank, this.volumes);

    // A gamepad button counts as a press for the browser but sends no event of its own, and sound
    // devices come and go. So look now and then for sound that could be on but is not.
    const now = performance.now();
    const allowed = this.ctx || navigator.userActivation?.hasBeenActive;
    if (allowed && !this.live && !document.hidden && now >= this.nextTry) {
      this.nextTry = now + RETRY_MS;
      // Only once: a sleeping engine keeps everything it is given until it wakes.
      if (this.outOfDate) this.engine?.update(scene);
      this.outOfDate = false;
      this.open();
    } else this.live?.update(scene);
  }
}
