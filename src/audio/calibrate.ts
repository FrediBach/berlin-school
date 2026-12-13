// Development only. Run via Vite to compare the same four bars on each voice.
import { compose } from '../music/compose'
import { defaultSettings } from '../music/defaults'
import type { Song, TrackId } from '../music/types'
import { voices } from '../music/voices'
import { sustainWeight } from './balance'
import { createRack } from './rack'
import { schedule } from './schedule'

// Seed, root, tempo, density, brightness and section.
const passages = [
  [481516, 2, 96, 62, 55, 'Summit'],
  [9287, 9, 80, 55, 50, 'Theme'],
  [319, 6, 122, 75, 70, 'Summit'],
  [77210, 0, 105, 65, 43, 'Return'],
  [9406, 4, 88, 72, 60, 'Summit'],
  [4312, 11, 112, 55, 55, 'Theme'],
] as const
const sequencePassages = [
  ...passages,
  [103, 7, 108, 58, 55, 'Summit'],
  [110, 5, 92, 62, 47, 'Summit'],
  [108, 10, 84, 66, 60, 'Summit'],
  [115, 3, 118, 72, 55, 'Summit'],
] as const

const rate = 44100

// K-weighted mean square at 44.1 kHz. Use the whole phrase, including
// decays and rests, so a short pluck is compared fairly with a held tone.
function level(buffer: AudioBuffer) {
  let power = 0
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0
    for (const x of buffer.getChannelData(ch)) {
      const y = 1.53084123005 * x - 2.65097999515 * x1 + 1.16907907992 * x2 + 1.66365511326 * y1 - .712595428073 * y2
      const z = y - 2 * y1 + y2 + 1.98916967363 * z1 - .989199035787 * z2
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
      z2 = z1
      z1 = z
      power += z * z
    }
  }
  return 10 * Math.log10(power / (buffer.length * buffer.numberOfChannels))
}

async function measure(song: Song, id: TrackId, voice: number, from: number) {
  const tracks = { ...song.settings.tracks, [id]: { ...song.settings.tracks[id], voice } }
  const settings = { ...song.settings, tracks }
  const seconds = 60 / settings.bpm
  const ctx = new OfflineAudioContext(2, Math.ceil((16 * seconds + 1.5) * rate), rate)
  const rack = createRack(ctx, settings, id)
  try {
    schedule(rack, { ...song, settings }, -from * seconds, from, from + 16, { stem: id, resumeHeld: true })
    const db = level(await ctx.startRendering())
    if (!Number.isFinite(db)) throw new Error(`Invalid level for ${id} voice ${voice}`)
    return db
  } finally {
    rack.disconnect()
  }
}

function trims(rows: number[][]) {
  if (!rows.length) throw new Error('No active passages')
  return rows[0].map((_, i) => {
    const total = rows.reduce((sum, row) => sum + row[i], 0)
    return Math.max(-3, Math.min(3, Math.round(10 * total / rows.length) / 10))
  })
}

export async function calibrate(id: TrackId) {
  const regular: number[][] = []
  const sustained: number[][] = []
  const sequence = id === 'pulse' || id === 'counter'
  const examples = sequence ? sequencePassages : passages
  for (const [seed, root, bpm, density, brightness, section] of examples) {
    // Version 4 is the same score without any voice compensation.
    const song = compose({ ...defaultSettings(), version: 4, seed, root, bpm, density, brightness })
    const passage = song.sections?.find(s => s.name === section)
    if (!passage) throw new Error(`Missing ${section} for seed ${seed}`)
    const from = passage.start * 4
    if (!song.notes[id].some(n => n.beat >= from && n.beat < from + 16)) continue
    // Keep only one offline graph and its stereo buffers in flight at a time.
    const levels = []
    for (const index of voices[id].keys()) levels.push(await measure(song, id, index, from))
    const sorted = [...levels].sort((a, b) => a - b)
    const median = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
    const group = sequence && sustainWeight(song.settings, id) >= .5 ? sustained : regular
    group.push(levels.map(db => median - db))
  }
  return { trimDb: trims(regular), sustainedDb: sequence ? trims(sustained) : undefined }
}
