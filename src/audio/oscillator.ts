import type { AnalogPatch, Vco } from './analogPatches'

const tau = Math.PI * 2
const phases = 16
const tables = new WeakMap<BaseAudioContext, Map<number | string, PeriodicWave>>()

// The oscillator node band-limits the partials at playback pitch. Rotate the
// Fourier coefficients to start partway through a cycle, including at time 0.
function wave(ctx: BaseAudioContext, triangle: boolean, phase: number, sync = 1) {
  let bank = tables.get(ctx)
  if (!bank) {
    bank = new Map()
    tables.set(ctx, bank)
  }
  const step = Math.round(phase * phases) & (phases - 1)
  const key = sync === 1 ? (triangle ? phases : 0) + step : `${sync}:${step}`
  const cached = bank.get(key)
  if (cached) return cached
  const real = new Float32Array(129)
  const imag = new Float32Array(129)
  // A hard-synced saw makes one full downward jump per completed slave
  // cycle, then a fractional jump as the master resets it. Sum those
  // shifted saws in the frequency domain to keep every edge band-limited.
  const resets = Math.ceil(sync) - 1
  for (let n = 1; n < real.length; n++) {
    // Slightly rounded ramp edges. No DC term, including on asymmetric pulses.
    const size = triangle ? 8 * Math.sin(n * Math.PI / 2) / (n * n * Math.PI ** 2)
      : -2 / (n * Math.PI) / (1 + (n / 73) ** 2)
    const angle = tau * step * n / phases
    let sine = (sync - resets) * Math.sin(angle)
    let cosine = (sync - resets) * Math.cos(angle)
    for (let k = 1; k <= resets; k++) {
      const shifted = angle - tau * n * k / sync
      sine += Math.sin(shifted)
      cosine += Math.cos(shifted)
    }
    real[n] = size * sine
    imag[n] = size * cosine
  }
  const table = ctx.createPeriodicWave(real, imag, { disableNormalization: true })
  bank.set(key, table)
  return table
}

// Curves are continuous at audio rate. Their time origin is the score,
// independent of the scheduler's look-ahead and offline rendering windows.
export function curve(duration: number, rate: number, value: (time: number) => number) {
  const count = Math.ceil(duration * rate) + 1
  return Float32Array.from({ length: count }, (_, i) => value(i * duration / (count - 1)))
}

export function modulation(ctx: BaseAudioContext, at: number, duration: number, value: (t: number) => number, rate = 12) {
  const source = ctx.createConstantSource()
  const depth = ctx.createGain()
  source.offset.setValueCurveAtTime(curve(duration, rate, value), at, duration)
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
  const [shape, ratio, cents, weight, widthOrSync] = vco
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

  function start(table: PeriodicWave, gain: number, length: number, shift?: Float32Array<ArrayBuffer>) {
    const osc = ctx.createOscillator()
    osc.setPeriodicWave(table)
    if (shift) osc.frequency.setValueCurveAtTime(shift, at, duration)
    else osc.frequency.value = hz
    if (expression) osc.detune.setValueCurveAtTime(expression, at, duration)
    drift.depth.connect(osc.detune)
    const mix = ctx.createGain()
    mix.gain.value = gain
    osc.connect(mix).connect(dest)
    osc.start(at)
    osc.stop(at + length)
    return mix.gain
  }

  if (shape === 'sync') {
    // Crossfade phase-locked spectra as the slave falls with the filter
    // envelope. The master keeps its pitch through the entire sweep.
    const peak = widthOrSync ?? 3.75
    const resting = 1.25
    const steps = Math.max(1, Math.ceil(2 * (peak - resting)))
    const decay = patch.filter[4]
    const span = decay / steps
    const { elapsed } = pitch
    for (let i = 0; i <= steps; i++) {
      const length = i === steps ? duration : Math.min(duration, (i + 1) * span - elapsed)
      if (length <= 0 || (i - 1) * span >= elapsed + duration) continue
      const sync = peak + (resting - peak) * i / steps
      const gain = start(wave(ctx, false, elapsed * hz, sync), weight, length)
      const sweep = Math.min(length, decay - elapsed)
      if (sweep > 0) gain.setValueCurveAtTime(curve(sweep, 12 / span, t => {
        const distance = Math.min(1, Math.abs((elapsed + t) / span - i))
        return weight * Math.cos(distance * Math.PI / 2)
      }), at, sweep)
    }
    return drift.depth.gain
  }

  start(wave(ctx, shape === 'triangle', phase), weight, duration)
  if (shape === 'pulse') {
    // Two opposite ramps form a pulse. Offset their phases by the duty
    // cycle, then vary one frequency by the derivative of the desired width.
    const duty = widthOrSync ?? .4
    const rate = tau * (.29 + index * .07)
    const angle = rate * time + color
    const depth = Math.min(.125, duty * .39)
    const width = duty + depth * Math.sin(angle)
    const hzCurve = curve(duration, 24, t => hz - depth * rate * Math.cos(angle + rate * t))
    start(wave(ctx, false, phase - width), -weight, duration, hzCurve)
  }
  return drift.depth.gain
}
