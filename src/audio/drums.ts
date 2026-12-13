import { machines, pads, type Machine } from '../music/drums'
import type { Note } from '../music/types'
import { cymbal } from './cymbals'
import { rate } from './drumDsp'
import { handPercussion } from './handPercussion'
import { skin } from './skins'

type Drum = [startHz: number, bodyHz: number, endHz: number, sweep: number, decay: number, level: number]
interface OriginalKit {
  kick: Drum
  snare: Drum
  rattle: [frequency: number, release: number, level: number]
  hats: [frequency: number, closed: number, open: number, level: number]
}

export const kits: (OriginalKit | Machine)[] = [
  { // Analog
    kick: [157, 54, 45, 0.045, 0.49, 0.79],
    snare: [235, 169, 155, 0.045, 0.19, 0.32],
    rattle: [2400, 0.34, 0.53],
    hats: [6800, 0.086, 0.42, 0.32],
  },
  { // Deep: sustained sub, falling tom and brushed hats
    kick: [113, 47, 38, 0.028, 1.1, 0.56],
    snare: [317, 137, 92, 0.094, 0.57, 0.44],
    rattle: [1350, 0.23, 0.32],
    hats: [8100, 0.16, 0.49, 0.23],
  },
  { // Machine: short pitch sweeps and bright, gated noise
    kick: [327, 78, 69, 0.017, 0.32, 0.91],
    snare: [347, 257, 248, 0.018, 0.12, 0.27],
    rattle: [4160, 0.2, 0.77],
    hats: [5100, 0.063, 0.22, 0.39],
  },
  ...machines.map(m => m.name),
]

// The same score can be played with every kit. For instance, the CR-78
// answers a tom fill on its conga and bongos, and a clap with tambourine.
const substitutes: Record<Machine, Record<number, number>> = {
  'CR-78': { 39: 54, 45: 64, 47: 61, 50: 60, 62: 60, 63: 61 },
  'TR-808': { 73: 70 },
  'TR-909': { 56: 51, 62: 50, 63: 47, 64: 45, 70: 42, 73: 51, 75: 37 },
  'TR-606': { 37: 50, 39: 38, 47: 50, 56: 50, 62: 50, 63: 50, 64: 45, 70: 42, 73: 46, 75: 50 },
}

export function machineNote(machine: Machine, midi: number) {
  return substitutes[machine][midi] ?? midi
}

export function synthesize(machine: Machine, midi: number, variant: number) {
  switch (midi) {
    case 36: case 38: case 45: case 47: case 50:
    case 60: case 61: case 62: case 63: case 64:
      return skin(machine, midi, variant)
    case 42: case 46: case 49: case 51:
      return cymbal(machine, midi, variant)
    default:
      return handPercussion(machine, midi, variant)
  }
}

// Render each articulation only once. Repeated hits cost one source
// and one gain node regardless of how many resonators made the sound.
const buffers = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>()

function sound(ctx: BaseAudioContext, machine: Machine, midi: number, velocity: number) {
  let bank = buffers.get(ctx)
  if (!bank) buffers.set(ctx, bank = new Map())
  const threshold = midi === 36 ? .79 : midi === 38 ? .6 : midi === 42 ? .39 : .5
  const variant = velocity >= threshold ? 1 : 0
  const key = machine + '/' + midi + '/' + variant
  let buffer = bank.get(key)
  if (!buffer) {
    const pcm = synthesize(machine, midi, variant)
    buffer = ctx.createBuffer(1, pcm.length, rate)
    buffer.getChannelData(0).set(pcm)
    bank.set(key, buffer)
  }
  return buffer
}

// The drum channel survives lookahead windows, but changes on a seek,
// kit edit or crossfade. Never choke the other song's voices in a mix.
const ringing = new WeakMap<AudioNode, Map<number, { gain: AudioParam; end: number }>>()

// Leave enough presence after the shared Brightness low-pass, especially
// on the narrow metallic hats and the CR-78's high percussion.
const trim: Partial<Record<number, number>> = {
  42: 1.65, 46: 1.5, 49: 1.22, 54: 1.68, 70: 1.8, 73: 1.4,
}

export function hit(bus: AudioNode, machine: Machine, pitch: number, velocity: number, at: number, seconds = .625) {
  const midi = machineNote(machine, pitch)
  if (!pads[machine].includes(midi)) return
  const ctx = bus.context
  const source = ctx.createBufferSource()
  source.buffer = sound(ctx, machine, midi, velocity)
  const level = ctx.createGain()
  level.gain.value = velocity * (trim[midi] ?? 1)
  // The 606 releases the open hat from the step clock. Keep the metal
  // oscillators at the same pitch when the tempo changes.
  if (machine === 'TR-606' && midi === 46) level.gain.setTargetAtTime(0, at + seconds / 4, .035)
  source.connect(level).connect(bus)

  // One damped voice per instrument. The two hat articulations share a
  // gate. A slightly slower release keeps retriggered bass drums clickless.
  let active = ringing.get(bus)
  if (!active) ringing.set(bus, active = new Map())
  const group = midi === 46 ? 42 : midi
  const previous = active.get(group)
  if (previous && previous.end > at) previous.gain.setTargetAtTime(0, at, midi === 36 ? .003 : .0012)
  active.set(group, { gain: level.gain, end: at + source.buffer.duration })
  source.start(at)
}

export function percussion(
  bus: AudioNode, noise: AudioBuffer, note: Note, at: number, kit: OriginalKit | Machine, seconds?: number,
) {
  const { midi, velocity } = note
  if (typeof kit === 'string') return hit(bus, kit, midi, velocity, at, seconds)
  // Keep all four original sounds for older projects. When pinned on
  // a new score, let the 808 supply the additional percussion only.
  if (![36, 38, 42, 46].includes(midi)) return hit(bus, 'TR-808', midi, velocity, at)
  const ctx = bus.context
  const kick = midi === 36
  const snare = midi === 38
  if (kick || snare) {
    const [start, pitch, end, sweep, decay, level] = kick ? kit.kick : kit.snare
    const osc = ctx.createOscillator()
    const body = ctx.createGain()
    osc.frequency.setValueAtTime(start, at)
    osc.frequency.exponentialRampToValueAtTime(pitch, at + sweep)
    osc.frequency.exponentialRampToValueAtTime(end, at + 0.35)
    body.gain.setValueAtTime(0, at)
    body.gain.linearRampToValueAtTime(velocity * level, at + 0.002)
    body.gain.exponentialRampToValueAtTime(0.0001, at + decay)
    osc.connect(body).connect(bus)
    osc.start(at)
    osc.stop(at + Math.max(0.5, decay + 0.01))
    if (kick) return
  }

  const source = ctx.createBufferSource()
  source.buffer = noise
  const tone = ctx.createBiquadFilter()
  tone.type = snare ? 'bandpass' : 'highpass'
  tone.frequency.value = snare ? kit.rattle[0] : kit.hats[0]
  const env = ctx.createGain()
  const release = snare ? kit.rattle[1] : midi === 46 ? kit.hats[2] : kit.hats[1]
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(velocity * (snare ? kit.rattle[2] : kit.hats[3]), at + 0.002)
  env.gain.exponentialRampToValueAtTime(0.0001, at + release)
  source.connect(tone).connect(env).connect(bus)
  source.start(at, (note.beat * 0.1237) % 0.5, release)
}
