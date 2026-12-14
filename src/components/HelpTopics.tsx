import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Heart, Play, Shuffle, SlidersHorizontal } from 'lucide-react'
import { Button } from './ui/button'

export function QuickStart() {
  return (
    <>
      <h3>Your first song</h3>
      <p>Berlin School is a style of electronic music that builds long pieces from short, repeating patterns.
        This app uses musical rules to compose six parts and synthesizes every sound in your browser.</p>
      <ol className="guide-start">
        <li>
          <Play />
          <div><strong>Start with Play</strong>
            <p>A song is ready to play. Choose <b>Listening guide</b> here in Help to play it and jump
              between sections. Listen for the same melody over different backing.</p></div>
        </li>
        <li>
          <SlidersHorizontal />
          <div><strong>Find the pulse</strong>
            <p>Close Help and find a passage in Arrangement where Pulse and Counter both have notes.
              Press <b>S</b> on both rows to hear them together. Press both again to restore the mix.</p></div>
        </li>
        <li>
          <Shuffle />
          <div><strong>Try a different take</strong>
            <p>Use <b>Melody</b> for a new lead, <b>Voices</b> for new sounds or <b>Generate</b> for a whole
              song. Use <b>Undo</b> to go back.</p></div>
        </li>
        <li>
          <Heart />
          <div><strong>Keep a favourite</strong>
            <p>Click the seed below the title to rename your piece. The heart saves a snapshot in this
              browser. Open <b>Library</b> to play it again.</p></div>
        </li>
      </ol>
    </>
  )
}

function StepExample() {
  const [steps, setSteps] = useState(7)
  return (
    <div className="guide-example">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Counter length</strong>
        <div className="flex gap-1" role="group" aria-label="Example counter length">
          {[7, 8].map(n =>
            <Button key={n} size="sm" variant={steps === n ? 'default' : 'outline'}
              aria-pressed={steps === n} onClick={() => setSteps(n)}>{n} steps</Button>
          )}
        </div>
      </div>
      <div aria-hidden="true">
        {['Pulse', 'Counter'].map((name, row) => (
          <div key={name} className="guide-pattern">
            <span>{name}</span>
            <div>{Array.from({ length: 16 }, (_, i) => {
              const step = i % (row === 0 ? 8 : steps) + 1
              return <span key={i} className={step === 1 ? 'first-step' : undefined}>{step}</span>
            })}</div>
          </div>
        ))}
      </div>
      <p aria-live="polite">{steps === 7
        ? 'Counter finishes its first loop one tick before Pulse. Their first steps meet again after 56 ticks.'
        : 'Both patterns restart together every eight ticks. Each note meets the same partner each time.'}</p>
    </div>
  )
}

export function BerlinSchool() {
  return (
    <>
      <h3>How Berlin School works</h3>
      <p>Try tapping a steady beat while humming a tune that takes several bars to finish. Berlin School
        musicians often let a <strong>sequencer</strong> repeat a short line while they improvise a longer
        melody, change chords or slowly brighten the sound.</p>
      <h4>Two patterns, one clock</h4>
      <p>On each tick of the clock, a sequencer moves one step along a pattern of notes and rests.
        At the end it starts again. Change the length of the second row and watch where the gold first steps land.</p>
      <StepExample />
      <p>This example uses equal speeds and leaves your song alone. In the app, Pulse and Counter can
        move at different speeds. Both keep counting through rests and across bar lines.</p>
      <h4>From a loop to a piece</h4>
      <p>A low bass note can stay put for several bars while chords shift above it. Listen for a filter
        opening to make a sound brighter, or a part dropping out and coming back. Over a long stretch,
        these small changes give the music a sense of direction.</p>
      <h4>Make a small change audible</h4>
      <p>Solo <strong>Pulse</strong> and <strong>Counter</strong> in a busy section. Set Steps to 8 and 7
        respectively, then slowly raise <strong>Delay</strong>. The echoes fall into the gaps and suggest
        another rhythm. Add <strong>Pads</strong> to hear how a held chord changes the feel of the pattern.</p>
    </>
  )
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">
    {children}<ArrowUpRight size={14} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
  </a>
}

