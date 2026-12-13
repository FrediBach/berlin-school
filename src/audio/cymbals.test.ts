import { expect, it } from 'vitest'
import { cymbal } from './cymbals'
import { filter, rate, tau } from './drumDsp'

// Measure one frequency in the first 80 ms, independent of starting phase.
function partial(samples: Float32Array, hz: number) {
  const n = Math.round(.08 * rate)
  let real = 0, imaginary = 0
  for (let i = 0; i < n; i++) {
    const phase = tau * hz * i / rate
    real += samples[i] * Math.cos(phase)
    imaginary += samples[i] * Math.sin(phase)
  }
  return 2 * Math.hypot(real, imaginary) / n
}

function energy(samples: Float32Array, from = 0) {
  return samples.subarray(Math.round(from * rate)).reduce((sum, x) => sum + x * x, 0)
}

it('keeps the CR-78 Metallic Beat on the cymbal and the hats concentrated around 8 kHz', () => {
  const frequencies = [4080, 5620, 6170]
  const crash = cymbal('CR-78', 49, 0)
  for (const hz of frequencies) expect(partial(crash, hz)).toBeGreaterThan(.01)
  for (const midi of [42, 46]) {
    for (const variant of [0, 1]) {
      const hat = cymbal('CR-78', midi, variant)
      const band = hat.map(filter('bandpass', 8200, 7))
      expect(energy(band) / energy(hat)).toBeGreaterThan(.45)
      for (const hz of frequencies) expect(partial(hat, hz)).toBeLessThan(.005)
    }
  }
})

it('lets the CR-78 closed hat swell before shutting and the open hat ring out', () => {
  for (const variant of [0, 1]) {
    const closed = cymbal('CR-78', 42, variant)
    const open = cymbal('CR-78', 46, variant)
    expect(energy(closed, .01) / energy(closed)).toBeGreaterThan(.8)
    expect(energy(closed, .04) / energy(closed)).toBeGreaterThan(.2)
    expect(energy(closed, .08) / energy(closed)).toBeLessThan(.005)
    expect(energy(open, .08) / energy(open)).toBeGreaterThan(.16)
    expect(energy(open, .215) / energy(open)).toBeLessThan(.007)
  }
})

it('keeps the different 800 Hz and 625 Hz pulse harmonics in the two analog hats', () => {
  const eight = cymbal('TR-808', 46, 0)
  const six = cymbal('TR-606', 46, 0)
  expect(partial(eight, 9 * 800)).toBeGreaterThan(4 * partial(six, 9 * 800))
  expect(partial(six, 11 * 625)).toBeGreaterThan(4 * partial(eight, 11 * 625))
})

it('brings out the pitched bell on the 909 ride above the crash', () => {
  const ride = cymbal('TR-909', 51, 0)
  const crash = cymbal('TR-909', 49, 0)
  expect(partial(ride, 1758)).toBeGreaterThan(5 * partial(crash, 1758))
})
