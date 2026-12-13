import type { Section } from '../music/form'
import type { Note, Song, TrackId } from '../music/types'
import type { Articulation } from './analog'

// Filter offsets in cents at full Variation. Let the pads come forward
// when the clocks recede, and keep the bass close to its patch throughout.
const cutoff: Record<Section['name'], Record<Exclude<TrackId, 'drums'>, number>> = {
  Prelude: { pulse: -1200, counter: -900, bass: -180, pads: -950, lead: -740 },
  Pulse:   { pulse: -150, counter: -480, bass: 0, pads: -430, lead: -350 },
  Theme:   { pulse: -260, counter: -150, bass: 20, pads: -180, lead: 270 },
  Ascent:  { pulse: 420, counter: 540, bass: 120, pads: 80, lead: 400 },
  Drift:   { pulse: -1050, counter: -720, bass: -220, pads: 680, lead: -140 },
  Return:  { pulse: 60, counter: -180, bass: 40, pads: -120, lead: 180 },
  Summit:  { pulse: 880, counter: 760, bass: 260, pads: 460, lead: 720 },
  Coda:    { pulse: -1400, counter: -1300, bass: -300, pads: -1100, lead: -840 },
}

export interface FilterPoint {
  beat: number
  cents: number
}

// Aim for each section's color at its midpoint, with the darkest points
// at the very beginning and end. Ramps follow the actual form of this seed.
export function filterContour(song: Song, id: TrackId): FilterPoint[] | undefined {
  const { settings, sections } = song
  if (!sections?.length || !settings.variation || id === 'drums') return
  return sections.map(({ name, start, end }) => ({
    beat: name === 'Prelude' ? start * 4 : name === 'Coda' ? end * 4 : (start + end) * 2,
    cents: cutoff[name][id] * settings.variation / 100,
  }))
}

function valueAt(points: FilterPoint[], beat: number) {
  const next = points.findIndex(point => point.beat > beat)
  if (next < 0) return points[points.length - 1].cents
  if (next === 0) return points[0].cents
  const a = points[next - 1]
  const b = points[next]
  return a.cents + (b.cents - a.cents) * (beat - a.beat) / (b.beat - a.beat)
}

// Clip to the sounding part of the note, including seeks into held chords.
// AudioParam sums these ramps with the Analog bank's live Motion signal.
export function sweepFilter(param: AudioParam, note: Note, at: number, articulation?: Articulation) {
  if (!articulation?.contour) return
  const { contour: points, elapsed, seconds } = articulation
  const from = note.beat + elapsed / seconds
  const until = note.beat + note.duration
  param.setValueAtTime(valueAt(points, from), at)
  for (const point of points) {
    if (point.beat > from && point.beat < until) {
      param.linearRampToValueAtTime(point.cents, at + (point.beat - from) * seconds)
    }
  }
  param.linearRampToValueAtTime(valueAt(points, until), at + (until - from) * seconds)
}
