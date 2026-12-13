import { expect, it } from 'vitest'
import { defaultSettings } from './defaults'
import { harmony, scaleIntervals, type Chord } from './harmony'
import { lead } from './lead'
import { stream } from './random'
import { styles, type Style } from './styles'
import { scales, type Note } from './types'

function line(leadStyle: Style, seed = 42, variation = 45, energy = 1.2) {
  const settings = { ...defaultSettings(), leadStyle, seed, variation, bars: 16 }
  const tonic: Chord = { bass: 38, third: 3, fifth: 7, color: 10 }
  return lead(settings, Array(settings.bars).fill(tonic), () => energy)
}

it.each(styles)('%s lines stay monophonic, stay in scale and resolve to the tonic', style => {
  for (const [i, scale] of scales.entries()) {
    const settings = { ...defaultSettings(), leadStyle: style, scale, root: i, seed: 12345 + i, swing: 100, variation: 100, bars: 16 }
    const chords = harmony(settings, stream(settings.seed, 0))
    const notes = lead(settings, chords, () => 3)
    expect(notes[0].beat).toBeLessThan(4)
    expect(notes.at(-1)!.midi % 12).toBe(settings.root)
    const badNote = notes.find(({ midi, beat, duration, velocity }, i) =>
      !scaleIntervals(scale).includes((midi - settings.root) % 12)
      || !(velocity > 0 && velocity <= 1 && duration > 0)
      || beat + duration > (notes[i + 1]?.beat ?? settings.bars * 4))
    expect(badNote).toBeUndefined()
  }
})

it('changes the opening rhythm and contour across seeds, even over a single chord', () => {
  for (const style of styles) {
    const openings = new Set<string>()
    for (let seed = 1; seed <= 48; seed++) {
      const notes = line(style, seed).filter(n => n.beat < 16)
      openings.add(JSON.stringify(notes.map(n => [n.beat, n.midi - notes[0].midi])))
    }
    expect(openings.size, style).toBeGreaterThan(40)
  }
})

it('separates the styles in note density, phrasing, attack placement and interval size', () => {
  const sample = (style: Style) => Array.from({ length: 12 }, (_, i) => line(style, i + 1)).flat()
  const average = (notes: Note[], value: (n: Note, i: number) => number) =>
    notes.reduce((sum, n, i) => sum + value(n, i), 0) / notes.length
  const leaps = (notes: Note[]) => average(notes, (n, i) => Math.abs(n.midi - (notes[i - 1]?.midi ?? n.midi)))
  expect(sample('Cascading').length).toBeGreaterThan(2 * sample('Floating').length)
  expect(average(sample('Lyrical'), n => n.duration)).toBeGreaterThan(average(sample('Angular'), n => n.duration))
  expect(average(sample('Syncopated'), n => Number(n.beat % 1 !== 0))).toBeGreaterThan(0.65)
  expect(leaps(sample('Angular'))).toBeGreaterThan(leaps(sample('Cascading')))
})

it('answers with a softer echo and returns to the hook after eight bars', () => {
  const notes = line('Echoes', 87)
  const call = notes.filter(n => n.beat < 4)
  const reply = notes.filter(n => n.beat >= 4 && n.beat < 8)
  expect(reply.length).toEqual(call.length)
  for (const [i, n] of call.entries()) {
    expect(reply[i].beat).toBeCloseTo(n.beat + 4)
    expect(reply[i].midi).toBe(n.midi)
    expect(reply[i].velocity).toBeLessThan(n.velocity)
  }
  const phrase = line('Lyrical', 42, 0)
  const opening = phrase.filter(n => n.beat < 8)
  const reprise = phrase.filter(n => n.beat >= 32 && n.beat < 40)
  expect(reprise.map(n => n.midi)).toEqual(opening.map(n => n.midi))
  expect(reprise.map(n => n.beat)).toEqual(opening.map(n => n.beat + 32))
})

it('honors rests, energy, swing and octave without reshuffling pitches', () => {
  expect(line('Floating', 10, 100, 0)).toEqual([])
  expect(line('Cascading', 19, 50, 0.1).length).toBeLessThan(line('Cascading', 19, 50).length)
  const settings = defaultSettings()
  settings.leadStyle = 'Syncopated'
  settings.swing = 0
  const chords = harmony(settings, stream(settings.seed, 0))
  const straight = lead(settings, chords, () => 1)
  settings.tracks.lead.octave = -1
  settings.swing = 100
  const swung = lead(settings, chords, () => 1)
  expect(swung.map(n => n.midi)).toEqual(straight.map(n => n.midi - 12))
  for (const [i, n] of straight.entries()) {
    expect(swung[i].beat).toBeCloseTo(n.beat % 0.5 ? n.beat + 1 / 12 : n.beat)
  }
})

it('gives the sequencers full bars between phrases and fills them at high activity', () => {
  const bars = (notes: Note[]) => new Set(notes.map(n => Math.floor(n.beat / 4)))
  for (const style of styles) {
    const quieter = bars(line(style, 42, 45, 0.83))
    const fuller = bars(line(style, 42, 45, 2))
    expect(quieter.has(0) && quieter.has(8) && quieter.has(15), style).toBe(true)
    expect(quieter.size, style).toBeLessThan(fuller.size)
    expect(fuller.size).toBe(16)
  }
})
