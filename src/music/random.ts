import type { Settings, TrackId } from './types'

// Mulberry32. Isolated streams keep edits to one lane from reshuffling other lanes.
export function stream(seed: number, lane: number, bar = -1) {
  let state = seed ^ Math.imul(0x9e3779b9, lane) ^ Math.imul(0x85ebca6b, bar + 1)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let x = Math.imul(state ^ (state >>> 15), 1 | state)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

// Advance one part to a new motif without changing the progression or the
// random streams for the other parts.
export function patternSeed(settings: Settings, id: TrackId) {
  return settings.seed ^ Math.imul(settings.tracks[id].pattern - 1, 0xc2b2ae35)
}
