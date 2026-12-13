import { resolveVoice, voices } from '../music/voices'
import { trackIds, type Song, type TrackId } from '../music/types'

const ppq = 960
const encoder = new TextEncoder()

export function trackName(id: TrackId) {
  return id[0].toUpperCase() + id.slice(1)
}

function variableLength(value: number) {
  const bytes = [value & 0x7f]
  while ((value >>>= 7)) bytes.unshift(0x80 | (value & 0x7f))
  return bytes
}

function chunk(type: string, data: number[]) {
  const n = data.length
  return [...encoder.encode(type), n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255, ...data]
}

interface Event {
  tick: number
  bytes: number[]
}

function track(name: string, events: Event[], end: number) {
  const text = encoder.encode(name)
  const data = [0, 0xff, 3, ...variableLength(text.length), ...text]
  let tick = 0
  for (const event of events.sort((a, b) => a.tick - b.tick)) {
    data.push(...variableLength(event.tick - tick), ...event.bytes)
    tick = event.tick
  }
  data.push(...variableLength(end - tick), 0xff, 0x2f, 0)
  return chunk('MTrk', data)
}

function instrument(song: Song, id: TrackId, channel: number, end: number) {
  const { volume, pan } = song.settings.tracks[id]
  const voice = voices[id][resolveVoice(song.settings, id)]
  const events: Event[] = [
    { tick: 0, bytes: [0xc0 | channel, voice.program] },
    { tick: 0, bytes: [0xb0 | channel, 7, Math.round(volume * 127 / 100)] },
    { tick: 0, bytes: [0xb0 | channel, 10, Math.round((pan + 100) * 127 / 200)] },
  ]

  // A synth can release a new note when it receives a late note-off for the
  // same pitch. End the older note before retriggering it, even across bars.
  const previous = new Map<number, { on: Event, off: Event }>()
  for (const { beat, duration, midi, velocity } of song.notes[id]) {
    const start = Math.max(0, Math.round(beat * ppq))
    if (start >= end) break
    const stop = Math.min(end, Math.max(start + 1, Math.round((beat + duration) * ppq)))
    const attack = Math.max(1, Math.min(127, Math.round(velocity * 127)))
    const last = previous.get(midi)
    if (last?.on.tick === start) {
      last.on.bytes[2] = Math.max(last.on.bytes[2], attack)
      last.off.tick = Math.max(last.off.tick, stop)
      continue
    }
    if (last) last.off.tick = Math.min(last.off.tick, start)
    const on = { tick: start, bytes: [0x90 | channel, midi, attack] }
    const off = { tick: stop, bytes: [0x80 | channel, midi, 0] }
    previous.set(midi, { on, off })
    events.push(on, off)
  }
  return track(trackName(id), events, end)
}

/** Standard MIDI File format 1, with a conductor track and one track per voice. */
export function encodeMidi(song: Song) {
  const end = Math.round(song.totalBeats * ppq)
  const tempo = Math.round(60_000_000 / song.settings.bpm)
  const markers = (song.sections ?? []).map(({ name, start }) => {
    const text = encoder.encode(name)
    return { tick: start * 4 * ppq, bytes: [0xff, 0x06, ...variableLength(text.length), ...text] }
  })
  const conductor = track('Conductor', [
    { tick: 0, bytes: [0xff, 0x51, 3, tempo >>> 16, tempo >>> 8 & 255, tempo & 255] },
    { tick: 0, bytes: [0xff, 0x58, 4, 4, 2, 24, 8] },
    ...markers,
  ], end)
  return new Uint8Array([
    ...chunk('MThd', [0, 1, 0, trackIds.length + 1, ppq >>> 8, ppq & 255]),
    ...conductor,
    ...trackIds.flatMap((id, index) => instrument(song, id, id === 'drums' ? 9 : index, end)),
  ])
}
