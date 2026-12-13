import type { Machine } from '../music/drums'
import { register } from '../music/harmony'
import { trackIds, type Settings, type Song, type TrackId } from '../music/types'
import { resolveVoice, synthSettings } from '../music/voices'
import { hit } from './drums'
import { prepareMaster } from './master'
import { midiAudible, MidiPlayback } from './midi'
import { createRack, type Rack } from './rack'
import { schedule } from './schedule'
import { noiseBuffer, voice } from './voices'

function meters(output: AudioNode) {
  const splitter = output.context.createChannelSplitter(2)
  output.connect(splitter)
  const channels = [output.context.createAnalyser(), output.context.createAnalyser()]
  const data = new Float32Array(1024)
  channels.forEach((analyser, ch) => {
    analyser.fftSize = data.length
    analyser.minDecibels = -78
    analyser.maxDecibels = -20
    analyser.smoothingTimeConstant = .35
    splitter.connect(analyser, ch)
  })
  const peak = (analyser: AnalyserNode) => {
    analyser.getFloatTimeDomainData(data)
    let max = 0
    for (const sample of data) max = Math.max(max, Math.abs(sample))
    return max
  }
  const left = new Uint8Array(channels[0].frequencyBinCount)
  const right = new Uint8Array(channels[1].frequencyBinCount)
  const binHz = output.context.sampleRate / data.length
  function readSpectrum(bands: Float32Array<ArrayBuffer>) {
    channels[0].getByteFrequencyData(left)
    channels[1].getByteFrequencyData(right)
    // Space the display logarithmically from 45 Hz to 10 kHz. Narrow bass
    // bands share a bin, and a hard-panned note can light up either channel.
    const ratio = (Math.min(10000, output.context.sampleRate / 2) / 45) ** (1 / bands.length)
    let edge = 45 / binHz
    for (let i = 0; i < bands.length; i++) {
      const start = Math.max(1, Math.round(edge))
      edge *= ratio
      const end = Math.min(left.length, Math.max(start + 1, Math.round(edge)))
      let high = 0
      for (let j = start; j < end; j++) high = Math.max(high, left[j], right[j])
      bands[i] = high / 255
    }
  }
  return {
    splitter,
    levels: (): [number, number] => [peak(channels[0]), peak(channels[1])],
    readSpectrum,
  }
}

interface Mix {
  prepare: (settings: Settings, seed?: number) => Song
  advance: (song: Song, beat: number, previous: Settings) => void
}

interface Incoming {
  mix: Mix
  song: Song
  rack: Rack
  zero: number
  cursor: number
}

function fadeBeat(song: Song) {
  return song.totalBeats - (song.settings.bars === 8 ? 4 : 8)
}

function previewLevel(master: number) {
  return .55 * (master / 100) ** 1.5
}

function retire(rack: Rack) {
  rack.fade(rack.output.context.currentTime, 0.02)
  window.setTimeout(rack.disconnect, 60)
}

function updateRack(rack: Rack, a: Settings, b: Settings, midi: MidiPlayback) {
  const changed = trackIds.filter(id => {
    const before = a.tracks[id]
    const after = b.tracks[id]
    if (before.octave !== after.octave || before.pattern !== after.pattern || (id === 'lead' && a.leadStyle !== b.leadStyle)) return true
    if (!before.midi && !after.midi) return resolveVoice(a, id) !== resolveVoice(b, id)
    return before.midi?.outputId !== after.midi?.outputId || before.midi?.channel !== after.midi?.channel
      || midiAudible(a, id) !== midiAudible(b, id)
  })
  for (const id of changed) midi.release(rack, id)
  if (changed.length) rack.releaseVoices(b, changed)
  else rack.update(b)
  return changed
}

export class Player {
  private midi = new MidiPlayback()
  private context?: AudioContext
  private preview?: GainNode
  private previewNoise?: AudioBuffer
  private previewNote?: GainNode
  private song?: Song
  private rack?: Rack
  private meters?: ReturnType<typeof meters>
  private loop = false
  private mix?: Mix
  private next?: Incoming
  private nextSeed?: number // Keep the same intro across a pause or scrub.
  private running = false
  private request = 0
  private position = 0
  private zero = 0 // audio clock time of beat zero
  private cursor = 0 // first beat not scheduled yet
  private interval?: number
  private transition?: number
  private lastSeek = -Infinity

