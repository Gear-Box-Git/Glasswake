# The Windows game

`main.js` is an Electron window around the page that `npm run build` writes to `dist/`. The game runs the same without it.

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
2. In a pull request, set the new version with `npm version 1.1.0 --no-git-tag-version`. Merging it releases the game. Do not change `.github/workflows/` in the same pull request: GitHub may then refuse to let the workflow make the tag.

The Desktop workflow builds the `.exe` and `.zip` on Windows, starts both, and publishes them with checksums under a new tag, `v1.1.0`. If a check fails, nothing is published, and the next push to `main` tries again. Merges that leave the version alone release nothing, and neither does any version below 1.0.0. A version with a dash, such as `1.1.0-beta.1`, is marked as a pre-release.

Publishing a release with a new version tag on the GitHub website works too. The workflow fills in its text and files, using the tag as the version. If a check fails, that release stays up without files.
