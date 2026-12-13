import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { compose } from '../music/compose'
import { defaultSettings } from '../music/defaults'
import type { Settings } from '../music/types'
import { withSongSeed } from '../music/variation'
import { defaultSynth } from '../music/voices'
import { Player } from './player'
import { MidiPlayback } from './midi'
import { createRack } from './rack'
import { schedule } from './schedule'
import { voice } from './voices'

vi.mock('./schedule', () => ({ schedule: vi.fn() }))
vi.mock('./voices', () => ({ voice: vi.fn(), noiseBuffer: vi.fn(() => ({})) }))
vi.mock('./rack', () => ({
  createRack: vi.fn((context: AudioContext) => ({
    output: { context, gain: { value: 1 }, connect() {} },
    update: vi.fn(), releaseVoices: vi.fn(), fade: vi.fn(), disconnect: vi.fn(),
  })),
}))

class Clock {
  sampleRate = 48000
  get currentTime() { return Date.now() / 1000 }
  createChannelSplitter() { return { connect() {} } }
  createAnalyser() { return { frequencyBinCount: 512 } }
  async resume() {}
  async close() {}
}

const song = compose({ ...defaultSettings(), bars: 8, bpm: 120 })

function mix() {
  return {
    prepare: vi.fn((current: Settings, seed = current.seed + 1) => compose(withSongSeed(current, seed))),
    advance: vi.fn(),
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(0)
  vi.stubGlobal('AudioContext', Clock)
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('document', { hidden: false })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('maps both output channels into low-to-high bands and clears stale levels on silence or pause', async () => {
  const left = new Uint8Array(512)
  const right = new Uint8Array(512)
  vi.stubGlobal('AudioContext', class extends Clock {
    channel = 0
    createAnalyser() {
      const bins = this.channel++ === 0 ? left : right
      return { frequencyBinCount: bins.length, getByteFrequencyData: (data: Uint8Array) => data.set(bins) }
    }
  })
  const player = new Player()
  const bands = new Float32Array(48)
  await player.play(song, 0)
  // Each FFT bin spans 46.875 Hz at this sample rate.
  left[2] = 128
  right[96] = 255
  player.readSpectrum(bands)
  expect(Math.max(...bands.slice(0, 12))).toBeCloseTo(128 / 255)
  expect(Math.max(...bands.slice(12, 30))).toBe(0)
  expect(Math.max(...bands.slice(30))).toBe(1)

  left.fill(0)
  right.fill(0)
  player.readSpectrum(bands)
  expect(bands.every(level => level === 0)).toBe(true)

  left[2] = 255
  player.readSpectrum(bands)
  expect(Math.max(...bands)).toBe(1)
  player.pause()
  player.readSpectrum(bands)
  expect(bands.every(level => level === 0)).toBe(true)
  player.dispose()
})

it('keeps the playhead stable through live mix and tempo changes', async () => {
  const player = new Player()
  await player.play(song, 4)
  vi.advanceTimersByTime(525)
  expect(player.getBeat()).toBeCloseTo(5)
  player.setSong(compose({ ...song.settings, bpm: 60, master: 65 }))
  expect(player.getBeat()).toBeCloseTo(5)
  expect(createRack).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(1000)
  player.pause()
  vi.advanceTimersByTime(1000)
  expect(player.getBeat()).toBeCloseTo(6)
  player.dispose()
})

it('reschedules a changed song structure at the current beat', async () => {
  const player = new Player()
  await player.play(song, 4)
  vi.advanceTimersByTime(525)
  const arranged = compose({ ...song.settings, form: 'Ambient' })
  player.setSong(arranged)
  expect(player.getBeat()).toBeCloseTo(5)
  const last = vi.mocked(schedule).mock.calls.at(-1)!
  expect(last[1]).toBe(arranged)
  expect(last[3]).toBeCloseTo(5)
  player.dispose()
})

it('queues the next downbeat before wrapping and stops at the end without looping', async () => {
  const player = new Player()
  player.setLoop(true)
  await player.play(song, 31.8)
  expect(vi.mocked(schedule).mock.calls.map(call => call[3])).toEqual([31.8, 0])
  vi.advanceTimersByTime(225)
  expect(player.getBeat()).toBeCloseTo(0.2)
  player.setLoop(false)
  player.seek(31.8)
  vi.advanceTimersByTime(225)
  expect(player.getBeat()).toBe(32)
  expect(player.isPlaying()).toBe(false)
  player.dispose()
})

it('prepares a separate rack and carries its queue across the crossfade without replaying the intro', async () => {
  const player = new Player()
  const mode = mix()
  player.setMix(mode)
  await player.play(song, 22)
  expect(mode.prepare).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1100)
  expect(mode.prepare).toHaveBeenCalledOnce()
  const next = mode.prepare.mock.results[0].value
  const [outgoing, incoming] = vi.mocked(createRack).mock.results.map(r => r.value)
  expect(incoming.output.gain.value).toBe(0)
  const fadeStart = expect.closeTo(3.025, 6)
  expect(outgoing.fade).toHaveBeenCalledWith(fadeStart, 2)
  expect(incoming.fade).toHaveBeenCalledWith(fadeStart, 2, 1)
  expect(player.getIncoming()).toBeUndefined()
  vi.advanceTimersByTime(1850)
  const intro = vi.mocked(schedule).mock.calls.filter(call => call[0] === incoming)
  expect(intro[0].slice(1, 4)).toEqual([next, fadeStart, 0])
  vi.advanceTimersByTime(1000)
  expect(player.getIncoming()).toBe(next)
  expect(mode.advance).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1200)
  expect(mode.advance).toHaveBeenCalledOnce()
  expect(mode.advance.mock.calls[0][0]).toBe(next)
  expect(outgoing.disconnect).toHaveBeenCalledOnce()
  expect(player.isPlaying()).toBe(true)
  expect(player.getBeat()).toBeCloseTo(4.25)
  player.setSong(compose(next.settings))
  expect(createRack).toHaveBeenCalledTimes(2)
  expect(incoming.disconnect).not.toHaveBeenCalled()
  const windows = vi.mocked(schedule).mock.calls.filter(call => call[0] === incoming)
  for (let i = 1; i < windows.length; i++) expect(windows[i][3]).toBe(windows[i - 1][4])
  player.dispose()
})

