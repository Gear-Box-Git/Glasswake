/** Keeps the screen on while a match is ridden. A gamepad alone does not count as activity. */
export class StayAwake {
  private lock: Promise<WakeLockSentinel | null> | null = null;

  constructor(private readonly wakeLock: WakeLock | undefined) {}

  /** Call every frame. */
  update(riding: boolean): void {
    if (riding === (this.lock !== null)) return;
    if (riding) {
      // Refused when the window is hidden or the system is saving power. The match goes on.
      this.lock = this.wakeLock?.request('screen').catch(() => null) ?? Promise.resolve(null);
    } else {
      this.lock?.then((lock) => lock?.release());
      this.lock = null;
    }
  }
}
