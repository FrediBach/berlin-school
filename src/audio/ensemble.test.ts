import { expect, it, vi } from 'vitest'
import { createEnsemble } from './ensemble'

function node() {
  return {
    connect: vi.fn((next: unknown) => next),
    disconnect: vi.fn(),
    gain: { value: 1, setTargetAtTime: vi.fn() },
    frequency: { value: 0 },
    delayTime: { value: 0 },
    Q: { value: 0 },
    setPeriodicWave: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }
}

it('keeps the ensemble in parallel, ramps the wet level and retires its LFOs', () => {
  const context = {
    currentTime: 4,
    createBiquadFilter: vi.fn(node),
    createGain: vi.fn(node),
    createChannelSplitter: node,
    createChannelMerger: node,
    createOscillator: vi.fn(node),
    createDelay: node,
    createPeriodicWave: vi.fn(),
  }
  const input = node()
  const output = node()
  const ensemble = createEnsemble(context as unknown as BaseAudioContext,
    input as unknown as AudioNode, output as unknown as AudioNode)
  const wet = context.createGain.mock.results.map(r => r.value).find(n => n.connect.mock.calls[0][0] === output)
  ensemble.setDepth(0, false)
  expect(wet.gain.value).toBe(0)
  ensemble.setDepth(.7, true)
  expect(wet.gain.setTargetAtTime).toHaveBeenCalledWith(expect.any(Number), 4, expect.any(Number))
  expect(wet.gain.setTargetAtTime.mock.calls[0][0]).toBeGreaterThan(0)

  ensemble.disconnect()
  ensemble.disconnect()
  expect(input.disconnect).toHaveBeenCalledWith(context.createBiquadFilter.mock.results[0].value)
  expect(wet.disconnect).toHaveBeenCalledOnce()
  expect(output.disconnect).not.toHaveBeenCalled()
  expect(context.createOscillator).toHaveBeenCalled()
  for (const { value } of context.createOscillator.mock.results) {
    expect(value.start).toHaveBeenCalledWith(4)
    expect(value.stop).toHaveBeenCalledOnce()
    expect(value.disconnect).toHaveBeenCalledOnce()
  }
})