  // A dry audition bus lets previews follow master mute without starting
  // the transport or interrupting any sequenced notes.
  private async previewBus(master: number) {
    const ctx = this.context ??= new AudioContext()
    if (!this.preview) {
      this.preview = ctx.createGain()
      this.preview.gain.value = previewLevel(master)
      this.preview.connect(ctx.destination)
    }
    await ctx.resume()
    if (this.context === ctx) return this.preview
  }

  async previewDrum(machine: Machine, midi: number, master: number, bpm: number) {
    const bus = await this.previewBus(master)
    if (bus) hit(bus, machine, midi, .8, bus.context.currentTime, 60 / bpm)
  }

  async previewVoice(id: Exclude<TrackId, 'drums'>, settings: Settings) {
    const bus = await this.previewBus(settings.master)
    if (!bus) return
    const ctx = bus.context
    const at = ctx.currentTime
    // Fade the previous audition so even long pad releases can be compared.
    this.previewNote?.gain.setTargetAtTime(0, at, .012)
    const output = this.previewNote = ctx.createGain()
    output.connect(bus)
    const noise = this.previewNoise ??= noiseBuffer(ctx, 1)
    const low = { pulse: 51, counter: 60, bass: 30, pads: 50, lead: 63 }[id]
    const root = register(settings.root, low) + 12 * settings.tracks[id].octave
    const gate = { pulse: .22, counter: .35, bass: .65, pads: 2, lead: 1.1 }[id]
    const seconds = 60 / settings.bpm
    for (const midi of id === 'pads' ? [root, root + 7] : [root]) {
      const note = { midi, beat: 0, velocity: .8, duration: gate / seconds }
      voice(output, noise, id, note, at, gate, resolveVoice(settings, id),
        { seconds, elapsed: 0, settings: synthSettings(settings) })
    }
  }

  async play(song: Song, beat: number) {
    this.pause()
    if (this.song?.settings.seed !== song.settings.seed) this.nextSeed = undefined
    this.song = song
    this.position = beat >= song.totalBeats ? 0 : Math.max(0, beat)
    const request = this.request
    const ctx = this.context ??= new AudioContext()
    await Promise.all([ctx.resume(), prepareMaster(ctx)])
    // A stop during the browser's audio unlock must win.
    if (request === this.request) this.begin(this.song, this.position)
  }

  pause() {
    this.request++
    this.position = this.getBeat()
    this.release()
  }

  seek(beat: number) {
    this.position = Math.max(0, Math.min(this.song?.totalBeats ?? beat, beat))
    if (!this.running || !this.song || !this.context) return
    const now = this.context.currentTime
    if (now - this.lastSeek < 0.08) {
      // During a scrub, avoid constructing a convolution graph per pointer event.
      this.release()
      this.running = true
      this.transition = window.setTimeout(() => {
        if (this.song) this.begin(this.song, this.position)
      }, 80)
    } else {
      this.begin(this.song, this.position)
    }
    this.lastSeek = now
  }

  setLoop(loop: boolean) {
    if (loop === this.loop) return
    if (loop) this.setMix(undefined)
    const beat = this.getBeat()
    this.loop = loop
    // Only rebuild if next cycle's downbeat may already be in the queue.
    if (this.running && this.rack && this.song && this.cursor >= this.song.totalBeats) this.begin(this.song, beat)
  }

  setMix(mix: Mix | undefined) {
    if (mix) this.setLoop(false)
    this.mix = mix
    if (mix) return
    this.nextSeed = undefined
    if (this.next) {
      this.midi.release(this.next.rack)
      this.rack?.fade(this.next.rack.output.context.currentTime, 0.02, 1)
      retire(this.next.rack)
      this.next = undefined
    }
  }

  getIncoming() {
    if (this.next && this.context && this.context.currentTime >= this.next.zero) return this.next.song
  }

