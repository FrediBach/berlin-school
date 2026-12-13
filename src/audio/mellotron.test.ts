import { expect, it, vi } from 'vitest'
import { mellotron, type TapeVoice } from './mellotron'

function play(tape: TapeVoice, hz: number, elapsed = 0) {
  const param = () => ({ setValueCurveAtTime: vi.fn(), setValueAtTime: vi.fn(), setTargetAtTime: vi.fn() })
  const node = () => ({
    connect: (next: unknown) => next, setPeriodicWave() {}, start: vi.fn(), stop: vi.fn(),
    offset: param(), detune: param(), gain: param(), frequency: {}, Q: {},
  })
  const motor = node()
  const noise = node()
  const context = {
    createConstantSource: () => motor, createBufferSource: () => noise,
    createOscillator: vi.fn(node), createGain: vi.fn(node), createBiquadFilter: node,
    createPeriodicWave: vi.fn((real: Float32Array, imag: Float32Array) =>
      real.map((value, i) => Math.hypot(value, imag[i]))),
  }
  const pitch = { hz, at: 2 + elapsed, time: 4 + elapsed, duration: 10 - elapsed, elapsed, color: 0, slide: 0, glide: 0 }
  const [drift] = mellotron({ context } as unknown as AudioNode, tape, pitch, { duration: 1 } as AudioBuffer)
  const partials = context.createPeriodicWave.mock.results[0].value as Float32Array
  const players = context.createOscillator.mock.results.map(r => r.value)
  const curves = [motor.offset, ...players.map(p => p.detune)].map(p => p.setValueCurveAtTime.mock.calls[0][0])
  const gains = context.createGain.mock.results.map(r => r.value.gain)
  const hiss = gains.find(gain => gain.setValueAtTime.mock.calls.length).setValueAtTime.mock.calls[0][0]
  return { partials, players, curves, noise, motor, hiss, drift, gains }
}

it('keeps the choir vowel in place across keys and separates the bright strings from the soft flute', () => {
  const low = play('choir', 185).partials
  const high = play('choir', 370).partials
  expect(low[4]).toBeGreaterThan(low[3])
  expect(low[4]).toBeGreaterThan(low[5])
  expect(high[2]).toBeGreaterThan(high[1])
  const strings = play('strings', 185).partials
  const flute = play('flute', 185).partials
  expect(strings[13]).toBeGreaterThan(.03)
  expect(strings[5]).toBeGreaterThan(2 * flute[5])
  expect(flute[1]).toBeGreaterThan(4 * flute[2])
  for (const wave of [low, high, strings, flute]) {
    expect(wave[0]).toBe(0)
    expect(Math.sqrt(wave.reduce((sum, size) => sum + size ** 2 / 2, 0))).toBeCloseTo(.37)
  }
})

it.each(['strings', 'choir', 'flute'] as const)('resumes %s wow, vibrato and noise without a fresh attack', tape => {
  const start = play(tape, 220)
  const seek = play(tape, 220, 8.5)
  expect(seek.players).toHaveLength(tape === 'flute' ? 1 : 3)
  expect(seek.gains).toContain(seek.drift)
  for (const [index, curve] of seek.curves.entries()) {
    expect(curve).toEqual(start.curves[index].slice(-curve.length))
    expect(Math.max(...curve)).toBeGreaterThan(Math.min(...curve))
  }
  expect(seek.hiss).toBeLessThan(start.hiss)
  expect(seek.noise.start.mock.calls[0][1]).toBeCloseTo((start.noise.start.mock.calls[0][1] + .5) % 1)
  for (const node of [seek.motor, ...seek.players, seek.noise]) expect(node.stop).toHaveBeenCalledWith(12)
})
