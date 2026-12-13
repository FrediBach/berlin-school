// Retain the original note choices and random draw order for saved version 1 songs.
import { patternSeed, stream } from './random'
import { register, type Chord } from './harmony'
import { appendMono, onset, phase } from './rhythm'
import type { Note, Settings } from './types'

type Sequencer = 'pulse' | 'counter' | 'bass'

const sequencers = {
  // The bass clock runs at half the speed of the two interlocking sequences.
  pulse:   { lane: 1, stride: 1, offset: 0, velocity: 0.64, chance: [1, 0.61, 0.86, 0.61] },
  counter: { lane: 2, stride: 1, offset: 1, velocity: 0.5, chance: [0.47, 0.25, 0.47, 0.25] },
  bass:    { lane: 3, stride: 2, offset: 0, velocity: 0.73, chance: [1.2, 0.23, 0.23, 0.23] },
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

export function classicSequence(settings: Settings, chords: Chord[], id: Sequencer, energyAt: (bar: number) => number) {
  const track = settings.tracks[id]
  const pattern = motif(settings, id)
  const { lane, stride, offset, velocity } = sequencers[id]
  const notes: Note[] = []
  for (let bar = 0; bar < settings.bars; bar++) {
    const { bass, third, fifth, color } = chords[bar]
    const root = id === 'bass' ? bass : register(bass, id === 'pulse' ? 52 : 63)
    const tones = [0, third, fifth, 12, color < 7 ? color + 12 : color]
    const random = stream(patternSeed(settings, id), lane, bar)
    const energy = energyAt(bar)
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

export function classicLead(settings: Settings, chords: Chord[], energyAt: (bar: number) => number) {
  const notes: Note[] = []
  const shape = stream(patternSeed(settings, 'lead'), 4)
  const contour = Array.from({ length: 8 }, () => Math.floor(shape() * 5))
  for (let bar = 0; bar < settings.bars; bar++) {
    const energy = energyAt(bar)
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
