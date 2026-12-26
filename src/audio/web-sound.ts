import type { GameEvent } from '../sim/types';
import type { Bank } from './bank';
import { SoundEngine } from './engine';
import { BankMaker } from './player';
import { changeVolumes, DEFAULT_VOLUMES, type Sound, type SoundScene, type Volumes } from './sound';

/**
 * Sound for the running game. Browsers allow none until a key or button is pressed, so the sounds
 * are prepared first and the audio is opened on the first press.
 */
export class WebSound implements Sound {
  private ctx: AudioContext | null = null;
  private engine: SoundEngine | null = null;
  private bank: Bank | null = null;
  private readonly maker = new BankMaker();
  private askedAgain = false;
  volumes: Readonly<Volumes> = DEFAULT_VOLUMES;

  constructor() {
    // Capture, so audio is already opening when the game acts on the same press.
    for (const type of ['keydown', 'pointerdown', 'touchend'])
      window.addEventListener(type, () => this.open(), { capture: true });
    document.addEventListener('visibilitychange', () => this.wakeOrSleep());
  }

  private open(): void {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      try {
        this.ctx = new AudioContext({ latencyHint: 'interactive' });
      } catch {
        // No sound device. The game plays on in silence, and the next press tries again.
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
    // A gamepad button counts as a press for the browser but sends no event of its own.
    if (!this.askedAgain && navigator.userActivation?.hasBeenActive) {
      this.askedAgain = true;
      this.open();
    }
    if (this.ctx && this.bank && !this.engine) {
      this.engine = new SoundEngine(this.ctx, this.bank);
      this.engine.setVolumes(this.volumes);
    }
    this.live?.update(scene);
  }
}
