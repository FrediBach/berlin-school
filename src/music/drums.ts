import { patternSeed, stream } from './random'
import { onset } from './rhythm'
import type { Note, Settings } from './types'

// Stable order within the new kit bank. Programs are zero-based GM suggestions.
export const machines = [
  { name: 'CR-78', program: 24 },
  { name: 'TR-808', program: 25 },
  { name: 'TR-909', program: 24 },
  { name: 'TR-606', program: 25 },
] as const
export type Machine = (typeof machines)[number]['name']

// The score uses the same GM parts for every kit. For smaller kits the
// player assigns the extra parts to instruments the machine actually has.
const core = [36, 38, 42, 46]
const toms = [45, 47, 50]
export const pads: Record<Machine, number[]> = {
  'CR-78': [...core, 37, 75, 56, 70, 64, 61, 60, 49, 54, 73],
  'TR-808': [...core, 37, 39, 56, 49, ...toms, 75, 64, 63, 62, 70],
  'TR-909': [...core, 37, 39, 49, 51, ...toms],
  'TR-606': [...core, 45, 50, 49],
}

export const padNames: Record<number, string> = {
  36: 'Kick', 38: 'Snare', 42: 'Closed hat', 46: 'Open hat',
  37: 'Rim', 39: 'Clap', 45: 'Low tom', 47: 'Mid tom', 50: 'High tom',
  49: 'Cymbal', 51: 'Ride', 54: 'Tamb.', 56: 'Cowbell', 60: 'Hi bongo', 61: 'Lo bongo',
  62: 'Hi conga', 63: 'Mid conga', 64: 'Lo conga', 70: 'Maracas', 73: 'Güiro', 75: 'Claves',
}

// Syncopated answers to the backbeat. Change the orchestration over
// four-bar phrases, keeping the same clock as the kick and hats.
const answers: Partial<Record<number, number>>[] = [
  { 3: 37, 10: 75, 15: 37 },
  { 3: 70, 7: 56, 11: 70 },
  { 6: 64, 9: 62, 14: 63 },
  { 3: 75, 6: 37, 14: 73 },
]

export function drumPattern(settings: Settings, energyAt: (bar: number) => number) {
  const notes: Note[] = []
  const seed = patternSeed(settings, 'drums')
  const random = stream(seed, 5)
  const variation = settings.variation / 100
  const pattern = Array.from({ length: settings.tracks.drums.steps }, (_, i) => ({
    kick: i === 0 ? .12 : random() / (i % 4 === 0 ? 1.15 : i % 8 === 6 ? .16 : .045),
    snare: i % 8 === 4 ? .22 + random() * .61 : Infinity,
    hat: random() / (i % 4 === 2 ? 1.42 : i % 2 ? .19 : .62),
    open: i % 4 === 2 && random() < .27,
  }))
  const first = Math.floor(random() * answers.length)
  for (let bar = 0; bar < settings.bars; bar++) {
    const energy = energyAt(bar)
    if (!energy) continue
    const play = stream(seed, 15, bar)
    const phrase = Math.floor(bar / 4)
    const answer = answers[(first + Math.floor(phrase * variation)) % answers.length]
    const ending = bar % 4 === 3 || !energyAt(bar + 1)
    const fill = ending && play() < variation * energy * 1.55
    const entrance = bar > 0 && energy > .6 && !energyAt(bar - 1)
    for (let i = 0; i < 16; i++) {
      const step = bar * 16 + i
      const pos = step % pattern.length
      const slot = pattern[pos]
      const beat = onset(settings, step)
      const accent = (pos % 8 === 0 ? .09 : 0) + play() * .075
      const add = (midi: number, velocity: number) => notes.push({ beat, midi, duration: .15, velocity })
      if (fill && i >= 13) {
        // Leave the end of a phrase clear for a descending tom fill.
        if (i !== 14 || energy > .84) add([50, 47, 45][i - 13], .43 + (i - 13) * .055 + accent)
        continue
      }
      if (slot.kick < energy) add(36, .71 + accent)
      const backbeat = slot.snare < energy
      if (backbeat) {
        const clap = bar % 2 === 1 && pos === 12 && energy > .64
        add(clap ? 39 : 38, .56 + accent)
      } else if (i % 4 === 3 && play() < .18 * variation * energy) add(38, .23 + accent)

      const extra = answer[pos]
      const reply = extra && !backbeat && play() < energy * (bar % 2 ? 1 : .49)
      if (reply) add(extra, .33 + accent)
      if (entrance && i === 0) add(49, .5 + accent)
      else if (slot.hat < energy && !(reply && (extra === 70 || extra === 73))) {
        const open = slot.open || (i === 14 && ending && energy > .75)
        add(open ? 46 : 42, (open ? .46 : pos % 2 ? .26 : .35) + accent)
      }
    }
  }
  return notes
}