export function History() {
  return (
    <>
      <h3>From West Berlin to the sequencer</h3>
      <p>In late 1960s West Berlin, musicians improvised in front of audiences at the Zodiak Free Arts Lab.
        From 1969, Tangerine Dream, Ash Ra Tempel and Klaus Schulze were among those who rehearsed at
        the <ExternalLink href="https://www.hebbel-am-ufer.de/en/hau3000/zodiak-namesless-experiments-patrick-hohlweck">Electronic Beat Studio</ExternalLink>.
        In a school basement, they recorded sessions, listened back and tried new ideas.</p>
      <p>By the mid-1970s, the mix of free improvisation and repeating synthesizer patterns had become
        a hallmark of the Berlin School. Tangerine Dream’s <ExternalLink href="https://www.tangerinedreammusic.com/en/music/detail.asp?id=12&tit=Phaedra">account of recording Phaedra</ExternalLink> describes
        a Moog synthesizer slipping out of tune as it warmed up. You can hear that drift on the record.</p>
      <h4>Three recordings to try on YouTube</h4>
      <dl className="guide-records">
        <dt>1974</dt>
        <dd><ExternalLink href="https://www.youtube.com/watch?v=9sI1mzZb23k">Tangerine Dream · Phaedra</ExternalLink>
          <p>Follow the low, repeating notes under the flute and the sustained Mellotron sounds.</p></dd>
        <dt>1975</dt>
        <dd><ExternalLink href="https://www.youtube.com/watch?v=QoEsxQlXZAg">Klaus Schulze · Bayreuth Return</ExternalLink>
          <p>On the first side of <em>Timewind</em>, listen for a change of tone that makes an old pattern sound new.</p></dd>
        <dt>1977</dt>
        <dd><ExternalLink href="https://www.youtube.com/watch?v=vBwoLCD6BYE">Ashra · Ocean of Tenderness</ExternalLink>
          <p>On the Ashra release of <em>New Age of Earth</em>, listen for Manuel Göttsching’s long guitar
            notes against the steady pulse.</p></dd>
      </dl>
    </>
  )
}

export function GeneratorGuide() {
  return (
    <>
      <h3>Shape the composition</h3>
      <p>The <strong>seed</strong> is the number that guides the app’s musical choices, from chord changes
        to rhythmic patterns. Click it below the title to enter your own. The same seed <em>and settings</em> recreate
        the same piece.</p>
      <h4>Choose what changes</h4>
      <dl>
        <dt>Generate</dt><dd>The app picks a new seed and returns to the start. Tempo, key, scale, length,
          structure choice, mix and handpicked sounds stay in place.</dd>
        <dt>Melody</dt><dd>Rewrite just the lead over the same backing. Choose a Phrasing in Lead settings
          to keep the playing style.</dd>
        <dt>Voices</dt><dd>Change the sounds on tracks set to Auto and keep every note in place.</dd>
      </dl>
      <h4>Six knobs</h4>
      <dl>
        <dt>Density</dt><dd>Fill in more notes across the song. Lower it to leave gaps.</dd>
        <dt>Variation</dt><dd>Develop the patterns, move through chords faster and deepen filter sweeps.
          Even at zero, sections still build and recede.</dd>
        <dt>Swing</dt><dd>Delay every other sixteenth note for a long–short rhythm.</dd>
        <dt>Brightness</dt><dd>Open the filter to let more high frequencies through.</dd>
        <dt>Delay</dt><dd>Repeat notes as echoes in time with the song.</dd>
        <dt>Reverb</dt><dd>Let sounds linger as if they were in a larger room.</dd>
      </dl>
      <p>Drag up or down, or tap the outer scale. Hold <kbd>Shift</kbd> while dragging for finer control.
        Double-click one knob to restore it. <strong>Reset</strong> restores all six knobs.</p>
    </>
  )
}

