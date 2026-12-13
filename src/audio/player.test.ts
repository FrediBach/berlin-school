import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { compose } from '../music/compose'
import { defaultSettings } from '../music/defaults'
import { defaultSynth } from '../music/voices'
import { Player } from './player'
import { createRack } from './rack'
import { schedule } from './schedule'

vi.mock('./schedule', () => ({ schedule: vi.fn() }))
vi.mock('./rack', () => ({
  createRack: vi.fn((context: AudioContext) => ({
    output: { context, connect() {} }, update() {}, releaseVoices() {}, fade() {}, disconnect() {},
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

it('honors a stop during asynchronous audio startup', async () => {
  const player = new Player()
  const starting = player.play(song, 0)
  player.pause()
  await starting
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
  expect(resumed[0][5]).toEqual({ stem: 'pads', resumeHeld: true })
  expect(resumed[1][4]).toBe(end)
  expect(resumed[1][5]).toEqual({ stem: 'pads' })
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
  expect(vi.mocked(schedule).mock.calls[0][5]).toEqual({ stem: 'lead', resumeHeld: true })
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
  expect(createRack).toHaveBeenCalledOnce()
  expect(player.getBeat()).toBeCloseTo(4.4)
  player.dispose()
})
