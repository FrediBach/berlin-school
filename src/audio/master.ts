import { bypassedMasterBus } from '../music/defaults'
import type { Settings } from '../music/types'
import { Dynamics, lookaheadFrames, type BusControls, type MasterLevels } from './dynamics'
import moduleUrl from './master.worklet.ts?worker&url'

const modules = new WeakMap<BaseAudioContext, Promise<void>>()

export function prepareMaster(ctx: BaseAudioContext) {
  if (!ctx.audioWorklet) return
  let ready = modules.get(ctx)
  if (!ready) {
    ready = ctx.audioWorklet.addModule(moduleUrl).catch(error => {
      // A blocked or unavailable module shouldn't disable playback or export.
      modules.delete(ctx)
      console.warn('Using main-thread master processing', error)
    })
    modules.set(ctx, ready)
  }
  return ready
}

function controls(settings: Settings): BusControls {
  return {
    settings: settings.masterBus ?? bypassedMasterBus,
    volume: 1.6 * (settings.master / 100) ** 1.5,
  }
}

export function createMaster(ctx: BaseAudioContext, initial: Settings, stem: boolean) {
  const levels: MasterLevels = { reduction: 0, trim: 0, limiting: 0 }
  const params = controls(initial)
  const live = !('startRendering' in ctx)
  // Stems stay suitable for summing. Offline bypass can skip the delay too.
  if (stem || (!live && !params.settings.compressor && !params.settings.optimiser)) {
    const node = ctx.createGain()
    node.gain.value = params.volume
    return { node, levels, latency: 0 }
  }

  if (modules.has(ctx)) {
    const node = new AudioWorkletNode(ctx, 'master-bus', {
      channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2],
      processorOptions: { ...params, meter: live },
    })
    if (live) node.port.onmessage = ({ data }) => Object.assign(levels, data)
    return {
      node, levels, latency: lookaheadFrames(ctx.sampleRate),
      update: (settings: Settings) => node.port.postMessage(controls(settings)),
      dispose: () => { node.port.postMessage(null); node.port.close() },
    }
  }

  // Web Audio on an insecure origin (e.g. a local network preview) has no
  // AudioWorklet. Run the same processor in larger main-thread blocks.
  const bus = new Dynamics(ctx.sampleRate, params)
  const node = ctx.createScriptProcessor(1024, 2, 2)
  node.onaudioprocess = ({ inputBuffer, outputBuffer }) => {
    bus.process(inputBuffer.getChannelData(0), inputBuffer.getChannelData(1),
      outputBuffer.getChannelData(0), outputBuffer.getChannelData(1))
    if (live) Object.assign(levels, bus.levels())
  }
  return {
    // ScriptProcessor alternates between two buffers before playback.
    node, levels, latency: bus.latency + 2 * node.bufferSize,
    update: (settings: Settings) => bus.update(controls(settings)),
    dispose: () => { node.onaudioprocess = null },
  }
}
