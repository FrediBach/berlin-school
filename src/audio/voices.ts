import type { Note, TrackId } from '../music/types'

type PitchTrack = Exclude<TrackId, 'drums'>

interface Patch {
  oscillators: [OscillatorType, number, number][] // waveform, frequency ratio, gain
  level: number
  attack: number
  decay: number
  sustain: number
  release: number
  cutoff: number // relative to fundamental
  resonance: number
}

const patches: Record<PitchTrack, Patch> = {
  pulse: {
    oscillators: [['sawtooth', 1, 0.64], ['square', 1.003, 0.36]],
    level: 0.46, attack: 0.004, decay: 0.13, sustain: 0.36, release: 0.16,
    cutoff: 9, resonance: 5,
  },
  counter: {
    oscillators: [['triangle', 1, 0.74], ['sine', 2.005, 0.26]],
    level: 0.47, attack: 0.006, decay: 0.19, sustain: 0.42, release: 0.26,
    cutoff: 6, resonance: 2,
  },
  bass: {
    oscillators: [['triangle', 1, 0.62], ['sawtooth', 0.998, 0.38]],
    level: 0.46, attack: 0.007, decay: 0.22, sustain: 0.74, release: 0.11,
    cutoff: 10, resonance: 3,
  },
  pads: {
    oscillators: [['sawtooth', 0.995, 0.32], ['sawtooth', 1.004, 0.32], ['triangle', 1, 0.36]],
    level: 0.23, attack: 0.9, decay: 1.6, sustain: 0.85, release: 2.6,
    cutoff: 5, resonance: 1,
  },
  lead: {
    oscillators: [['square', 1, 0.35], ['triangle', 0.997, 0.65]],
    level: 0.4, attack: 0.065, decay: 0.38, sustain: 0.7, release: 0.53,
    cutoff: 6, resonance: 3,
  },
}

// The same seed on each graph keeps previews, mix and individual stems in phase.
export function noiseBuffer(context: BaseAudioContext, seconds: number, stereo = false) {
  const buffer = context.createBuffer(stereo ? 2 : 1, Math.ceil(context.sampleRate * seconds), context.sampleRate)
  let seed = 1487
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const samples = buffer.getChannelData(ch)
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      samples[i] = seed / 2147483648 - 1
    }
  }
  return buffer
}

function percussion(bus: AudioNode, noise: AudioBuffer, note: Note, at: number) {
  const { midi, velocity } = note
  const ctx = bus.context
  const kick = midi === 36
  const snare = midi === 38
  if (kick || snare) {
    const osc = ctx.createOscillator()
    const body = ctx.createGain()
    osc.frequency.setValueAtTime(kick ? 157 : 235, at)
    osc.frequency.exponentialRampToValueAtTime(kick ? 54 : 169, at + 0.045)
    osc.frequency.exponentialRampToValueAtTime(kick ? 45 : 155, at + 0.35)
    body.gain.setValueAtTime(0, at)
    body.gain.linearRampToValueAtTime(velocity * (kick ? 0.79 : 0.32), at + 0.002)
    body.gain.exponentialRampToValueAtTime(0.0001, at + (kick ? 0.49 : 0.19))
    osc.connect(body).connect(bus)
    osc.start(at)
    osc.stop(at + 0.5)
    if (kick) return
  }

  const source = ctx.createBufferSource()
  source.buffer = noise
  const tone = ctx.createBiquadFilter()
  tone.type = snare ? 'bandpass' : 'highpass'
  tone.frequency.value = snare ? 2400 : 6800
  const env = ctx.createGain()
  const release = snare ? 0.34 : midi === 46 ? 0.42 : 0.086
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(velocity * (snare ? 0.53 : 0.32), at + 0.002)
  env.gain.exponentialRampToValueAtTime(0.0001, at + release)
  source.connect(tone).connect(env).connect(bus)
  source.start(at, (note.beat * 0.1237) % 0.5, release)
}

export function voice(bus: AudioNode, noise: AudioBuffer, id: TrackId, note: Note, at: number, gate: number) {
  if (id === 'drums') return percussion(bus, noise, note, at)
  const ctx = bus.context
  const patch = patches[id]
  const hz = 440 * 2 ** ((note.midi - 69) / 12)
  const peak = patch.level * note.velocity
  const attack = Math.min(patch.attack, gate * 0.6)
  const decay = Math.min(patch.decay, gate - attack)
  const end = at + gate + patch.release
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0, at)
  amp.gain.linearRampToValueAtTime(peak, at + attack)
  amp.gain.exponentialRampToValueAtTime(Math.max(1e-6, peak * patch.sustain), at + attack + decay)
  amp.gain.setValueAtTime(peak * patch.sustain, at + gate)
  amp.gain.exponentialRampToValueAtTime(1e-6, end)
  amp.connect(bus)

  // A slow, free-running contour underneath the faster per-note filter envelope.
  const filter = ctx.createBiquadFilter()
  const sweep = 0.84 + 0.3 * Math.sin(note.beat * 0.213 + note.midi * 0.09)
  const cutoff = Math.min(12000, hz * patch.cutoff * (0.45 + note.velocity) * sweep)
  filter.Q.value = patch.resonance
  filter.frequency.setValueAtTime(cutoff * 0.38, at)
  filter.frequency.exponentialRampToValueAtTime(cutoff, at + attack)
  filter.frequency.exponentialRampToValueAtTime(Math.max(hz, cutoff * 0.29), at + attack + patch.decay)
  filter.connect(amp)

  for (const [type, ratio, weight] of patch.oscillators) {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = hz * ratio
    if (id === 'lead') {
      osc.detune.setValueAtTime(-24, at)
      osc.detune.linearRampToValueAtTime(0, at + 0.09)
      for (let i = 1; at + i * 0.105 < end; i++) {
        osc.detune.linearRampToValueAtTime(i % 2 ? 6 : -6, at + 0.09 + i * 0.105)
      }
    }
    const mix = ctx.createGain()
    mix.gain.value = weight
    osc.connect(mix).connect(filter)
    osc.start(at)
    osc.stop(end)
  }
}
