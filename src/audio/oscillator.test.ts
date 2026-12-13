import { expect, it } from 'vitest'
import { analogPatches } from './analogPatches'
import { oscillator } from './oscillator'

function param() {
  return {
    value: 0, curve: new Float32Array(0),
    setValueCurveAtTime(values: Float32Array<ArrayBuffer>) { this.curve = values },
  }
}

function play(elapsed = 0, ratio = 3.75) {
  type Wave = { real: Float32Array; imag: Float32Array }
  type Param = ReturnType<typeof param>
  const frames: { wave: Wave; gain: Param; frequency: Param }[] = []
  const context = {
    createGain: () => ({ gain: param(), connect() {} }),
    createConstantSource: () => ({ offset: param(), start() {}, stop() {}, connect() {} }),
    createPeriodicWave: (real: Float32Array, imag: Float32Array) => ({ real, imag }),
    createOscillator() {
      let wave: Wave
      const frequency = param()
      return {
        frequency, detune: param(), start() {}, stop() {},
        setPeriodicWave(table: Wave) { wave = table },
        connect(node: { gain: Param }) {
          frames.push({ wave, gain: node.gain, frequency })
          return node
        },
      }
    },
  }
  const patch = structuredClone(analogPatches.pulse[0])
  patch.filter[4] = .5
  oscillator({ context } as unknown as AudioNode, ['sync', 1, 0, .7, ratio], 0, patch, {
    hz: 440, time: 8 + elapsed, at: 3, duration: 1 - elapsed, elapsed, slide: 0, glide: 0, color: 4,
  })
  return frames
}

it('resets the slave saw on each master cycle and sweeps its harmonics without retuning the note', () => {
  const frames = play(0, 4)
  for (const { frequency } of frames) expect(frequency.value).toBe(440)
  const { real, imag } = frames[0].wave
  for (const n of [0, 1, 2, 3, 5, 6, 7]) expect(Math.hypot(real[n], imag[n])).toBeCloseTo(0)
  expect(imag[4]).toBeCloseTo(-2 / Math.PI)
  expect(frames[0].gain.curve[0]).toBeCloseTo(.7)
  expect(frames[0].gain.curve.at(-1)).toBeCloseTo(0)
  const last = frames.at(-1)!
  expect(Math.hypot(last.wave.real[1], last.wave.imag[1])).toBeGreaterThan(.5)
  expect(last.gain.curve[0]).toBeCloseTo(0)
  expect(last.gain.curve.at(-1)).toBeCloseTo(.7)
})

it('fits three whole saws and a partial saw into one cycle at a fractional sync ratio', () => {
  const { real, imag } = play()[0].wave
  // Sample away from the rounded edges. Removing DC shifts this ramp by .05.
  for (const phase of [.15, .25, .35, .55, .75, .85, .95]) {
    const sample = real.reduce((sum, coefficient, n) => {
      const angle = 2 * Math.PI * n * phase
      return sum + coefficient * Math.cos(angle) + imag[n] * Math.sin(angle)
    }, 0)
    expect(sample).toBeCloseTo(2 * ((phase * 3.75) % 1) - .95, 1)
  }
})

it('resumes at the current sync crossfade and skips spent oscillators', () => {
  const midway = play(.25)
  const active = midway.filter(({ gain }) => gain.curve[0] > .001)
  expect(active).toHaveLength(2)
  for (const { gain } of active) expect(gain.curve[0]).toBeCloseTo(.7 / Math.sqrt(2))
  const held = play(.75)
  expect(held).toHaveLength(1)
  expect(held[0].wave).toEqual(play().at(-1)!.wave)
  expect(held[0].gain.value).toBe(.7)
})
