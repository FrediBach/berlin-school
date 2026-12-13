import { stream } from './random'
import { trackIds, type Settings, type TrackId } from './types'

// Stable per-track indexes are shared by the library, synthesizer and MIDI exporter.
// The zero-based GM programs approximate the patches in a DAW.
export const voices = {
  pulse: [
    { name: 'Analog Pulse', program: 80 }, { name: 'Glass Pluck', program: 10 },
    { name: 'Acid Saw', program: 81 }, { name: 'Hollow Wood', program: 12 },
    { name: 'Octave Keys', program: 6 },
  ],
  counter: [
    { name: 'Soft Chime', program: 98 }, { name: 'FM Bells', program: 14 },
    { name: 'Muted Wire', program: 25 }, { name: 'Reed Organ', program: 20 },
    { name: 'Star Dust', program: 96 },
  ],
  bass: [
    { name: 'Round Bass', program: 38 }, { name: 'Sub Sine', program: 39 },
    { name: 'Rubber Bass', program: 36 }, { name: 'Twin Saw', program: 38 },
    { name: 'Picked Bass', program: 34 },
  ],
  pads: [
    { name: 'Warm Strings', program: 89 }, { name: 'Air Choir', program: 91 },
    { name: 'Slow Brass', program: 62 }, { name: 'Ice Bloom', program: 88 },
    { name: 'Phase Organ', program: 18 },
  ],
  lead: [
    { name: 'Velvet Lead', program: 81 }, { name: 'Singing Saw', program: 81 },
    { name: 'Breath Flute', program: 73 }, { name: 'FM Tines', program: 5 },
    { name: 'Narrow Pulse', program: 80 },
  ],
  drums: [
    { name: 'Analog', program: 0 }, { name: 'Deep', program: 25 }, { name: 'Machine', program: 24 },
  ],
} as const

export function resolveVoice(settings: Settings, id: TrackId): number {
  const choice = settings.tracks[id].voice
  if (choice !== 'Auto') return choice
  if (settings.version === 1 && settings.soundSeed === null) return 0
  const random = stream(settings.soundSeed ?? settings.seed, 40 + trackIds.indexOf(id))
  return Math.floor(random() * voices[id].length)
}