  setMidiOutputs(outputs: ReadonlyMap<string, MIDIOutput>) {
    const previous = this.midi.outputs
    this.midi.outputs = outputs
    if (!this.running || !this.rack || !this.song) return
    for (const id of trackIds) {
      const port = this.song.settings.tracks[id].midi?.outputId
      if (!port || previous.get(port) === outputs.get(port)) continue
      this.midi.release(undefined, id)
      if (outputs.has(port)) {
        this.tick(true, id)
        if (this.next) this.queueIncoming(this.next.cursor, true, id)
      }
    }
  }

  setSong(song: Song) {
    const old = this.song
    if (this.preview && old?.settings.master !== song.settings.master) {
      this.preview.gain.setTargetAtTime(previewLevel(song.settings.master), this.preview.context.currentTime, .006)
    }
    // The project has caught up with the audio handoff. Keep its live voices.
    if (old?.settings === song.settings) return
    if (old?.settings.seed !== song.settings.seed) this.nextSeed = undefined
    const beat = this.getBeat()
    this.song = song
    if (!this.running || !this.rack || !old) {
      this.position = Math.min(beat, song.totalBeats)
      return
    }
    const a = old.settings
    const b = song.settings
    if (a.root !== b.root || a.scale !== b.scale || a.seed !== b.seed || a.bars !== b.bars || a.form !== b.form || a.version !== b.version) {
      // Release held chords from the old harmony and pick up the new ones.
      this.begin(song, beat % song.totalBeats)
      return
    }
    const incomingTempo = this.next?.song.settings.bpm
    if (this.next && this.mix) {
      const next = this.next
      // Keep the prepared progression through edits made during a crossfade.
      const edited = next.mix.prepare(b, next.song.settings.seed)
      const changed = updateRack(next.rack, next.song.settings, edited.settings, this.midi)
      next.song = edited
      for (const id of changed) this.queueIncoming(next.cursor, true, id)
    }
    if (a.bpm !== b.bpm || a.variation !== b.variation || incomingTempo !== this.next?.song.settings.bpm) {
      this.zero += beat * (60 / a.bpm - 60 / b.bpm)
      if (a.bpm !== b.bpm && this.next) this.planFade(song, this.rack, this.next)
      window.clearTimeout(this.transition)
      this.transition = window.setTimeout(() => {
        if (!this.running || !this.rack || !this.song) return
        this.midi.release()
        this.rack.releaseVoices(this.song.settings)
        this.cursor = this.getBeat()
        if (this.next) {
          this.next.rack.releaseVoices(this.next.song.settings)
          this.next.cursor = 0
        }
        this.tick(true)
      }, 180)
    }
    for (const id of updateRack(this.rack, a, b, this.midi)) this.tick(true, id)
  }

  getBeat() {
    if (!this.running || !this.rack || !this.song || !this.context) return this.position
    const head = Math.max(this.position, (this.context.currentTime - this.zero) * this.song.settings.bpm / 60)
    return this.loop ? head % this.song.totalBeats : Math.min(head, this.song.totalBeats)
  }

  getLevels(): [number, number] {
    return this.meters?.levels() ?? [0, 0]
  }

  getMasterLevels() {
    return this.rack?.masterLevels
  }

  readSpectrum(bands: Float32Array<ArrayBuffer>): void {
    if (this.running && this.meters) this.meters.readSpectrum(bands)
    else bands.fill(0)
  }

  isPlaying() {
    return this.running
  }

  dispose() {
    this.pause()
    this.preview?.disconnect()
    this.preview = undefined
    this.previewNote = undefined
    this.previewNoise = undefined
    void this.context?.close()
    this.context = undefined
  }

  private begin(song: Song, beat: number) {
    const ctx = this.context
    if (!ctx) return
    this.release()
    this.rack = createRack(ctx, song.settings)
    this.meters = meters(this.rack.output)
    this.position = beat
    this.cursor = beat
    this.zero = ctx.currentTime + 0.025 - beat * 60 / song.settings.bpm
    this.running = true
    this.interval = window.setInterval(() => this.tick(), 35)
    this.tick(true)
  }

  private release() {
    this.midi.release()
    window.clearInterval(this.interval)
    window.clearTimeout(this.transition)
    this.running = false
    const rack = this.rack
    this.rack = undefined
    this.meters = undefined
    if (rack) retire(rack)
    if (this.next) retire(this.next.rack)
    this.next = undefined
  }

