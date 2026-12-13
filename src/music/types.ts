import type { Form, Section } from './form'
import type { Style } from './styles'

export const trackIds = ['pulse', 'counter', 'bass', 'pads', 'lead', 'drums'] as const
export type TrackId = (typeof trackIds)[number]
export const scales = ['Minor', 'Major', 'Dorian', 'Phrygian', 'Mixolydian', 'Pentatonic', 'Harmonic minor'] as const
export type Scale = (typeof scales)[number]
export const directions = ['Forward', 'Reverse', 'Pendulum', 'Random'] as const
export type Direction = (typeof directions)[number]
export const patternCount = 999

export interface TrackSettings {
  voice: 'Auto' | number // index within the track's patch bank
  midi?: { outputId: string; channel: number } // Live output, channels 1..16
  voiceOffset?: number // rotate this track's Auto choice within its bank
  volume: number // 0..100
  mute: boolean
  solo: boolean
  pan: number // -100..100
  // Composition parameters
  pattern: number // per-track pattern number, starts at 1
  octave: number // -1, 0, 1 (pitched tracks)
  steps: number // 3..16 motif length for pulse, counter, bass, drums
  direction: Direction // pulse, counter, bass
  activity: number // 0..100 relative to default 50
}

export const synthBanks = ['Analog', 'Vintage', 'Original'] as const

export interface SynthSettings {
  bank: (typeof synthBanks)[number]
  drive: number
  drift: number
  motion: number
  ensemble: number
}

export interface MasterBusSettings {
  compressor: boolean
  threshold: number // dB RMS
  ratio: number
  attack: number // ms
  release: number // ms
  optimiser: boolean
  target: number // dB RMS before the master volume
  ceiling: number // dBFS after the master volume
}

export interface Settings {
  synth?: SynthSettings // Older snapshots use the original voices.
  masterBus?: MasterBusSettings // Older mixes bypass both stages.
  version: 1 | 2 | 3 | 4 | 5
  form?: Form // Omitted for the original seeded arrangement.
  leadStyle: 'Auto' | Style
  soundSeed: number | null // null follows the song seed
  seed: number // positive integer
  bpm: number
  root: number // C=0
  scale: Scale
  bars: number // 8, 16, 32, 64, 96, 128
  // 0..100
  density: number
  variation: number
  swing: number
  brightness: number
  delay: number
  reverb: number
  master: number
  tracks: Record<TrackId, TrackSettings>
}

export interface Note {
  beat: number // start from 0 in quarter notes
  duration: number // in beats
  midi: number // drums use GM
  velocity: number // 0..1
}

export interface Song {
  settings: Settings
  sections?: Section[] // absent on scores from the first two engines
  notes: Record<TrackId, Note[]> // sorted ascending by beat
  totalBeats: number // 4/4
}

export function isAudible(settings: Settings, id: TrackId) {
  const tracks = settings.tracks
  return !tracks[id].mute && (tracks[id].solo || !trackIds.some(key => tracks[key].solo))
}
