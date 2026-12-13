import { curve, modulation, type Pitch } from './oscillator'

export type TapeVoice = 'strings' | 'choir' | 'flute'

const tau = 2 * Math.PI
const waves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>()
const flutePartials = [0, 1, .23, .16, .065, .036, .019]

// Give each key its own recording colour. Body resonances and the choir's
// open vowel stay at fixed frequencies as different harmonics pass through.
function harmonic(tape: TapeVoice, n: number, hz: number) {
  const f = n * hz
  const peak = (center: number, width: number) => 1 / (1 + ((f - center) / width) ** 2)
  switch (tape) {
    case 'strings':
      return (.55 + .7 * peak(480, 190) + 1.6 * peak(2450, 690)) / n ** .83
    case 'choir':
      return (.34 + 3.6 * peak(740, 95) + 2.8 * peak(1150, 120) + 1.9 * peak(2650, 210)) / n ** 1.15
    case 'flute':
      return flutePartials[n] ?? 0
  }
}

function tapeWave(ctx: BaseAudioContext, tape: TapeVoice, hz: number) {
  let bank = waves.get(ctx)
  if (!bank) waves.set(ctx, bank = new Map())
  const key = tape + hz
  const cached = bank.get(key)
  if (cached) return cached

  const real = new Float32Array(tape === 'flute' ? flutePartials.length : 97)
  const imag = new Float32Array(real.length)
  let energy = 0
  for (let n = 1; n < real.length; n++) {
    const level = harmonic(tape, n, hz) / (1 + (n * hz / 4250) ** 4)
    const phase = 2.1 * Math.sin(hz * .17 + n * 3.71)
    real[n] = level * Math.sin(phase)
    imag[n] = level * Math.cos(phase)
    energy += level * level / 2
  }
  // Equalize RMS across keys, including pitches that land on a formant.
  const gain = .37 / Math.sqrt(energy)
  for (let n = 1; n < real.length; n++) {
    real[n] *= gain
    imag[n] *= gain
  }
  const wave = ctx.createPeriodicWave(real, imag, { disableNormalization: true })
  bank.set(key, wave)
  return wave
}

export function mellotron(dest: AudioNode, tape: TapeVoice, pitch: Pitch, noise: AudioBuffer): AudioParam[] {
  const ctx = dest.context
  const { hz, at, duration, elapsed, time } = pitch
  const wave = tapeWave(ctx, tape, hz)
  // All the performers on a strip share the same tape speed. The slow wow
  // follows the transport, while the faster flutter varies between keys.
  const { depth } = modulation(ctx, at, duration, t =>
    5.5 * Math.sin(tau * .63 * (time + t)) + 2.7 * Math.sin(tau * 1.4 * (time + t) + hz)
    + 1.6 * Math.sin(tau * 11.3 * (time + t) - hz), 96)

  const tuning = tape === 'flute' ? [0] : [-8, 1, 7]
  const ensemble = ctx.createGain()
  ensemble.gain.value = 1 / Math.sqrt(tuning.length)
  ensemble.connect(dest)
  for (const [i, cents] of tuning.entries()) {
    const osc = ctx.createOscillator()
    osc.setPeriodicWave(wave)
    osc.frequency.value = hz
    // Brief pitch dip at engagement, then independent playing vibrato.
    const rate = 4.65 + .45 * i + .24 * Math.sin(hz)
    osc.detune.setValueCurveAtTime(curve(duration, 96, t => {
      const age = elapsed + t
      const vibrato = (tape === 'flute' ? 9 : 17) * Math.min(1, age / .35)
      return cents - (28 + i * 13) * Math.exp(-age / .032)
        + vibrato * Math.sin(tau * rate * age + hz + i * 2.3)
    }), at, duration)
    depth.connect(osc.detune)
    osc.connect(ensemble)
    osc.start(at)
    osc.stop(at + duration)
  }

  // Bow or breath noise settles to a quiet hiss. Resume the strip at its
  // current age so a seek into a chord doesn't repeat the attack.
  const air = ctx.createBufferSource()
  air.buffer = noise
  air.loop = true
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = tape === 'flute' ? 1650 : 2800
  band.Q.value = .9
  const mix = ctx.createGain()
  const hiss = tape === 'flute' ? .11 : tape === 'strings' ? .073 : .038
  mix.gain.setValueAtTime(hiss * (1 + 3 * Math.exp(-elapsed / .085)), at)
  mix.gain.setTargetAtTime(hiss, at, .085)
  air.connect(band).connect(mix).connect(dest)
  air.start(at, (hz * .073 + elapsed) % noise.duration)
  air.stop(at + duration)
  return [depth.gain]
}
