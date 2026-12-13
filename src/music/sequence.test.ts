import { expect, it } from 'vitest'
import { defaultSettings } from './defaults'
import type { Section } from './form'
import type { Chord } from './harmony'
import { sequence } from './sequence'

const sections: Section[] = [
  { name: 'Theme', start: 0, end: 4 },
  { name: 'Ascent', start: 4, end: 12 },
  { name: 'Return', start: 12, end: 16 },
  { name: 'Summit', start: 16, end: 24 },
  { name: 'Coda', start: 24, end: 32 },
]
const chords = Array<Chord>(32).fill({ bass: 38, third: 3, fifth: 7, color: 10 })
const settings = { ...defaultSettings(), seed: 1, bars: chords.length, variation: 100, swing: 0 }

it('holds each edit for four bars, builds on it, and recalls the theme', () => {
  const notes = sequence(settings, chords, 'pulse', () => 3, sections)
  const cycle = (bar: number) => notes.filter(n => n.beat >= bar * 4 && n.beat < bar * 4 + 2).map(n => n.midi)
  const theme = cycle(0)
  const edits = (bar: number) => cycle(bar).flatMap((midi, i) => midi === theme[i] ? [] : [i])
  expect(theme).toHaveLength(8)
  expect(cycle(3)).toEqual(theme)
  expect(edits(4)).toHaveLength(1)
  expect(cycle(7)).toEqual(cycle(4))
  expect(edits(8)).toEqual(expect.arrayContaining(edits(4)))
  expect(edits(8)).toHaveLength(2)
  expect(cycle(12)).toEqual(theme)
  expect(edits(20)).toHaveLength(4)
  expect(notes.find(n => n.beat === 80)!.duration).toBeGreaterThan(notes[0].duration)
})

it('keeps the written figure and gate at zero variation, even as the coda fades', () => {
  const steady = { ...settings, variation: 0 }
  const notes = sequence(steady, chords, 'pulse', () => 1, sections)
  const plain = sequence(steady, chords, 'pulse', () => 1, [{ name: 'Theme', start: 0, end: steady.bars }])
  const figure = (events: typeof notes) => events.map(n => [n.beat, n.duration, n.midi])
  expect(figure(notes)).toEqual(figure(plain))
  expect(notes.at(-1)!.velocity).toBeLessThan(plain.at(-1)!.velocity * .4)
})

it('enters on the next three-sixteenth tick without resetting a seven-step counter', () => {
  const clock = { ...settings, seed: 4 }
  const continuous = sequence(clock, chords, 'counter', () => 3, sections)
  const sparse = sequence(clock, chords, 'counter', bar => bar === 1 || bar === 5 ? .0001 : 0, sections)
  expect(sparse.map(n => n.beat)).toEqual([4.25, 20])
  for (const note of sparse) expect(note.midi).toBe(continuous.find(n => n.beat === note.beat)!.midi)
})

it('keeps the bass rooted on downbeats as the figure and density change', () => {
  const line = (energy: number) => sequence(settings, chords, 'bass', () => energy, sections)
  const dense = line(3)
  expect(line(.2).length).toBeLessThan(dense.length)
  expect(dense.filter(n => n.beat % 4 === 0).map(n => n.midi)).toEqual(chords.map(c => c.bass))
  expect(dense.every((n, i) => n.beat + n.duration <= (dense[i + 1]?.beat ?? settings.bars * 4))).toBe(true)
})

it('transposes a pulse down to the subtonic without an octave jump', () => {
  const d = chords[0]
  const c = { ...d, bass: 36, third: 4 }
  const notes = sequence({ ...defaultSettings(), bars: 2, variation: 0 }, [d, c], 'pulse', () => 3,
    [{ name: 'Theme', start: 0, end: 2 }])
  const first = notes.filter(n => n.beat < 4).map(n => n.midi)
  const second = notes.filter(n => n.beat >= 4).map(n => n.midi)
  expect(second.length).toBeGreaterThan(1)
  expect(second.every((pitch, i) => [1, 2].includes(first[i] - pitch))).toBe(true)
})
