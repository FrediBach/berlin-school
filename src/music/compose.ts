import { harmony, register, type Chord } from './harmony'
import type { Direction, Note, Settings, Song, TrackId } from './types'

type Sequencer = 'pulse' | 'counter' | 'bass'

const sequencers = {
  // The bass clock runs at half the speed of the two interlocking sequences.
  pulse:   { lane: 1, stride: 1, offset: 0, velocity: 0.64, chance: [1, 0.61, 0.86, 0.61] },
  counter: { lane: 2, stride: 1, offset: 1, velocity: 0.5, chance: [0.47, 0.25, 0.47, 0.25] },
  bass:    { lane: 3, stride: 2, offset: 0, velocity: 0.73, chance: [1.2, 0.23, 0.23, 0.23] },
}

// Mulberry32. Isolated streams keep edits to one lane from reshuffling other lanes.
function stream(seed: number, lane: number, bar = -1) {
  let state = seed ^ Math.imul(0x9e3779b9, lane) ^ Math.imul(0x85ebca6b, bar + 1)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let x = Math.imul(state ^ (state >>> 15), 1 | state)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

// Advance one part to a new motif without changing the progression or the
// random streams for the other parts.
function patternSeed(settings: Settings, id: TrackId) {
  return settings.seed ^ Math.imul(settings.tracks[id].pattern - 1, 0xc2b2ae35)
}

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

function onset(settings: Settings, step: number) {
  // A fully swung pair of sixteenths has a 2:1 ratio.
  return step / 4 + (step % 2) * settings.swing / 1200
}

function phase(step: number, steps: number, direction: Direction, random: number) {
  switch (direction) {
    case 'Forward': return step % steps
    case 'Reverse': return steps - 1 - step % steps
    case 'Random': return Math.floor(steps * random)
    case 'Pendulum': return steps - 1 - Math.abs(steps - 1 - step % (2 * steps - 2))
  }
}

function appendMono(notes: Note[], note: Note) {
  const last = notes.at(-1)
  if (last) last.duration = Math.min(last.duration, (note.beat - last.beat) * 0.94)
  notes.push(note)
}

function motif(settings: Settings, id: Sequencer) {
  const { lane, chance } = sequencers[id]
  const random = stream(patternSeed(settings, id), lane)
  // Indices in a root / third / fifth / octave / color-tone arpeggio.
  const pool = id === 'bass' ? [0, 0, 0, 2, 3] : [0, 1, 2, 2, 3, 3, 4]
  return Array.from({ length: settings.tracks[id].steps }, (_, i) => {
    return {
      tone: i === 0 ? 0 : pool[Math.floor(random() * pool.length)],
      threshold: i === 0 ? 0.1 : random() / chance[i % 4],
      accent: (i % 4 === 0 ? 0.09 : 0) + random() * 0.1,
      gate: 0.54 + random() * 0.26,
    }
  })
}

function sequence(settings: Settings, chords: Chord[], id: Sequencer) {
  const track = settings.tracks[id]
  const pattern = motif(settings, id)
  const { lane, stride, offset, velocity } = sequencers[id]
  const notes: Note[] = []
  for (let bar = 0; bar < settings.bars; bar++) {
    const { bass, third, fifth, color } = chords[bar]
    const root = id === 'bass' ? bass : register(bass, id === 'pulse' ? 52 : 63)
    const tones = [0, third, fifth, 12, color < 7 ? color + 12 : color]
    const random = stream(patternSeed(settings, id), lane, bar)
    const energy = intensity(settings, id, bar)
    const lastBar = bar === settings.bars - 1
    for (let i = bar === 0 ? offset : 0; i < 16; i += stride) {
      const step = bar * 16 + i
      const index = phase((step - offset) / stride, track.steps, track.direction, random())
      const slot = pattern[index]
      const change = random() < settings.variation * (bar % 4 === 3 ? 0.008 : 0.003)
      const gate = change ? random() / (id === 'pulse' ? 0.84 : 0.35) : slot.threshold
      const pick = change ? Math.floor(random() * (id === 'bass' ? 4 : 5)) : slot.tone
      const anchor = i === 0 && id !== 'counter' && energy > 0.1
      if (!energy || (!anchor && gate >= energy) || (lastBar && i >= 8)) continue
      const beat = onset(settings, step)
      const duration = id === 'bass' ? (anchor ? 1.78 : 0.87) : slot.gate * (onset(settings, step + 1) - beat)
      appendMono(notes, {
        beat,
        duration: Math.min(duration, bar * 4 + 4 - beat),
        midi: root + (anchor ? 0 : tones[pick]) + 12 * track.octave,
        velocity: velocity + slot.accent,
      })
    }
  }
  return notes
}

function pads(settings: Settings, chords: Chord[]) {
  const notes: Note[] = []
  const voicing = stream(patternSeed(settings, 'pads'), 6)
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
    const low = settings.tracks.pads.pattern === 1 ? 50 : 46 + Math.floor(voicing() * 10)
    for (const interval of voices) {
      notes.push({
        beat: bar * 4,
        duration: (end - bar) * 4 * Math.min(0.99, 0.63 + energy * 0.37),
        midi: register(bass + interval, interval >= 12 ? low + 12 : low) + 12 * settings.tracks.pads.octave,
        velocity: interval >= 12 ? 0.55 : Math.min(0.76, 0.54 + energy * 0.15),
      })
    }
    bar = end - 1
  }
  return notes
}

function melody(settings: Settings, chords: Chord[]) {
  const notes: Note[] = []
  const shape = stream(patternSeed(settings, 'lead'), 4)
  const contour = Array.from({ length: 8 }, () => Math.floor(shape() * 5))
  for (let bar = 0; bar < settings.bars; bar++) {
    const energy = intensity(settings, 'lead', bar)
    if (!energy) continue
    const random = stream(patternSeed(settings, 'lead'), 4, bar)
    const { bass, third, fifth, color } = chords[bar]
    const tones = [third, fifth, 12, color < 7 ? 12 + color : color, 12 + third]
    const root = register(bass, 60) + settings.tracks.lead.octave * 12
    const ending = bar === settings.bars - 1
    for (let i = 0; i < 8; i++) {
      const chance = [0.48, 0.07, 0.21, 0.13, 0.31, 0.17, 0.14, 0.06][i]
      const roll = random()
      const tone = random() < settings.variation * 0.005 ? Math.floor(random() * 5) : contour[(bar * 2 + i) % 8]
      const duration = random() * 1.9 + 0.8
      if (ending ? i > 0 : roll > chance * energy && (bar !== 0 || i !== 0)) continue
      appendMono(notes, {
        beat: bar * 4 + i / 2,
        duration: ending ? 3.8 : Math.min(4 - i / 2, duration),
        midi: root + (ending ? 12 : tones[tone]),
        velocity: 0.62 + (i % 4 ? 0 : 0.1) + 0.15 * roll,
      })
    }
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

export function compose(settings: Settings): Song {
  const chords = harmony(settings, stream(settings.seed, 0))
  return {
    settings,
    totalBeats: settings.bars * 4,
    notes: {
      pulse: sequence(settings, chords, 'pulse'),
      counter: sequence(settings, chords, 'counter'),
      bass: sequence(settings, chords, 'bass'),
      pads: pads(settings, chords),
      lead: melody(settings, chords),
      drums: percussion(settings),
    },
  }
}
