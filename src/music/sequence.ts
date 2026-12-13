import { register, type Chord } from './harmony'
import { patternSeed, stream } from './random'
import { appendMono, onset, phase } from './rhythm'
import type { Note, Settings } from './types'

type Part = 'pulse' | 'counter' | 'bass'
type Clock = [interval: number, offset: number, accents: string, gate: number]

// A digit is an accent weight. The accent cycle, clock (in sixteenths) and
// user-controlled pitch pattern can all have different lengths.
const grooves: Record<Part, Clock>[] = [
  { pulse: [1, 0, '95769674', .64], counter: [1, 1, '6324513', .58], bass: [2, 0, '92134212', 1.6] },
  { pulse: [1, 0, '92492494', .52], counter: [3, 2, '8375', .72], bass: [2, 0, '92281271', 1.1] },
  { pulse: [2, 0, '968577', .87], counter: [1, 2, '80142502', .92], bass: [4, 0, '9115', 1.8] },
  { pulse: [1, 2, '94118522', .82], counter: [2, 1, '583729', .65], bass: [1, 0, '9013007120520016', 2.6] },
  { pulse: [3, 0, '97887', .67], counter: [1, 1, '62619323', .48], bass: [2, 0, '91046503', 1.75] },
]

export function grooveIndex(seed: number) {
  return Math.floor(stream(seed, 8)() * grooves.length)
}

const parts = {
  pulse: { lane: 1, low: 48, velocity: .59 },
  counter: { lane: 2, low: 57, velocity: .46 },
  bass: { lane: 3, low: 31, velocity: .69 },
}

// Broken triads, moving inner voices, octave pedals and overlapping arches.
// Degrees index the current chord, so a figure can move with the progression.
const figures = [
  [0, 1, 2, 3, 4, 3, 2, 1], [0, 2, 1, 2, 3, 2, 4, 2],
  [3, 0, 2, 0, 1, 0, 4, 0], [0, 3, 1, 4, 2, 5, 1, 4],
  [2, 1, 0, 1, 3, 2, 1, 2], [0, 1, 3, 5, 2, 1, 4, 3],
]
const bassLines = [
  [0, 0, 0, 3, 0, 0, 2, 0], [0, 3, 0, 3, 0, 2, 3, 2],
  [0, 0, 2, 0, 1, 0, 2, 2], [0, 2, 0, 1, 3, 2, 0, 3],
]

export function sequence(settings: Settings, chords: Chord[], id: Part, energyAt: (bar: number) => number) {
  const track = settings.tracks[id]
  const { lane, low, velocity } = parts[id]
  const bass = id === 'bass'
  const seed = patternSeed(settings, id)
  const random = stream(seed, lane)
  const [stride, offset, accents, gate] = grooves[grooveIndex(settings.seed)][id]
  const pool = bass ? bassLines : figures
  const figure = pool[Math.floor(random() * pool.length)]
  const start = bass ? 0 : Math.floor(random() * figure.length)
  const floor = low + (bass ? 0 : Math.floor(random() * 8))
  const articulation = gate * (.78 + .46 * random())
  const pattern = Array.from({ length: track.steps }, (_, i) => ({
    degree: random() < .19 ? Math.floor(random() * (bass ? 4 : 6)) : figure[(i + start) % figure.length],
    threshold: random(),
    length: .8 + random() * .4,
  }))

  const notes: Note[] = []
  for (let bar = 0; bar < settings.bars; bar++) {
    const energy = energyAt(bar)
    if (!energy) continue
    const { bass: root, third, fifth, color } = chords[bar]
    const tones = [0, third, fifth, 12, color < 7 ? color + 12 : color, 12 + third]
    const base = register(root, floor) + track.octave * 12
    const vary = stream(seed, lane, bar)
    const phrase = stream(seed, 10 + lane, Math.floor(bar / 4))
    const rotation = bar >= 4 && phrase() < settings.variation / 110 ? Math.floor(phrase() * track.steps) : 0
    // Continue across the barline even for a three-sixteenth clock.
    const first = Math.max(0, Math.ceil((bar * 16 - offset) / stride))
    for (let clock = first; ; clock++) {
      const step = clock * stride + offset
      const position = step - bar * 16
      if (position >= 16 || (bar === settings.bars - 1 && position >= 8)) break
      const slot = pattern[phase(clock + rotation, track.steps, track.direction, vary())]
      const weight = Number(accents[clock % accents.length]) / 9
      const anchor = (position === 0 && id !== 'counter') || clock === 0
      const mutate = vary() < settings.variation * (bar % 4 === 3 ? .006 : .0015)
      const threshold = mutate ? vary() : slot.threshold
      const degree = mutate ? Math.floor(vary() * (bass ? 4 : 6)) : slot.degree
      if (!anchor && (weight === 0 || threshold > weight * energy)) continue
      const beat = onset(settings, step)
      const duration = articulation * slot.length * (onset(settings, step + stride) - beat)
      appendMono(notes, {
        beat, duration: Math.min(duration, bar * 4 + 4 - beat),
        midi: base + (bass && anchor ? 0 : tones[degree]),
        velocity: velocity + weight * .17 + vary() * .075,
      })
    }
  }
  return notes
}
