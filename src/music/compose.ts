import { classicLead, classicSequence } from './classic'
import { drumPattern } from './drums'
import { arrange, levels, type Section } from './form'
import { lead } from './lead'
import { sequence } from './sequence'
import { onset } from './rhythm'
import { patternSeed, stream } from './random'
import { harmony, register, type Chord } from './harmony'
import { trackIds, type Note, type Settings, type Song, type TrackId } from './types'

// The first two engines split every song into eight equal blocks.
const legacy: Record<TrackId, number[]> = {
  pulse:   [1, 1.04, 1.1, 0.94, 0.62, 1, 1.24, 0.87],
  counter: [0.8, 0.61, 1, 1.15, 0.2, 1.08, 1.25, 0.68],
  bass:    [1, 0.88, 1.08, 1, 0.55, 1, 1.2, 0.86],
  pads:    [1, 0.8, 0.86, 1, 1.2, 0.8, 1, 1.1],
  lead:    [0.83, 0.45, 0.85, 1.1, 0.93, 0.75, 1.25, 0.92],
  drums:   [0.9, 0.7, 1, 1.1, 0.18, 0.94, 1.24, 0.65],
}

function pads(settings: Settings, chords: Chord[], energyAt: (bar: number) => number, sections?: Section[]) {
  const notes: Note[] = []
  const voicing = stream(patternSeed(settings, 'pads'), 6)
  const classic = settings.version === 1
  const base = classic ? 50 : 45 + Math.floor(voicing() * 10)
  const spread = classic ? 0 : Math.floor(voicing() * 3)
  const roll = classic || voicing() < .5 ? 0 : .04 + voicing() * .14
  let held = new Map<number, Note>()
  for (let bar = 0; bar < settings.bars; bar++) {
    const energy = energyAt(bar)
    if (!energy) {
      held.clear()
      continue
    }
    const section = sections?.find(s => bar >= s.start && bar < s.end)
    const { bass, third, fifth, color } = chords[bar]
    const opening = section?.name === 'Prelude' && bar === 0
    const chordLength = energy > 1.45 ? 1 : opening ? 2 : 4
    let end = bar + 1
    while (end < settings.bars && chords[end] === chords[bar] && end - bar < chordLength) end++
    const voices = [0, fifth]
    if (energy > 0.42 && !opening) voices.push(third)
    if (energy > 0.91 && !opening) voices.push(color + 12)
    // Shift the inversion window, leaving the extension above the triad.
    const low = classic
      ? (settings.tracks.pads.pattern === 1 ? 50 : 46 + Math.floor(voicing() * 10))
      : section ? base : base + Math.round((voicing() - .5) * settings.variation * .08)
    const span = (end - bar) * 4
    const gate = span * Math.min(0.99, 0.63 + energy * 0.37)
    // Keep an exposed pad sounding even at minimum Density.
    const duration = section ? Math.max(span - .5, gate) : gate
    const next = new Map<number, Note>()
    for (const [i, interval] of voices.entries()) {
      const lift = interval >= 12 || (spread === 1 && i === 1) || (spread === 2 && i === 2)
        || (section?.name === 'Drift' && i === 1)
      const delay = i * roll
      const note = {
        beat: bar * 4 + delay,
        duration: duration - delay,
        midi: register(bass + interval, lift ? low + 12 : low) + 12 * settings.tracks.pads.octave,
        velocity: interval >= 12 ? 0.55 : Math.min(0.76, 0.54 + energy * 0.15),
      }
      // Sustain common tones while the other voices move around them.
      const previous = section && bar > section.start && chordLength > 1 && held.get(note.midi)
      if (previous) {
        previous.duration = note.beat + note.duration - previous.beat
        next.set(note.midi, previous)
      } else {
        notes.push(note)
        next.set(note.midi, note)
      }
    }
    held = next
    bar = end - 1
  }
  return notes
}

function classicDrums(settings: Settings, energyAt: (bar: number) => number) {
  const notes: Note[] = []
  const random = stream(patternSeed(settings, 'drums'), 5)
  const pattern = Array.from({ length: settings.tracks.drums.steps }, (_, i) => ({
    kick: i === 0 ? 0.14 : random() / (i % 4 === 0 ? 0.88 : 0.04),
    snare: i % 8 === 4 ? random() / 0.96 : Infinity,
    hat: random() / (i % 4 === 2 ? 1.14 : i % 2 ? 0.18 : 0.37),
    open: i % 4 === 2 && random() < 0.24,
  }))
  for (let bar = 0; bar < settings.bars; bar++) {
    const energy = energyAt(bar)
    const fill = stream(patternSeed(settings, 'drums'), 5, bar)
    for (let i = 0; i < 16; i++) {
      if (!energy || (bar === settings.bars - 1 && i >= 8)) break
      const step = bar * 16 + i
      const { kick, snare, hat, open } = pattern[step % pattern.length]
      const beat = onset(settings, step)
      const ghost = fill() < settings.variation * (bar % 4 === 3 && i > 11 ? 0.007 : 0.0008) * energy
      const accent = fill() * 0.11
      if (kick < energy) notes.push({ beat, midi: 36, duration: 0.15, velocity: 0.72 + accent })
      if (snare < energy || ghost) notes.push({ beat, midi: 38, duration: 0.15, velocity: (ghost ? 0.26 : 0.53) + accent })
      if (hat < energy) notes.push({ beat, midi: open ? 46 : 42, duration: 0.15, velocity: (open ? 0.44 : 0.31) + accent })
    }
  }
  return notes
}

function score(settings: Settings) {
  const sections = arrange(settings)
  const chords = harmony(settings, stream(settings.seed, 0), sections)
  const dynamics = sections?.flatMap(s => Array.from({ length: s.end - s.start }, (_, i) => levels(s, s.start + i)))
  return { sections, chords, dynamics }
}

export function composeTrack(settings: Settings, id: TrackId, { chords, sections, dynamics } = score(settings)) {
  const energy = (bar: number) => {
    const level = dynamics ? dynamics[bar][id] : legacy[id][Math.floor(bar * 8 / settings.bars)]
    return level * (0.2 + settings.density * 0.013) * settings.tracks[id].activity / 50
  }
  if (id === 'drums') return settings.version >= 4 ? drumPattern(settings, energy) : classicDrums(settings, energy)
  if (id === 'pads') return pads(settings, chords, energy, sections)
  if (id === 'lead') {
    const melody = settings.version === 1 && settings.leadStyle === 'Auto' ? classicLead : lead
    return melody(settings, chords, energy, sections)
  }
  const sequencer = settings.version === 1 ? classicSequence : sequence
  return sequencer(settings, chords, id, energy, sections)
}

export function compose(settings: Settings): Song {
  const plan = score(settings)
  const notes = {} as Song['notes']
  for (const id of trackIds) notes[id] = composeTrack(settings, id, plan)
  return { settings, totalBeats: settings.bars * 4, notes, sections: plan.sections }
}
