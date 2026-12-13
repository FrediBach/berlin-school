import { expect, it } from 'vitest'
import { parseMidi } from 'midi-file'
import { encodeMidi } from '../export/midi'
import { compose } from './compose'
import { defaultSettings } from './defaults'
import { padNames } from './drums'
import { harmony, scaleIntervals } from './harmony'
import { stream } from './random'
import { grooveIndex } from './sequence'
import { resolveStyle, styles } from './styles'
import { scales, trackIds, type Settings } from './types'
import { freshSeed, newMelody, newTrack, withSongSeed } from './variation'
import { defaultSynth, isAnalog, resolveVoice, vintageStart, voices } from './voices'

function palette(settings: Settings) {
  return trackIds.map(id => resolveVoice(settings, id))
}

it.each(trackIds)('regenerates only %s and keeps it in the same arrangement', id => {
  const settings = { ...defaultSettings(), bars: 8, soundSeed: 12345 }
  const song = compose(settings)
  const track = newTrack(song, id, 789)
  expect(track.pattern).not.toBe(settings.tracks[id].pattern)
  expect(track.voice).toBe('Auto')
  const next = { ...settings, tracks: { ...settings.tracks, [id]: track } }
  const updated = compose(next)
  expect(resolveVoice(next, id)).not.toBe(resolveVoice(settings, id))
  if (id === 'lead') expect(resolveStyle(next)).not.toBe(resolveStyle(settings))
  const events = (s: typeof song) => s.notes[id].map(n => [n.beat, n.midi])
  expect(events(updated)).not.toEqual(events(song))
  expect({ ...updated.notes, [id]: song.notes[id] }).toEqual(song.notes)
  // Library snapshots must reproduce the score after a storage round trip.
  const snapshot = JSON.stringify(next)
  expect(compose(JSON.parse(snapshot))).toEqual(updated)
  const shuffled = { ...next, soundSeed: freshSeed(next, 'voices', 555) }
  expect(resolveVoice(shuffled, id)).not.toBe(resolveVoice(next, id))
  for (const other of trackIds) {
    if (other !== id) expect(resolveVoice(next, other)).toBe(resolveVoice(settings, other))
  }
})

it.each(scales)('follows the original %s chords after regenerating every part separately', scale => {
  const settings = { ...defaultSettings(), scale, bars: 16, root: 11, swing: 100, variation: 95 }
  const chords = harmony(settings, stream(settings.seed, 0))
  let song = compose(settings)
  for (const id of trackIds) {
    const track = newTrack(song, id, 42)
    song = compose({ ...settings, tracks: { ...song.settings.tracks, [id]: track } })
    const invalid = song.notes[id].find(({ midi, beat, duration }) => {
      if (id === 'drums') return !padNames[midi]
      if (!scaleIntervals(scale).includes((midi - settings.root) % 12)) return true
      const chord = chords[Math.floor(beat / 4)]
      const interval = (midi - chord.bass) % 12
      if (id === 'bass' && beat % 4 === 0) return interval !== 0
      if (id === 'lead') {
        // Short passing notes are free to use the rest of the scale.
        return duration >= 1 && ![0, chord.third, chord.fifth].includes(interval)
      }
      return ![0, chord.third, chord.fifth, chord.color].includes(interval)
    })
    expect(invalid, id).toBeUndefined()
  }
})

it('respects pinned voices, phrasing and mix settings, including a silent track', () => {
  const settings = defaultSettings()
  settings.leadStyle = 'Echoes'
  Object.assign(settings.tracks.lead, { voice: 7, pattern: 999, octave: -1, mute: true, pan: 35, volume: 63 })
  Object.assign(settings.tracks.drums, { voice: 2, activity: 0, solo: true })
  const song = compose(settings)
  for (const id of ['lead', 'drums'] as const) {
    const track = newTrack(song, id, 0)
    expect(track.pattern).toBeGreaterThanOrEqual(1)
    expect(track.pattern).not.toBe(settings.tracks[id].pattern)
    expect(track).toEqual({ ...settings.tracks[id], pattern: track.pattern })
  }
})

it('preserves version 4 faders, score, voices and MIDI at the same seed in version 5', () => {
  const settings = defaultSettings()
  expect(settings.version).toBe(5)
  settings.tracks.pulse.volume = 0
  settings.tracks.bass.volume = 100
  settings.tracks.lead.volume = 43
  settings.tracks.lead.voice = 11
  const saved: Settings = { ...settings, version: 4, bars: 8, master: 65 }
  const snapshot = JSON.stringify(saved)
  const original = compose(saved)
  const next = withSongSeed(saved, saved.seed)
  const updated = compose(next)

  expect(JSON.stringify(original.settings)).toBe(snapshot)
  expect(next).toEqual({ ...saved, version: 5 })
  expect(palette(next)).toEqual(palette(saved))
  expect(updated.notes).toEqual(original.notes)
  expect(encodeMidi(updated)).toEqual(encodeMidi(original))
})

