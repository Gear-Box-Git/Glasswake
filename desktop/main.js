import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, BrowserWindow, Menu, session } from 'electron';

// electron-builder puts the built page beside this file. From source it is one folder up.
const page = join(import.meta.dirname, app.isPackaged ? 'dist' : '../dist', 'index.html');
const windowFile = () => join(app.getPath('userData'), 'window.json');

function wasFullScreen() {
  try {
    return JSON.parse(readFileSync(windowFile(), 'utf8')).fullScreen === true;
  } catch {
    return false; // The first start, or a damaged file.
  }
}

function rememberFullScreen(fullScreen) {
  try {
    writeFileSync(windowFile(), JSON.stringify({ fullScreen }));
  } catch {
    // A full or read-only disk should not stop the game.
  }
}

function lockDown() {
  // Otherwise Chromium downloads dictionaries, whatever a window's own setting says.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerLanguages([]);
  // The game needs only its own files, so anything else is refused.
  session.defaultSession.webRequest.onBeforeRequest(({ url }, done) => {
    done({ cancel: !/^(file|data|blob|devtools):/.test(url) });
  });
  // Keeping the screen on is the one permission the game asks for.
  const allowed = (permission) => permission === 'screen-wake-lock';
  session.defaultSession.setPermissionRequestHandler((_page, permission, done) => {
    done(allowed(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_page, permission) => allowed(permission));
}

function openWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 640,
    minHeight: 360,
    useContentSize: true,
    fullscreen: wasFullScreen(),
    backgroundColor: '#170726',
    title: 'Glasswake',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.on('enter-full-screen', () => rememberFullScreen(true));
  win.on('leave-full-screen', () => rememberFullScreen(false));
  const { webContents } = win;
  webContents.on('before-input-event', (event, { type, key, alt, isAutoRepeat }) => {
    if (type !== 'keyDown' || !(key === 'F11' || (alt && key === 'Enter'))) return;
    event.preventDefault();
    if (!isAutoRepeat) win.setFullScreen(!win.isFullScreen());
  });
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  webContents.on('will-navigate', (event) => event.preventDefault());
  win.loadFile(page);
  return win;
}

// Two copies would fight over the same saved settings.
if (app.requestSingleInstanceLock()) {
  // The standard menu's shortcuts, such as Ctrl+W to close, are too easy to hit while steering.
  Menu.setApplicationMenu(null);
  app.whenReady().then(() => {
    lockDown();
    const win = openWindow();
    app.on('second-instance', () => {
      if (win.isMinimized()) win.restore();
      win.focus();
    });
  });
  app.on('window-all-closed', () => app.quit());
} else {
  app.quit();
}
