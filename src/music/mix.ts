import { clamp } from '@/lib/utils'
import type { Settings } from './types'

export const presets = ['Steady', 'Build', 'Wind down', 'Rise and fall'] as const
export const lengths = [2, 4, 8, 16] as const

type Levels = Pick<Settings, 'bpm' | 'density' | 'brightness'>

export interface MixPlan {
  preset: typeof presets[number]
  songs: typeof lengths[number]
  step: number
  start?: Levels
}

export const defaultMix: MixPlan = { preset: 'Steady', songs: 4, step: 0 }

export function mixLevel({ preset, songs }: MixPlan, step: number) {
  const fraction = step / songs
  switch (preset) {
    case 'Steady': return 0
    case 'Build': return fraction
    case 'Wind down': return -fraction
    case 'Rise and fall': return 1 - Math.abs(2 * fraction - 1)
  }
}

// Interpolate from the original values so rounding and limits never cause
// drift on the return trip, even after many cycles.
export function mixValues(start: Levels, level: number): Levels {
  const move = (value: number, amount: number, min = 0, max = 100) => {
    const target = clamp(value + Math.sign(level) * amount, min, max)
    return Math.round(value + (target - value) * Math.abs(level))
  }
  return {
    bpm: move(start.bpm, 12, 60, 160),
    density: move(start.density, 20),
    brightness: move(start.brightness, 16),
  }
}

export function currentPlan(plan: MixPlan, current: Levels): MixPlan {
  if (!plan.start) return plan
  const expected = mixValues(plan.start, mixLevel(plan, plan.step))
  // A manual tempo, density or brightness edit becomes the new starting point.
  if (expected.bpm !== current.bpm || expected.density !== current.density || expected.brightness !== current.brightness) {
    return { preset: plan.preset, songs: plan.songs, step: 0 }
  }
  return plan
}

export function nextMixStep(plan: MixPlan, current: Settings) {
  if (plan.preset === 'Steady') return { plan, settings: current }
  const { start = mixValues(current, 0), step, songs, preset } = currentPlan(plan, current)
  const next = preset === 'Rise and fall' ? (step + 1) % songs : Math.min(step + 1, songs)
  const values = mixValues(start, mixLevel(plan, next))
  return { plan: { preset, songs, start, step: next }, settings: { ...current, ...values } }
}
