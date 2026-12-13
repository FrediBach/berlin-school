import { classicLead, classicSequence } from './classic'
import { lead } from './lead'
import { sequence } from './sequence'
import { onset } from './rhythm'
import { patternSeed, stream } from './random'
import { harmony, register, type Chord } from './harmony'
import { trackIds, type Note, type Settings, type Song, type TrackId } from './types'

// Eight broad sections, with a breakdown before the final build.
const arrangement: Record<TrackId, number[]> = {
  pulse:   [1, 1.04, 1.1, 0.94, 0.62, 1, 1.24, 0.87],
  counter: [0.8, 0.61, 1, 1.15, 0.2, 1.08, 1.25, 0.68],
  bass:    [1, 0.88, 1.08, 1, 0.55, 1, 1.2, 0.86],
  pads:    [1, 0.8, 0.86, 1, 1.2, 0.8, 1, 1.1],
  lead:    [0.83, 0.45, 0.85, 1.1, 0.93, 0.75, 1.25, 0.92],
  drums:   [0.9, 0.7, 1, 1.1, 0.18, 0.94, 1.24, 0.65],
}

function intensity(settings: Settings, id: TrackId, bar: number) {
  const section = Math.floor(bar * 8 / settings.bars)
  return arrangement[id][section] * (0.2 + settings.density * 0.013) * settings.tracks[id].activity / 50
}

function pads(settings: Settings, chords: Chord[]) {
  const notes: Note[] = []
  const voicing = stream(patternSeed(settings, 'pads'), 6)
  const classic = settings.version === 1
  const base = classic ? 50 : 45 + Math.floor(voicing() * 10)
  const spread = classic ? 0 : Math.floor(voicing() * 3)
  const roll = classic || voicing() < .5 ? 0 : .04 + voicing() * .14
  for (let bar = 0; bar < settings.bars; bar++) {
    const energy = intensity(settings, 'pads', bar)
    if (!energy) continue
    const { bass, third, fifth, color } = chords[bar]
    const chordLength = energy > 1.45 ? 1 : 4
    let end = bar + 1
    while (end < settings.bars && chords[end] === chords[bar] && end - bar < chordLength) end++
    const voices = [0, fifth]
    if (energy > 0.42) voices.push(third)
    if (energy > 0.91) voices.push(color + 12)
    // Shift the inversion window, leaving the extension above the triad.
    const low = classic
      ? (settings.tracks.pads.pattern === 1 ? 50 : 46 + Math.floor(voicing() * 10))
      : base + Math.round((voicing() - .5) * settings.variation * .08)
    for (const [i, interval] of voices.entries()) {
      const lift = interval >= 12 || (spread === 1 && i === 1) || (spread === 2 && i === 2)
      const delay = i * roll
      notes.push({
        beat: bar * 4 + delay,
        duration: (end - bar) * 4 * Math.min(0.99, 0.63 + energy * 0.37) - delay,
        midi: register(bass + interval, lift ? low + 12 : low) + 12 * settings.tracks.pads.octave,
        velocity: interval >= 12 ? 0.55 : Math.min(0.76, 0.54 + energy * 0.15),
      })
    }
    bar = end - 1
  }
  return notes
}

function percussion(settings: Settings) {
  const notes: Note[] = []
  const random = stream(patternSeed(settings, 'drums'), 5)
  const pattern = Array.from({ length: settings.tracks.drums.steps }, (_, i) => ({
    kick: i === 0 ? 0.14 : random() / (i % 4 === 0 ? 0.88 : 0.04),
    snare: i % 8 === 4 ? random() / 0.96 : Infinity,
    hat: random() / (i % 4 === 2 ? 1.14 : i % 2 ? 0.18 : 0.37),
    open: i % 4 === 2 && random() < 0.24,
  }))
  for (let bar = 0; bar < settings.bars; bar++) {
    const energy = intensity(settings, 'drums', bar)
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

function progression(settings: Settings) {
  return harmony(settings, stream(settings.seed, 0))
}

export function composeTrack(settings: Settings, id: TrackId, chords = progression(settings)) {
  const energy = (bar: number) => intensity(settings, id, bar)
  if (id === 'drums') return percussion(settings)
  if (id === 'pads') return pads(settings, chords)
  if (id === 'lead') {
    const melody = settings.version === 1 && settings.leadStyle === 'Auto' ? classicLead : lead
    return melody(settings, chords, energy)
  }
  const sequencer = settings.version === 1 ? classicSequence : sequence
  return sequencer(settings, chords, id, energy)
}

export function compose(settings: Settings): Song {
  const chords = progression(settings)
  const notes = {} as Song['notes']
  for (const id of trackIds) notes[id] = composeTrack(settings, id, chords)
  return { settings, totalBeats: settings.bars * 4, notes }
}
