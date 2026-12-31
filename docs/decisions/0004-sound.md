# 4. Sound is made in code

Every sound and note comes from arithmetic in `src/audio/`. There are no audio files, so nothing needs a licence and the page stays small.

- **Made once, then played.** `bank.ts` works out each sound as samples while the title screen shows. The browser's audio then plays, bends and mixes them. The recipes run in plain Node, so tests can check them.
- **Always 44,100 samples a second.** The audio is opened at the rate the sounds are made, and the browser converts it for the sound device. Version 1.0.0 took the device's own rate, and froze on the many PCs that use 48,000. Browser tests and the Windows check now pretend to be such a PC.
- **Sound may fail, the game may not.** If anything in the audio throws, the game goes on in silence.
- **Glass is the common thread.** Crashes, Break, Pinch, the counts, the tunes and the bells in the music share one struck glass recipe.
- **Everything is in D.** The ride hum at normal speed is a D, so it sits inside the music. Your own glow adds a ringing glass. A rival's adds a rough growl.
- **150 beats a minute.** The three counts before a round then last exactly six beats, and the music's first beat is the start of the ride. Change `SIM.match.countdown` and this must be worked out again. A test guards it.
- **The music builds** by one level for each rider out, one halfway to the late surge, and one when it starts. Levels change on half bars.
- **People are heard over rivals.** Rivals' cycles and presses are quieter, and their refused presses are silent.
- **Nothing clips.** Several crashes at once share their loudness, then a limiter holds the mix, then a curve that cannot pass 0.95 catches the rest. Measured with `tools/listen.html`, which records whole matches through the game's own engine.
- **Pausing** silences the ride and its music but not menu blips. Settings opened from a pause play menu music, so the slider can be judged.
