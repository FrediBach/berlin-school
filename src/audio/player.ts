import { trackIds, type Song, type TrackId } from '../music/types'
import { resolveVoice } from '../music/voices'
import { prepareMaster } from './master'
import { createRack, type Rack } from './rack'
import { schedule } from './schedule'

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
    levels: (): [number, number] => [peak(channels[0]), peak(channels[1])],
    readSpectrum,
  }
}

export class Player {
  private context?: AudioContext
  private song?: Song
  private rack?: Rack
  private meters?: ReturnType<typeof meters>
  private loop = false
  private running = false
  private request = 0
  private position = 0
  private zero = 0 // audio clock time of beat zero
  private cursor = 0 // first beat not scheduled yet
  private interval?: number
  private transition?: number
  private lastSeek = -Infinity

  async play(song: Song, beat: number) {
    this.pause()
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
    const beat = this.getBeat()
    this.loop = loop
    // Only rebuild if next cycle's downbeat may already be in the queue.
    if (this.running && this.rack && this.song && this.cursor >= this.song.totalBeats) this.begin(this.song, beat)
  }

  setSong(song: Song) {
    const old = this.song
    const beat = this.getBeat()
    this.song = song
    if (!this.running || !this.rack || !old) {
      this.position = Math.min(beat, song.totalBeats)
      return
    }
    const a = old.settings
    const b = song.settings
    if (a.root !== b.root || a.scale !== b.scale || a.seed !== b.seed || a.bars !== b.bars || a.version !== b.version) {
      // Release held chords from the old harmony and pick up the new ones.
      this.begin(song, beat % song.totalBeats)
      return
    }
    if (a.bpm !== b.bpm || a.variation !== b.variation) {
      this.zero += beat * (60 / a.bpm - 60 / b.bpm)
      window.clearTimeout(this.transition)
      this.transition = window.setTimeout(() => {
        if (!this.running || !this.rack || !this.song) return
        this.rack.releaseVoices(this.song.settings)
        this.cursor = this.getBeat()
        this.tick(true)
      }, 180)
    }
    const changed = trackIds.filter(id =>
      resolveVoice(a, id) !== resolveVoice(b, id)
      || a.tracks[id].octave !== b.tracks[id].octave
      || a.tracks[id].pattern !== b.tracks[id].pattern
      || (id === 'lead' && a.leadStyle !== b.leadStyle))
    if (changed.length) {
      this.rack.releaseVoices(b, changed)
      for (const id of changed) this.tick(true, id)
    } else {
      this.rack.update(b)
    }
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
    window.clearInterval(this.interval)
    window.clearTimeout(this.transition)
    this.running = false
    const rack = this.rack
    this.rack = undefined
    this.meters = undefined
    if (rack) {
      rack.fade(rack.output.context.currentTime, 0.02)
      window.setTimeout(rack.disconnect, 60)
    }
  }

  // The timer only fills the queue. All onset times, including the next
  // downbeat when looping, are scheduled against the Web Audio clock.
  private tick(resumeHeld = false, requeue?: TrackId) {
    const { rack, context, song } = this
    if (!context || !rack || !song) return
    const seconds = 60 / song.settings.bpm
    const length = song.totalBeats
    let head = (context.currentTime - this.zero) / seconds
    if (head >= length) {
      if (!this.loop) {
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
    const until = requeue ? this.cursor : head + (document.hidden ? 1.4 : 0.18) / seconds
    if (from >= until) return
    if (from < length) schedule(rack, song, this.zero, from, Math.min(until, length), { resumeHeld, stem: requeue })
    if (this.loop && until > length) {
      schedule(rack, song, this.zero + length * seconds, Math.max(0, from - length), until - length, { stem: requeue })
    }
    this.cursor = until
  }
}
