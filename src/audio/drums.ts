import type { Note } from '../music/types'

type Drum = [startHz: number, bodyHz: number, endHz: number, sweep: number, decay: number, level: number]
interface Kit {
  kick: Drum
  snare: Drum
  rattle: [frequency: number, release: number, level: number]
  hats: [frequency: number, closed: number, open: number, level: number]
}

export const kits: Kit[] = [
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
]

export function percussion(bus: AudioNode, noise: AudioBuffer, note: Note, at: number, kit: Kit) {
  const { midi, velocity } = note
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
