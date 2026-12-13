import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { compose } from './compose'
import { defaultSettings } from './defaults'
import { directions, scales, trackIds, type Scale } from './types'

const pitchClasses: Record<Scale, number[]> = {
  Minor: [0, 2, 3, 5, 7, 8, 10],
  Major: [0, 2, 4, 5, 7, 9, 11],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Phrygian: [0, 1, 3, 5, 7, 8, 10],
  Mixolydian: [0, 2, 4, 5, 7, 9, 10],
  Pentatonic: [0, 3, 5, 7, 10],
  'Harmonic minor': [0, 2, 3, 5, 7, 8, 11],
}

describe('compose', () => {
  it('reconstructs a song from a seed, independent of playback and mix settings', () => {
    const settings = defaultSettings()
    const song = compose(settings)
    const remix = defaultSettings()
    remix.tracks.drums.mute = true
    remix.tracks.bass.solo = true
    remix.tracks.pulse.pan = 95
    remix.master = 20
    remix.reverb = 75
    remix.bpm = 123
    expect(compose(remix).notes).toEqual(song.notes)
    expect(compose({ ...settings, seed: 14723 }).notes).not.toEqual(song.notes)
    expect(song.totalBeats).toBe(256)
    expect(song.sections).toEqual(compose(remix).sections)
    expect(song.notes.pads[0].beat).toBe(0)
    expect(song.notes.pulse[0].beat).toBeLessThan(song.notes.bass[0].beat)
    expect(song.notes.bass[0].beat).toBeLessThan(song.notes.counter[0].beat)
    expect(song.notes.counter[0].beat).toBeLessThan(song.notes.lead[0].beat)
  })

  it.each([
    [1, '78c214a6bf77888952678c2bdd24a18cacff021f0481b64fc9f4705de6648631'],
    [2, '739a0053c22f453f34bdded5f1e10dbf6f7578bf3307645d2c3591343fc1b972'],
    [3, '5747248181a45a0c81b64e219a36dc52a42992f6aa03bedf4bc7412daab9fe72'],
  ] as const)('reconstructs the original version %i Nachtfahrt score', (version, digest) => {
    const song = compose({ ...defaultSettings(), version })
    if (version < 3) {
      expect(song.sections).toBeUndefined()
      for (const id of trackIds) expect(song.notes[id][0].beat).toBeLessThan(4)
    } else expect(song.sections).toEqual(compose(defaultSettings()).sections)
    expect(createHash('sha256').update(JSON.stringify(song.notes)).digest('hex')).toBe(digest)
  })

  it.each(scales)('keeps %s scores in key, sorted and safe for MIDI', scale => {
    for (let root = 0; root < 12; root++) {
      const settings = defaultSettings()
      settings.root = root
      settings.scale = scale
      settings.seed = root + 1
      settings.bars = 16
      settings.variation = [0, 50, 100][root % 3]
      settings.swing = 100
      settings.density = 100
      for (const track of Object.values(settings.tracks)) {
        track.octave = root % 3 - 1
        track.activity = 100
        track.direction = directions[root % directions.length]
        track.steps = root % 2 ? 3 : 16
      }
      const song = compose(settings)
      for (const id of trackIds) {
        const notes = song.notes[id]
        const allowed = id === 'drums'
          ? [36, 37, 38, 39, 42, 45, 46, 47, 49, 50, 56, 62, 63, 64, 70, 73, 75]
          : pitchClasses[scale]
        const ends = new Map<number, number>()
        const invalid = notes.find(({ beat, midi, duration, velocity }, i) => {
          const previousEnd = ends.get(midi) ?? 0
          ends.set(midi, beat + duration)
          return !allowed.includes(id === 'drums' ? midi : (midi - root) % 12)
            || !(velocity > 0 && velocity <= 1 && midi >= 0 && midi <= 127)
            || !(beat >= previousEnd && duration > 0 && beat + duration <= song.totalBeats)
            || (i > 0 && beat < notes[i - 1].beat)
        })
        expect(invalid, id + ' with root ' + root).toBeUndefined()
      }
    }
  })

  it('supports sparse arrangements, silent tracks and isolated motif edits', () => {
    const settings = defaultSettings()
    const full = compose(settings)
    const sparse = compose({ ...settings, density: 0 })
    for (const id of trackIds) {
      expect(sparse.notes[id].length).toBeLessThan(full.notes[id].length)
    }
    settings.tracks.counter.steps = 11
    settings.tracks.counter.direction = 'Pendulum'
    const changed = compose(settings)
    expect(changed.notes.counter).not.toEqual(full.notes.counter)
    for (const id of trackIds) {
      if (id !== 'counter') expect(changed.notes[id]).toEqual(full.notes[id])
      settings.tracks[id].activity = 0
    }
    expect(Object.values(compose(settings).notes).flat()).toEqual([])
  })

  it.each(trackIds)('regenerates only the %s pattern and can restore the original', id => {
    const settings = defaultSettings()
    const original = compose(settings).notes
    settings.tracks[id].pattern++
    const next = compose(settings).notes
    expect(next[id]).not.toEqual(original[id])
    expect({ ...next, [id]: original[id] }).toEqual(original)
    settings.tracks[id].pattern--
    expect(compose(settings).notes).toEqual(original)
  })

  it('applies sixteenth-note swing while retaining downbeats and score length', () => {
    const settings = { ...defaultSettings(), swing: 0, bars: 8 }
    const straight = compose(settings)
    const swung = compose({ ...settings, swing: 100 })
    expect(swung.totalBeats).toBe(32)
    for (const id of ['pulse', 'counter', 'drums'] as const) {
      straight.notes[id].forEach(({ beat }, i) => {
        const expected = beat % 0.5 === 0 ? beat : beat + 1 / 12
        expect(swung.notes[id][i].beat).toBeCloseTo(expected)
      })
    }
  })
})
