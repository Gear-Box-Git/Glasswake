import type { SettingsStore } from './settings';

/** Browsers may refuse, for instance when a gamepad button asked. Then nothing changes. */
export async function setFullScreen(on: boolean): Promise<void> {
  try {
    if (!on) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      // Without this, Escape would leave full screen instead of pausing.
      const { keyboard } = navigator as Navigator & {
        keyboard?: { lock?(keys: string[]): Promise<void> };
      };
      await keyboard?.lock?.(['Escape']);
    }
  } catch {
    // The setting follows what really happened, so there is nothing to undo.
  }
}

export const isFullScreen = (): boolean => document.fullscreenElement !== null;

/** F11 and Alt+Enter. Says whether it was one of them. */
export function fullScreenKey(e: Pick<KeyboardEvent, 'code' | 'altKey' | 'repeat'>): boolean {
  const enter = e.code === 'Enter' || e.code === 'NumpadEnter';
  if (e.code !== 'F11' && !(e.altKey && enter)) return false;
  if (!e.repeat) void setFullScreen(!isFullScreen());
  return true;
}

/**
 * Keep the saved setting and the window in step. A page may only fill the screen in answer to a
 * press, so a saved full screen comes back on the first one. The desktop shell does not have to wait:
 * it sends `desktop-ready` as if it were a press. `onLeave` runs when it ends.
 */
export function followFullScreen(settings: SettingsStore, onLeave: () => void): void {
  document.addEventListener('fullscreenchange', () => {
    settings.set({ fullScreen: isFullScreen() });
    if (!isFullScreen()) onLeave();
  });
  if (!settings.value.fullScreen) return;
  const restore = () => {
    window.removeEventListener('keydown', restore);
    window.removeEventListener('pointerdown', restore);
    window.removeEventListener('desktop-ready', restore);
    if (settings.value.fullScreen && !isFullScreen()) void setFullScreen(true);
  };
  window.addEventListener('keydown', restore);
  window.addEventListener('pointerdown', restore);
  window.addEventListener('desktop-ready', restore);
}
