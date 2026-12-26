import { followFullScreen } from './app/full-screen';
import type { AppContext, Screen } from './app/screen';
import { DEFAULTS, SettingsStore } from './app/settings';
import { TitleScreen } from './app/title-screen';
import { silence } from './audio/sound';
import { loadKeyNames } from './input/key-names';
import { Keyboard } from './input/keyboard';
import { keyAction } from './input/menu-action';
import { Stage } from './render/view';
import './style.css';

/** Reading `localStorage` throws when a browser forbids it. */
function savedPlace(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const stage = new Stage(document.querySelector('canvas')!);
let screen: Screen;
const app: AppContext = {
  stage,
  keyboard: new Keyboard(window),
  sound: silence,
  settings: new SettingsStore(savedPlace(), {
    ...DEFAULTS,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }),
  go: (next) => {
    screen = next;
  },
};
screen = new TitleScreen(app);
void loadKeyNames();
followFullScreen(app.settings, () => screen.blur?.());

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!e.repeat && screen.key?.(e.code)) return;
  const action = keyAction(e.code, e.repeat);
  if (action) screen.action?.(action);
});
const point = (e: PointerEvent, press: boolean) => {
  const { x, y } = stage.toMenu(e.clientX, e.clientY);
  screen.pointer?.(x, y, press);
};
window.addEventListener('pointermove', (e) => point(e, false));
window.addEventListener('pointerdown', (e) => {
  if (e.button === 0) point(e, true);
});
window.addEventListener('blur', () => screen.blur?.());

let last = performance.now();
function frame(now: number): void {
  // After a stall, carry on from where the game was instead of racing to catch up.
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  stage.fit();
  stage.setCursor(!screen.hidePointer);
  screen.frame(dt);
  app.sound.update(screen.liveMatch ?? null, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
