import { afterEach, expect, it, vi } from 'vitest'
import { bypassedMasterBus, defaultMasterBus, defaultSettings } from '../music/defaults'
import { createMaster, prepareMaster } from './master'

afterEach(() => vi.unstubAllGlobals())

it('keeps the original volume curve and no delay on stems and bypassed exports', () => {
  const ctx = {
    startRendering() {},
    createGain: () => ({ gain: { value: 1 } }),
  } as unknown as OfflineAudioContext
  const settings = { ...defaultSettings(), master: 50 }
  const stem = createMaster(ctx, settings, true)
  const legacy = createMaster(ctx, { ...settings, masterBus: undefined }, false)
  const bypass = createMaster(ctx, { ...settings, masterBus: bypassedMasterBus }, false)
  for (const bus of [stem, legacy, bypass]) {
    expect(bus.latency).toBe(0)
    expect((bus.node as GainNode).gain.value).toBeCloseTo(1.6 * .5 ** 1.5)
  }
})

it('loads one worklet per context and lets an older song enable processing in place', async () => {
  const addModule = vi.fn(async () => {})
  const ctx = { sampleRate: 48000, audioWorklet: { addModule } } as unknown as AudioContext
  const port = { postMessage: vi.fn(), close: vi.fn() }
  vi.stubGlobal('AudioWorkletNode', class { port = port })
  await Promise.all([prepareMaster(ctx), prepareMaster(ctx)])
  expect(addModule).toHaveBeenCalledOnce()
  const settings = defaultSettings()
  const bus = createMaster(ctx, { ...settings, masterBus: undefined }, false)
  bus.update?.({ ...settings, master: 0 })
  expect(port.postMessage).toHaveBeenCalledWith({ settings: defaultMasterBus, volume: 0 })
  bus.dispose?.()
  expect(port.close).toHaveBeenCalledOnce()
})