it('keeps a late mix in sync with live volume and tempo edits', async () => {
  const player = new Player()
  const mode = mix()
  await player.play(song, 30)
  player.setMix(mode)
  vi.advanceTimersByTime(225)
  const seed = player.getIncoming()!.settings.seed
  const incoming = vi.mocked(createRack).mock.results[1].value
  const resumed = vi.mocked(schedule).mock.calls.find(call => call[0] === incoming)!
  expect(resumed[3]).toBeGreaterThan(2)
  expect(resumed[5]?.resumeHeld).toBe(true)
  player.setSong(compose({ ...song.settings, bpm: 60, master: 0 }))
  expect(incoming.update).toHaveBeenCalledWith(expect.objectContaining({ bpm: 60, master: 0, seed }))
  vi.advanceTimersByTime(1200)
  expect(mode.advance).not.toHaveBeenCalled()
  vi.advanceTimersByTime(600)
  expect(mode.advance).toHaveBeenCalledOnce()
  expect(mode.advance.mock.calls[0][0].settings).toMatchObject({ bpm: 60, master: 0, seed })
  expect(player.getBeat()).toBeCloseTo(4.2)
  player.dispose()
})

it('cancels both racks on pause or seek and drops the queued song when mix is switched off', async () => {
  const player = new Player()
  const mode = mix()
  player.setMix(mode)
  await player.play(song, 29)
  const seed = player.getIncoming()!.settings.seed
  player.pause()
  vi.advanceTimersByTime(2000)
  for (const rack of vi.mocked(createRack).mock.results) expect(rack.value.disconnect).toHaveBeenCalledOnce()
  expect(mode.advance).not.toHaveBeenCalled()
  await player.play(song, player.getBeat())
  expect(mode.prepare).toHaveBeenLastCalledWith(song.settings, seed)
  player.seek(5)
  vi.advanceTimersByTime(2000)
  expect(player.getIncoming()).toBeUndefined()
  expect(mode.advance).not.toHaveBeenCalled()
  player.seek(31)
  const [active, incoming] = vi.mocked(createRack).mock.results.slice(-2).map(r => r.value)
  player.setMix(undefined)
  expect(active.fade).toHaveBeenLastCalledWith(4, .02, 1)
  vi.advanceTimersByTime(600)
  expect(incoming.disconnect).toHaveBeenCalledOnce()
  expect(mode.advance).not.toHaveBeenCalled()
  expect(player.isPlaying()).toBe(false)
  player.dispose()
})

