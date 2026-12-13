import { expect, it } from 'vitest'
import { parseMidi } from 'midi-file'
import { encodeMidi } from '../export/midi'
import { compose } from './compose'
import { defaultSettings } from './defaults'
import { grooveIndex } from './sequence'
import { resolveStyle, styles } from './styles'
import { trackIds, type Settings } from './types'
import { freshSeed, newMelody, withSongSeed } from './variation'
import { defaultSynth, isAnalog, resolveVoice, voices } from './voices'

function palette(settings: Settings) {
  return trackIds.map(id => resolveVoice(settings, id))
}

it('retains previous library sounds and switches banks independently of the score and kit', () => {
  const settings = defaultSettings()
  const saved = { ...settings, synth: undefined }
  const original: Settings = { ...settings, synth: { ...defaultSynth, bank: 'Original' } }
  expect(palette(saved)).toEqual([3, 0, 0, 2, 3, 1])
  expect(palette(original)).toEqual(palette(saved))
  expect(compose(settings).notes).toEqual(compose(original).notes)
  for (const id of trackIds) {
    expect(isAnalog(id, resolveVoice(settings, id))).toBe(id !== 'drums')
    expect(isAnalog(id, resolveVoice(original, id))).toBe(false)
  }
  expect(resolveVoice(settings, 'drums')).toBe(resolveVoice(original, 'drums'))
  expect(withSongSeed(saved, 123).synth?.bank).toBe('Analog')
  expect(withSongSeed(original, 123).synth?.bank).toBe('Original')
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
    rhythms.add(compose(next).notes.lead.filter(n => n.beat < 4).map(n => n.beat).join())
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
