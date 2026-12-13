# Klangwerk

Klangwerk is a browser-based Berlin School sequencer built with TypeScript, Vite, React, shadcn/ui and the Web Audio API. It synthesizes all six parts locally. No samples, backend or API keys are required.

## Run locally

Use a recent Node.js release such as Node 24 and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Press **Play** to start the audio engine. The initial song, *Nachtfahrt*, runs for 64 bars at 96 BPM in D minor.

## Compose a song

- **Generate** picks a new seed and preserves the other settings. Click the seed beneath the title to enter a specific number or name the song. The seed and settings together reproduce the score.
- Change the tempo, root note, scale and length below the landscape. Songs use 4/4, with lengths from 8 to 128 bars and tempos from 60 to 160 BPM.
- Drag a knob up or down, tap its outer arc, or use the arrow keys. Hold Shift while dragging for fine control. Double-click a knob to restore its default.
- **Density** adjusts the number of notes. **Variation** changes how often motifs and chords evolve. **Swing** offsets alternating sixteenths. **Brightness**, **Delay** and **Reverb** shape the sound.
- Click a track name or its settings icon to change just that part. Step through patterns or pad voicings, adjust activity, change octave, set sequence length and direction where available, or edit volume and pan. For evolving rhythms, try a seven-step counter sequence against an eight-step pulse.
- Click the arrangement or scrub bar to seek. Use the zoom controls for detail and the fit button to see the full score again. **M** mutes a track and **S** solos it. Multiple solos are supported.
- Save a snapshot with the bookmark next to the title. **Library** recalls saved versions in this browser. Clearing the site's storage removes them. Use **Undo** and **Redo** for recent changes during a session.

| Shortcut | Action |
| --- | --- |
| Space | Play or pause |
| G | Generate a new song |
| Ctrl or ⌘ + Z | Undo |
| Ctrl or ⌘ + Shift + Z | Redo |

## Export to a DAW

All formats use the complete arrangement, regardless of playback position or loop mode.

| Format | Contents |
| --- | --- |
| Multitrack MIDI | Standard MIDI format 1 at 960 ticks per quarter note, a tempo and time signature track, and six named instrument tracks. Drums use channel 10. Assign your own instruments in the DAW. |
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

To add a voice, extend `trackIds` and its typed records, supply a generator in `compose.ts`, a patch and sends in the audio engine, a MIDI program and a track label and color. Update any track-count text and the MIDI channel mapping when changing the instrument layout.

## Check changes

```sh
npm run lint
npm test
npm run build
npm run preview
```

Vitest covers deterministic composition, transposition, timing, transport behavior, MIDI decoding, PCM and MP3 encoding, and UI interactions. The production build is written to `dist/`.
