import { trackIds, type Note, type Song, type TrackId } from '../music/types'
import { resolveVoice, synthSettings } from '../music/voices'
import { filterContour } from './contour'
import type { MidiPlayback } from './midi'
import type { Rack } from './rack'
import { voice } from './voices'

function firstAt(notes: Note[], beat: number) {
  let lo = 0
  let hi = notes.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (notes[mid].beat < beat) lo = mid + 1
    else hi = mid
  }
  return lo
}

// Real-time and offline playback share half-open beat intervals. Adjacent
// windows must neither drop nor double-trigger notes at the boundary.
export function schedule(
  rack: Rack, song: Song, zero: number, from: number, until: number,
  options: { stem?: TrackId; resumeHeld?: boolean; midi?: MidiPlayback } = {},
) {
  const seconds = 60 / song.settings.bpm
  const settings = synthSettings(song.settings)
  for (const id of trackIds) {
    if (options.stem && options.stem !== id) continue
    const midi = song.settings.tracks[id].midi && options.midi
    const notes = song.notes[id]
    const patch = resolveVoice(song.settings, id)
    const contour = filterContour(song, id)
    const bus = rack.channels[id].gain
    const resume = options.resumeHeld && id !== 'drums'
    for (let i = resume ? 0 : firstAt(notes, from); i < notes.length; i++) {
      const note = notes[i]
      if (note.beat >= until) break
      const onset = Math.max(from, note.beat)
      const gate = (note.beat + note.duration - onset) * seconds
      if (gate > 0 && note.velocity > 0) {
        if (midi) {
          midi.note(rack, song.settings, id, note, zero + onset * seconds, Math.min(gate, (song.totalBeats - onset) * seconds))
          continue
        }
        voice(bus, rack.noise, id, note, zero + onset * seconds, gate, patch, {
          seconds, settings, previous: notes[i - 1], elapsed: (onset - note.beat) * seconds,
          listeners: rack.listeners, contour,
        })
      }
    }
  }
}
