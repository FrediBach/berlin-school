import type { Note, TrackId } from '../music/types'
import { patches, type Patch } from './patches'
import { kits, percussion } from './drums'
import { analogVoice, type Articulation } from './analog'
import { sweepFilter } from './contour'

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

// Centered, DC-free 20% duty pulse. The browser band-limits the harmonics
// for each pitch and a context can share a single table across all voices.
const pulses = new WeakMap<BaseAudioContext, PeriodicWave>()

function narrowPulse(ctx: BaseAudioContext) {
  const cached = pulses.get(ctx)
  if (cached) return cached
  const harmonics = Float32Array.from({ length: 65 }, (_, i) => i ? Math.sin(i * Math.PI * 0.2) / i : 0)
  const pulse = ctx.createPeriodicWave(harmonics, new Float32Array(harmonics.length))
  pulses.set(ctx, pulse)
  return pulse
}

function modulate(osc: OscillatorNode, patch: Patch, hz: number, velocity: number, at: number, end: number) {
  if (!patch.fm) return
  const [ratio, index, decay] = patch.fm
  const ctx = osc.context
  // Scale deviation in Hz with the modulator for consistent timbre across
  // the keyboard. Taper the index near Nyquist to keep high leads clean.
  const rate = hz * ratio
  if (hz + rate >= ctx.sampleRate * 0.48) return
  const mod = ctx.createOscillator()
  const depth = ctx.createGain()
  const peak = Math.min(index * rate * velocity, ctx.sampleRate * 0.48 - hz - rate)
  mod.frequency.value = rate
  depth.gain.setValueAtTime(peak, at)
  depth.gain.exponentialRampToValueAtTime(peak * 0.01, at + decay)
  mod.connect(depth).connect(osc.frequency)
  mod.start(at)
  mod.stop(end)
}

function intonation(osc: OscillatorNode, patch: Patch, at: number, end: number) {
  const [start, glide] = patch.bend ?? [0, 0]
  if (glide) {
    osc.detune.setValueAtTime(start, at)
    osc.detune.linearRampToValueAtTime(0, at + glide)
  } else if (patch.vibrato) {
    osc.detune.setValueAtTime(0, at)
  }
  if (patch.vibrato) {
    const [depth, period] = patch.vibrato
    for (let i = 1; at + i * period < end; i++) {
      osc.detune.linearRampToValueAtTime(i % 2 ? depth : -depth, at + glide + i * period)
    }
  }
}

export function voice(
  bus: AudioNode, noise: AudioBuffer, id: TrackId, note: Note, at: number, gate: number,
  index: number, articulation?: Articulation,
) {
  if (id === 'drums') return percussion(bus, noise, note, at, kits[index], articulation?.seconds)
  const ctx = bus.context
  const patch = patches[id][index]
  if ('amp' in patch) return analogVoice(bus, noise, id, note, at, gate, patch, articulation)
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
  sweepFilter(filter.detune, note, at, articulation)
  const sweep = 0.84 + 0.3 * Math.sin(note.beat * 0.213 + note.midi * 0.09)
  const cutoff = Math.min(12000, hz * patch.cutoff * (0.45 + note.velocity) * sweep)
  filter.Q.value = patch.resonance
  filter.frequency.setValueAtTime(cutoff * 0.38, at)
  filter.frequency.exponentialRampToValueAtTime(cutoff, at + attack)
  filter.frequency.exponentialRampToValueAtTime(Math.max(hz, cutoff * (patch.restingCutoff ?? 0.29)), at + attack + patch.decay)
  filter.connect(amp)

  if (patch.breath) {
    const air = ctx.createBufferSource()
    air.buffer = noise
    air.loop = true
    const gain = ctx.createGain()
    gain.gain.value = patch.breath
    air.connect(gain).connect(filter)
    air.start(at, ((note.beat + note.midi) * 0.1237) % noise.duration)
    air.stop(end)
  }

  for (const [i, [type, ratio, weight]] of patch.oscillators.entries()) {
    const osc = ctx.createOscillator()
    if (type === 'pulse') osc.setPeriodicWave(narrowPulse(ctx))
    else osc.type = type
    osc.frequency.value = hz * ratio
    intonation(osc, patch, at, end)
    if (i === 0) modulate(osc, patch, hz * ratio, note.velocity, at, end)
    const mix = ctx.createGain()
    mix.gain.value = weight
    osc.connect(mix).connect(filter)
    osc.start(at)
    osc.stop(end)
  }
}
