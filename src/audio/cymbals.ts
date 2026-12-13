import type { Machine } from '../music/drums'
import { filter, noise, rate, render, tau } from './drumDsp'

// Vary starting phases to approximate free-running pulse oscillators.
// Average across each switching edge to reduce aliasing.
function metal(hz: number[], variant: number) {
  const random = noise(3451 + variant)
  const phase = hz.map(() => .5 + .5 * random())
  const step = hz.map(f => f / rate)
  return () => {
    let sum = 0
    for (let i = 0; i < hz.length; i++) {
      const next = phase[i] + step[i]
      if (next >= 1) {
        phase[i] = next - 1
        sum += 2 * phase[i] / step[i] - 1
      } else {
        phase[i] = next
        sum += next < .48 ? 1 : Math.max(-1, 1 - 2 * (next - .48) / step[i])
      }
    }
    return sum
  }
}

function compuRhythm(midi: number, variant: number) {
  const white = noise(78 + midi * 7 + variant)
  if (midi !== 49) {
    // The hats are a narrow band of noise. Keep the optional Metallic
    // Beat on the cymbal so it doesn't whistle through every offbeat.
    const open = midi === 46
    const air = filter('highpass', 6900, .65)
    const hiss = filter('bandpass', open ? 8200 : 8100, open ? 8.8 : 7.8)
    // Allow for the loss of the upper band through the master low-pass.
    const level = open ? 2 : 1.65
    return render(open ? .292 : .105, t => {
      const attack = 1 - Math.exp(-t / (open ? .001 : .003))
      // A short initial splash over a softer wash on the open hat.
      // The closed hat swells, holds briefly, then shuts quite sharply.
      const envelope = open
        ? .55 * Math.exp(-t / .012) + .6 * Math.exp(-t / .175 - (t / .225) ** 5)
        : Math.exp(-t / .115 - (t / .075) ** 5)
      return level * hiss(air(white())) * attack * envelope
    })
  }
  const hiss = filter('bandpass', 5750, 2.6)
  const air = filter('highpass', 3450)
  const clink = metal([4080, 5620, 6170], variant)
  const ring = filter('bandpass', 5100, 1.3)
  const decay = .152
  return render(decay * 6, t => {
    const body = air(hiss(white())) * Math.exp(-t / decay)
    const strike = ring(clink()) * Math.exp(-t / .022)
    return .85 * Math.tanh(body + .09 * strike) * Math.min(1, t / .0008)
  })
}

function pulseCymbal(midi: number, variant: number, drumatix: boolean) {
  const pulses = metal(drumatix ? [245.1, 308.6, 367.6, 416.6, 438.5, 625]
    : [205.3, 304.4, 369.6, 522.7, 540, 800], variant)
  const sizzle = filter('bandpass', 7100, drumatix ? 2.6 : 4)
  const bright = filter('highpass', drumatix ? 7050 : 6250, 1.05)
  const wash = filter('bandpass', 3440, 3)
  const body = filter('highpass', 2650)
  const crash = midi === 49
  const hatLevel = midi === 42 ? (drumatix ? .44 : .38) : .31
  const decay = midi === 42 ? (drumatix ? .016 : .022) : drumatix ? .12 : .16
  const tail = drumatix ? .245 : .36
  return render(6 * (crash ? tail : decay), t => {
    const input = pulses()
    const top = bright(Math.tanh(sizzle(input) * (drumatix ? 5 : 3.8)))
    const attack = Math.min(1, t / (crash ? .002 : .0005))
    if (!crash) return hatLevel * attack * top * Math.exp(-t / decay)
    // Only the cymbal includes the lower band. Both bands decay together
    // on the 606. The 808 lets the body outlast the shimmer.
    const low = body(Math.tanh(wash(input) * 2.6))
    const high = top * Math.exp(-t / (drumatix ? tail : .125))
    return attack * (.25 * high + .19 * low * Math.exp(-t / tail))
  })
}

// Like the 909 memory layout, the two hats share 32K frames and each
// cymbal has a full 32K. These are original resonances and envelopes.
const digitalVoices: Record<number, { modes: number[]; frames: number; decay: number; level: number }> = {
  42: { modes: [3267, 4631, 5914, 7647, 9620], frames: 8192, decay: .027, level: .8 },
  46: { modes: [3035, 4181, 5647, 7331, 8693], frames: 24576, decay: .125, level: .73 },
  49: { modes: [2211, 2759, 3510, 4923, 5733], frames: 32768, decay: .24, level: .72 },
  51: { modes: [1511, 2477, 3184, 4761, 6225], frames: 32768, decay: .29, level: .63 },
}

function digital(midi: number, variant: number) {
  const clock = 30000
  const ride = midi === 51
  const white = noise(909 + 13 * midi)
  const { modes, frames, decay, level } = digitalVoices[midi]
  // The resonators run at the sample clock. Scale the biquad frequencies
  // to keep the same pitch when clocked below the output rate.
  const resonators = modes.map(hz => filter('bandpass', hz * rate / clock, ride ? 70 : 36))
  const air = filter('highpass', (ride ? 4200 : 6100) * rate / clock)
  const pcm = new Int8Array(frames)
  for (let i = 0; i < pcm.length; i++) {
    const t = i / clock
    const input = white()
    let ring = 0
    for (const mode of resonators) ring += mode(input)
    const stick = Math.exp(-t / .009)
    const bell = ride ? .23 * Math.sin(tau * 1758 * t) + .14 * Math.sin(tau * 2713 * t) : 0
    const strike = (variant ? .34 : .23) * stick * Math.sin(tau * (ride ? 4673 : 3629) * t)
    const wash = air(input) * ((ride ? .31 : .67) + .43 * stick)
    // Quantize before the envelope so quiet tails retain the full
    // resolution of the six-bit signal.
    pcm[i] = Math.round(31 * Math.tanh(ring * 1.25 + wash + bell + strike))
  }
  const tone = filter('lowpass', 13200)
  return render((pcm.length - 1) / clock, t => {
    const pos = t * clock
    const i = Math.floor(pos)
    const sample = pcm[i] + (pcm[i + 1] - pcm[i]) * (pos - i)
    return level * tone(sample / 31) * Math.min(1, t / .0006) * Math.exp(-t / decay)
  })
}

export function cymbal(machine: Machine, midi: number, variant: number) {
  if (machine === 'CR-78') return compuRhythm(midi, variant)
  if (machine === 'TR-909') return digital(midi, variant)
  return pulseCymbal(midi, variant, machine === 'TR-606')
}
