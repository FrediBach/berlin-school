import { expect, it } from 'vitest'
import { defaultSettings } from '../music/defaults'
import { trackIds } from '../music/types'
import { resolveVoice, voices } from '../music/voices'
import { trackGain } from './balance'

// Loudest and quietest patches in the first four bars of Nachtfahrt's Summit
// before compensation. The same phrase has a different range on each part.
it.each([
  ['pulse', 5, 10, 4.3],
  ['counter', 8, 6, 5.2],
  ['bass', 12, 11, 3.9],
  ['pads', 7, 4, 2.8],
  ['lead', 11, 2, 2.3],
  ['drums', 5, 6, 3.5],
] as const)('narrows the measured %s level gap without moving the fader', (id, loud, quiet, gapDb) => {
  const settings = defaultSettings()
  const track = settings.tracks[id]
  const volume = track.volume
  track.voice = loud
  const loudGain = trackGain(settings, id)
  track.voice = quiet
  const quietGain = trackGain(settings, id)
  expect(Math.abs(gapDb + 20 * Math.log10(loudGain / quietGain))).toBeLessThan(gapDb)
  expect(track.volume).toBe(volume)
})

it.each(trackIds)('keeps %s trims within 3 dB and leaves older songs at their original gain', id => {
  const settings = defaultSettings()
  const track = settings.tracks[id]
  const fader = (track.volume / 100) ** 1.5
  for (const seed of [481516, 9406]) {
    settings.seed = seed
    for (const voice of voices[id].keys()) {
      track.voice = voice
      expect(trackGain({ ...settings, version: 4 }, id)).toBe(fader)
      const gain = trackGain(settings, id)
      expect(Math.abs(20 * Math.log10(gain / fader))).toBeLessThanOrEqual(3.000001)
      expect(trackGain(settings, id, id)).toBe(gain)
    }
  }
})

it('blends the short and sustained Counter levels as the groove speeds up', () => {
  const settings = { ...defaultSettings(), seed: 108 }
  settings.tracks.counter.voice = 3 // Reed Organ
  const level = (bpm: number) => trackGain({ ...settings, bpm }, 'counter')
  expect(level(60)).toBeLessThan(level(100))
  expect(level(100)).toBeLessThan(level(160))
  expect(level(100)).toBeCloseTo(level(101), 2)
})

it('follows the resolved Auto patch and scales it with the original fader curve', () => {
  const settings = defaultSettings()
  const track = settings.tracks.counter
  track.volume = 100
  const first = trackGain(settings, 'counter')
  track.voiceOffset = 1
  const second = trackGain(settings, 'counter')
  expect(second).not.toBe(first)
  track.voice = resolveVoice(settings, 'counter')
  expect(trackGain(settings, 'counter')).toBe(second)
  track.volume = 40
  expect(trackGain(settings, 'counter')).toBeCloseTo(second * .4 ** 1.5)
})

it('honours mute and solo in the mix, and silent volume and activity even in stems', () => {
  const settings = defaultSettings()
  const track = settings.tracks.bass
  const gain = trackGain(settings, 'bass')
  settings.tracks.drums.solo = true
  expect(trackGain(settings, 'bass')).toBe(0)
  track.solo = true
  expect(trackGain(settings, 'bass')).toBe(gain)
  track.mute = true
  expect(trackGain(settings, 'bass')).toBe(0)
  expect(trackGain(settings, 'bass', 'bass')).toBe(gain)
  expect(trackGain(settings, 'bass', 'drums')).toBe(0)
  track.volume = 0
  expect(trackGain(settings, 'bass', 'bass')).toBe(0)
  track.volume = 100
  track.activity = 0
  expect(trackGain(settings, 'bass', 'bass')).toBe(0)
})
