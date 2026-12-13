import { expect, it } from 'vitest'
import { compose } from './compose'
import { defaultSettings } from './defaults'
import { arrange, type Section } from './form'
import { harmony } from './harmony'
import { stream } from './random'
import { trackIds, type TrackId } from './types'

const lengths = [8, 16, 32, 64, 96, 128]

it.each(lengths)('fits different seeded paths to %i bars without splitting phrases', bars => {
  const paths = new Set<string>()
  for (let seed = 1; seed <= 32; seed++) {
    const settings = { ...defaultSettings(), seed, bars }
    const sections = arrange(settings)!
    const unit = bars === 8 ? 1 : bars <= 32 ? 2 : 4
    expect(sections[0]).toMatchObject({ name: 'Prelude', start: 0 })
    expect(sections.at(-1)).toMatchObject({ name: 'Coda', end: bars })
    expect(sections.every((s, i) => s.end > s.start && s.end % unit === 0
      && s.start === (i ? sections[i - 1].end : 0))).toBe(true)
    paths.add(sections.map(s => s.name).join())
    expect(arrange({ ...settings, variation: 100, density: 0, soundSeed: 22 })).toEqual(sections)
  }
  expect(paths.size).toBeGreaterThan(1)
})

it.each(lengths)('makes space for a break, a recognizable return and a tonic ending in %i bars', bars => {
  const settings = { ...defaultSettings(), bars }
  const { notes, sections } = compose(settings)
  const section = (name: Section['name']) => sections!.find(s => s.name === name)!
  const sounding = (id: TrackId, start: number, end: number) =>
    notes[id].filter(n => n.beat < end * 4 && n.beat + n.duration > start * 4)
  const drift = section('Drift')
  const reprise = section('Return')
  const theme = section('Theme')
  for (const id of trackIds) expect(notes[id].length).toBeGreaterThan(0)
  for (const id of ['bass', 'counter', 'drums'] as const) {
    expect(sounding(id, drift.start, drift.end)).toEqual([])
  }
  expect(sounding('pulse', drift.start, drift.start + 1)).toEqual([])
  expect(sounding('pads', drift.start, drift.start + 1).length).toBeGreaterThan(0)
  const hook = (bar: number) => sounding('lead', bar, bar + 2).map(n => [n.midi, (n.beat - bar * 4).toFixed(4)])
  expect(hook(theme.start).length).toBeGreaterThan(0)
  expect(hook(reprise.start)).toEqual(hook(theme.start))
  expect(sounding('bass', reprise.start, reprise.start + 1)).toEqual([])
  expect(sounding('counter', reprise.start, reprise.start + 1).length).toBeGreaterThan(0)
  expect(notes.lead.at(-1)!.midi % 12).toBe(settings.root)
  expect(notes.pulse.at(-1)!.beat).toBeLessThan((bars - 1) * 4)
})

it('stretches the pedal at low variation and increases harmonic motion at the peak', () => {
  const settings = defaultSettings()
  const sections = arrange(settings)!
  const roots = (name: Section['name'], variation: number) => {
    const section = sections.find(s => s.name === name)!
    const chords = harmony({ ...settings, variation }, stream(settings.seed, 0))
    return chords.slice(section.start, section.end).map(chord => chord.bass)
  }
  expect(new Set(roots('Pulse', 0)).size).toBe(1)
  const changes = (degrees: number[]) => degrees.filter((n, i) => i && degrees[i - 1] !== n).length
  expect(changes(roots('Summit', 80))).toBeGreaterThan(changes(roots('Summit', 10)))
  expect(roots('Coda', 45).at(-1)! % 12).toBe(settings.root)
})

it('ties common tones but releases the pads before a rest and sustains the sparse drift', () => {
  const { notes, sections } = compose({ ...defaultSettings(), bars: 16 })
  const ascent = sections!.find(s => s.name === 'Ascent')!
  expect(notes.pads.some(n => n.beat < (ascent.start + 1) * 4 && n.beat + n.duration > ascent.start * 4)).toBe(false)
  const sparse = compose({ ...defaultSettings(), seed: 3, density: 0, variation: 100 })
  const drift = sparse.sections!.find(s => s.name === 'Drift')!
  for (let bar = drift.start; bar < drift.end; bar++) {
    expect(sparse.notes.pads.some(n => n.beat <= bar * 4 && n.beat + n.duration >= bar * 4 + 3.5)).toBe(true)
  }
  const opening = compose(defaultSettings()).notes.pads
  expect(opening[0].duration).toBeGreaterThan(8)
})

it.each(lengths)('fits each selected form to %i bars and scores its breaks', bars => {
  for (const form of ['Slow build', 'Twin peaks', 'Ambient'] as const) {
    const settings = { ...defaultSettings(), bars, form }
    const { sections, notes } = compose(settings)
    expect(sections).toEqual(arrange(settings))
    const names = sections!.map(s => s.name)
    expect(names.filter(n => n === 'Summit')).toHaveLength(form === 'Ambient' ? 0 : form === 'Twin peaks' ? 2 : 1)
    expect(names.filter(n => n === 'Drift')).toHaveLength(form === 'Ambient' ? 2 : form === 'Twin peaks' ? 1 : 0)
    let cursor = 0
    for (const { name, start, end } of sections!) {
      expect(start).toBe(cursor)
      expect(end).toBeGreaterThan(start)
      expect(end % (bars === 8 ? 1 : bars <= 32 ? 2 : 4)).toBe(0)
      if (name === 'Drift') {
        expect(notes.bass.some(n => n.beat >= start * 4 && n.beat < end * 4)).toBe(false)
      }
      cursor = end
    }
    expect(cursor).toBe(bars)
  }
})
