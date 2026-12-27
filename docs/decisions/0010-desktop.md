# 10. How the Windows game is packaged

- **A portable `.exe` and a `.zip`, no installer.** Nothing to install or remove. The `.exe` unpacks itself on each start, so the `.zip` starts faster.
- **`desktop/` has its own `package.json`.** Working on the game does not need Electron's large download.
- **Merging a new version number releases it.** The version is in `package.json`. Whoever merges a change to it publishes the game, so review that line with care. The owner chose this.
- **Built and started on Windows by GitHub.** A release is published only after both files have been opened, played into a match and closed.
- **The shell refuses all network use.** A feature that needs it must change `desktop/main.js`.
- **The game handles full screen itself.** F11, Alt+Enter and the settings switch are one thing, in the browser and on the desktop. The shell only lets a saved full screen start without a key press.
- **Settings belong in `localStorage`.** Windows keeps them in `%APPDATA%\Glasswake`, shared by the `.exe` and the `.zip`. Renaming the app would lose them.
- **Unsigned.** Windows warns about this on first start. A certificate costs money, so it is left to the owner.
