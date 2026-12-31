// Starts a packaged game and checks that it draws, answers keys and keeps settings.
// node smoke-test.js <the game's executable> <folder for screenshots>
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [exe, shots = '.'] = process.argv.slice(2);
if (!exe) throw new Error('Say which executable to start.');
const PORT = 9333;
const problems = [];
mkdirSync(shots, { recursive: true });

function check(ok, what) {
  console.log(`${ok ? 'ok    ' : 'FAILED'} ${what}`);
  if (!ok) problems.push(what);
}

async function until(what, seconds, attempt) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const found = await attempt().catch(() => null);
    if (found) return found;
    if (Date.now() > end) throw new Error(`Gave up waiting for ${what}.`);
    await sleep(200);
  }
}

const listPages = async () => (await fetch(`http://127.0.0.1:${PORT}/json`)).json();

/** Starts the game and talks to its page through Chromium's debugging port. */
async function start() {
  const game = spawn(exe, [`--remote-debugging-port=${PORT}`], { stdio: 'inherit' });
  const exited = new Promise((done) => game.once('exit', done));
  game.once('error', (error) => {
    console.error(error);
    process.exit(1);
  });
  // The single .exe unpacks itself first, which takes a while on a busy machine.
  const target = await until('the game window', 120, async () =>
    (await listPages()).find((p) => p.type === 'page'),
  );
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = fail;
  });
  const waiting = new Map();
  let lastId = 0;
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params } = JSON.parse(data);
    if (method === 'Runtime.exceptionThrown')
      check(false, `script error: ${params.exceptionDetails.exception?.description}`);
    // The game carries on without its sound if that fails, and only logs it.
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error')
      check(false, `logged: ${params.args.map((a) => a.description ?? a.value).join(' ')}`);
    if (!waiting.has(id)) return;
    const { done, fail } = waiting.get(id);
    waiting.delete(id);
    if (error) fail(new Error(error.message));
    else done(result);
  };
  const send = (method, params = {}) =>
    new Promise((done, fail) => {
      waiting.set(++lastId, { done, fail });
      socket.send(JSON.stringify({ id: lastId, method, params }));
    });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
    return result.value;
  };
  await send('Runtime.enable');
  await until('the page', 30, () => run('document.readyState === "complete"'));

  return {
    run,
    /** Load the page again with a script that runs before the game's own. */
    async reloadWith(source) {
      await send('Page.enable');
      await send('Page.addScriptToEvaluateOnNewDocument', { source });
      await send('Page.reload');
      await until('the page again', 30, () =>
        run('window.soundsOpened !== undefined && document.readyState === "complete"'),
      );
    },
    async press(key, code, keyCode) {
      const event = { key, code, windowsVirtualKeyCode: keyCode };
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...event });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
    },
    async shot(name) {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(shots, `${basename(exe, '.exe')}-${name}.png`), data, 'base64');
      return data;
    },
    async close() {
      send('Page.close').catch(() => {});
      const inTime = await Promise.race([exited.then(() => true), sleep(20_000, false)]);
      check(inTime, 'closes when its window is closed');
      if (!inTime) throw new Error('The game is still running.');
    },
  };
}

/** Presses real keys, down in order and up in reverse, each held for a moment as a person would. */
function pressReal({ windows, linux }) {
  if (process.platform === 'win32') {
    const script = `$shell = New-Object -ComObject WScript.Shell
      if (-not $shell.AppActivate('Glasswake')) { throw 'No Glasswake window to bring forward.' }
      Start-Sleep -Milliseconds 500
      $keys = Add-Type -Name Keys -Namespace Smoke -PassThru -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra); [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint key, uint type);'
      ${[...windows.map((key) => [key, 0]), ...windows.toReversed().map((key) => [key, 2])]
        .map(
          ([key, up]) =>
            `$keys::keybd_event(${key}, $keys::MapVirtualKey(${key}, 0), ${up}, [UIntPtr]::Zero); Start-Sleep -Milliseconds 80`,
        )
        .join('\n')}`;
    execFileSync('powershell', ['-NoProfile', '-Command', script], { stdio: 'inherit' });
  } else execFileSync('xdotool', ['key', linux]);
}
const F11 = { windows: [0x7a], linux: 'F11' };
const ALT_ENTER = { windows: [0x12, 0x0d], linux: 'alt+Return' };
const ESCAPE = { windows: [0x1b], linux: 'Escape' };

