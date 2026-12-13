import type { Note, SynthSettings, TrackId } from '../music/types'
import { defaultSynth } from '../music/voices'
import type { AnalogPatch } from './analogPatches'
import { sweepFilter, type FilterPoint } from './contour'
import { modulation, oscillator } from './oscillator'

type Part = Exclude<TrackId, 'drums'>
export type SynthListener = (settings: SynthSettings) => void
export interface Articulation {
  seconds: number // per beat
  previous?: Note
  elapsed: number // seeking into a held note
  settings: SynthSettings
  listeners?: Set<SynthListener>
  contour?: FilterPoint[]
}

const reference = { pulse: 57, counter: 67, bass: 35, pads: 56, lead: 69 }
const tracking = { pulse: .74, counter: .63, bass: .64, pads: .45, lead: .68 }
const saturation = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(3.2 * (i / 1024 - 1)))

export function portamento(note: Note, gate: number, seconds: number, speed: number, previous?: Note) {
  if (!previous || !speed) return { glide: 0, slide: 0 }
  const gap = (note.beat - previous.beat - previous.duration) * seconds
  const distance = previous.midi - note.midi
  if (gap > .105 || gap < 0 || !distance || Math.abs(distance) > 9) return { glide: 0, slide: 0 }
  return { glide: Math.min(speed, gate * .52), slide: distance * 100 }
}

interface Timing {
  at: number
  elapsed: number
  gate: number // full gate in seconds, including the part before a seek
}

// Resume inside a held note with a short fade to its current level. The
// attack and decay stay anchored to the original note, even after a seek.
export function amplitude(param: AudioParam, patch: AnalogPatch, peak: number, timing: Timing) {
  const { at, elapsed, gate } = timing
  const [attack, decay, sustain, release] = patch.amp
  const rise = Math.min(attack, gate * .8)
  const start = at - elapsed
  const level = (age: number) => {
    const progress = age / rise
    if (progress < .42) return peak * .73 * progress / .42
    if (age < rise) return peak * (.73 + .27 * (progress - .42) / .58)
    return peak * (sustain + (1 - sustain) * Math.exp(-3 * (age - rise) / decay))
  }
  const fade = elapsed > 0 ? Math.min(.012, (gate - elapsed) * .5) : 0
  const age = elapsed + fade
  param.setValueAtTime(0, at)
  if (fade) param.linearRampToValueAtTime(level(age), at + fade)
  if (age < rise * .42) param.linearRampToValueAtTime(peak * .73, start + rise * .42)
  if (age < rise) param.linearRampToValueAtTime(peak, start + rise)
  param.setTargetAtTime(peak * sustain, age < rise ? start + rise : at + fade, decay / 3)
  const end = start + gate
  const held = level(gate)
  param.setValueAtTime(held, end)
  param.exponentialRampToValueAtTime(Math.max(1e-7, held * .002), end + release * .94)
  param.linearRampToValueAtTime(0, end + release)
}

function lowpass(
  ctx: BaseAudioContext, patch: AnalogPatch, note: Note, id: Part,
  timing: Timing, motion: GainNode, second: boolean,
) {
  const { at, elapsed, gate } = timing
  const start = at - elapsed
  const [cutoff, emphasis, amount, rise, fall, sustain] = patch.filter
  const filter = ctx.createBiquadFilter()
  // Cascaded 12 dB/octave sections. Keep the second section damped so the
  // first one can ring on accents without doubling the resonant peak.
  filter.type = 'lowpass'
  filter.Q.value = second ? -3 : emphasis
  motion.connect(filter.detune)
  const key = (note.midi - reference[id]) / 12
  const base = cutoff * 2 ** (key * tracking[id]) * (second ? 1.14 : 1)
  const excursion = amount * (.32 + .97 * note.velocity)
  const attack = Math.min(rise, gate * .76)
  const decay = Math.min(fall, gate - attack)
  const frequency = (env: number) => Math.min(8600, base * 2 ** (excursion * env))
  const param = filter.frequency
  const envelope = (t: number) => sustain + (1 - sustain) * Math.exp(-3 * t / fall)
  const value = elapsed < attack ? elapsed / attack : envelope(elapsed - attack)
  param.setValueAtTime(frequency(value), at)
  if (elapsed < attack) param.exponentialRampToValueAtTime(frequency(1), start + attack)
  for (const part of [.14, .38, .69, 1]) {
    const age = attack + part * decay
    if (age > elapsed) param.exponentialRampToValueAtTime(frequency(envelope(part * decay)), start + age)
  }
  if (attack + decay < gate - 1e-5) param.exponentialRampToValueAtTime(frequency(sustain), start + gate)
  param.exponentialRampToValueAtTime(frequency(-.15), start + gate + patch.amp[3] * .75)
  return filter
}

export function analogVoice(
  bus: AudioNode, id: Part, note: Note, at: number, gate: number, patch: AnalogPatch,
  articulation?: Articulation,
) {
  const ctx = bus.context
  const { seconds = .625, previous, elapsed = 0, settings = defaultSynth, listeners } = articulation ?? {}
  const time = note.beat * seconds + elapsed
  const duration = gate + patch.amp[3]
  const hz = 440 * 2 ** ((note.midi - 69) / 12)
  const [octaves, rate] = patch.sweep
  const color = reference[id] * 1.39
  const motion = modulation(ctx, at, duration, t => {
    const phase = 2 * Math.PI * rate * (time + t)
    return octaves * 1200 * (.71 * Math.sin(phase + color) + .29 * Math.sin(2.37 * phase - color))
  })
  const timing = { at, elapsed, gate: gate + elapsed }
  const first = lowpass(ctx, patch, note, id, timing, motion.depth, false)
  const second = lowpass(ctx, patch, note, id, timing, motion.depth, true)
  sweepFilter(first.detune, note, at, articulation)
  sweepFilter(second.detune, note, at, articulation)
  const input = ctx.createGain()
  const shaper = ctx.createWaveShaper()
  shaper.curve = saturation
  shaper.oversample = '2x'
  const trim = ctx.createGain()
  // Saturating a narrow pulse shifts its mean away from zero. AC-couple
  // the mixer before applying the envelope so that bias doesn't thump.
  const coupling = ctx.createBiquadFilter()
  coupling.type = 'highpass'
  coupling.frequency.value = 18
  coupling.Q.value = -3
  const amp = ctx.createGain()
  input.connect(shaper).connect(trim).connect(coupling).connect(first).connect(second).connect(amp).connect(bus)
  amplitude(amp.gain, patch, patch.level * note.velocity, timing)

  const slide = portamento(note, timing.gate, seconds, patch.glide ?? 0, previous)
  const pitch = { at, hz, time, duration, ...slide, color, elapsed }
  const depths = patch.vcos.map((vco, i) => oscillator(input, vco, i, patch, pitch))

  function apply(synth: SynthSettings, smooth = true) {
    function set(param: AudioParam, value: number) {
      if (smooth) param.setTargetAtTime(value, ctx.currentTime, .025)
      else param.value = value
    }
    const drive = .25 + patch.drive * (synth.drive / 100) ** 1.3 * 2.75
    set(input.gain, drive / 3.2)
    // Keep the level of a nominal half-scale signal steady as drive increases.
    set(trim.gain, .5 / Math.tanh(drive * .5))
    set(motion.depth.gain, synth.motion / 50)
    for (const depth of depths) set(depth, synth.drift / 50)
  }
  apply(settings, false)
  if (listeners) {
    listeners.add(apply)
    motion.source.onended = () => listeners.delete(apply)
  }
}
