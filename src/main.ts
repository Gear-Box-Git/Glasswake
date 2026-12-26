import type { AppContext, Screen } from './app/screen';
import { StayAwake } from './app/stay-awake';
import { TitleScreen } from './app/title-screen';
import { WebSound } from './audio/web-sound';
import { Gamepads } from './input/gamepad';
import { Keyboard } from './input/keyboard';
import { Stage } from './render/view';
import './style.css';

const stage = new Stage(document.querySelector('canvas')!);
let screen: Screen;
const app: AppContext = {
  stage,
  keyboard: new Keyboard(window),
  sound: new WebSound(),
  gamepads: new Gamepads(() => navigator.getGamepads?.() ?? [], window),
  go: (next) => {
    screen = next;
  },
};
screen = new TitleScreen(app);

window.addEventListener('keydown', (e) => {
  if (!e.repeat) screen.key?.(e.code);
});
window.addEventListener('blur', () => screen.blur?.());

const stayAwake = new StayAwake(navigator.wakeLock);

let last = performance.now();
function frame(now: number): void {
  // After a stall, carry on from where the game was instead of racing to catch up.
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  stage.fit();
  for (const { action, pad } of app.gamepads.poll(now)) screen.action?.(action, pad);
  screen.frame(dt);
  app.sound.update({
    match: screen.liveMatch ?? null,
    humans: screen.humans ?? [],
    paused: screen.paused ?? false,
  });
  stayAwake.update(!!screen.liveMatch && screen.liveMatch.phase !== 'matchOver');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