it('honors a stop during asynchronous audio startup', async () => {
  const player = new Player()
  const starting = player.play(song, 0)
  player.pause()
  await starting
  expect(player.isPlaying()).toBe(false)
  expect(schedule).not.toHaveBeenCalled()
  player.dispose()
})

it('previews a tempo-gated 606 hat independently and follows master mute during the tail', async () => {
  const start = vi.fn()
  const ramp = vi.fn()
  vi.stubGlobal('AudioContext', class extends Clock {
    createGain() {
      return { context: this, connect() {}, disconnect() {}, gain: { value: 0, setTargetAtTime: ramp } }
    }
    createBuffer(_: number, length: number, rate: number) {
      return { duration: length / rate, getChannelData: () => new Float32Array(length) }
    }
    createBufferSource() { return { start, connect: (node: AudioNode) => node } }
  })
  const player = new Player()
  await player.previewDrum('TR-606', 46, 80, 120)
  expect(start).toHaveBeenCalledExactlyOnceWith(0)
  expect(ramp).toHaveBeenCalledWith(0, .125, expect.any(Number))
  expect(player.isPlaying()).toBe(false)
  expect(schedule).not.toHaveBeenCalled()
  vi.advanceTimersByTime(90)
  player.setSong(compose({ ...song.settings, master: 0 }))
  expect(ramp).toHaveBeenLastCalledWith(0, .09, expect.any(Number))
  player.dispose()
})

it('previews the current patch in key, fading the previous audition without starting playback', async () => {
  const fade = vi.fn()
  vi.stubGlobal('AudioContext', class extends Clock {
    createGain() {
      return { context: this, connect() {}, disconnect() {}, gain: { value: 0, setTargetAtTime: fade } }
    }
  })
  const player = new Player()
  const settings = defaultSettings()
  settings.synth = { ...defaultSynth, bank: 'Vintage', drift: 31 }
  settings.tracks.pads.octave = 1
  await player.previewVoice('pads', settings)
  const notes = vi.mocked(voice).mock.calls
  expect(notes.map(call => call[3].midi)).toEqual([62, 69])
  expect(notes[0][6]).toBe(12)
  expect(notes[0][7]?.settings).toBe(settings.synth)
  vi.advanceTimersByTime(200)
  settings.tracks.lead.voice = 10
  await player.previewVoice('lead', settings)
  expect(notes[2][6]).toBe(10)
  expect(fade).toHaveBeenCalledWith(0, .2, expect.any(Number))
  expect(player.isPlaying()).toBe(false)
  expect(schedule).not.toHaveBeenCalled()
  player.dispose()
})

it('coalesces rapid scrubbing and cancels pending playback on stop', async () => {
  const player = new Player()
  await player.play(song, 0)
  for (const beat of [1, 2, 3, 4, 5]) player.seek(beat)
  expect(player.getBeat()).toBe(5)
  expect(createRack).toHaveBeenCalledTimes(2)
  vi.advanceTimersByTime(205)
  expect(player.getBeat()).toBeCloseTo(5.2)
  player.seek(6)
  player.seek(7)
  player.pause()
  vi.advanceTimersByTime(200)
  expect(player.getBeat()).toBe(7)
  expect(player.isPlaying()).toBe(false)
  player.dispose()
})

