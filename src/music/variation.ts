import { composeTrack } from './compose'
import { defaultMasterBus, latestSongVersion } from './defaults'
import { stream } from './random'
import { grooveIndex } from './sequence'
import { resolveStyle } from './styles'
import { patternCount, trackIds, type Settings, type Song, type TrackId } from './types'
import { defaultSynth, resolveVoice, voiceRange } from './voices'

export function withSongSeed(settings: Settings, seed: number): Settings {
  return {
    ...settings, seed, version: latestSongVersion, soundSeed: null,
    synth: settings.synth ?? { ...defaultSynth },
    masterBus: settings.masterBus ?? { ...defaultMasterBus },
  }
}

// The seed still completely determines the result. Only the Generate buttons
// choose among candidates, so explicitly entering a seed always replays it.
export function freshSeed(settings: Settings, target: 'song' | 'voices', start: number) {
  const automatic = trackIds.filter(id => settings.tracks[id].voice === 'Auto' && voiceRange(settings, id).count > 1)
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

// The lead pattern doubles as its independent seed. Skip repeats of the
// current Auto phrasing, keeping manual phrasing and classic songs intact.
function leadPattern(settings: Settings, start: number) {
  const { tracks, leadStyle } = settings
  const current = resolveStyle(settings)
  for (let i = 0; i < patternCount; i++) {
    const pattern = (start - 1 + i) % patternCount + 1
    if (pattern === tracks.lead.pattern) continue
    const next = { ...tracks, lead: { ...tracks.lead, pattern } }
    if (settings.version === 1 || leadStyle !== 'Auto' || resolveStyle({ ...settings, tracks: next }) !== current) {
      return pattern
    }
  }
  return tracks.lead.pattern % patternCount + 1
}

export function newMelody(settings: Settings): Partial<Settings> {
  const { tracks } = settings
  const pattern = leadPattern(settings, tracks.lead.pattern + 1)
  return { tracks: { ...tracks, lead: { ...tracks.lead, pattern } } }
}

export function newTrack(song: Song, id: TrackId, seed: number) {
  const { settings } = song
  const track = settings.tracks[id]
  const random = stream(seed, 50 + trackIds.indexOf(id))
  const next = { ...track }
  const { count } = voiceRange(settings, id)
  if (track.voice === 'Auto' && count > 1) {
    // Rotate within Auto so Voices and Generate can still change this sound.
    const shift = 1 + Math.floor(random() * (count - 1))
    next.voiceOffset = ((track.voiceOffset ?? 0) + shift) % count
  }

  // Keep the seed driving harmony and the shared clocks. Different patterns
  // can produce identical voicings or drum hits, especially in sparse songs.
  const previous = song.notes[id]
  let fallback = track.pattern
  for (let attempt = 0; attempt < 16; attempt++) {
    const pattern = (track.pattern + Math.floor(random() * (patternCount - 1))) % patternCount + 1
    next.pattern = id === 'lead' ? leadPattern(settings, pattern) : pattern
    if (!track.activity) return next
    const tracks = { ...settings.tracks, [id]: next }
    const notes = composeTrack({ ...settings, tracks }, id)
    if (!notes.length) continue
    fallback = next.pattern
    if (notes.length !== previous.length || notes.some((n, i) =>
      n.beat !== previous[i].beat || n.midi !== previous[i].midi)) return next
  }
  // At very low activity some patterns have no hits. Keep an audible take if possible.
  return { ...next, pattern: previous.length ? fallback : next.pattern }
}
