# Klangwerk

Klangwerk is a browser-based Berlin School sequencer built with TypeScript, Vite, React, shadcn/ui and the Web Audio API. It synthesizes all six parts locally. No samples, backend or API keys are required.

## Run locally

Use a recent Node.js release such as Node 24 and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Press **Play** to start the audio engine. The initial song, *Nachtfahrt*, runs for 64 bars at 96 BPM in D minor.

During playback, the gold ring shows the stereo mix from bass at the bottom to treble at the top. The contours move in time with the song and respond to the strength of each frequency range. Pause or enable reduced motion on your device to keep the artwork still.

## Compose a song

- **Generate** changes the composition and every automatic voice. It keeps your tempo, key, scale, length, mix and manual choices. Click the seed beneath the title to enter a specific number or name the song.
- Click **G** next to a track’s **M** and **S** to regenerate just that part against the current chord progression and groove. It picks a new pattern and changes the voice or kit if set to Auto. The lead also gets new phrasing when set to Auto. Playback continues in place. **Undo** restores the previous part in one step.
- **Melody** rewrites just the lead. Leave **Phrasing** on Auto for a different style each time, or select Lyrical, Floating, Syncopated, Cascading, Angular or Echoes in the lead settings. Increase the lead's activity to fill more of the gaps between phrases.
- **Voices** changes the sound of the same notes. Each pitched track has ten patches across two banks. Drums have three kits. Choose a voice in a track's settings to keep it when generating songs, changing banks or shuffling voices. Choose Auto to include that track again.
- Change the tempo, root note, scale and length below the landscape. Songs use 4/4, with lengths from 8 to 128 bars and tempos from 60 to 160 BPM.
- Drag a knob up or down, tap its outer arc, or use the arrow keys. Hold Shift while dragging for fine control. Double-click a knob to restore its default.
- **Density** adjusts the number of notes. **Variation** changes how often motifs and chords evolve. **Swing** offsets alternating sixteenths. **Brightness**, **Delay** and **Reverb** shape the sound.
- Click a track name or its settings icon to change just that part. Step through patterns or pad voicings, adjust activity, change octave, set sequence length and direction where available, or edit volume and pan. For evolving rhythms, try a seven-step counter sequence against an eight-step pulse.
- Click the arrangement or scrub bar to seek. Use the zoom controls for detail and the fit button to see the full score again. **M** mutes a track and **S** solos it. Multiple solos are supported.
- Save a snapshot with the bookmark next to the title. **Library** restores all settings including independent melody and voice changes in this browser. Songs saved in the first release retain the original score and sounds until edited. Generating a new song uses the new engine. Clearing the site's storage removes them. Use **Undo** and **Redo** for recent changes during a session.

| Shortcut | Action |
| --- | --- |
| Space | Play or pause |
| G | Generate a new song (keyboard shortcut) |
| Ctrl or ⌘ + Z | Undo |
| Ctrl or ⌘ + Shift + Z | Redo |

## Shape the synth sound

Open **Analog** in the Generator header to switch between **Analog** and **Original** during playback. The bank applies to synth tracks set to Auto. You can mix both banks by picking individual voices in the track settings. Older snapshots open with their original sounds. New songs start with Analog unless you have chosen a bank.

| Analog control | What to listen for |
| --- | --- |
| Drive | Push the oscillators into soft saturation before the resonant filters. Try it on Ladder Bass. |
| Drift | Vary the tuning of each oscillator slowly and independently. At zero, the patch still keeps its fixed detuning and vibrato. |
| Motion | Deepen the slow filter sweeps over the sequencer's repeated notes. Each note still opens the filter with its own velocity. |
| Ensemble | Blend a stereo chorus into Analog pads. Try String Choir with the part soloed, then bring the sequence back in. |

The four sliders affect held notes and are saved with the song. **Reset sliders** keeps the current bank and track assignments.

## Export to a DAW

All formats use the complete arrangement, regardless of playback position or loop mode.

| Format | Contents |
| --- | --- |
| Multitrack MIDI | Standard MIDI format 1 at 960 ticks per quarter note, a tempo and time signature track, and six named instrument tracks. Drums use channel 10. Program changes suggest similar General MIDI instruments. Use the WAVs to reproduce the exact synth sounds. |
| Full mix | Stereo MP3 at 320 kbps, 44.1 kHz. Includes the current effects, mute, solo and mix settings. |
| Individual stems | One stereo 24-bit PCM WAV at 44.1 kHz or a ZIP of all six. Each track renders in isolation with its level, pan, effects and master gain. Mute and solo are ignored. |

Line up every WAV at the start of bar one. Audio includes a three-second effects tail. The master soft limiter can make a very loud mix differ slightly from the sum of the stems. A stem at zero activity or volume is silent. The export panel estimates audio size and supports cancellation. Long WAV sets can require several hundred megabytes of local memory.

## Extend the instrument

The shared `Song` in [src/music/types.ts](src/music/types.ts) holds settings and sorted per-track notes. Treat both as read-only. Positions and durations are in quarter-note beats. Playback, the piano roll and exporters read the same score.

| Area | Files and responsibilities |
| --- | --- |
| Composition | [src/music](src/music) holds defaults, scales, progressions, section dynamics and seeded pattern generators. Add a scale to `types.ts` and its intervals and progressions to `harmony.ts`. |
| Sound | [src/audio](src/audio) contains oscillator patches, percussion, filters, envelopes, effects and gain routing. Live and offline playback share `schedule.ts`, `voices.ts` and `rack.ts`. |
| Export | [src/export](src/export) contains the MIDI writer, MP3 worker, streaming WAV and ZIP writers and download orchestration. |
| State | [src/hooks](src/hooks) manages the transport, project snapshots, history and browser library. |
| Interface | [src/components](src/components) contains the deck, procedural artwork, generator, track controls, score and export dialogs. Reusable shadcn components live in `ui/`. |

To add a patch, append its parameters to the track in [analogPatches.ts](src/audio/analogPatches.ts) or [drums.ts](src/audio/drums.ts) and add a matching name and MIDI program in [music/voices.ts](src/music/voices.ts). Keep the indexes stable for saved songs. The first five pitched slots belong to the Original bank in [patches.ts](src/audio/patches.ts). [oscillator.ts](src/audio/oscillator.ts) handles oscillator phase, pulse width and pitch. [analog.ts](src/audio/analog.ts) handles glide, saturation, filters and amplitude. The pad channel shares one [ensemble](src/audio/ensemble.ts) across notes.

Melody styles live in [styles.ts](src/music/styles.ts) with rhythms and contours in [lead.ts](src/music/lead.ts). The five sequencer clock and accent patterns live in [sequence.ts](src/music/sequence.ts).

To add a track, extend `trackIds` and its typed records, supply a generator in `compose.ts`, a patch and sends in the audio engine, a MIDI program and a track label and color. Update any track-count text and the MIDI channel mapping when changing the instrument layout.

## Check changes

```sh
npm run lint
npm test
npm run build
npm run preview
```

Vitest covers deterministic composition, transposition, timing, transport behavior, MIDI decoding, PCM and MP3 encoding, and UI interactions. The production build is written to `dist/`.
