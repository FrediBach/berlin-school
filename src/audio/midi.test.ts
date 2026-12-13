import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defaultSettings } from '../music/defaults'
import { trackIds, type Song } from '../music/types'
import { Player } from './player'
import { createRack } from './rack'
import { schedule } from './schedule'
import { voice } from './voices'

vi.mock('./voices', () => ({ voice: vi.fn() }))
vi.mock('./rack', () => ({
  createRack: (context: AudioContext) => ({
    output: { context, connect() {}, gain: { value: 1 } }, latency: 240,
    channels: Object.fromEntries(trackIds.map(id => [id, {}])),
    update() {}, releaseVoices() {}, fade() {}, disconnect() {},
  }),
}))

class Clock {
  sampleRate = 48000
  get currentTime() { return Date.now() / 1000 }
  createChannelSplitter() { return { connect() {} } }
  createAnalyser() { return { frequencyBinCount: 512 } }
  async resume() {}
  async close() {}
}

const send = vi.fn()
const port = { id: 'studio', state: 'connected', send } as unknown as MIDIOutput
const outputs = new Map([[port.id, port]])
let player: Player
let song: Song

beforeEach(() => {
  vi.useFakeTimers({ now: 0 })
  vi.stubGlobal('AudioContext', Clock)
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('document', { hidden: false })
  player = new Player()
  player.setMidiOutputs(outputs)
  const settings = { ...defaultSettings(), bars: 8, bpm: 120 }
  settings.tracks.pads.midi = { outputId: port.id, channel: 16 }
  settings.tracks.pads.volume = 50
  song = {
    settings, totalBeats: 32,
    notes: {
      pads: [{ beat: 0, midi: 60, velocity: 1, duration: 2 }],
      drums: [{ beat: 0, midi: 36, velocity: 1, duration: .2 }],
      bass: [], pulse: [], lead: [], counter: [],
    },
  }
})

afterEach(() => {
  player.dispose()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('routes only the chosen live track, aligns with audio latency and leaves offline rendering internal', async () => {
  await player.play(song, 0)
  expect(vi.mocked(voice).mock.calls.map(call => call[2])).toEqual(['drums'])
  vi.advanceTimersByTime(1100)
  expect(send.mock.calls).toEqual([
    [[0x9f, 60, 64], expect.closeTo(30, 6)],
    [[0x8f, 60, 0], expect.closeTo(1030, 6)],
  ])
  const rack = createRack(new Clock() as unknown as AudioContext, song.settings)
  schedule(rack, song, 0, 0, 1, { stem: 'pads' })
  expect(vi.mocked(voice).mock.lastCall![2]).toBe('pads')
  expect(send).toHaveBeenCalledTimes(2)
})

it('cancels future sends on pause and releases held notes on seek and disposal', async () => {
  await player.play(song, 0)
  player.pause()
  vi.advanceTimersByTime(1200)
  expect(send).not.toHaveBeenCalled()
  await player.play(song, 0)
  vi.advanceTimersByTime(100)
  player.seek(1)
  vi.advanceTimersByTime(100)
  player.dispose()
  vi.advanceTimersByTime(1200)
  expect(send.mock.calls.map(([data]) => data[0])).toEqual([0x9f, 0x8f, 0x9f, 0x8f])
})

it('handles live channel changes, solo, mute, unplugging and switching back to the built-in voice', async () => {
  await player.play(song, 0)
  vi.advanceTimersByTime(100)
  const settings = structuredClone(song.settings)
  const edit = () => {
    player.setSong({ ...song, settings: structuredClone(settings) })
    vi.advanceTimersByTime(20)
  }
  const track = settings.tracks.pads
  track.midi!.channel = 2
  edit()
  settings.tracks.lead.solo = true
  edit()
  settings.tracks.lead.solo = false
  edit()
  track.mute = true
  edit()
  track.mute = false
  edit()
  player.setMidiOutputs(new Map())
  player.setMidiOutputs(outputs)
  vi.advanceTimersByTime(20)
  track.midi = undefined
  edit()
  expect(vi.mocked(voice).mock.lastCall![2]).toBe('pads')
  expect(send.mock.calls.map(([data]) => data[0])).toEqual([0x9f, 0x8f, 0x91, 0x81, 0x91, 0x81, 0x91, 0x81, 0x91, 0x81])
})

it('ends a retriggered pitch before the second attack without a stale note-off', async () => {
  song.notes.pads.push({ beat: 1, midi: 60, velocity: .5, duration: 3 })
  await player.play(song, 0)
  vi.advanceTimersByTime(2100)
  expect(send.mock.calls).toEqual([
    [[0x9f, 60, 64], expect.closeTo(30, 6)],
    [[0x8f, 60, 0], expect.closeTo(530, 6)],
    [[0x9f, 60, 32], expect.closeTo(530, 6)],
    [[0x8f, 60, 0], expect.closeTo(2030, 6)],
  ])
})

it('keeps the incoming MIDI part playing after a mix handoff', async () => {
  player.setMix({ prepare: () => song, advance: vi.fn() })
  song.notes.pads[0].duration = 6
  await player.play(song, 27)
  vi.advanceTimersByTime(2800)
  expect(send.mock.calls.map(([data]) => data[0])).toEqual([0x9f])
  vi.advanceTimersByTime(900)
  expect(send.mock.calls.map(([data]) => data[0])).toEqual([0x9f, 0x8f])
})
