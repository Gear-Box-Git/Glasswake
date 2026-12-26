# The Windows game

`main.js` is an Electron window around the page that `npm run build` writes to `dist/`. The game itself knows nothing about it.

## Try it

```
npm ci && npm run build
cd desktop
npm ci
npm start
```

`npm run pack -- --win` on Windows, or `-- --linux` on Linux, writes the packaged game to `release/`. `npm run smoke -- <executable> <folder>` starts it, checks it and saves screenshots. On Linux it needs `xdotool` and a window manager.

## Release

1. Check that `docs/how-to-play.md` and `desktop/release-notes.md` match the game. They become the release page.
2. Tag the commit on `main` and push the tag: `git tag v1.0.0 && git push origin v1.0.0`. Or publish a release on GitHub with a new tag on `main`; the workflow fills in its text and files.

The Desktop workflow then builds the `.exe` and `.zip` on Windows, starts both, and publishes them with checksums. If a check fails, no files are published. A release made on the website stays up without them, so delete it, or fix the problem and run the workflow again. A tag with a dash, such as `v1.0.0-beta.1`, is marked as a pre-release. The tag is the only place the version is set.
