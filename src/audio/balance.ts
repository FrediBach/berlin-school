import { sequenceGateSeconds } from '../music/sequence'
import { isAudible, type Settings, type TrackId } from '../music/types'
import { resolveVoice, type voices } from '../music/voices'

// Fixed dB offsets from calibrate.ts, in the same order as music/voices.
// Match voices within a part, leaving the relative levels of the parts to the faders.
type VoiceTrims = { [Id in TrackId]: number[] & { length: typeof voices[Id]['length'] } }
const trimDb: VoiceTrims = {
  pulse:   [-.4, 0, -1, .4, -.4, -1.7, -.4, .5, -.2, -.9, 2.4, 1, .6],
  counter: [.3, .4, .6, .6, .7, -.5, .3, -.1, -.6, -2, -1.1, -.5, .4],
  bass:    [-.1, -.9, -.1, -.3, -.5, .7, -.4, .1, -.1, 2.3, 1.7, 2.8, -.9],
  pads:    [.9, .6, 1.1, 1.7, 1.3, 0, -.9, -.7, .8, -.3, 0, -.7, -.6, -.5],
  lead:    [.2, .8, .1, .4, -.2, -.4, -.1, 0, -.1, .1, .1, -.4, -.1],
  drums:   [-.1, .7, 0, .5, -.7, -1.8, 1.5],
}

// A slow clock exposes more of the sustain than a sixteenth-note run.
// Blend the short and long calibrations over nominal gates of 80–220 ms.
// One gain per pattern keeps the accents and individual note lengths intact.
const sustainedDb: Pick<VoiceTrims, 'pulse' | 'counter'> = {
  pulse:   [-.1, 0, -2.6, 2, -2, -1.4, 1.2, -.3, .1, -1.6, 3, .8, .8],
  counter: [-1, -.4, 1.7, -1.4, -.3, .1, 2.2, 1.7, -1.8, -2.1, -.2, 1.8, 1.9],
}

export function sustainWeight(settings: Settings, id: 'pulse' | 'counter') {
  return Math.max(0, Math.min(1, (sequenceGateSeconds(settings, id) - .08) / .14))
}

export function trackGain(settings: Settings, id: TrackId, stem?: TrackId) {
  const track = settings.tracks[id]
  if (track.activity <= 0 || (stem ? id !== stem : !isAudible(settings, id))) return 0
  const fader = (track.volume / 100) ** 1.5
  if (settings.version < 5) return fader
  const index = resolveVoice(settings, id)
  let db = trimDb[id][index]
  if (id === 'pulse' || id === 'counter') {
    db += (sustainedDb[id][index] - db) * sustainWeight(settings, id)
  }
  return fader * 10 ** (db / 20)
}
