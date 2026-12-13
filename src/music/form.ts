import { stream } from './random'
import type { Settings, TrackId } from './types'

export interface Section {
  name: 'Prelude' | 'Pulse' | 'Theme' | 'Ascent' | 'Drift' | 'Return' | 'Summit' | 'Coda'
  start: number // zero-based bars, end exclusive
  end: number
}

// The high point can precede the quiet passage, or follow the reprise.
// In some pieces the machines take over from an early solo instead.
const paths: Section['name'][][] = [
  ['Prelude', 'Pulse', 'Theme', 'Ascent', 'Summit', 'Drift', 'Return', 'Coda'],
  ['Prelude', 'Theme', 'Pulse', 'Drift', 'Return', 'Ascent', 'Summit', 'Coda'],
  ['Prelude', 'Pulse', 'Theme', 'Ascent', 'Drift', 'Return', 'Summit', 'Coda'],
  ['Prelude', 'Theme', 'Ascent', 'Drift', 'Pulse', 'Return', 'Summit', 'Coda'],
]

export const forms = ['Auto', 'Slow build', 'Twin peaks', 'Ambient'] as const
export type Form = typeof forms[number]

const plans: Record<Exclude<Form, 'Auto'>, Section['name'][]> = {
  'Slow build': ['Prelude', 'Pulse', 'Theme', 'Ascent', 'Summit', 'Coda'],
  'Twin peaks': ['Prelude', 'Theme', 'Summit', 'Drift', 'Return', 'Summit', 'Coda'],
  Ambient: ['Prelude', 'Theme', 'Drift', 'Return', 'Drift', 'Coda'],
}

function fitPlan(path: Section['name'][], bars: number, random: () => number): Section[] {
  const phrase = bars === 8 ? 1 : bars <= 32 ? 2 : 4
  const lengths: number[] = path.map(name => bars === 8 && name === 'Theme' ? 2 : 1)
  // Extend the middle one phrase at a time. Visit each passage before
  // repeating so even long songs keep both peaks and breaks in proportion.
  const middle = path.slice(1, -1).map((_, i) => i + 1)
  let choices: number[] = []
  for (let used = lengths.reduce((a, b) => a + b); used < bars / phrase; used++) {
    if (!choices.length) choices = [...middle]
    const [index] = choices.splice(Math.floor(random() * choices.length), 1)
    lengths[index]++
  }
  let end = 0
  return path.map((name, i) => {
    const start = end
    end += lengths[i] * phrase
    return { name, start, end }
  })
}

export function arrange({ version, seed, bars, form = 'Auto' }: Settings): Section[] | undefined {
  if (version < 3) return
  if (form !== 'Auto' && Object.hasOwn(plans, form)) return fitPlan(plans[form], bars, stream(seed, 30))
  const random = stream(seed, 30)
  const path = paths[Math.floor(random() * paths.length)]
  const sections: Section[] = []
  let cursor = 0
  function add(name: Section['name'], length: number) {
    sections.push({ name, start: cursor, end: cursor + length })
    cursor += length
  }
  if (bars === 8) {
    // Make room for both halves of the hook even in a miniature.
    for (const name of path) {
      if (name !== 'Pulse' && name !== 'Ascent') add(name, name === 'Theme' || name === 'Return' ? 2 : 1)
    }
  } else {
    // Spend extra time on development, keeping the bookends short. Give
    // each extension to a different section, always in whole phrases.
    const phrase = bars <= 32 ? 2 : 4
    const units = bars / phrase
    const lengths = path.map(name => {
      if (name === 'Prelude' || name === 'Coda') return 1
      const span = Math.floor(units / path.length)
      return name === 'Drift' ? Math.max(1, span - 1) : span
    })
    const choices = path.map((_, i) => i)
    const spare = units - lengths.reduce((sum, n) => sum + n, 0)
    for (let i = 0; i < spare; i++) {
      const [index] = choices.splice(Math.floor(random() * choices.length), 1)
      lengths[index]++
    }
    path.forEach((name, i) => add(name, lengths[i] * phrase))
  }
  return sections
}

// A zero closes a lane completely, including sequencer downbeats. The
// clocks themselves keep running while a part is out of the arrangement.
export function levels({ name, start, end }: Section, bar: number): Record<TrackId, number> {
  const age = bar - start
  const length = end - start
  const t = age / Math.max(1, length - 1)
  switch (name) {
    case 'Prelude':
      return {
        pads: .76 + .36 * t, pulse: age < Math.min(2, length / 2) ? 0 : .46 + .38 * t,
        bass: 0, counter: 0, lead: 0, drums: 0,
      }
    case 'Pulse':
      return {
        pulse: .85 + .25 * t, bass: .78 + .24 * t, counter: t < .45 ? 0 : .85,
        pads: .77 - .36 * t, lead: 0, drums: t < .75 ? 0 : .48,
      }
    case 'Theme':
      return {
        pulse: 1.04, bass: .93, counter: t < .3 ? 0 : .78 + .2 * t,
        pads: .86, lead: age < 2 ? 1.1 : .83, drums: age < Math.min(2, length / 2) ? 0 : .8,
      }
    case 'Return':
      // Restate the tune over the higher clock before the bass comes back.
      return {
        pulse: .92 + .2 * t, bass: age < Math.min(2, length / 2) ? 0 : 1,
        counter: .85 + .2 * t, pads: .96, lead: age < 2 ? 1.1 : .9, drums: t < .5 ? 0 : .9,
      }
    case 'Ascent':
      return {
        pulse: 1 + .22 * t, bass: .98 + .16 * t, counter: .96 + .27 * t,
        pads: t < .5 ? 0 : .82, lead: .78 + .36 * t, drums: .78 + .24 * t,
      }
    case 'Drift':
      return {
        pulse: t < .8 ? 0 : .45, bass: 0, counter: 0,
        pads: 1.15, lead: .82, drums: 0,
      }
    case 'Summit':
      return { pulse: 1.28, bass: 1.17, counter: 1.24, pads: .98, lead: 1.21, drums: 1.12 }
    case 'Coda':
      return {
        pulse: end - bar > 1 ? .88 - .54 * t : 0, bass: length > 1 && t < .5 ? .64 : 0,
        counter: 0, pads: 1.06 - .3 * t, lead: .7, drums: 0,
      }
  }
}
