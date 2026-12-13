import { patternSeed, stream } from './random'
import type { Settings } from './types'

export const styles = ['Lyrical', 'Floating', 'Syncopated', 'Cascading', 'Angular', 'Echoes'] as const
export type Style = (typeof styles)[number]

export function resolveStyle(settings: Settings): Style {
  if (settings.leadStyle !== 'Auto') return settings.leadStyle
  return styles[Math.floor(stream(patternSeed(settings, 'lead'), 7)() * styles.length)]
}

export function phrasingName(settings: Settings) {
  return settings.version === 1 && settings.leadStyle === 'Auto' ? 'Classic' : resolveStyle(settings)
}
