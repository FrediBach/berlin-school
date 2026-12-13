import { createHash } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import { compose } from '../music/compose'
import { defaultSettings } from '../music/defaults'
import { machines, padNames, pads } from '../music/drums'
import { machineStart, resolveVoice, voices } from '../music/voices'
import { hit, kits, machineNote, synthesize } from './drums'
import { rate } from './drumDsp'

it.each(machines)('renders distinct, repeatable $name instruments with headroom and complete tails', ({ name }) => {
  const sounds = new Set<string>()
  for (const midi of pads[name]) {
    expect(padNames[midi]).toBeTruthy()
    const first = synthesize(name, midi, 0)
    const hash = (pcm: Float32Array) => createHash('sha256').update(pcm).digest('hex')
    expect(hash(synthesize(name, midi, 0))).toBe(hash(first))
    sounds.add(hash(first))
    for (const pcm of [first, synthesize(name, midi, 1)]) {
      const peak = pcm.reduce((p, x) => Math.max(p, Math.abs(x)), 0)
      expect(peak).toBeGreaterThan(.15)
      expect(peak).toBeLessThan(1)
      expect(Math.abs(pcm.at(-1)!)).toBe(0)
    }
  }
  expect(sounds.size).toBe(pads[name].length)
})

it('keeps the score and covers all its percussion when switching machines', () => {
  const settings = defaultSettings()
  const score = compose(settings).notes.drums
  const keys = new Set(score.map(n => n.midi))
  for (const midi of [36, 38, 42, 46, 37, 39, 45, 50, 49, 56, 70, 73, 75]) expect(keys.has(midi)).toBe(true)
  for (const [i, { name }] of machines.entries()) {
    settings.tracks.drums.voice = machineStart + i
    const index = resolveVoice(settings, 'drums')
    expect(kits[index]).toBe(voices.drums[index].name)
    expect(compose(settings).notes.drums).toEqual(score)
    for (const midi of keys) expect(pads[name]).toContain(machineNote(name, midi))
  }
})

it('reuses waveforms at the right rate and only chokes hats on their own bus', () => {
  const damp = vi.fn()
  const start = vi.fn()
  const context = {
    sampleRate: 48000,
    createBuffer: vi.fn((_: number, length: number, hz: number) => ({
      duration: length / hz, getChannelData: () => new Float32Array(length),
    })),
    createBufferSource: () => ({ start, connect: (node: GainNode) => node }),
    createGain: () => ({ connect: vi.fn(), gain: { value: 0, setTargetAtTime: damp } }),
  }
  const bus = { context } as unknown as AudioNode
  const other = { context } as unknown as AudioNode
  hit(bus, 'TR-808', 46, .7, 1)
  hit(other, 'TR-808', 46, .7, 1.05)
  expect(context.createBuffer).toHaveBeenCalledExactlyOnceWith(1, expect.any(Number), rate)
  hit(bus, 'TR-808', 38, .7, 1.1)
  expect(damp).not.toHaveBeenCalled()
  hit(bus, 'TR-808', 42, .4, 1.25)
  expect(damp).toHaveBeenCalledExactlyOnceWith(0, 1.25, expect.any(Number))
  hit(other, 'TR-808', 42, .4, 1.4)
  expect(damp).toHaveBeenCalledTimes(2)
  expect(start.mock.calls.flat()).toEqual([1, 1.05, 1.1, 1.25, 1.4])
})
