import { expect, it } from 'vitest'
import { defaultSettings } from './defaults'
import { defaultMix, nextMixStep, type MixPlan } from './mix'

const initial = defaultSettings()

function progression(preset: MixPlan['preset'], count: number, settings = initial) {
  let plan: MixPlan = { ...defaultMix, preset }
  return Array.from({ length: count }, () => {
    const next = nextMixStep(plan, settings)
    settings = next.settings
    plan = next.plan
    return settings
  })
}

it('keeps Steady unchanged and holds the end of a build or wind down', () => {
  expect(nextMixStep(defaultMix, initial).settings).toBe(initial)
  const build = progression('Build', 5)
  expect(build.map(s => s.bpm)).toEqual([99, 102, 105, 108, 108])
  expect(build[4]).toEqual({ ...initial, bpm: 108, density: 82, brightness: 71 })
  const wind = progression('Wind down', 5)
  expect(wind.map(s => s.bpm)).toEqual([93, 90, 87, 84, 84])
  expect(wind[4]).toEqual({ ...initial, bpm: 84, density: 42, brightness: 39 })
})

it('returns to the starting values on every cycle, including near the limits', () => {
  const start = { ...initial, bpm: 157, density: 90, brightness: 97 }
  const cycle = progression('Rise and fall', 8, start)
  expect(cycle[1]).toEqual({ ...start, bpm: 160, density: 100, brightness: 100 })
  expect(cycle[3]).toEqual(start)
  expect(cycle.slice(4)).toEqual(cycle.slice(0, 4))
  expect(progression('Wind down', 4, { ...initial, bpm: 62, density: 1, brightness: 5 })[3])
    .toMatchObject({ bpm: 60, density: 0, brightness: 0 })
})

it('takes a manual tempo edit as the new starting point without restarting for other controls', () => {
  const first = nextMixStep({ ...defaultMix, preset: 'Build', songs: 2 }, initial)
  const edit = nextMixStep(first.plan, { ...first.settings, bpm: 80 })
  expect(edit.plan.step).toBe(1)
  expect(edit.settings.bpm).toBe(86)
  const second = nextMixStep(edit.plan, { ...edit.settings, master: 33 })
  expect(second.plan.step).toBe(2)
  expect(second.settings).toMatchObject({ bpm: 92, master: 33 })
})
