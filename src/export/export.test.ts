import { unzipSync } from 'fflate'
import { parseMidi } from 'midi-file'
import { expect, it, vi } from 'vitest'
import { compose } from '../music/compose'
import { defaultSettings } from '../music/defaults'
import { trackIds } from '../music/types'
import { encodeMidi } from './midi'
import type { AudioPacket } from './mp3'
import { encodeWav, StemArchive } from './stems'

it('round-trips every part and its timing through an independent format 1 MIDI reader', () => {
  const settings = defaultSettings()
  settings.tracks.pulse.mute = true
  settings.tracks.lead.solo = true
  settings.swing = 93
  settings.bars = 128
  const song = compose(settings)
  const { header, tracks } = parseMidi(encodeMidi(song))
  expect(header).toMatchObject({ format: 1, numTracks: 7, ticksPerBeat: 960 })
  expect(tracks[0].find(e => e.type === 'setTempo')?.microsecondsPerBeat)
    .toBe(Math.round(60_000_000 / settings.bpm))
  expect(tracks[0].find(e => e.type === 'timeSignature')).toMatchObject({ numerator: 4, denominator: 4 })
  let conductorTick = 0
  const markers = []
  for (const event of tracks[0]) {
    conductorTick += event.deltaTime
    if (event.type === 'marker') markers.push([conductorTick, event.text])
  }
  expect(markers).toEqual(song.sections!.map(s => [s.start * 4 * 960, s.name]))
  expect(conductorTick).toBe(song.totalBeats * 960)
  for (const [index, id] of trackIds.entries()) {
    const track = tracks[index + 1]
    expect(track.find(e => e.type === 'trackName')?.text.toLowerCase()).toBe(id)
    let tick = 0
    const notes = []
    for (const event of track) {
      tick += event.deltaTime
      if (event.type === 'noteOn') notes.push([tick, event.channel, event.noteNumber, event.velocity])
    }
    expect(notes).toEqual(song.notes[id].map(n =>
      [Math.round(n.beat * 960), id === 'drums' ? 9 : index, n.midi, Math.round(n.velocity * 127)]))
    expect(track.filter(e => e.type === 'noteOff')).toHaveLength(notes.length)
    expect(tick).toBe(song.totalBeats * 960)
  }
})

it('releases a repeated pitch at or before the new note, and clips the final release to the song', () => {
  const song = compose(defaultSettings())
  song.notes.pulse = [
    { beat: 0, duration: 2, midi: 48, velocity: 0.8 },
    { beat: 1, duration: song.totalBeats, midi: 48, velocity: 0.7 },
  ]
  const track = parseMidi(encodeMidi(song)).tracks[1]
  expect(track.filter(e => e.type === 'noteOn' || e.type === 'noteOff')).toMatchObject([
    { type: 'noteOn', deltaTime: 0 },
    { type: 'noteOff', deltaTime: 960 },
    { type: 'noteOn', deltaTime: 0 },
    { type: 'noteOff', deltaTime: (song.totalBeats - 1) * 960 },
  ])
})

it('packs time-aligned, interleaved 24-bit stereo PCM WAVs in a readable zip', async () => {
  const archive = new StemArchive()
  const audio = {
    sampleRate: 44100, length: 131073,
    getChannelData(channel: number) {
      const samples = new Float32Array(this.length)
      samples[0] = channel === 0 ? -1.1 : 1.1
      samples[this.length - 1] = channel === 0 ? 0.5 : -0.5
      return samples
    },
  }
  for (const id of trackIds) {
    await archive.append(id + '.wav', audio, new AbortController().signal, vi.fn())
  }
  const files = unzipSync(new Uint8Array(await archive.finish().arrayBuffer()))
  const direct = await encodeWav(audio, new AbortController().signal, vi.fn())
  expect(direct.type).toBe('audio/wav')
  expect(new Uint8Array(await direct.arrayBuffer()).every((n,i) => n === files['pulse.wav'][i])).toBe(true)
  expect(Object.keys(files)).toEqual(trackIds.map(id => id + '.wav'))
  for (const bytes of Object.values(files)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
    expect(view.getUint32(4, true)).toBe(bytes.length - 8)
    expect(view.getUint16(20, true)).toBe(1)
    expect(view.getUint16(22, true)).toBe(2)
    expect(view.getUint32(24, true)).toBe(44100)
    expect(view.getUint16(34, true)).toBe(24)
    expect(view.getUint32(40, true)).toBe(audio.length * 6)
    expect([...bytes.slice(44, 50)]).toEqual([0, 0, 128, 255, 255, 127])
    expect([...bytes.slice(-6)]).toEqual([0, 0, 64, 0, 0, 192])
  }
})

it('encodes consecutive packets as one stereo MPEG-1 Layer III stream at 320 kbps', async () => {
  const output: Blob[] = []
  const scope = {
    postMessage: (blob: Blob) => output.push(blob),
    onmessage: undefined as undefined | ((event: { data: AudioPacket }) => void),
  }
  vi.stubGlobal('self', scope)
  try {
    await import('./mp3.worker')
    const left = Float32Array.from({ length: 44100 }, (_, i) => Math.sin(2 * Math.PI * 440 * i / 44100) / 2)
    const right = new Float32Array(44100)
    for (const final of [false, true]) {
      scope.onmessage?.({ data: { left, right, sampleRate: 44100, final } })
    }
    const bytes = new Uint8Array(await new Blob(output).arrayBuffer())
    expect([...bytes.slice(0, 2)]).toEqual([255, 251])
    expect(bytes[2] & 0xfc).toBe(0xe0) // 320 kbps, 44.1 kHz
    expect(bytes[3] >> 6).not.toBe(3) // stereo
    expect(bytes.length).toBeGreaterThan(80_000)
    expect(bytes.length).toBeLessThan(83_000)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('waits for each MP3 packet before sending the next and terminates on completion or abort', async () => {
  const { encodeMp3 } = await import('./mp3')
  const worker = {
    postMessage: vi.fn(),
    terminate: vi.fn(),
    onmessage: undefined as undefined | ((event: { data: Blob }) => void),
  }
  vi.stubGlobal('Worker', class { constructor() { return worker } })
  const frames = 1152 * 64
  const buffer = { length: frames + 1, sampleRate: 44100, copyFromChannel: vi.fn() } as unknown as AudioBuffer
  const controller = new AbortController()
  try {
    const progress = vi.fn()
    const result = encodeMp3(buffer, controller.signal, progress)
    expect(worker.postMessage).toHaveBeenCalledTimes(1)
    expect(worker.postMessage.mock.calls[0][0].final).toBe(false)
    worker.onmessage!({ data: new Blob(['first']) })
    expect(worker.postMessage).toHaveBeenCalledTimes(2)
    expect(worker.postMessage.mock.calls[1][0].final).toBe(true)
    expect(buffer.copyFromChannel).toHaveBeenLastCalledWith(new Float32Array(1), 1, frames)
    worker.onmessage!({ data: new Blob(['last']) })
    expect(await (await result).text()).toBe('firstlast')
    expect(progress).toHaveBeenLastCalledWith(1)
    expect(worker.terminate).toHaveBeenCalledOnce()

    const cancelled = encodeMp3(buffer, controller.signal, progress)
    controller.abort()
    await expect(cancelled).rejects.toBe(controller.signal.reason)
    expect(worker.terminate).toHaveBeenCalledTimes(2)
  } finally {
    vi.unstubAllGlobals()
  }
})
