import { followFullScreen, fullScreenKey } from './app/full-screen';
import type { AppContext, Screen } from './app/screen';
import { DEFAULTS, SettingsStore } from './app/settings';
import { StayAwake } from './app/stay-awake';
import { TitleScreen } from './app/title-screen';
import { WebSound } from './audio/web-sound';
import { Gamepads } from './input/gamepad';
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
  gamepads: new Gamepads(() => navigator.getGamepads?.() ?? [], window),
  sound: new WebSound(),
  settings: new SettingsStore(savedPlace(), {
    ...DEFAULTS,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }),
  go: (next) => {
    screen = next;
  },
};
screen = new TitleScreen(app);
const applySettings = () => {
  const { rumble, effects, music, muted } = app.settings.value;
  app.gamepads.rumble = rumble;
  app.sound.setVolumes({ effects, music, muted });
};
app.settings.onChange = applySettings;
applySettings();
void loadKeyNames();
followFullScreen(app.settings, () => screen.blur?.());

/** Keys a screen kept for itself. They stay out of the menus until they are let go. */
const kept = new Set<string>();
window.addEventListener('keyup', (e) => kept.delete(e.code));
window.addEventListener('keydown', (e) => {
  if (fullScreenKey(e)) {
    e.preventDefault();
    return;
  }
  const shortcut = (e.ctrlKey || e.metaKey || e.altKey) && !/^(Control|Meta|Alt)/.test(e.code);
  if (shortcut) return;
  if (!e.repeat) {
    kept.delete(e.code);
    if (screen.key?.(e.code)) kept.add(e.code);
  }
  if (kept.has(e.code)) return;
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

const stayAwake = new StayAwake(navigator.wakeLock);

let last = performance.now();
function frame(now: number): void {
  // Asked for first, so that an error in one frame cannot freeze the game for good.
  requestAnimationFrame(frame);
  // After a stall, carry on from where the game was instead of racing to catch up.
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  stage.fit();
  stage.setCursor(!screen.hidePointer);
  for (const { action, pad } of app.gamepads.poll(now)) screen.action?.(action, pad);
  screen.frame(dt);
  app.sound.update({
    match: screen.liveMatch ?? null,
    humans: screen.humans ?? [],
    paused: screen.paused ?? false,
  });
  stayAwake.update(!!screen.liveMatch && screen.liveMatch.phase !== 'matchOver');
}
requestAnimationFrame(frame);
