# [Berlin School App](https://berlinschool.app/)

Algorithmic song generator (math, not AI)

Berlin School App is a browser-based Berlin School sequencer built with TypeScript, Vite, React, shadcn/ui and the Web Audio API. It synthesizes all six parts locally. No samples, backend or API keys are required.

## Run locally

Use a recent Node.js release such as Node 24 and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Press **Play** to start the audio engine. The initial song, *Nachtfahrt*, runs for 64 bars at 96 BPM in D minor.

Open **Help** with the question mark in the header or press **?**. The **Listening guide** follows the current song. Press Play and choose a section to hear it. **Berlin School** has an interactive pattern example that leaves your song unchanged. **History & listening** traces the style back to West Berlin and links to three recordings.

During playback, the gold ring shows the stereo mix from bass at the bottom to treble at the top. The contours move in time with the song and respond to the strength of each frequency range. Pause or enable reduced motion on your device to keep the artwork still.

## Share a song

Choose **Share** and then **Copy link** to capture the current song, including unsaved edits. Anyone with the link can play, edit and save their own copy. Use Share again to send later changes.

The link stores the title, seeds, arrangement and mix settings in a compressed URL fragment. The browser recreates the music locally. Live MIDI device assignments and your library stay private.

## Play a continuous mix

Turn on **Mix** beside Loop, then press **Play**. You can also turn Mix on during playback. Berlin School App generates the next song ahead of time. The songs overlap for the last two bars, or one bar for eight-bar songs. **Fading in** shows the incoming title.

Open the **settings icon beside Mix** to choose a progression. **Steady** keeps your settings, just like **Generate**. **Build** raises tempo, density and brightness over the next 2, 4, 8 or 16 songs and then holds them there. **Wind down** lowers them instead. **Rise and fall** peaks halfway through the selected number of songs, returns to the starting values and repeats. The filled dot on the tempo graph marks the current step.

Each preset moves by up to 12 BPM, 20 density points and 16 brightness points from the starting song. Changing the preset or length affects newly generated songs and leaves an ongoing crossfade alone. Editing tempo, density or brightness starts the progression again from your new values. Stopping resets progress and keeps your selection until you reload.

Click the **heart** beside a title to save that song instantly. During a crossfade the heart still belongs to the main title. Once the title changes, you can save the new song. A filled heart opens **Library**. Only songs you save go into the library.

**Pause** keeps the mix ready to resume. **Stop** leaves Mix and rewinds the current song. To replay a favorite, open **Library**, choose the song and press **Play**. Turn off Mix during playback to finish the current song, or choose **Loop** to repeat it.

## Follow the arrangement

Open the section name above the track controls to jump to any passage. The blocks in the piano roll show the same boundaries. Use the button beside **Arrangement** to change the structure at the current seed and song length. **Generate** keeps your choice. The seed sets the section lengths in whole phrases, with shorter passages in eight-bar songs.

- **Auto** keeps the original four paths. The seed decides when the lead enters and whether the peak comes before or after the break.
- **Slow build** brings in the pulse, theme and ascent in sequence, building to one late peak without a break.
- **Twin peaks** puts a quiet passage and a return of the theme between two peaks.
- **Ambient** alternates the theme and its return with two quiet passages, skipping the ascent and peak.

In *Nachtfahrt*, listen for the open fifth at the start, then the pulse and bass settling over a long D. The lead introduces a two-bar phrase at **bar 17**. At **bar 37** the bass, drums and counter sequence drop out and the lead plays the call at half speed over the strings. At **bar 41** the original phrase returns over a different accompaniment. The clocks keep their place through the rests, so a seven-step figure can meet the returning theme at a new point in its cycle. The summit starts at **bar 49** and the coda at **bar 57**.

## Compose a song

