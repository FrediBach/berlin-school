import { clamp } from '../lib/utils'
import { isAudible, type Note, type Settings, type TrackId } from '../music/types'
import type { Rack } from './rack'

export function midiAudible(settings: Settings, id: TrackId) {
  const track = settings.tracks[id]
  return isAudible(settings, id) && track.activity > 0 && track.volume > 0 && settings.master > 0
}

interface Gate {
  rack: Rack
  id: TrackId
  port: MIDIOutput
  channel: number
  pitch: number
  start: number
  sounding: boolean
  timer: number
}

function send(gate: Gate, velocity: number, at: number) {
  try {
    const status = velocity ? 0x90 : 0x80
    gate.port.send([status | gate.channel, gate.pitch, velocity], at)
    return true
  } catch {
    // A device can disappear between a statechange event and a send.
    return false
  }
}

// Keep the long lookahead cancellable here. Clearing a Web MIDI port's
// entire queue would also discard other tracks' scheduled note-offs.
const leadTime = 6

export class MidiPlayback {
  outputs: ReadonlyMap<string, MIDIOutput> = new Map()
  private gates = new Set<Gate>()

  note(rack: Rack, settings: Settings, id: TrackId, note: Note, onset: number, duration: number) {
    const track = settings.tracks[id]
    const route = track.midi
    if (!route || !midiAudible(settings, id)) return
    const port = this.outputs.get(route.outputId)
    if (!port || port.state !== 'connected') return
    const ctx = rack.output.context as AudioContext
    const stamp = ctx.getOutputTimestamp?.()
    const offset = stamp?.performanceTime && stamp.contextTime !== undefined
      ? stamp.performanceTime - stamp.contextTime * 1000
      : performance.now() - ctx.currentTime * 1000
    const start = offset + (onset + rack.latency / ctx.sampleRate) * 1000
    const end = start + duration * 1000
    const velocity = clamp(Math.round(note.velocity * 127 * track.volume / 100), 1, 127)
    const gate: Gate = {
      rack, id, port, channel: clamp(route.channel, 1, 16) - 1,
      pitch: clamp(note.midi, 0, 127), start, sounding: false, timer: 0,
    }
    this.gates.add(gate)
    gate.timer = window.setTimeout(() => {
      if (performance.now() >= end || port.state !== 'connected') {
        this.gates.delete(gate)
        return
      }
      // A late off for an overlapping pitch would cut off its retrigger.
      for (const other of this.gates) {
        if (other.sounding && other.port === port && other.channel === gate.channel && other.pitch === gate.pitch) {
          this.stop(other, start)
        }
      }
      gate.sounding = send(gate, velocity, start)
      if (!gate.sounding) this.gates.delete(gate)
      else gate.timer = window.setTimeout(() => this.stop(gate, end), end - performance.now() - leadTime)
    }, start - performance.now() - leadTime)
  }

  private stop(gate: Gate, at: number) {
    window.clearTimeout(gate.timer)
    if (gate.sounding) send(gate, 0, Math.max(gate.start, at))
    this.gates.delete(gate)
  }

  release(rack?: Rack, id?: TrackId) {
    const now = performance.now()
    for (const gate of this.gates) {
      if ((!rack || rack === gate.rack) && (!id || id === gate.id)) this.stop(gate, now)
    }
  }
}
