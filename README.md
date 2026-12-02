# Worship Prep

A phone-friendly app for preparing church services and studying keys: your repertoire, chord charts, YouTube references, setlists, a click, and a piano practice studio that works with your MIDI keyboard. It installs on your phone's home screen and works offline (except YouTube).

## What version 1 does

- **Auto-fill:** paste a YouTube link and the title and artist fill in from the video. Tap **Fill** to redo it.
- **Song library:** title, artist, YouTube link, key, BPM, time signature, structure, tags and prep notes. Search by any of them.
- **Chord charts:** type chords in square brackets, then transpose to any key with one tap. You can switch to **Nashville numbers (1-4-5)** or **lyrics only**, and change the text size.
- **Key guess:** the "Guess" button suggests the key from the chords in your chart.
- **YouTube study player:** play the reference video inside the app, slow it to 0.5× or 0.75×, jump ±5 seconds, and **loop a section (A–B)** to learn parts by ear.
- **Click:** an accurate metronome at the song's BPM, with an accent on beat one, a tap-tempo button and a visual beat indicator.
- **Setlists:** build a service, set the key for each song for that service only, reorder songs, then press **▶ Start** and use Prev/Next to move through the service.
- **Play all:** play a whole setlist's YouTube references in order. It moves to the next song automatically, shows each chart in the service key, and keeps the screen awake.
- **Open in YouTube:** sends the whole setlist to YouTube as one playlist. Open it in **Brave** with background play turned on (Settings → Media) to keep listening with the screen locked.
- **Backup:** export and import a JSON file to back up your data or move it between your phone and PC.

## Practice tab (piano and keys study)

- **Moves library:** built-in progressions (2-5-1 major and minor, 3-6-2-5-1, walk-up with passing diminished, descending bass, tritone sub, minor plagal, backdoor, church shout), voicings (maj9, m9, So What, 13 shell, upper structure, 5sus, 7#9, 6/9, cluster, diminished), runs and licks, and nine scales and modes.
- **Play it in any key:** every move is stored relative to the key, so pick any of the 12 keys or step around the circle of 4ths with ◀ ▶. You see the chord names and Nashville numbers, it plays back at your tempo (with loop), and the notes light up on the on-screen keyboard.
- **Check me (MIDI):** play each chord or note on your keyboard. Wrong notes turn red and right ones green, and the app moves on when you've got it. After a clean run it can mark the key as learned and jump to the next key.
- **12-key tracker:** for every move and every song, a grid shows which keys you can play it in.
- **Record your own moves:** pick the key you're playing in, switch on **Record**, and play. Chords are captured when you let go of the keys, runs note by note. It names each chord and gives its number (for example `2m9`), so your transcription replays in any key.
- **Chord finder:** play or tap any chord to see its name and its number in your song's key, plus the same chord in all 12 keys.
- **Transcription tracking:** each song page has a Transcription section with stages (Listening, Chords, Voicings, Learned, All keys), the keys you've mastered, a **Next key ▶** button that transposes the chart, and the moves you found in the song.
- **Practice timer and log:** start the timer from any move, song or the Practice page, then stop it to log the minutes with a note. Streaks and weekly totals are on the Practice page.

**MIDI:** connect your keyboard by USB (an OTG adapter on phones) or Bluetooth MIDI, open the app in **Chrome or Brave on Android, or on a PC**, and tap **Connect**. iPhone browsers don't support MIDI.

## Chart format

```
# Verse 1                      ← section heading
[G]Words with [D/F#]chords     ← the chord lands on the next syllable
| G  D/F# | Em  C | x4         ← chord-only bars (intros, vamps)
{c: Keys only, then build}     ← a cue or note
```

Write the chart in the song's **original key**. The song page and setlists transpose it for you.

## Run it on your PC (VS Code)

The app uses JavaScript modules, so it has to be served over http. Opening `index.html` by double-clicking won't work.

**Option A:** install the **Live Server** extension in VS Code, right-click `index.html`, and choose **Open with Live Server**.

**Option B:** open the VS Code terminal (Ctrl+`) in this folder and run:

```
python -m http.server 8000
```

Then go to http://localhost:8000.

Run the tests with:

```
node tests/chords.test.mjs
node tests/theory.test.mjs
```

## Put it on GitHub and your phone

1. In VS Code, open the **Source Control** panel, click **Initialize Repository**, then commit with a message like "v1".
2. Click **Publish to GitHub** and choose a **public** repo, which free GitHub Pages needs. It only contains code; your songs stay on your devices.
3. On GitHub, open the repo, go to **Settings → Pages**, set **Source** to "Deploy from a branch", choose **main** and **/ (root)**, then click **Save**.
4. After a minute your app is live at `https://<your-username>.github.io/<repo-name>/`.
5. On your phone, open that link:
   - **Android (Chrome):** tap the menu (⋮), then **Add to Home screen / Install app**.
   - **iPhone (Safari):** tap Share, then **Add to Home Screen**.

### Updating

Edit the code, commit and push. Then **change `VERSION` in `sw.js`** (for example `'v2'`) so phones fetch the new files. If you skip this, the old cached version can stick around.

## Good to know

- **Data lives on each device.** Your phone and PC each have their own library. Use **Backup → Export** on one and **Import (merge)** on the other. Export regularly; clearing the browser's data deletes your songs.
- **iPhone:** if the silent switch is on, the click can be muted. Flip it off.
- **Screen-locked playback:** YouTube pauses its embedded player when the screen locks, and a web app can't override that. Use **Open in YouTube** in Brave for that.
- **YouTube** needs internet. Everything else works offline once the app has loaded once.
- Charts are your own transcriptions. Keep them private and don't publish copyrighted lyrics.

## Project layout

```
index.html            app shell
css/styles.css        styling (dark/light follows your phone)
js/app.js             screens and buttons
js/chords.js          chord parsing, transposition, Nashville numbers, key guess
js/metronome.js       Web Audio click + tap tempo
js/youtube.js         YouTube player with speed + A–B loop
js/practice.js        Practice tab: moves, MIDI checking, recorder, chord finder, log
js/theory.js          chord recognition, Nashville numbers, keys, circle of 4ths
js/moves.js           built-in progressions, voicings, runs, scales
js/piano.js           piano sound + on-screen keyboard
js/midi.js            MIDI keyboard input
js/ui.js              shared screen helpers
js/meta.js            title/artist lookup from a YouTube link
js/store.js           saving data on the device + backup
sw.js                 offline support
manifest.webmanifest  makes it installable
tests/                chord + theory tests (Node)
```

## Ideas for next versions

- Practice in time: check chords against a click (timing, not just notes)
- Spaced repetition: suggest which moves and keys to revisit today
- Better piano sound (sampled)

- Listen mode: detect the key and BPM through the phone's microphone
- Share a setlist with the band through a link or QR code
- Sync between devices (instead of manual backup)
- A PC analyser for your own recordings or stems (key, BPM, chord draft)
- A performance mode with auto-scroll and a bigger font for the stage
