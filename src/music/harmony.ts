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

export function scaleIntervals(scale: Scale): readonly number[] {
  return modes[scale].intervals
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

function classicHarmony(settings: Settings, random: () => number) {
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

// Eight-bar harmonic rhythms, from steady changes to long pedals and quick
// turnarounds. At low variation each phrase stretches across sixteen bars.
const rhythms = [[2, 2, 2, 2], [3, 1, 2, 2], [4, 2, 1, 1], [1, 1, 2, 4], [2, 1, 3, 2], [1, 3, 1, 3]]

export function harmony(settings: Settings, random: () => number) {
  if (settings.version === 1) return classicHarmony(settings, random)
  const mode = modes[settings.scale]
  const patterns = mode.progressions
  const primary = Math.floor(random() * patterns.length)
  const reply = (primary + 1 + Math.floor(random() * (patterns.length - 1))) % patterns.length
  const rotation = random() < .5 ? 0 : 1 + Math.floor(random() * 3)
  const rhythm = Math.floor(random() * rhythms.length)
  const stretch = settings.variation < 25 && settings.bars >= 16 ? 2 : 1
  const bars: Chord[] = []
  for (let phrase = 0; bars.length < settings.bars; phrase++) {
    const answer = phrase % 2 === 1 && random() < settings.variation / 60
    const progression = patterns[answer ? reply : primary]
    const lengths = rhythms[answer ? (rhythm + 1) % rhythms.length : rhythm]
    for (let i = 0; i < progression.length; i++) {
      const degree = progression[(i + (answer ? 0 : rotation)) % progression.length]
      const chord = chordAt(settings.root, mode, degree)
      const length = lengths[i] * stretch
      const pickup = length > 1 && random() < (settings.variation - 45) / 55
      for (let j = 0; j < length; j++) {
        bars.push(pickup && j === length - 1
          ? chordAt(settings.root, mode, patterns[reply][(i + 2) % 4]) : chord)
      }
    }
  }
  bars[settings.bars - 1] = chordAt(settings.root, mode, 0)
  return bars
}