- **Generate** changes the composition and every automatic voice. It keeps your tempo, key, scale, length, mix and manual choices. Click the seed beneath the title to enter a specific number or name the song.
- Click **G** next to a track’s **M** and **S** to regenerate just that part against the current chord progression and groove. It picks a new pattern and changes the voice or kit if set to Auto. The lead also gets new phrasing when set to Auto. Playback continues in place. **Undo** restores the previous part in one step.
- **Melody** rewrites just the lead. Leave **Phrasing** on Auto for a different style each time, or select Lyrical, Floating, Syncopated, Cascading, Angular or Echoes in the lead settings. Increase the lead's activity to fill more of the gaps between phrases.
- **Voices** changes the sound of the same notes. There are 66 pitched patches across three banks, plus four drum machines and three original kits. Choose a voice in a track's settings to keep it when generating songs, changing banks or shuffling voices. Choose Auto to include that track again.
- Change the tempo, root note, scale and length below the landscape. Songs use 4/4, with lengths from 8 to 128 bars and tempos from 60 to 160 BPM.
- Drag a knob up or down, tap its outer arc, or use the arrow keys. Hold Shift while dragging for fine control. Double-click a knob to restore its default.
- **Density** adjusts the number of notes within each section. **Variation** controls how much the sequences and lead change, how quickly chords move and how far the synth filters sweep across the arrangement. At zero, the piece still builds and recedes. **Swing** offsets alternating sixteenths. **Brightness**, **Delay** and **Reverb** shape the sound.
- Click a track name or its settings icon to change just that part. Step through patterns or pad voicings, adjust activity, change octave, set sequence length and direction where available, or edit volume and pan. For evolving rhythms, try a seven-step counter sequence against an eight-step pulse.
- Click the arrangement or scrub bar to seek. Use the zoom controls for detail and the fit button to see the full score again. **M** mutes a track and **S** solos it. Multiple solos are supported.
- The **heart** saves a snapshot in this browser. **Library** restores all settings including independent melody and voice changes. Older snapshots keep their original arrangement engine and sounds. Generating a new song or entering a different seed switches to the latest engine. Clearing the site's storage removes saved songs. Use **Undo** and **Redo** for recent changes during a session.

| Shortcut | Action |
| --- | --- |
| Space | Play or pause |
| G | Generate a new song (keyboard shortcut) |
| Ctrl or ⌘ + Z | Undo |
| Ctrl or ⌘ + Shift + Z | Redo |
| ? | Open Help |
| Esc | Close a dialog or menu |

## Play the drum machines

Open **Drums → Kit** and tap a pad to hear its dry sound at the current master volume. The pads work with playback stopped and leave the score unchanged. To compare kits in the mix, solo **Drums** and jump to **Summit**. Turn up **Brightness** to hear more of the upper harmonics.

| Kit | What to listen for |
| --- | --- |
| CR-78 | Short, rounded kick, high snare, soft hissing hats, metallic cymbal, bongos, low conga, tambourine and güiro. This is the opening kit in *Nachtfahrt*. |
| TR-808 | Long sub-bass tail, two ringing snare tones, pulsing clap, cowbell and three congas. |
| TR-909 | Hard beater attack, bending toms, bright clap and a grainy ride and crash. The cymbals use locally synthesized six-bit audio. |
| TR-606 | Hollow kick, wiry snare, two toms, tight hats and a splashy cymbal. |

