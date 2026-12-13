import type { Scale, Settings } from './types'

interface Mode {
  intervals: number[]
  // Zero-based degrees. Avoid diminished chords as sustained pedal points.
  progressions: number[][]
}

const modes: Record<Scale, Mode> = {
  Minor: {
    intervals: [0, 2, 3, 5, 7, 8, 10],
    progressions: [[0, 6, 5, 6], [0, 3, 5, 2], [0, 5, 2, 6], [0, 2, 6, 3]],
  },
  Major: {
    intervals: [0, 2, 4, 5, 7, 9, 11],
    progressions: [[0, 4, 5, 3], [0, 2, 5, 3], [0, 1, 3, 5]],
  },
  Dorian: {
    intervals: [0, 2, 3, 5, 7, 9, 10],
    progressions: [[0, 3, 6, 3], [0, 2, 3, 6], [0, 6, 3, 1]],
  },
  Phrygian: {
    intervals: [0, 1, 3, 5, 7, 8, 10],
    progressions: [[0, 1, 6, 1], [0, 3, 1, 6], [0, 5, 3, 1]],
  },
  Mixolydian: {
    intervals: [0, 2, 4, 5, 7, 9, 10],
    progressions: [[0, 6, 3, 6], [0, 4, 6, 3], [0, 6, 5, 3]],
  },
  Pentatonic: {
    intervals: [0, 3, 5, 7, 10],
    progressions: [[0, 1, 2, 4], [0, 2, 4, 1], [0, 4, 2, 4]],
  },
  'Harmonic minor': {
    intervals: [0, 2, 3, 5, 7, 8, 11],
    progressions: [[0, 3, 5, 4], [0, 5, 3, 4], [0, 3, 0, 4]],
  },
}

export interface Chord {
  bass: number
  third: number
  fifth: number
  color: number
}

// Fold into a one-octave window without changing the pitch class.
export function register(midi: number, low: number) {
  return low + ((midi - low) % 12 + 12) % 12
}

function chordAt(root: number, mode: Mode, degree: number): Chord {
  const offset = mode.intervals[degree]
  const available = mode.intervals.map(n => (12 + n - offset) % 12)
  const find = (...choices: number[]) => choices.find(note => available.includes(note))!
  return {
    bass: register(root + offset, 31),
    // Suspensions and open voicings fill out the pentatonic scale.
    third: find(3, 4, 5, 2),
    fifth: find(7, 5, 8),
    color: find(2, 10, 9, 11, 0),
  }
}

export function harmony(settings: Settings, random: () => number) {
  const mode = modes[settings.scale]
  const patterns = mode.progressions
  const main = Math.floor(random() * patterns.length)
  const span = Math.min(settings.bars / 4, settings.variation < 25 ? 4 : settings.variation < 76 ? 2 : 1)
  const bars: Chord[] = []
  for (let bar = 0; bar < settings.bars; bar += 4 * span) {
    // Revisit the opening progression between contrasting phrases.
    const alternate = bar % (8 * span) !== 0 && random() < settings.variation / 70
    const index = alternate ? (main + 1 + Math.floor(random() * (patterns.length - 1))) % patterns.length : main
    for (const degree of patterns[index]) {
      const chord = chordAt(settings.root, mode, degree)
      for (let i = 0; i < span; i++) bars.push(chord)
    }
  }
  bars[settings.bars - 1] = bars[0]
  return bars
}
