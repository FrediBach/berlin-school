import { expect, it } from 'vitest'
import { defaultSettings } from './defaults'
import { arrange, type Section } from './form'
import { harmony, scaleIntervals, type Chord } from './harmony'
import { lead } from './lead'
import { stream } from './random'
import { styles, type Style } from './styles'
import { scales, type Note } from './types'

const tonic: Chord = { bass: 38, third: 3, fifth: 7, color: 10 }

function legacyLine(leadStyle: Style, seed = 42, variation = 45, energy = 1.2) {
  const settings = { ...defaultSettings(), version: 2 as const, leadStyle, seed, variation, bars: 16 }
  return lead(settings, Array(settings.bars).fill(tonic), () => energy)
}

// Hold the harmony steady to hear changes in the motif itself.
function line(leadStyle: Style, seed = 42, variation = 45, energy = 1.2, bars = 16) {
  const settings = { ...defaultSettings(), leadStyle, seed, variation, bars, swing: 0 }
  const sections = arrange(settings)!
  const notes = lead(settings, Array(bars).fill(tonic), () => energy)
  const phrase = (name: Section['name']) => {
    const { start, end } = sections.find(section => section.name === name)!
    return notes.filter(n => n.beat >= start * 4 && n.beat < Math.min(end, start + 2) * 4)
      .map(n => ({ ...n, beat: n.beat - start * 4 }))
  }
  return { notes, phrase }
}

it.each(styles)('%s lines stay monophonic, stay in scale and resolve to the tonic', style => {
  for (const [i, scale] of scales.entries()) {
    const settings = { ...defaultSettings(), leadStyle: style, scale, root: i, seed: 12345 + i, swing: 100, variation: 100, bars: 16 }
    const chords = harmony(settings, stream(settings.seed, 0))
    const notes = lead(settings, chords, () => 3)
    const theme = arrange(settings)!.find(section => section.name === 'Theme')!
    expect(Math.floor(notes[0].beat / 4)).toBe(theme.start)
    expect(notes.at(-1)!.midi % 12).toBe(settings.root)
    const badNote = notes.find(({ midi, beat, duration, velocity }, i) =>
      !scaleIntervals(scale).includes((midi - settings.root) % 12)
      || !(velocity > 0 && velocity <= 1 && duration > 0)
      || beat + duration > (notes[i + 1]?.beat ?? settings.bars * 4))
    expect(badNote).toBeUndefined()
  }
})

it('preserves the varied openings of version 2 scores', () => {
  for (const style of styles) {
    const openings = new Set<string>()
    for (let seed = 1; seed <= 48; seed++) {
      const notes = legacyLine(style, seed).filter(n => n.beat < 16)
      openings.add(JSON.stringify(notes.map(n => [n.beat, n.midi - notes[0].midi])))
    }
    expect(openings.size, style).toBeGreaterThan(40)
  }
})

it('separates the styles in note density, phrasing, attack placement and interval size', () => {
  const sample = (style: Style) => Array.from({ length: 12 }, (_, i) => line(style, i + 1).notes).flat()
  const average = (notes: Note[], value: (n: Note, i: number) => number) =>
    notes.reduce((sum, n, i) => sum + value(n, i), 0) / notes.length
  const leaps = (notes: Note[]) => average(notes, (n, i) => Math.abs(n.midi - (notes[i - 1]?.midi ?? n.midi)))
  expect(sample('Cascading').length).toBeGreaterThan(2 * sample('Floating').length)
  expect(average(sample('Lyrical'), n => n.duration)).toBeGreaterThan(average(sample('Angular'), n => n.duration))
  expect(average(sample('Syncopated'), n => Number(n.beat % 1 !== 0))).toBeGreaterThan(0.65)
  expect(leaps(sample('Angular'))).toBeGreaterThan(leaps(sample('Cascading')))
})

it('answers with a softer echo one bar later', () => {
  const notes = line('Echoes', 87).phrase('Theme')
  const call = notes.filter(n => n.beat < 4)
  const reply = notes.filter(n => n.beat >= 4 && n.beat < 8)
  expect(reply.length).toEqual(call.length)
  for (const [i, n] of call.entries()) {
    expect(reply[i].beat).toBeCloseTo(n.beat + 4)
    expect(reply[i].midi).toBe(n.midi)
    expect(reply[i].velocity).toBeLessThan(n.velocity)
  }
})

it('returns to the hook after eight bars in version 2 scores', () => {
  const phrase = legacyLine('Lyrical', 42, 0)
  const opening = phrase.filter(n => n.beat < 8)
  const reprise = phrase.filter(n => n.beat >= 32 && n.beat < 40)
  expect(reprise.map(n => n.midi)).toEqual(opening.map(n => n.midi))
  expect(reprise.map(n => n.beat)).toEqual(opening.map(n => n.beat + 32))
})

it.each(styles)('%s develops a single call, then restates the complete theme', style => {
  for (const bars of [8, 16, 32, 64, 96, 128]) {
    const { phrase } = line(style, 42, 100, 2, bars)
    const theme = phrase('Theme')
    const call = theme.filter(n => n.beat < 4)
    expect(phrase('Prelude')).toEqual([])
    expect(phrase('Return')).toEqual(theme)
    expect(phrase('Summit')[0].midi).toBeGreaterThan(theme[0].midi)
    const drift = phrase('Drift')
    expect(drift.map(n => n.beat)).toEqual(call.map(n => n.beat * 2).filter(beat => beat < (bars === 8 ? 4 : 8)))
    expect(drift[0].velocity).toBeLessThan(call[0].velocity)
    if (bars > 8) {
      expect(phrase('Pulse')).toEqual([])
      expect(phrase('Ascent')[0].midi).toBeGreaterThanOrEqual(theme[0].midi)
    }
  }
})

it('develops the answers as variation rises while preserving the original statement and its rests', () => {
  const steady = line('Cascading', 17, 0, .78, 64)
  const varied = line('Cascading', 17, 100, .78, 64)
  expect(varied.notes).not.toEqual(steady.notes)
  expect(varied.phrase('Theme')).toEqual(steady.phrase('Theme'))
  expect(varied.phrase('Return')).toEqual(varied.phrase('Theme'))
})

it('leaves room for the sequencers between phrases at lower lead activity', () => {
  const soundingBars = (notes: Note[]) => new Set(notes.map(n => Math.floor(n.beat / 4)))
  for (const style of styles) {
    const quieter = soundingBars(line(style, 42, 45, .83, 64).notes)
    const fuller = soundingBars(line(style, 42, 45, 2, 64).notes)
    expect(quieter.size, style).toBeLessThan(fuller.size)
    expect([...quieter].every(bar => fuller.has(bar)), style).toBe(true)
  }
})

it('honors rests, energy, swing and octave without reshuffling pitches', () => {
  expect(line('Floating', 10, 100, 0).notes).toEqual([])
  expect(line('Cascading', 19, 50, 0.1).notes.length).toBeLessThan(line('Cascading', 19, 50).notes.length)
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

it('retains the activity-dependent rests in version 2 scores', () => {
  const bars = (notes: Note[]) => new Set(notes.map(n => Math.floor(n.beat / 4)))
  for (const style of styles) {
    const quieter = bars(legacyLine(style, 42, 45, 0.83))
    const fuller = bars(legacyLine(style, 42, 45, 2))
    expect(quieter.has(0) && quieter.has(8) && quieter.has(15), style).toBe(true)
    expect(quieter.size, style).toBeLessThan(fuller.size)
    expect(fuller.size).toBe(16)
  }
})