/** How many different colours are on the canvas. An empty one has a single colour. */
const COLOURS_DRAWN = `new Promise((done) => requestAnimationFrame(() => {
  const canvas = document.querySelector('canvas');
  const small = new OffscreenCanvas(320, 180).getContext('2d');
  small.drawImage(canvas, 0, 0, 320, 180);
  done(new Set(new Uint32Array(small.getImageData(0, 0, 320, 180).data.buffer)).size);
}))`;
/**
 * Most PCs run sound at 48000 Hz, but the test machine has no sound card. This has to be there before
 * the game loads, because the desktop game opens its sound without waiting for a press.
 */
const COMMON_SOUND = `window.soundsOpened = 0;
  window.AudioContext = class extends AudioContext {
    constructor(options) { super({ sampleRate: 48000, ...options }); window.soundsOpened++; }
  };`;
const NOTE_KEYS = `window.keysSeen = [];
  addEventListener('keydown', (e) => window.keysSeen.push((e.altKey ? 'Alt+' : '') + e.key), true);`;
const SIZES = '[innerWidth, innerHeight, screen.width, screen.height]';

/** Waits for the window to fill the screen, or to stop filling it. */
async function checkFullScreen(game, wanted, what) {
  let sizes;
  const settled = async () => {
    sizes = await game.run(SIZES);
    return (sizes[0] === sizes[2] && sizes[1] === sizes[3]) === wanted;
  };
  const ok = await until(what, 8, settled).catch(() => false);
  check(ok, what);
  if (!ok) {
    console.log(`       page and screen: ${sizes.join(', ')}`);
    console.log(`       keys the page saw: ${await game.run('window.keysSeen.join(", ")')}`);
  }
  await sleep(500); // Let the window finish changing before the next key.
}

const first = await start();
await sleep(1000);
check((await first.run('document.title')) === 'Glasswake', 'opens the game page');
check((await first.run(COLOURS_DRAWN)) > 20, 'draws the first screen');
check((await first.run('typeof require + typeof process')) === 'undefinedundefined', 'no Node');
check(
  await first.run(
    'fetch("https://example.com", { mode: "no-cors" }).then(() => false, () => true)',
  ),
  'cannot reach the network',
);
const before = await first.shot('1-start');
await first.reloadWith(COMMON_SOUND);
await sleep(1000);
await first.run(NOTE_KEYS);
await first.press('Enter', 'Enter', 13); // Play
await sleep(1000);
check((await first.run('window.soundsOpened')) > 0, 'opens the sound as on a common PC');
const setup = await first.shot('2-setup');
check(before !== setup, 'answers the Enter key');
await first.press('Enter', 'Enter', 13); // Start
await sleep(4000);
const after = await first.shot('3-match');
await sleep(500);
check(after !== (await first.shot('4-riding')), 'the match is moving');
check((await first.run(COLOURS_DRAWN)) > 20, 'still draws after that');
check(
  await first.run('navigator.wakeLock.request("screen").then((l) => l.release()).then(() => true)'),
  'may keep the screen on',
);
pressReal(F11);
await checkFullScreen(first, true, 'F11 fills the screen');
pressReal(F11);
await checkFullScreen(first, false, 'F11 goes back to a window');
pressReal(ALT_ENTER);
await checkFullScreen(first, true, 'Alt+Enter fills the screen');
pressReal(ALT_ENTER);
await checkFullScreen(first, false, 'Alt+Enter goes back to a window');
pressReal(F11);
await checkFullScreen(first, true, 'F11 fills the screen again');
pressReal(ESCAPE);
await sleep(1000);
await checkFullScreen(first, true, 'Escape stays in full screen');
await first.shot('5-full-screen');
await first.run('localStorage.setItem("smoke-test", "kept")');
await first.close();

const second = await start();
await sleep(2000);
check((await second.run('localStorage.getItem("smoke-test")')) === 'kept', 'keeps settings');
await second.run(NOTE_KEYS);
await checkFullScreen(second, true, 'remembers full screen');
pressReal(F11);
await checkFullScreen(second, false, 'F11 leaves a remembered full screen');
await second.run('localStorage.removeItem("smoke-test")');
await second.close();

if (problems.length > 0) process.exit(1);
console.log(`${basename(exe)} works.`);
process.exit(0);
