/** Set by the Desktop workflow for a release. Every other build is a development build. */
const version = process.env.GLASSWAKE_VERSION || '0.0.0-dev';

export default {
  appId: 'io.github.gear-box-git.glasswake',
  copyright: 'Glasswake contributors',
  extraMetadata: { version },
  directories: { output: '../release' },
  files: ['main.js', { from: '../dist', to: 'dist' }],
  extraFiles: [{ from: '../docs/how-to-play.md', to: 'How to play.txt' }],
  electronLanguages: ['en-US'],
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    onlyLoadAppFromAsar: true,
  },
  win: {
    icon: '../art/icon.png',
    target: [
      { target: 'portable', arch: 'x64' },
      { target: 'zip', arch: 'x64' },
    ],
    artifactName: `Glasswake-${version}-windows.\${ext}`,
  },
  // A folder for each start. Otherwise a second double-click deletes files the first is using.
  portable: { unpackDirName: true },
  // Not released. It lets the packaged game be tried on a Linux machine.
  linux: { target: 'dir', category: 'Game' },
};