export function ArrangementGuide() {
  return (
    <>
      <h3>Read the arrangement</h3>
      <p>Time runs from left to right. Within each row, higher marks mean higher notes and longer marks
        mean longer notes. Click the score to seek, or open the section name above the tracks to jump.
        Use <strong>+</strong> and <strong>−</strong> to zoom and the four corners to fit the full song.</p>
      <h4>The six parts</h4>
      <dl>
        <dt>Pulse</dt><dd>The main repeating pattern sets the pace.</dd>
        <dt>Counter</dt><dd>A second sequence plays against the first, often slipping into its gaps.</dd>
        <dt>Bass</dt><dd>Low notes anchor the harmony, sometimes holding one pitch for many bars.</dd>
        <dt>Pads</dt><dd>Sustained chords connect the short notes. Voicing changes how the chord’s notes are spaced.</dd>
        <dt>Lead</dt><dd>A melody introduces a call and answer. Try Floating for space or Syncopated for offbeat accents.</dd>
        <dt>Drums</dt><dd>Accents and fills mark the beat and the ends of phrases.</dd>
      </dl>
      <h4>Change the shape of the song</h4>
      <p>Use the structure button beside Arrangement. <strong>Auto</strong> lets the seed choose the order.
        <strong> Slow build</strong> climbs to one late peak. <strong>Twin peaks</strong> puts a quiet break
        between two high points. <strong>Ambient</strong> alternates the theme with quiet passages and skips the peak.</p>
      <p>On the opening song <em>Nachtfahrt</em>, compare <strong>Theme</strong> at bar 17,
        <strong> Drift</strong> at 37 and <strong>Return</strong> at 41. The first half of the lead stretches
        out in Drift. The original phrase comes back over a different accompaniment.</p>
    </>
  )
}

export function Instruments() {
  return (
    <>
      <h3>Edit a track</h3>
      <p>Open a track by its name or sliders icon. <strong>M</strong> mutes it. <strong>S</strong> solos
        it, and you can solo several together. The row’s <strong>G</strong> generates a new pattern for
        that track and changes its sound if set to Auto. Playback stays in place.</p>
      <h4>Notes and rhythm</h4>
      <p>Use the arrows to try another <strong>Pattern</strong> or pad <strong>Voicing</strong>.
        <strong> Activity</strong> controls how busy this part is. At zero it falls silent.
        <strong> Octave</strong> moves pitched parts higher or lower.</p>
      <p><strong>Steps</strong> sets the pattern length on Pulse, Counter, Bass and Drums. On the first
        three, <strong>Direction</strong> reads the pattern forward, backward, back and forth (Pendulum)
        or in random order.</p>
      <h4>Voices and kits</h4>
      <p>Open the bank button in Generator to choose <strong>Analog</strong>, <strong>Vintage</strong> or
        <strong> Original</strong> for automatic synth voices. Try Vintage for Moog, ARP and Mellotron sounds.
        Picking a named Voice or Kit pins it across generations. Choose Auto to shuffle it again.</p>
      <p>On Analog and Vintage voices, <strong>Drive</strong> adds saturation, <strong>Drift</strong> varies
        tuning, <strong>Motion</strong> sweeps the filters and <strong>Ensemble</strong> widens the pads.</p>
      <p>Press <strong>Preview</strong> or tap a drum machine pad to hear a sound without effects,
        even while stopped. Compare the rounded CR-78 kick with the long TR-808 bass drum.
        Previews leave the score alone.</p>
    </>
  )
}

export function PlaybackGuide() {
  return (
    <>
      <h3>Playback &amp; mix</h3>
      <p>Below the artwork, set the tempo in beats per minute (60–160 BPM), the home note and scale,
        and the length (8–128 bars). Each bar has four beats. Drag the position slider to seek.
        The gold ring shows bass at the bottom and treble at the top.</p>
      <h4>Repeat or keep going</h4>
      <p><strong>Loop</strong> repeats the current song. <strong>Mix</strong> generates the next one and
        fades it in over the last two bars, or one bar for an eight-bar song.
        <strong> Pause</strong> keeps your place. <strong>Stop</strong> rewinds and exits Mix.</p>
      <p>Open the settings beside Mix. <strong>Steady</strong> keeps your settings.
        <strong> Build</strong> raises tempo, density and brightness over 2, 4, 8 or 16 songs.
        <strong> Wind down</strong> lowers them. <strong>Rise and fall</strong> peaks halfway, returns to
        the start and repeats.</p>
      <h4>Balance the sound</h4>
      <p>Use <strong>Volume</strong> and <strong>Pan</strong> in each track to set its level and position
        between the speakers. The speaker button mutes everything. The fader beside it sets master volume.</p>
      <p>Open the sliders beside master volume. The <strong>Compressor</strong> softens loud passages.
        Lower Threshold to hear it work harder. The <strong>Loudness optimiser</strong> adjusts average
        level toward the target and limits peaks at the ceiling. Toggle each stage to compare.</p>
    </>
  )
}

