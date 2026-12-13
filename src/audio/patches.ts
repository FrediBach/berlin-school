import type { TrackId } from '../music/types'
import { analogPatches } from './analogPatches'
import { vintagePatches } from './vintagePatches'

type PitchTrack = Exclude<TrackId, 'drums'>
type Wave = Exclude<OscillatorType, 'custom'> | 'pulse'

export interface Patch {
  oscillators: [wave: Wave, ratio: number, weight: number][]
  level: number
  attack: number
  decay: number
  sustain: number
  release: number
  cutoff: number // peak frequency as a multiple of the fundamental
  resonance: number
  restingCutoff?: number // fraction of peak frequency after decay
  fm?: [ratio: number, index: number, decay: number]
  bend?: [cents: number, seconds: number]
  vibrato?: [cents: number, halfPeriod: number]
  breath?: number
}

// Keep indices stable: the library stores the index within each instrument.
// Patch zero on every track reproduces the original synthesis parameters.
const originals: Record<PitchTrack, Patch[]> = {
  pulse: [
    {
      oscillators: [['sawtooth', 1, 0.64], ['square', 1.003, 0.36]],
      level: 0.46, attack: 0.004, decay: 0.13, sustain: 0.36, release: 0.16,
      cutoff: 9, resonance: 5,
    },
    { // Glass Pluck
      oscillators: [['sine', 1, 0.8], ['sine', 2.006, 0.2]],
      level: 0.47, attack: 0.003, decay: 0.18, sustain: 0.29, release: 0.69,
      cutoff: 12, resonance: 0, fm: [3, 1.05, 0.12],
    },
    { // Acid Saw
      oscillators: [['sawtooth', 1, 1]],
      level: 0.34, attack: 0.002, decay: 0.105, sustain: 0.62, release: 0.1,
      cutoff: 12, resonance: 13, restingCutoff: 0.09,
    },
    { // Hollow Wood
      oscillators: [['sine', 1, 0.76], ['triangle', 2, 0.24]],
      level: 0.61, attack: 0.002, decay: 0.1, sustain: 0.14, release: 0.35,
      cutoff: 8, resonance: 2, fm: [1.51, 1.2, 0.042], bend: [72, 0.02],
    },
    { // Octave Keys
      oscillators: [['pulse', 1, 0.49], ['square', 2.002, 0.33], ['triangle', 0.5, 0.18]],
      level: 0.51, attack: 0.014, decay: 0.18, sustain: 0.65, release: 0.52,
      cutoff: 7, resonance: 2, restingCutoff: 0.67,
    },
  ],
  counter: [
    {
      oscillators: [['triangle', 1, 0.74], ['sine', 2.005, 0.26]],
      level: 0.47, attack: 0.006, decay: 0.19, sustain: 0.42, release: 0.26,
      cutoff: 6, resonance: 2,
    },
    { // FM Bells
      oscillators: [['sine', 1, 0.84], ['sine', 2.01, 0.16]],
      level: 0.34, attack: 0.002, decay: 0.25, sustain: 0.44, release: 1.54,
      cutoff: 12, resonance: 0, fm: [2.74, 1.6, 0.33],
    },
    { // Muted Wire
      oscillators: [['sawtooth', 1, 0.46], ['triangle', 1.007, 0.54]],
      level: 0.66, attack: 0.002, decay: 0.09, sustain: 0.18, release: 0.1,
      cutoff: 16, resonance: 6, restingCutoff: 0.1, bend: [37, 0.039],
    },
    { // Reed Organ
      oscillators: [['pulse', 1, 0.52], ['sine', 1, 0.28], ['sine', 3, 0.2]],
      level: 0.47, attack: 0.02, decay: 0.12, sustain: 0.92, release: 0.3,
      cutoff: 7, resonance: 1, restingCutoff: 0.71, vibrato: [5, 0.084],
    },
    { // Star Dust
      oscillators: [['sine', 1, 0.52], ['sine', 2.011, 0.36], ['sine', 3.996, 0.12]],
      level: 0.35, attack: 0.07, decay: 0.3, sustain: 0.77, release: 1.4,
      cutoff: 8, resonance: 1, restingCutoff: 0.6, bend: [-170, 0.058],
    },
  ],
  bass: [
    {
      oscillators: [['triangle', 1, 0.62], ['sawtooth', 0.998, 0.38]],
      level: 0.46, attack: 0.007, decay: 0.22, sustain: 0.74, release: 0.11,
      cutoff: 10, resonance: 3,
    },
    { // Sub Sine
      oscillators: [['sine', 1, 0.85], ['triangle', 2, 0.15]],
      level: 0.38, attack: 0.009, decay: 0.42, sustain: 0.81, release: 0.29,
      cutoff: 5, resonance: 0, bend: [140, 0.05],
    },
    { // Rubber Bass
      oscillators: [['square', 1, 0.58], ['sine', 1, 0.42]],
      level: 0.31, attack: 0.004, decay: 0.21, sustain: 0.51, release: 0.15,
      cutoff: 18, resonance: 10, restingCutoff: 0.086, bend: [-95, 0.04],
    },
    { // Twin Saw
      oscillators: [['sawtooth', 0.995, 0.5], ['sawtooth', 1.005, 0.5]],
      level: 0.54, attack: 0.018, decay: 0.36, sustain: 0.88, release: 0.31,
      cutoff: 15, resonance: 2, restingCutoff: 0.57,
    },
    { // Picked Bass
      oscillators: [['sine', 1, 0.81], ['triangle', 2.004, 0.19]],
      level: 0.56, attack: 0.002, decay: 0.46, sustain: 0.29, release: 0.14,
      cutoff: 22, resonance: 0, fm: [4, 2, 0.23],
    },
  ],
  pads: [
    {
      oscillators: [['sawtooth', 0.995, 0.32], ['sawtooth', 1.004, 0.32], ['triangle', 1, 0.36]],
      level: 0.23, attack: 0.9, decay: 1.6, sustain: 0.85, release: 2.6,
      cutoff: 5, resonance: 1,
    },
    { // Air Choir
      oscillators: [['sine', 0.996, 0.36], ['sine', 1.005, 0.4], ['triangle', 2, 0.24]],
      level: 0.15, attack: 1.6, decay: 1.5, sustain: 0.87, release: 2.8,
      cutoff: 3.4, resonance: 4, breath: 0.06, vibrato: [5, 0.123],
    },
    { // Slow Brass
      oscillators: [['sawtooth', 1, 0.53], ['square', 0.993, 0.29], ['sawtooth', 2.01, 0.18]],
      level: 0.21, attack: 0.37, decay: 0.85, sustain: 0.65, release: 1.5,
      cutoff: 10, resonance: 4, restingCutoff: 0.23, bend: [-41, 0.41],
    },
    { // Ice Bloom
      oscillators: [['sine', 1, 0.53], ['sine', 2.004, 0.25], ['triangle', 3.989, 0.22]],
      level: 0.19, attack: 0.14, decay: 1.5, sustain: 0.58, release: 2.5,
      cutoff: 9, resonance: 0, restingCutoff: 0.68, fm: [2, 0.82, 2.5],
    },
    { // Phase Organ
      oscillators: [['sine', 0.5, 0.26], ['pulse', 1, 0.51], ['sine', 1.999, 0.23]],
      level: 0.19, attack: 0.06, decay: 0.33, sustain: 0.98, release: 0.82,
      cutoff: 7.5, resonance: 1, restingCutoff: 0.63, vibrato: [7, 0.31],
    },
  ],
  lead: [
    {
      oscillators: [['square', 1, 0.35], ['triangle', 0.997, 0.65]],
      level: 0.4, attack: 0.065, decay: 0.38, sustain: 0.7, release: 0.53,
      cutoff: 6, resonance: 3, bend: [-24, 0.09], vibrato: [6, 0.105],
    },
    { // Singing Saw
      oscillators: [['sawtooth', 0.995, 0.49], ['sawtooth', 1.005, 0.51]],
      level: 0.5, attack: 0.034, decay: 0.61, sustain: 0.81, release: 0.85,
      cutoff: 11, resonance: 2, restingCutoff: 0.48, bend: [-125, 0.125], vibrato: [15, 0.09],
    },
    { // Breath Flute
      oscillators: [['sine', 1, 0.84], ['sine', 2.007, 0.16]],
      level: 0.3, attack: 0.126, decay: 0.39, sustain: 0.82, release: 0.94,
      cutoff: 5, resonance: 2, breath: 0.19, bend: [-45, 0.16], vibrato: [11, 0.107],
    },
    { // FM Tines
      oscillators: [['sine', 1, 0.86], ['sine', 2.004, 0.14]],
      level: 0.46, attack: 0.004, decay: 0.8, sustain: 0.27, release: 1.3,
      cutoff: 14, resonance: 0, fm: [5, 1.35, 0.67],
    },
    { // Narrow Pulse
      oscillators: [['pulse', 1, 0.73], ['square', 2, 0.27]],
      level: 0.4, attack: 0.009, decay: 0.23, sustain: 0.75, release: 0.33,
      cutoff: 8, resonance: 5, restingCutoff: 0.5, vibrato: [7, 0.073],
    },
  ],
}

export const patches = {
  pulse: [...originals.pulse, ...analogPatches.pulse, ...vintagePatches.pulse],
  counter: [...originals.counter, ...analogPatches.counter, ...vintagePatches.counter],
  bass: [...originals.bass, ...analogPatches.bass, ...vintagePatches.bass],
  pads: [...originals.pads, ...analogPatches.pads, ...vintagePatches.pads],
  lead: [...originals.lead, ...analogPatches.lead, ...vintagePatches.lead],
}