The CR-78 hats use filtered noise shaped to match the tone and decay of Bjornmossa’s [closed](https://freesound.org/people/Bjornmossa/sounds/662402/) and [open](https://freesound.org/people/Bjornmossa/sounds/662404/) hi-hat recordings. The app synthesizes both sounds locally.

New songs use these four machines on **Auto**. Accents change the attack, and a closed hat cuts off the ringing open hat. Listen for percussion between backbeats and tom fills at phrase endings. **Variation** changes how often the fills appear. Switching kits preserves the rhythm. Each machine plays the parts using its own instruments, so the CR-78 plays tom fills on bongos and conga. MIDI sends the shared General MIDI notes.

Older library entries retain their drum patterns and Auto choices. **Analog**, **Deep** and **Machine** remain selectable under **Original**. When you pin an original kit on a new arrangement, the TR-808 supplies the extra percussion.

## Shape the synth sound

Open the bank button in the Generator header to switch between **Analog**, **Vintage** and **Original** during playback. The bank applies to synth tracks set to Auto. You can mix banks by picking individual voices in the track settings. Older snapshots open with their original sounds. New songs start with Analog unless you have chosen a bank.

Open a pitched track and click **Preview** to hear a dry note in the song's key and the track's octave. Pads play an open fifth. Preview works with playback stopped, follows master volume and leaves the score alone.

### Try the Vintage bank

On *Nachtfahrt*, select **Analog → Vintage** and press **Play** for Mellotron Strings. Jump to **Theme** for the ARP Odyssey lead over Moog Modular and Minimoog Bass. The 16 patches are original, sample-free approximations. The Mellotron voices synthesize the sound of recorded instruments on tape, including a slight pitch dip at the attack, wow and flutter.

| Track | Vintage voices |
| --- | --- |
| Pulse | ARP 2600 Pluck, SH-101 Pulse, Moog Modular |
| Counter | Oberheim SEM, Moog Bells, ARP Sync |
| Bass | Minimoog Bass, ARP 2600 Bass, Moog Taurus |
| Pads | Solina Strings, Mellotron Choir, Mellotron Strings, CS-80 Brass |
| Lead | Minimoog Lead, ARP Odyssey, Mellotron Flute |

### Adjust Analog and Vintage voices

| Analog control | What to listen for |
| --- | --- |
| Drive | Push the signal into soft saturation before the resonant filters. Try it on Minimoog Bass. |
| Drift | Vary oscillator tuning or the speed of the simulated tape. At zero, the patch still keeps its fixed detuning and vibrato. |
| Motion | Deepen the slow filter sweeps over the sequencer's repeated notes. Each note still opens the filter with its own velocity. |
| Ensemble | Blend a stereo chorus into the pads. Try Solina Strings with the part soloed, then bring the sequence back in. |

The four sliders affect held notes and are saved with the song. **Reset sliders** keeps the current bank and track assignments.

## Balance the tracks

**Generate** keeps your volume faders. In new songs, each built-in voice and drum kit has a small gain adjustment to keep its level close to other choices for that track. This applies to both Auto and manually selected sounds. Pulse and Counter also account for how long notes typically last at the song’s tempo and groove. These adjustments preserve accents, rests and changes in intensity across the song.

Playback, MP3 and WAV stems use the same adjustment before pan, delay and reverb. Dry previews and MIDI keep their original levels. Earlier library songs retain their original mix until you generate a new song or enter a different seed.

## Shape the master bus

Open the **sliders icon beside the master volume** to adjust the full mix during playback. Both stages start on. Toggle either one to compare, or use **Reset** to restore both stages without moving the volume fader.

- The **Compressor** softens loud passages with a gentle knee around −21 dB RMS and a 2:1 ratio. The 25 ms attack lets drum hits through, and the 200 ms release lets the gain recover between beats. Lower the threshold for more compression and watch **Reduction**.
- The **Loudness optimiser** follows the average level over several seconds. **Auto gain** moves up to 6 dB in either direction toward −18 dB RMS and holds steady in quiet gaps. The master fader comes next, so turning it down still works. **Limiting** shows how much the lookahead limiter takes off peaks to stay below the −1 dBFS sample ceiling before encoding.

Library snapshots save these controls. Older snapshots open with both stages off. Generating a new song keeps your choices and supplies the defaults for snapshots without master settings.

## Play an external synth or DAW

1. Connect a hardware synth or enable a virtual MIDI port for your DAW. Use a browser that supports [Web MIDI](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/requestMIDIAccess) on HTTPS or localhost.
2. Open a track’s settings and select **MIDI** under **Voice** or **Kit**. Allow MIDI access when prompted.
3. Choose the **Output** and **Channel**. The five pitched tracks default to channels 1–5 and drums to 10. All tracks can use channels 1–16.
4. Set the synth to receive on that channel. In a DAW, select the same port and channel as the instrument track’s input and enable monitoring. Press **Play** in Berlin School App.

The track sends note on/off messages in place of its internal sound. Volume scales note velocity. Mute, solo and master mute apply. Choose the patch, pan and effects on the receiving instrument. Mix overlaps the two parts during a transition, with audio fades applied only to the built-in sounds. The app sends no program changes or MIDI clock.

Library saves remember each port and channel. After reloading the app, open a routed track and click **Connect MIDI** to enable the saved routes. A track marked **MIDI offline** stays silent until you reconnect it or select another output. To return to the built-in synth, choose **Auto** or a named voice or kit.

Live routing leaves file exports unchanged. Audio exports use the track’s internal sound. Record your external synth in the DAW to capture its audio.

## Export to a DAW

All formats use the complete arrangement of the song shown when you open **Export**, even if Mix advances during the download.

| Format | Contents |
| --- | --- |
| Multitrack MIDI | Standard MIDI format 1 at 960 ticks per quarter note. The conductor track carries tempo, time signature and section markers. Six named instrument tracks include drums on channel 10. Program changes suggest similar General MIDI instruments. Use the WAVs for the synth sounds and filter sweeps. |
| Full mix | Stereo MP3 at 320 kbps, 44.1 kHz. Includes the current effects, mute, solo and master bus settings. |
| Individual stems | One stereo 24-bit PCM WAV at 44.1 kHz or a ZIP of all six. Each track renders in isolation with its level, pan, effects and master gain. Stems ignore mute and solo and bypass the compressor and loudness optimiser. |

Line up every WAV at the start of bar one. Audio includes a three-second effects tail. To compare the summed stems with playback, switch off both master stages. The final soft limiter can still round off very loud peaks. A stem at zero activity or volume is silent. The export panel estimates audio size and supports cancellation. Long WAV sets can require several hundred megabytes of local memory.

## Extend the instrument

The shared `Song` in [src/music/types.ts](src/music/types.ts) holds settings, sections and sorted per-track notes. Treat these as read-only. Note positions and durations are in quarter-note beats. [form.ts](src/music/form.ts) plans sections in zero-based bars with an exclusive end. Playback, the piano roll and exporters read the same score. All three synth banks follow the beat-based filter ramps in [contour.ts](src/audio/contour.ts).

| Area | Files and responsibilities |
| --- | --- |
| Composition | [src/music](src/music) holds defaults, scales, progressions, section dynamics and seeded pattern generators. Add a scale to `types.ts` and its intervals and progressions to `harmony.ts`. |
| Sound | [src/audio](src/audio) contains oscillator patches, percussion, filters, envelopes, effects and gain routing. Live and offline playback share `schedule.ts`, `voices.ts` and `rack.ts`. |
| Export | [src/export](src/export) contains the MIDI writer, MP3 worker, streaming WAV and ZIP writers and download orchestration. |
| State | [src/hooks](src/hooks) manages the transport, project snapshots, history and browser library. |
| Interface | [src/components](src/components) contains the deck, procedural artwork, generator, track controls, score and export dialogs. Reusable shadcn components live in `ui/`. |

Keep per-track patch indexes and Auto ranges stable for saved songs. Slots 0–4 are Original in [patches.ts](src/audio/patches.ts), 5–9 are Analog in [analogPatches.ts](src/audio/analogPatches.ts), and Vintage starts at 10 in [vintagePatches.ts](src/audio/vintagePatches.ts). Match every patch with a name and MIDI program in [music/voices.ts](src/music/voices.ts).

The voice gains in [balance.ts](src/audio/balance.ts) follow those same indexes. To measure a track after adding a patch, start `npm run dev` and run `await (await import('/src/audio/calibrate.ts')).calibrate('pulse')` in the browser console. [calibrate.ts](src/audio/calibrate.ts) renders four-bar stems from six songs, or ten for Pulse and Counter to cover short and sustained notes. It skips silent passages, compares each voice’s K-weighted level to the track median in each passage and averages the differences. The resulting trims are limited to ±3 dB. Keep existing trims stable for saved mixes.

[oscillator.ts](src/audio/oscillator.ts) handles oscillator phase, pulse width, hard sync and pitch. [mellotron.ts](src/audio/mellotron.ts) builds a harmonic spectrum per key and adds tape motion and filtered noise. [analog.ts](src/audio/analog.ts) handles glide, saturation, filters and amplitude. The pad channel shares one [ensemble](src/audio/ensemble.ts) across notes.

[music/drums.ts](src/music/drums.ts) defines the drum machines, pad layouts and seeded patterns. [audio/drums.ts](src/audio/drums.ts) maps the parts to each machine and caches synthesized hits per audio context. [Skins](src/audio/skins.ts), [cymbals](src/audio/cymbals.ts) and [hand percussion](src/audio/handPercussion.ts) share a fixed 44.1 kHz synthesis rate. The models approximate the instruments using original waveforms. Tuning and envelope references include the [CR-78 service notes](https://analogpolyphonic.com/public/files/roland-cr-78-service-notes.pdf#page=15), [TR-808 service notes](https://www.florian-anwander.de/roland_tr808/roland_TR-808_service-manual.pdf), [TR-909 service notes](https://notebook.zoeblade.com/Downloads/Documentation/Roland/TR-909_service_notes.pdf) and [TR-606 cymbal analysis](https://www.baratatronix.com/blog/606-cymbal-and-hi-hat-synthesis).

Melody styles live in [styles.ts](src/music/styles.ts) with rhythms and contours in [lead.ts](src/music/lead.ts). The five sequencer clock and accent patterns live in [sequence.ts](src/music/sequence.ts).

To add a track, extend `trackIds` and its typed records, supply a generator in `compose.ts`, a patch and sends in the audio engine, a MIDI program and a track label and color. Update any track-count text and the MIDI channel mapping when changing the instrument layout.

## Check changes

```sh
npm run lint
npm run doctor
npm test
npm run build
npm run preview
```

`npm run doctor` runs React Doctor across the project with detailed diagnostics and telemetry disabled.

Vitest covers deterministic composition, transposition, timing, transport behavior, MIDI decoding, PCM and MP3 encoding, and UI interactions. The production build is written to `dist/`.

## Deploy

Run the checks above and publish the contents of `dist/` at the root of [berlinschool.app](https://berlinschool.app/) over HTTPS. Redirect any alternate hostnames to that address. Serve the audio worklet in `/assets/` as JavaScript. Cache hashed assets long term and revalidate HTML and unversioned files on each visit.

After deploying, check that `/og.png`, `/site.webmanifest`, `/robots.txt` and `/sitemap.xml` are public. Play a song and export a short clip. Saved libraries belong to the browser and origin where they were created and do not transfer automatically between domains.