export function SaveAndExport() {
  return (
    <>
      <h3>Keep or share a song</h3>
      <p>The <strong>heart</strong> saves the song under the main title, even during a crossfade.
        A filled heart opens <strong>Library</strong>. Saving after an edit creates a separate snapshot.
        Only songs you save are kept, and clearing this site’s browser data removes them.</p>
      <p>Choose <strong>Share</strong>, then <strong>Copy link</strong>. The link contains an editable
        snapshot including unsaved changes. Anyone with it can play and save a copy. Your library and
        MIDI device assignments stay private. Make a fresh link after more edits.</p>
      <h4>Choose an export</h4>
      <p>Export captures the entire song shown when you open it, even if Mix moves on.</p>
      <dl>
        <dt>Full mix</dt><dd>A stereo 320 kbps MP3 with effects, mute, solo and master processing.
          Choose this to listen elsewhere.</dd>
        <dt>Stems</dt><dd>One 24-bit stereo WAV or a ZIP of all six. Each keeps its level, pan, effects
          and master volume. Stems ignore mute and solo and bypass the compressor and loudness optimiser.</dd>
        <dt>MIDI</dt><dd>Six editable instrument tracks with tempo and section markers.
          Assign sounds in your music software to hear the notes.</dd>
      </dl>
      <p>Audio files use the built-in sounds at 44.1 kHz and include three extra seconds for echoes and
        reverb. Line up stems at the start of bar one.</p>
    </>
  )
}

export function MidiGuide() {
  return (
    <>
      <h3>Play an external instrument</h3>
      <p>Live MIDI sends notes to a hardware synth or a digital audio workstation (DAW).
        Use a browser with Web MIDI support on HTTPS or localhost.</p>
      <ol className="guide-steps">
        <li>Connect your synth or enable a virtual MIDI port for your DAW.</li>
        <li>Open a track. Choose <strong>MIDI</strong> under Voice or Kit and allow MIDI access when prompted.</li>
        <li>Select the <strong>Output</strong> and <strong>Channel</strong>. Pitched tracks default to channels
          1–5 and drums to 10.</li>
        <li>Set the receiving instrument to the same port and channel. Enable monitoring in your DAW
          and press <strong>Play</strong> here.</li>
      </ol>
      <h4>Where the sound comes from</h4>
      <p>The external instrument takes over that part. Volume changes how hard notes are struck.
        Set the sound, pan and effects on the receiving instrument. The app sends note on and off
        messages and leaves clock and program selection to you.</p>
      <p>Library saves the routing. After reloading, open the track and press <strong>Connect MIDI</strong>.
        If it says <strong>MIDI offline</strong>, reconnect the output or choose Auto to hear the internal sound.</p>
      <p>Audio exports use built-in instruments. Record your external synth in your DAW to capture its sound.</p>
    </>
  )
}

export function Shortcuts() {
  return (
    <>
      <h3>Keyboard shortcuts</h3>
      <dl className="guide-keys">
        <dt><kbd>Space</kbd></dt><dd>Play or pause</dd>
        <dt><kbd>G</kbd></dt><dd>Generate a whole song</dd>
        <dt><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Z</kbd></dt><dd>Undo the last edit</dd>
        <dt><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd></dt><dd>Redo an edit</dd>
        <dt><kbd>?</kbd></dt><dd>Open Help</dd>
        <dt><kbd>Esc</kbd></dt><dd>Close a dialog or menu</dd>
      </dl>
      <p>Use <kbd>Tab</kbd> to reach a control. On a knob, arrows move one point.
        Hold <kbd>Shift</kbd> with an arrow to move ten. <kbd>Home</kbd> or <kbd>End</kbd> jumps to a limit.
        Space activates a keyboard-focused button. Song shortcuts pause while you type or use a dialog.</p>
      <h4>Why is a track silent?</h4>
      <p>Look for notes at the playhead. Some parts rest for entire sections. Check <strong>M</strong>,
        other tracks’ <strong>S</strong> buttons, Activity, track volume and the master speaker.
        Try Preview, or switch an offline MIDI track back to Auto.</p>
      <h4>Why won’t Voices change a sound?</h4>
      <p>Named sounds stay fixed. Set at least one Voice or Kit to <strong>Auto</strong> to include it in the shuffle.</p>
    </>
  )
}
