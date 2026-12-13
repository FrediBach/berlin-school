import { expect, it, vi } from 'vitest'
import { defaultSettings } from '../music/defaults'
import type { Song } from '../music/types'
import { filterContour } from './contour'
import type { Rack } from './rack'
import { schedule } from './schedule'

const song: Song = {
  settings: { ...defaultSettings(), bars: 8, bpm: 120, variation: 100 },
  totalBeats: 32,
  sections: [
    { name: 'Prelude', start: 0, end: 1 }, { name: 'Drift', start: 1, end: 3 },
    { name: 'Summit', start: 3, end: 6 }, { name: 'Coda', start: 6, end: 8 },
  ],
  notes: {
    pulse: [], counter: [], bass: [], lead: [], drums: [],
    pads: [{ beat: 0, midi: 60, velocity: .6, duration: 16 }],
  },
}

it('opens the pads over the quieter clocks, then brings the sequence forward at the summit', () => {
  const pulse = filterContour(song, 'pulse')!
  const pads = filterContour(song, 'pads')!
  expect(pulse.map(p => p.beat)).toEqual([0, 8, 18, 32])
  expect(pulse[0].cents).toBeLessThan(0)
  expect(pads[1].cents).toBeGreaterThan(pulse[1].cents)
  expect(pulse[2].cents).toBeGreaterThan(pads[2].cents)
  expect(pulse[3].cents).toBeLessThan(0)
  expect(filterContour(song, 'bass')!.every(p => Math.abs(p.cents) <= 300)).toBe(true)
  const half = filterContour({ ...song, settings: { ...song.settings, variation: 50 } }, 'pads')!
  expect(half.map(p => p.cents)).toEqual(pads.map(p => p.cents / 2))
})

it('leaves old songs, zero Variation and drums untouched', () => {
  expect(filterContour({ ...song, sections: undefined }, 'pads')).toBeUndefined()
  expect(filterContour({ ...song, settings: { ...song.settings, variation: 0 } }, 'pulse')).toBeUndefined()
  expect(filterContour(song, 'drums')).toBeUndefined()
})

function renderPad(patch: number, from: number, stem = false) {
  const settings = structuredClone(song.settings)
  settings.tracks.pads.voice = patch
  const param = {
    setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
    setTargetAtTime() {}, setValueCurveAtTime() {},
  }
  const node = () => ({
    connect: (destination: unknown) => destination, start() {}, stop() {}, setPeriodicWave() {},
    gain: { ...param }, frequency: { ...param }, Q: {}, offset: param,
    detune: { ...param, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
  })
  const context = {
    createGain: () => ({ ...node(), context }),
    createBiquadFilter: vi.fn(node), createWaveShaper: node, createConstantSource: node,
    createOscillator: node, createPeriodicWave() {},
  }
  const channels = Object.fromEntries(Object.keys(song.notes).map(id => [id, { gain: { context } }]))
  schedule({ channels } as unknown as Rack, { ...song, settings }, 10, from, from + .25, {
    resumeHeld: true, stem: stem ? 'pads' : undefined,
  })
  return context.createBiquadFilter.mock.results.map(result => result.value.detune)
    .filter(param => param.setValueAtTime.mock.calls.length)
    .map(param => [...param.setValueAtTime.mock.calls, ...param.linearRampToValueAtTime.mock.calls])
}

it.each([0, 5])('tracks a held chord through the same filter sweep in mix, stem and seek on patch %i', patch => {
  const mix = renderPad(patch, 0)
  expect(mix).toHaveLength(patch === 0 ? 1 : 2)
  expect(renderPad(patch, 0, true)).toEqual(mix)
  const [start, drift, end] = mix[0]
  expect([start[1], drift[1], end[1]]).toEqual([10, 14, 18])
  expect(drift[0]).toBeGreaterThan(start[0])
  expect(end[0]).toBeLessThan(drift[0])
  const resumed = renderPad(patch, 4)
  expect(resumed).toHaveLength(mix.length)
  for (const sweep of resumed) {
    expect(sweep).toEqual([[(start[0] + drift[0]) / 2, 12], drift, end])
  }
})
