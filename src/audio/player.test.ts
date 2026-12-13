import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { compose } from '../music/compose'
import { defaultSettings } from '../music/defaults'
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
  get currentTime() { return Date.now() / 1000 }
  createChannelSplitter() { return { connect() {} } }
  createAnalyser() { return {} }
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
