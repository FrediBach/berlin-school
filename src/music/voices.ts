import { machines } from './drums'
import { stream } from './random'
import { trackIds, type Settings, type SynthSettings, type TrackId } from './types'

export const defaultSynth: SynthSettings = {
  bank: 'Analog', drive: 50, drift: 50, motion: 50, ensemble: 70,
}
const originalSynth: SynthSettings = { ...defaultSynth, bank: 'Original' }

export function synthSettings(settings: Settings): SynthSettings {
  return settings.synth ?? originalSynth
}

// Keep both pinned indexes and the Auto ranges of older snapshots stable.
export const analogStart = 5
export const vintageStart = 10

export function isAnalog(id: TrackId, index: number) {
  return id !== 'drums' && index >= analogStart
}

// Stable per-track indexes are shared by the library, synthesizer and MIDI exporter.
// The zero-based GM programs approximate the patches in a DAW.
export const voices = {
  pulse: [
    { name: 'Analog Pulse', program: 80 }, { name: 'Glass Pluck', program: 10 },
    { name: 'Acid Saw', program: 81 }, { name: 'Hollow Wood', program: 12 },
    { name: 'Octave Keys', program: 6 },
    { name: 'Pulse Train', program: 80 }, { name: 'Soft Pluck', program: 6 },
    { name: 'Resonant Saw', program: 81 }, { name: 'Step Pulse', program: 80 },
    { name: 'Octave Saw', program: 87 },
    { name: 'ARP 2600 Pluck', program: 80 }, { name: 'SH-101 Pulse', program: 80 },
    { name: 'Moog Modular', program: 81 },
  ],
  counter: [
    { name: 'Soft Chime', program: 98 }, { name: 'FM Bells', program: 14 },
    { name: 'Muted Wire', program: 25 }, { name: 'Reed Organ', program: 20 },
    { name: 'Star Dust', program: 96 },
    { name: 'Silver Reed', program: 85 }, { name: 'Filter Ping', program: 10 },
    { name: 'Wire Pluck', program: 15 }, { name: 'Drawbars', program: 17 },
    { name: 'Orbit', program: 98 },
    { name: 'Oberheim SEM', program: 81 }, { name: 'Moog Bells', program: 10 },
    { name: 'ARP Sync', program: 84 },
  ],
  bass: [
    { name: 'Round Bass', program: 38 }, { name: 'Sub Sine', program: 39 },
    { name: 'Rubber Bass', program: 36 }, { name: 'Twin Saw', program: 38 },
    { name: 'Picked Bass', program: 34 },
    { name: 'Ladder Bass', program: 38 }, { name: 'Sub Octave', program: 39 },
    { name: 'Funk Pulse', program: 38 }, { name: 'Saw Bass', program: 39 },
    { name: 'Short Pluck', program: 34 },
    { name: 'Minimoog Bass', program: 38 }, { name: 'ARP 2600 Bass', program: 39 },
    { name: 'Moog Taurus', program: 38 },
  ],
  pads: [
    { name: 'Warm Strings', program: 89 }, { name: 'Air Choir', program: 91 },
    { name: 'Slow Brass', program: 62 }, { name: 'Ice Bloom', program: 88 },
    { name: 'Phase Organ', program: 18 },
    { name: 'Ensemble', program: 50 }, { name: 'Vox Humana', program: 91 },
    { name: 'String Choir', program: 89 }, { name: 'Slow Horns', program: 62 },
    { name: 'Glass Organ', program: 18 },
    { name: 'Solina Strings', program: 50 }, { name: 'Mellotron Choir', program: 52 },
    { name: 'Mellotron Strings', program: 48 }, { name: 'CS-80 Brass', program: 62 },
  ],
  lead: [
    { name: 'Velvet Lead', program: 81 }, { name: 'Singing Saw', program: 81 },
    { name: 'Breath Flute', program: 73 }, { name: 'FM Tines', program: 5 },
    { name: 'Narrow Pulse', program: 80 },
    { name: 'Ribbon Lead', program: 80 }, { name: 'Solo Saw', program: 81 },
    { name: 'Wind Lead', program: 73 }, { name: 'Duet Lead', program: 81 },
    { name: 'Pulse Solo', program: 80 },
    { name: 'Minimoog Lead', program: 81 }, { name: 'ARP Odyssey', program: 84 },
    { name: 'Mellotron Flute', program: 73 },
  ],
  drums: [
    { name: 'Analog', program: 0 }, { name: 'Deep', program: 25 }, { name: 'Machine', program: 24 },
    ...machines,
  ],
} as const

export const machineStart = voices.drums.length - machines.length

export function synthRange(id: Exclude<TrackId, 'drums'>, bank: SynthSettings['bank']) {
  switch (bank) {
    case 'Original': return { start: 0, count: analogStart }
    case 'Analog': return { start: analogStart, count: vintageStart - analogStart }
    case 'Vintage': return { start: vintageStart, count: voices[id].length - vintageStart }
  }
}

export function voiceRange(settings: Settings, id: TrackId) {
  if (id === 'drums') return settings.version < 4
    ? { start: 0, count: machineStart }
    : { start: machineStart, count: machines.length }
  return synthRange(id, synthSettings(settings).bank)
}

export function resolveVoice(settings: Settings, id: TrackId): number {
  const { voice, voiceOffset = 0 } = settings.tracks[id]
  if (voice !== 'Auto') return voice
  const { start, count } = voiceRange(settings, id)
  const classic = start === 0 && settings.version === 1 && settings.soundSeed === null
  const lane = id === 'drums' && settings.version >= 4 ? 49 : 40 + trackIds.indexOf(id)
  const random = stream(settings.soundSeed ?? settings.seed, lane)
  const index = classic ? 0 : Math.floor(random() * count)
  return start + (index + voiceOffset) % count
}
