import { Dynamics, type BusControls } from './dynamics'

// TypeScript's DOM library only describes the main-thread side of AudioWorklet.
declare const sampleRate: number
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, processor: typeof MasterProcessor): void

class MasterProcessor extends AudioWorkletProcessor {
  private bus: Dynamics
  private active = true
  private meterFrames = 0
  private meter: boolean

  constructor({ processorOptions }: { processorOptions: BusControls & { meter: boolean } }) {
    super()
    this.bus = new Dynamics(sampleRate, processorOptions)
    this.meter = processorOptions.meter
    this.port.onmessage = ({ data }: MessageEvent<BusControls | null>) => {
      if (data) this.bus.update(data)
      else this.active = false
    }
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]) {
    if (!this.active) return false
    const [left, right] = outputs[0]
    const [l, r] = inputs[0]
    // Empty inputs occur between sources. Flush the lookahead line with zeros.
    this.bus.process(l ?? left, r ?? l ?? right, left, right)
    if (this.meter && (this.meterFrames += left.length) >= sampleRate / 20) {
      this.port.postMessage(this.bus.levels())
      this.meterFrames = 0
    }
    return true
  }
}

registerProcessor('master-bus', MasterProcessor)
