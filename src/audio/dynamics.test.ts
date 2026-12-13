import { expect, it } from 'vitest'
import { bypassedMasterBus, defaultMasterBus } from '../music/defaults'
import { Dynamics } from './dynamics'

const rate = 48000
const gain = (db: number) => 10 ** (db / 20)

function steady(bus: Dynamics, level: number, seconds: number) {
  const input = new Float32Array(rate * seconds).fill(level)
  const output = new Float32Array(input.length)
  bus.process(input, input, output, new Float32Array(input.length))
  return output
}

it('preserves bypassed audio after lookahead and smooths live fader changes', () => {
  const bus = new Dynamics(rate, { settings: bypassedMasterBus, volume: .5 })
  const output = steady(bus, .5, .1)
  expect(output.slice(0, bus.latency).every(sample => sample === 0)).toBe(true)
  expect(output.slice(bus.latency).every(sample => sample === .25)).toBe(true)
  bus.update({ settings: bypassedMasterBus, volume: 0 })
  const muted = steady(bus, .5, .25)
  expect(muted[bus.latency]).toBeCloseTo(.25)
  expect(muted.at(-1)).toBeCloseTo(0, 6)
})

it('compresses 12 dB above threshold to 4 dB at 3:1 and releases gradually', () => {
  const settings = { ...defaultMasterBus, optimiser: false, threshold: -24, ratio: 3, attack: 30, release: 100 }
  const bus = new Dynamics(rate, { settings, volume: 1 })
  const loud = steady(bus, gain(-12), .5)
  expect(loud[bus.latency]).toBeCloseTo(gain(-12))
  expect(loud[rate * .02]).toBeGreaterThan(gain(-20))
  expect(loud.at(-1)).toBeCloseTo(gain(-20), 4)
  expect(bus.levels().reduction).toBeCloseTo(8)
  const soft = steady(bus, gain(-32), 1)
  expect(soft[rate * .05]).toBeLessThan(gain(-32))
  expect(soft.at(-1)).toBeCloseTo(gain(-32), 4)
})

it.each([[-30, 6], [-20, 3], [-8, -6]])('trims %i dB RMS toward the target within ±6 dB', (input, trim) => {
  const settings = { ...defaultMasterBus, compressor: false, target: -17 }
  const bus = new Dynamics(rate, { settings, volume: .5 })
  const output = steady(bus, gain(input), 12)
  expect(bus.levels().trim).toBeCloseTo(trim, 2)
  expect(output.at(-1)).toBeCloseTo(.5 * gain(input + trim), 3)
})

it('holds trim across rests, stays silent and returns to unity on live bypass', () => {
  const bus = new Dynamics(rate, { settings: defaultMasterBus, volume: 1 })
  steady(bus, .04, 1)
  const { trim } = bus.levels()
  expect(trim).toBeGreaterThan(0)
  const rest = steady(bus, 0, 2)
  expect(rest.slice(bus.latency).every(sample => sample === 0)).toBe(true)
  expect(bus.levels().trim).toBeCloseTo(trim, 2)
  bus.update({ settings: bypassedMasterBus, volume: 1 })
  expect(steady(bus, .04, .5).at(-1)).toBeCloseTo(.04, 5)
})

it.each([44100, 48000])('limits stereo peaks across render blocks at %i Hz without shifting the image', hz => {
  const settings = { ...defaultMasterBus, ceiling: -3 }
  const bus = new Dynamics(hz, { settings, volume: 1.6 })
  const left = new Float32Array(2048)
  const right = new Float32Array(left.length)
  const impulses = [0, 87, 96, 127, 128, 257, 611, 1023, 1501]
  for (const i of impulses) {
    left[i] = i % 2 ? -2 : .25
    right[i] = i % 2 ? .25 : -2
  }
  for (let i = 0; i < left.length; i += 128) {
    const l = left.subarray(i, i + 128)
    const r = right.subarray(i, i + 128)
    bus.process(l, r, l, r)
  }
  for (const i of impulses) {
    const l = left[i + bus.latency]
    const r = right[i + bus.latency]
    const peak = Math.max(Math.abs(l), Math.abs(r))
    expect(peak).toBeLessThanOrEqual(gain(settings.ceiling) + 1e-6)
    expect(peak).toBeGreaterThan(.5)
    expect(l / r).toBeCloseTo(i % 2 ? -8 : -.125, 5)
  }
})
