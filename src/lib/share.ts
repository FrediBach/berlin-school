import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate'
import type { Project } from '@/hooks/useProject'
import { latestSongVersion } from '@/music/defaults'
import { forms } from '@/music/form'
import { styles } from '@/music/styles'
import { directions, patternCount, scales, synthBanks, trackIds } from '@/music/types'
import { voices } from '@/music/voices'

type Check = (value: unknown) => boolean

function object(fields: Record<string, Check>): Check {
  return value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const record = value as Record<string, unknown>
    return Object.keys(record).every(key => Object.hasOwn(fields, key)) &&
      Object.entries(fields).every(([key, check]) => check(record[key]))
  }
}

const optional = (check: Check): Check => value => value === undefined || check(value)
const oneOf = (values: readonly unknown[]): Check => value => values.includes(value)
const range = (min: number, max: number, step = 1): Check => value =>
  typeof value === 'number' && value >= min && value <= max && Number.isInteger(value / step)
const percent = range(0, 100)
const flag: Check = value => typeof value === 'boolean'
const seed = range(1, 0xffffffff)

// Only accept the portable song settings. In particular, links cannot route live MIDI.
const validProject = object({
  title: value => typeof value === 'string' && value.length > 0 && value.length <= 54,
  settings: object({
    version: range(1, latestSongVersion), seed, soundSeed: value => value === null || seed(value),
    form: optional(oneOf(forms)),
    leadStyle: oneOf(['Auto', ...styles]), root: range(0, 11), scale: oneOf(scales),
    bpm: range(60, 160), bars: oneOf([8, 16, 32, 64, 96, 128]),
    density: percent, variation: percent, swing: percent, brightness: percent,
    delay: percent, reverb: percent, master: percent,
    synth: optional(object({
      bank: oneOf(synthBanks), drive: percent, drift: percent, motion: percent, ensemble: percent,
    })),
    masterBus: optional(object({
      compressor: flag, threshold: range(-36, -6), ratio: range(1, 6, .5),
      attack: range(5, 100, 5), release: range(50, 600, 25),
      optimiser: flag, target: range(-24, -12), ceiling: range(-6, -.5, .5),
    })),
    tracks: object(Object.fromEntries(trackIds.map(id => {
      const index = range(0, voices[id].length - 1)
      return [id, object({
        voice: value => value === 'Auto' || index(value), voiceOffset: optional(index),
        volume: percent, pan: range(-100, 100), mute: flag, solo: flag,
        steps: range(3, 16), pattern: range(1, patternCount), octave: range(-1, 1),
        direction: oneOf(directions), activity: percent,
      })]
    }))),
  }),
})

const prefix = '#song=1.'

export function shareUrl(project: Project, location: Pick<Location, 'origin' | 'pathname'>) {
  const json = JSON.stringify(project, (key, value) => key === 'midi' ? undefined : value)
  const bytes = deflateSync(strToU8(json))
  const data = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  return location.origin + location.pathname + prefix + data
}

// Undefined means an ordinary visit, null means a broken or unsupported link.
export function readShare(hash: string): Project | null | undefined {
  if (!hash.startsWith('#song=')) return undefined
  if (!hash.startsWith(prefix) || hash.length > 4096) return null
  try {
    const data = hash.slice(prefix.length).replaceAll('-', '+').replaceAll('_', '/')
    const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0))
    const json = inflateSync(bytes, { out: new Uint8Array(8192) })
    if (json.length >= 8192) return null
    const project = JSON.parse(strFromU8(json))
    return validProject(project) ? project : null
  } catch {
    return null
  }
}
