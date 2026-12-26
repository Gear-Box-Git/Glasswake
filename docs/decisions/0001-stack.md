# 1. TypeScript, a 2D canvas and Electron

The release must be a Windows `.exe` and a `.zip`, and the art is flat vector shapes made of lines.

- **TypeScript with no game engine.** The game needs line drawing and its own collision rules, which an engine would not supply. The rules run in plain Node, so tests are fast.
- **2D canvas.** It draws the art's shapes directly from the same path data. Walls are kept as pictures and only added to, so a full arena costs the same as an empty one.
- **Electron for the desktop build.** It brings its own browser, so drawing, sound and gamepads act the same on every PC. The cost is a download of roughly 100 MB. Tauri would be smaller but relies on the browser installed on each PC.
- **Vite, Vitest and Biome** for building, testing and linting.
