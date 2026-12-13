import { grooveIndex } from './sequence'
import { resolveStyle } from './styles'
import { trackIds, type Settings } from './types'
import { defaultSynth, resolveVoice, voices } from './voices'

export function withSongSeed(settings: Settings, seed: number): Settings {
  return { ...settings, seed, version: 2, soundSeed: null, synth: settings.synth ?? { ...defaultSynth } }
}

// The seed still completely determines the result. Only the Generate buttons
// choose among candidates, so explicitly entering a seed always replays it.
export function freshSeed(settings: Settings, target: 'song' | 'voices', start: number) {
  const automatic = trackIds.filter(id => settings.tracks[id].voice === 'Auto' && voices[id].length > 1)
  const current = automatic.map(id => resolveVoice(settings, id))
  // Step by an odd number to visit every 32-bit seed before repeating.
  for (let seed = start >>> 0; ; seed = (seed + 0x9e3779b9) >>> 0) {
    if (seed === 0) continue
    const next: Settings = target === 'song'
      ? withSongSeed(settings, seed)
      : { ...settings, soundSeed: seed }
    if (target === 'song') {
      if (grooveIndex(settings.seed) === grooveIndex(seed)) continue
      if (settings.leadStyle === 'Auto' && resolveStyle(settings) === resolveStyle(next)) continue
    }
    if (automatic.every((id, i) => resolveVoice(next, id) !== current[i])) return seed
  }
}

// The lead pattern doubles as its independent seed. Step past adjacent
// auto patterns with the same phrasing, keeping manual choices intact.
export function newMelody(settings: Settings): Partial<Settings> {
  const { tracks, leadStyle } = settings
  const current = resolveStyle(settings)
  let pattern = tracks.lead.pattern
  do {
    pattern = pattern % 999 + 1
    const next = { ...tracks, lead: { ...tracks.lead, pattern } }
    if (settings.version === 1 || leadStyle !== 'Auto' || resolveStyle({ ...settings, tracks: next }) !== current) {
      return { tracks: next }
    }
  } while (pattern !== tracks.lead.pattern)
  return {}
}