it('retains previous library sounds and switches banks independently of the score and kit', () => {
  const settings = defaultSettings()
  const saved: Settings = { ...settings, version: 3, synth: undefined }
  const original: Settings = { ...settings, synth: { ...defaultSynth, bank: 'Original' } }
  expect(palette(settings)).toEqual([8, 5, 5, 7, 8, 3])
  expect(palette(saved)).toEqual([3, 0, 0, 2, 3, 1])
  expect(palette({ ...original, version: 3 })).toEqual(palette(saved))
  expect(palette(original)).toEqual([3, 0, 0, 2, 3, 3])
  expect(compose(settings).notes).toEqual(compose(original).notes)
  for (const id of trackIds) {
    expect(isAnalog(id, resolveVoice(settings, id))).toBe(id !== 'drums')
    expect(isAnalog(id, resolveVoice(original, id))).toBe(false)
  }
  expect(resolveVoice(settings, 'drums')).toBe(resolveVoice(original, 'drums'))
  expect(withSongSeed(saved, 123).synth?.bank).toBe('Analog')
  expect(withSongSeed(original, 123).synth?.bank).toBe('Original')
})

it('rotates only through Vintage voices, preserving the arrangement, drum kit and MIDI programs', () => {
  const settings = defaultSettings()
  const vintage: Settings = { ...settings, synth: { ...defaultSynth, bank: 'Vintage' } }
  const song = compose(vintage)
  expect(song.notes).toEqual(compose(settings).notes)
  expect(palette(vintage)).toEqual([12, 10, 10, 12, 11, 3])
  const shuffled = { ...vintage, soundSeed: freshSeed(vintage, 'voices', settings.seed) }
  const midi = parseMidi(encodeMidi(song))
  for (const [i, id] of trackIds.entries()) {
    if (id === 'drums') continue
    const index = resolveVoice(vintage, id)
    expect(isAnalog(id, index)).toBe(true)
    const program = midi.tracks[i + 1].find(event => event.type === 'programChange')
    expect(program?.programNumber).toBe(voices[id][index].program)
    const next = resolveVoice(shuffled, id)
    expect(next).not.toBe(index)
    expect(next).toBeGreaterThanOrEqual(vintageStart)
    expect(next).toBeLessThan(voices[id].length)
    const track = newTrack(song, id, 49)
    const rotated = resolveVoice({ ...vintage, tracks: { ...settings.tracks, [id]: track } }, id)
    expect(rotated).not.toBe(index)
    expect(rotated).toBeGreaterThanOrEqual(vintageStart)
    expect(rotated).toBeLessThan(voices[id].length)
  }
})

it('changes the lead phrasing, sequencer clocks and automatic voices between consecutive songs', () => {
  let settings = defaultSettings()
  const phrases = new Set<string>()
  const rhythms = new Set<string>()
  const sounds = new Set<string>()
  for (let i = 0; i < 64; i++) {
    const seed = freshSeed(settings, 'song', 1234 + i * 997)
    const next = { ...settings, seed }
    expect(resolveStyle(next)).not.toBe(resolveStyle(settings))
    expect(grooveIndex(seed)).not.toBe(grooveIndex(settings.seed))
    for (const id of trackIds) expect(resolveVoice(next, id)).not.toBe(resolveVoice(settings, id))
    phrases.add(resolveStyle(next))
    sounds.add(palette(next).join())
    const song = compose(next)
    const start = song.sections!.find(s => s.name === 'Theme')!.start * 4
    rhythms.add(song.notes.lead.filter(n => n.beat >= start && n.beat < start + 4)
      .map(n => (n.beat - start).toFixed(3)).join())
    settings = next
  }
  expect(phrases.size).toBe(styles.length)
  expect(rhythms.size).toBeGreaterThan(24)
  expect(sounds.size).toBeGreaterThan(55)
})

it('changes only the lead notes on Melody and respects a fixed phrase style', () => {
  const settings = defaultSettings()
  const original = compose(settings)
  const next = { ...settings, ...newMelody(settings) }
  const updated = compose(next)
  expect(resolveStyle(next)).not.toBe(resolveStyle(settings))
  expect(palette(next)).toEqual(palette(settings))
  expect(updated.notes.lead).not.toEqual(original.notes.lead)
  expect({ ...updated.notes, lead: original.notes.lead }).toEqual(original.notes)
  settings.leadStyle = 'Floating'
  settings.tracks.lead.pattern = 999
  const wrapped = { ...settings, ...newMelody(settings) }
  expect(resolveStyle(wrapped)).toBe('Floating')
  expect(wrapped.tracks.lead.pattern).toBe(1)
})

it('keeps the entire score and pinned patches on Voices and maps each MIDI program to the chosen patch', () => {
  const settings = defaultSettings()
  settings.tracks.lead.voice = 2
  const variant = { ...settings, soundSeed: freshSeed(settings, 'voices', settings.seed) }
  const song = compose(variant)
  expect(song.notes).toEqual(compose(settings).notes)
  expect(resolveVoice(variant, 'lead')).toBe(2)
  const midi = parseMidi(encodeMidi(song))
  for (const [index, id] of trackIds.entries()) {
    const patch = resolveVoice(variant, id)
    if (id !== 'lead') expect(patch).not.toBe(resolveVoice(settings, id))
    const change = midi.tracks[index + 1].find(event => event.type === 'programChange')
    expect(change?.programNumber).toBe(voices[id][patch].program)
  }
})