it('refreshes only the edited track through the end of the queue, including a loop wrap', async () => {
  const player = new Player()
  player.setLoop(true)
  const settings = structuredClone(song.settings)
  settings.tracks.pads.voice = 0
  await player.play(compose(settings), 31.8)
  vi.advanceTimersByTime(45)
  const queue = vi.mocked(schedule).mock.calls
  const end = queue.at(-1)![4]
  vi.mocked(schedule).mockClear()
  const edit = structuredClone(settings)
  edit.tracks.pads.voice = 4
  player.setSong(compose(edit))
  const resumed = vi.mocked(schedule).mock.calls
  expect(resumed).toHaveLength(2)
  expect(resumed[0][3]).toBeCloseTo(31.84)
  expect(resumed[0][5]).toEqual({ stem: 'pads', resumeHeld: true, midi: expect.any(MidiPlayback) })
  expect(resumed[1][4]).toBe(end)
  expect(resumed[1][5]).toEqual({ stem: 'pads', midi: resumed[0][5]?.midi })
  expect(createRack).toHaveBeenCalledTimes(1)
  player.dispose()
})

it('replaces the current lead phrase without restarting other parts', async () => {
  const player = new Player()
  await player.play(song, 4)
  vi.advanceTimersByTime(225)
  vi.mocked(schedule).mockClear()
  const settings = structuredClone(song.settings)
  settings.leadStyle = 'Syncopated'
  player.setSong(compose(settings))
  expect(schedule).toHaveBeenCalledOnce()
  expect(vi.mocked(schedule).mock.calls[0][5]).toEqual({ stem: 'lead', resumeHeld: true, midi: expect.any(MidiPlayback) })
  expect(player.getBeat()).toBeCloseTo(4.4)
  player.dispose()
})

it('edits analog controls on held notes and changes banks without restarting pinned tracks', async () => {
  const player = new Player()
  const settings = structuredClone(song.settings)
  settings.tracks.bass.voice = 5
  await player.play(compose(settings), 4)
  vi.advanceTimersByTime(225)
  vi.mocked(schedule).mockClear()
  const rack = vi.mocked(createRack).mock.results[0].value
  const update = vi.spyOn(rack, 'update')
  const synth = { ...defaultSynth, motion: 75, drift: 20 }
  player.setSong(compose({ ...settings, synth }))
  expect(update).toHaveBeenCalledWith(expect.objectContaining({ synth }))
  expect(schedule).not.toHaveBeenCalled()
  player.setSong(compose({ ...settings, synth: { ...synth, bank: 'Original' } }))
  expect(vi.mocked(schedule).mock.calls.map(call => call[5]?.stem)).toEqual(['pulse', 'counter', 'pads', 'lead'])
  vi.mocked(schedule).mockClear()
  player.setSong(compose({ ...settings, synth: { ...synth, bank: 'Vintage' } }))
  expect(vi.mocked(schedule).mock.calls.map(call => call[5]?.stem)).toEqual(['pulse', 'counter', 'pads', 'lead'])
  expect(createRack).toHaveBeenCalledOnce()
  expect(player.getBeat()).toBeCloseTo(4.4)
  player.dispose()
})

it.each([108, 132])('schedules the incoming %i BPM song through the same audio deadline as the outgoing song', async bpm => {
  const player = new Player()
  const mode = mix()
  mode.prepare.mockImplementation(current => compose({ ...current, seed: current.seed + 1, bpm }))
  player.setMix(mode)
  await player.play(song, 28)
  const [outgoing, incoming] = vi.mocked(createRack).mock.results.map(r => r.value)
  const deadline = (rack: unknown) => {
    const [, score, zero, , until] = vi.mocked(schedule).mock.calls.findLast(call => call[0] === rack)!
    return zero + until * 60 / score.settings.bpm
  }
  vi.advanceTimersByTime(1000)
  expect(deadline(incoming)).toBeCloseTo(deadline(outgoing), 6)
  vi.advanceTimersByTime(1100)
  expect(player.getBeat()).toBeCloseTo(2.075 * bpm / 60)
  const windows = vi.mocked(schedule).mock.calls.filter(call => call[0] === incoming)
  for (let i = 1; i < windows.length; i++) expect(windows[i][3]).toBeCloseTo(windows[i - 1][4], 6)
  player.dispose()
})
