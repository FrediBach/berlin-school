import { expect, it } from 'vitest'
import { rate } from './drumDsp'
import { skin } from './skins'

// Measure the stable part of a ringing drum, after the attack has died out.
function pitch(hit: Float32Array, from: number, until: number) {
  const crossings: number[] = []
  for (let i = Math.floor(from * rate); i < until * rate; i++) {
    if (hit[i] < 0 && hit[i + 1] >= 0) crossings.push(i)
  }
  return rate * (crossings.length - 1) / (crossings[crossings.length - 1] - crossings[0])
}

function rms(hit: Float32Array, from: number) {
  const window = hit.subarray(from * rate, (from + .06) * rate)
  return Math.sqrt(window.reduce((sum, x) => sum + x * x, 0) / window.length)
}

it.each([
  ['CR-78', 62.5, .06, .18],
  ['TR-808', 50, .42, .65],
  ['TR-909', 52, .21, .36],
  ['TR-606', 60, .06, .18],
] as const)('keeps the %s kick tuning and relative sustain across accents', (machine, hz, min, max) => {
  for (const accent of [0, 1]) {
    const kick = skin(machine, 36, accent)
    expect(Math.abs(pitch(kick, .06, .16) - hz)).toBeLessThan(1)
    const sustain = rms(kick, .1) / rms(kick, 0)
    expect(sustain).toBeGreaterThan(min)
    expect(sustain).toBeLessThan(max)
  }
})

it('tunes the CR-78 bongos and conga to three separate resonances', () => {
  for (const [midi, hz] of [[60, 600], [61, 400], [64, 208]]) {
    expect(Math.abs(pitch(skin('CR-78', midi, 0), .014, .06) - hz)).toBeLessThan(2)
  }
})
