import { beforeEach, expect, it, vi } from 'vitest'
import { defaultSettings } from '../music/defaults'
import { trackIds, type Song } from '../music/types'
import type { Rack } from './rack'
import { renderAudio } from './render'
import { schedule } from './schedule'
import { voice } from './voices'

vi.mock('./voices', () => ({ voice: vi.fn() }))

const rack = { channels: Object.fromEntries(trackIds.map(id => [id, {}])) } as Rack
const song: Song = {
  settings: { ...defaultSettings(), bpm: 120 },
  totalBeats: 32,
  notes: {
    pulse: [0, 0.25, 0.5, 0.75, 1].map(beat => ({ beat, midi: 60, velocity: 1, duration: 0.2 })),
    drums: [{ beat: 0, duration: 0.2, velocity: 1, midi: 36 }],
    pads: [{ beat: 0, duration: 4, velocity: 0.5, midi: 69 }],
    counter: [], bass: [], lead: [],
  },
}

beforeEach(() => vi.clearAllMocks())

it('schedules each event once across adjacent windows at the correct audio clock time', () => {
  schedule(rack, song, 10, 0, 0.5, { stem: 'pulse' })
  schedule(rack, song, 10, 0.5, 1, { stem: 'pulse' })
  schedule(rack, song, 10, 1, 1.5, { stem: 'pulse' })
  const calls = vi.mocked(voice).mock.calls
  expect(calls.map(call => call[4])).toEqual([10, 10.125, 10.25, 10.375, 10.5])
  expect(calls.every(call => call[2] === 'pulse')).toBe(true)
  expect(calls[2][7]).toMatchObject({ seconds: .5, previous: song.notes.pulse[1], elapsed: 0 })
})

it('resumes held pitches for their remaining length without retriggering earlier drums', () => {
  schedule(rack, song, 0, 0.125, 0.25, { resumeHeld: true })
  const calls = vi.mocked(voice).mock.calls
  expect(calls.map(call => call[2])).toEqual(['pulse', 'pads'])
  expect(calls[1][4]).toBe(0.0625)
  expect(calls[1][5]).toBe(1.9375)
  expect(calls[1][7]?.elapsed).toBe(.0625)
})

it('rejects cancelled exports before allocating an offline graph', async () => {
  await expect(renderAudio(song, 'pulse', AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' })
})

it('uses the same resolved patch for a track in the mix and isolated render', () => {
  const settings = defaultSettings()
  settings.tracks.pulse.voice = 3
  const selected = { ...song, settings }
  for (const options of [{}, { stem: 'pulse' as const }]) {
    vi.mocked(voice).mockClear()
    schedule(rack, selected, 0, 0, 1, options)
    const pulses = vi.mocked(voice).mock.calls.filter(call => call[2] === 'pulse')
    expect(pulses.map(call => call[6])).toEqual([3, 3, 3, 3])
  }
})
