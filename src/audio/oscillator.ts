import type { AnalogPatch, Vco } from './analogPatches'

const tau = Math.PI * 2
const phases = 16
const tables = new WeakMap<BaseAudioContext, Map<number, PeriodicWave>>()

// The oscillator node band-limits the partials at playback pitch. Rotate the
// Fourier coefficients to start partway through a cycle, including at time 0.
function wave(ctx: BaseAudioContext, triangle: boolean, phase: number) {
  let bank = tables.get(ctx)
  if (!bank) {
    bank = new Map()
    tables.set(ctx, bank)
  }
  const step = Math.round(phase * phases) & (phases - 1)
  const key = (triangle ? phases : 0) + step
  const cached = bank.get(key)
  if (cached) return cached
  const real = new Float32Array(129)
  const imag = new Float32Array(129)
  for (let n = 1; n < real.length; n++) {
    // Slightly rounded ramp edges. No DC term, including on asymmetric pulses.
    const size = triangle ? 8 * Math.sin(n * Math.PI / 2) / (n * n * Math.PI ** 2)
      : -2 / (n * Math.PI) / (1 + (n / 73) ** 2)
    const angle = tau * step * n / phases
    real[n] = size * Math.sin(angle)
    imag[n] = size * Math.cos(angle)
  }
  const table = ctx.createPeriodicWave(real, imag, { disableNormalization: true })
  bank.set(key, table)
  return table
}

// Curves are continuous at audio rate. Their time origin is the score,
// independent of the scheduler's look-ahead and offline rendering windows.
function curve(duration: number, rate: number, value: (time: number) => number) {
  const count = Math.ceil(duration * rate) + 1
  return Float32Array.from({ length: count }, (_, i) => value(i * duration / (count - 1)))
}

export function modulation(ctx: BaseAudioContext, at: number, duration: number, value: (t: number) => number) {
  const source = ctx.createConstantSource()
  const depth = ctx.createGain()
  source.offset.setValueCurveAtTime(curve(duration, 12, value), at, duration)
  source.connect(depth)
  source.start(at)
  source.stop(at + duration)
  return { depth, source }
}

export interface Pitch {
  hz: number
  time: number
  at: number
  duration: number
  elapsed: number
  slide: number
  glide: number
  color: number
}

export function oscillator(
  dest: AudioNode, vco: Vco, index: number, patch: AnalogPatch, pitch: Pitch,
) {
  const ctx = dest.context
  const [shape, ratio, cents, weight, duty = .4] = vco
  const { at, time, duration, slide, glide, color } = pitch
  const hz = pitch.hz * ratio * 2 ** (cents / 1200)
  const voice = 1.91 * index + color
  const drift = modulation(ctx, at, duration, t => {
    const clock = time + t
    return 2.6 * Math.sin((.61 + index * .15) * clock + voice)
      + 1.45 * Math.sin(1.37 * clock - voice) + .63 * Math.sin(5.19 * clock + 2 * voice)
  })
  const phase = time * hz + .16 * index + .32 * Math.sin(.88 * time + voice) + color
  const expression = patch.vibrato || glide > 0 ? curve(duration, 96, t => {
    const age = t + pitch.elapsed
    const bend = glide > 0 ? slide * Math.exp(-4.8 * age / glide) : 0
    if (!patch.vibrato) return bend
    const [amount, rate] = patch.vibrato
    const fade = Math.min(1, Math.max(0, (age - .09) / .36))
    return bend + fade * amount * Math.sin(tau * rate * age + color)
  }) : null

  function ramp(startPhase: number, gain: number, shift?: Float32Array<ArrayBuffer>) {
    const osc = ctx.createOscillator()
    osc.setPeriodicWave(wave(ctx, shape === 'triangle', startPhase))
    if (shift) osc.frequency.setValueCurveAtTime(shift, at, duration)
    else osc.frequency.value = hz
    if (expression) osc.detune.setValueCurveAtTime(expression, at, duration)
    drift.depth.connect(osc.detune)
    const mix = ctx.createGain()
    mix.gain.value = gain
    osc.connect(mix).connect(dest)
    osc.start(at)
    osc.stop(at + duration)
  }

  ramp(phase, weight)
  if (shape === 'pulse') {
    // Two opposite ramps form a pulse. Offset their phases by the duty
    // cycle, then vary one frequency by the derivative of the desired width.
    const rate = tau * (.29 + index * .07)
    const angle = rate * time + color
    const depth = Math.min(.125, duty * .39)
    const width = duty + depth * Math.sin(angle)
    const hzCurve = curve(duration, 24, t => hz - depth * rate * Math.cos(angle + rate * t))
    ramp(phase - width, -weight, hzCurve)
  }
  return drift.depth.gain
}
