import { stream } from '../music/random'

// Synthesize the same waveform for every device and let Web Audio resample it.
export const rate = 44100
export const tau = 2 * Math.PI

export function noise(seed: number) {
  const random = stream(seed, 0)
  return () => random() * 2 - 1
}

// Fixed-frequency biquad. The bandpass has unity gain at its centre.
export function filter(kind: 'lowpass' | 'highpass' | 'bandpass', hz: number, q = Math.SQRT1_2) {
  const omega = tau * hz / rate
  const cos = Math.cos(omega)
  const alpha = Math.sin(omega) / (2 * q)
  const a0 = 1 + alpha
  const a1 = -2 * cos / a0
  const a2 = (1 - alpha) / a0
  const sign = kind === 'lowpass' ? 1 : -1
  const band = kind === 'bandpass'
  const b0 = (band ? alpha : (1 - sign * cos) / 2) / a0
  const b1 = band ? 0 : 2 * sign * b0
  const b2 = band ? -b0 : b0
  let z1 = 0, z2 = 0
  return (x: number) => {
    const y = x * b0 + z1
    z1 = x * b1 - y * a1 + z2
    z2 = x * b2 - y * a2
    return y
  }
}

export function render(seconds: number, sample: (t: number) => number) {
  const pcm = new Float32Array(Math.ceil(seconds * rate))
  for (let i = 0; i < pcm.length; i++) pcm[i] = sample(i / rate)
  const fade = Math.min(pcm.length, Math.round(.004 * rate))
  for (let i = 0; i < fade; i++) pcm[pcm.length - 1 - i] *= i / fade
  return pcm
}
