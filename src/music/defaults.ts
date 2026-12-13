import { defaultSynth } from './voices'
import type { Settings, TrackSettings } from './types'

function track(volume: number, pan: number, steps: number): TrackSettings {
  return { voice: 'Auto', volume, pan, steps, pattern: 1, mute: false, solo: false, octave: 0, direction: 'Forward', activity: 50 }
}

export function defaultSettings(): Settings {
  return {
    version: 2,
    synth: { ...defaultSynth },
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