  private planFade(song: Song, rack: Rack, next: Incoming) {
    const seconds = 60 / song.settings.bpm
    const end = this.zero + song.totalBeats * seconds
    next.zero = this.zero + fadeBeat(song) * seconds
    // Seeking into the overlap resumes the held intro in time with the coda.
    const start = Math.max(rack.output.context.currentTime, next.zero)
    const duration = Math.max(0.02, end - start)
    rack.fade(start, duration)
    next.rack.fade(start, duration, 1)
  }

  private queueIncoming(until: number, resumeHeld: boolean, stem?: TrackId) {
    const next = this.next
    if (!next || !this.context) return
    const head = (this.context.currentTime - next.zero) * next.song.settings.bpm / 60
    const from = Math.max(stem ? 0 : next.cursor, head)
    if (from >= until) return
    schedule(next.rack, next.song, next.zero, from, until, { resumeHeld: resumeHeld || next.cursor === 0, stem, midi: this.midi })
    next.cursor = until
  }

  private prepareMix(song: Song, rack: Rack, context: AudioContext, mix: Mix) {
    const incoming = mix.prepare(song.settings, this.nextSeed)
    this.nextSeed = incoming.settings.seed
    const second = createRack(context, incoming.settings)
    second.output.gain.value = 0
    if (this.meters) second.output.connect(this.meters.splitter)
    this.next = { mix, song: incoming, rack: second, zero: 0, cursor: 0 }
    this.planFade(song, rack, this.next)
  }

  // The timer only fills the queue. All onset times, including the next
  // downbeat when looping, are scheduled against the Web Audio clock.
  private tick(resumeHeld = false, requeue?: TrackId) {
    const { rack, context, song } = this
    if (!context || !rack || !song) return
    const seconds = 60 / song.settings.bpm
    const length = song.totalBeats
    let head = (context.currentTime - this.zero) / seconds
    const ahead = (document.hidden ? 1.4 : 0.18) / seconds
    if (requeue && head >= length) return
    if (this.mix && !requeue) {
      // Prepare one bar before the overlap. The next rack has its own note
      // queue, but both output ramps use the same audio clock and end time.
      const until = head + ahead - fadeBeat(song)
      if (!this.next && until >= -4) this.prepareMix(song, rack, context, this.mix)
      if (this.next) {
        // Both queues cover the same time window, even at different tempos.
        this.queueIncoming(until * this.next.song.settings.bpm / song.settings.bpm, resumeHeld)
      }
    }
    if (head >= length) {
      if (this.mix && this.next) {
        // Promote in place. Starting playback again would replay the intro.
        this.midi.release(rack)
        rack.disconnect()
        const next = this.next
        this.next = undefined
        this.nextSeed = undefined
        this.song = next.song
        this.rack = next.rack
        this.zero = next.zero
        this.cursor = next.cursor
        this.position = 0
        next.mix.advance(next.song, this.getBeat(), song.settings)
        return
      }
      if (!this.loop) {
        this.midi.release()
        this.position = length
        this.running = false
        window.clearInterval(this.interval)
        window.clearTimeout(this.transition)
        rack.fade(context.currentTime + 2.6, 0.4)
        this.transition = window.setTimeout(() => this.release(), 3100)
        return
      }
      const wrapped = Math.floor(head / length) * length
      this.zero += wrapped * seconds
      this.cursor -= wrapped
      head -= wrapped
      this.position = 0
    }
    // A patch edit replaces only that track's pre-scheduled notes, from
    // the current playhead up to the unchanged end of the shared queue.
    const from = Math.max(requeue ? this.position : this.cursor, head)
    const until = requeue ? this.cursor : head + ahead
    if (from >= until) return
    if (from < length) schedule(rack, song, this.zero, from, Math.min(until, length), { resumeHeld, stem: requeue, midi: this.midi })
    if (this.loop && until > length) {
      schedule(rack, song, this.zero + length * seconds, Math.max(0, from - length), until - length, { stem: requeue, midi: this.midi })
    }
    this.cursor = until
  }
}
