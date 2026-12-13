import { defaultSynth } from './voices'
import type { MasterBusSettings, Settings, TrackSettings } from './types'

export const latestSongVersion = 5

export const defaultMasterBus: MasterBusSettings = {
  compressor: true, threshold: -21, ratio: 2, attack: 25, release: 200,
  optimiser: true, target: -18, ceiling: -1,
}

export const bypassedMasterBus = { ...defaultMasterBus, compressor: false, optimiser: false }

function track(volume: number, pan: number, steps: number): TrackSettings {
  return { voice: 'Auto', volume, pan, steps, pattern: 1, mute: false, solo: false, octave: 0, direction: 'Forward', activity: 50 }
}

export function defaultSettings(): Settings {
  return {
    version: latestSongVersion,
    synth: { ...defaultSynth },
    masterBus: { ...defaultMasterBus },
    leadStyle: 'Auto',
    soundSeed: null,
    seed: 481516,
    root: 2,
    scale: 'Minor',
    bpm: 96,
    bars: 64,
    density: 62,
    variation: 45,
    swing: 12,
    brightness: 55,
    delay: 37,
    reverb: 41,
    master: 80,
    tracks: {
      pulse: track(82, -5, 8),
      counter: track(63, 27, 7),
      bass: track(83, 0, 8),
      pads: track(73, -12, 16),
      lead: track(70, 9, 16),
      drums: track(68, 0, 16),
    },
  }
}
