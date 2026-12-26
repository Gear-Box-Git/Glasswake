import { join } from 'node:path';
import { app, BrowserWindow, Menu, session } from 'electron';

// electron-builder puts the built page beside this file. From source it is one folder up.
const page = join(import.meta.dirname, app.isPackaged ? 'dist' : '../dist', 'index.html');

function lockDown() {
  // Otherwise Chromium downloads dictionaries, whatever a window's own setting says.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerLanguages([]);
  // The game needs only its own files, so anything else is refused.
  session.defaultSession.webRequest.onBeforeRequest(({ url }, done) => {
    done({ cancel: !/^(file|data|blob|devtools):/.test(url) });
  });
  // Keep the screen on, fill it, and let Escape pause instead of leaving full screen.
  const needed = new Set(['screen-wake-lock', 'fullscreen', 'keyboardLock']);
  const allowed = (permission) => needed.has(permission);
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
    backgroundColor: '#170726',
    title: 'Glasswake',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  });
  const { webContents } = win;
  // Counts as a press, so the game may fill the screen at once if it did last time.
  webContents.once('did-finish-load', () => {
    webContents.executeJavaScript("window.dispatchEvent(new Event('desktop-ready'))", true);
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
