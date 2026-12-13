import { expect, it, vi } from 'vitest'
import { amplitude, filterStages, portamento } from './analog'
import { analogPatches } from './analogPatches'
import { vintagePatches } from './vintagePatches'

it('gives the Moog patches the normalized four-pole response and the Odyssey a two-pole rolloff', () => {
  const [moog, odyssey] = vintagePatches.lead
  expect(filterStages(odyssey)).toHaveLength(1)
  const stages = filterStages(moog)
  expect(stages).toHaveLength(2)
  const feedback = 4 * moog.filter[1]
  for (const frequency of [.1, .8, 1, 2, 4]) {
    const gain = stages.reduce((level, { q, ratio }) => {
      const f = frequency / ratio
      return level / Math.hypot(1 - f ** 2, f / 10 ** (q / 20))
    }, 1)
    const real = 1 - 6 * frequency ** 2 + frequency ** 4 + feedback
    const imaginary = 4 * frequency * (1 - frequency ** 2)
    expect(gain).toBeCloseTo((1 + feedback) / Math.hypot(real, imaginary), 6)
  }
})

it('glides from a nearby note in the same phrase and limits the slide on fast steps', () => {
  const previous = { midi: 60, velocity: .8, beat: 0, duration: .9 }
  const next = { ...previous, midi: 64, beat: 1 }
  const slide = portamento(next, .5, .5, .08, previous)
  expect(slide).toEqual({ slide: -400, glide: .08 })
  expect(portamento(next, .05, .5, .08, previous).glide).toBeLessThan(.03)
  for (const change of [{ beat: 1.5 }, { beat: .7 }, { midi: 72 }, { midi: 60 }]) {
    expect(portamento({ ...next, ...change }, .5, .5, .08, previous).glide).toBe(0)
  }
  expect(portamento(next, .5, .5, .08).glide).toBe(0)
})

it('resumes a held pad close to sustain without replaying the attack or changing its release', () => {
  const patch = analogPatches.pads[0]
  function play(elapsed: number) {
    const gain = {
      setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
    }
    amplitude(gain as unknown as AudioParam, patch, 1, { at: 1 + elapsed, gate: 5, elapsed })
    return gain
  }
  const fresh = play(0)
  const resumed = play(3)
  const [level, time] = resumed.linearRampToValueAtTime.mock.calls[0]
  expect(level).toBeCloseTo(patch.amp[2], 2)
  expect(time).toBeGreaterThan(4)
  expect(time).toBeLessThan(4.02)
  expect(resumed.setValueAtTime.mock.calls.at(-1)).toEqual(fresh.setValueAtTime.mock.calls.at(-1))
  expect(resumed.exponentialRampToValueAtTime.mock.calls).toEqual(fresh.exponentialRampToValueAtTime.mock.calls)
  expect(resumed.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 6 + patch.amp[3])
})
