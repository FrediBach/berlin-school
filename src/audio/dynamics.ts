import type { MasterBusSettings } from '../music/types'

export interface MasterLevels {
  reduction: number
  trim: number
  limiting: number
}

export interface BusControls {
  settings: MasterBusSettings
  volume: number // linear fader gain
}

const gain = (db: number) => 10 ** (db / 20)
const db = (value: number) => 20 * Math.log10(value)

export function lookaheadFrames(rate: number) {
  return 2 * Math.round(rate * .002)
}

// Stereo-linked throughout. Fixed 2 ms windows keep timing independent of the
// browser's render quantum. Both channels use the same gain at every sample.
export class Dynamics {
  readonly latency: number
  private readonly size: number
  private readonly left: Float32Array
  private readonly right: Float32Array
  private index = 0
  private controls: BusControls
  private volume: number
  private readonly smoothing: number

  private energy = 0
  private power = 0
  private compressedEnergy = 0
  private slowPower = 0
  private compression = 1
  private trim = 1
  private compressionStep = 0
  private trimStep = 0

  private peak = 0
  private previousCap = 1
  private limit = 1
  private limitStep = 0

  constructor(rate: number, controls: BusControls) {
    this.latency = lookaheadFrames(rate)
    this.size = this.latency / 2
    this.left = new Float32Array(this.latency)
    this.right = new Float32Array(this.latency)
    this.smoothing = 1 - Math.exp(-1 / (.014 * rate))
    this.controls = controls
    this.volume = controls.volume
  }

  update(controls: BusControls) {
    this.controls = controls
  }

  levels(): MasterLevels {
    return { reduction: -db(this.compression), trim: db(this.trim), limiting: -db(this.limit) }
  }

  // Move one window towards a target with the given time constant in ms.
  private follow(current: number, target: number, ms: number) {
    return current + (target - current) * (1 - Math.exp(-2 / ms))
  }

  private finishWindow() {
    const { compressor, threshold, ratio, attack, release, optimiser, target, ceiling } = this.controls.settings
    this.power = this.follow(this.power, this.energy / this.size, 10)
    const over = 10 * Math.log10(this.power) - threshold
    // Quadratic soft knee extends 3 dB either side of the threshold.
    const knee = over <= -3 ? 0 : over >= 3 ? over : (over + 3) ** 2 / 12
    const wanted = compressor ? gain(-knee * (1 - 1 / ratio)) : 1
    const time = !compressor ? 15 : wanted < this.compression ? attack : release
    this.compressionStep = (this.follow(this.compression, wanted, time) - this.compression) / this.size

    // Follow sustained levels after compression, before the fader. Freeze on
    // rests and quiet tails so a gap doesn't turn up the next downbeat.
    const power = this.compressedEnergy / this.size
    let trim = this.trim
    if (power > 10 ** (-36 / 10)) {
      this.slowPower = this.follow(this.slowPower || power, power, 3000)
      const change = Math.max(-6, Math.min(6, target - 10 * Math.log10(this.slowPower)))
      const desired = gain(change)
      trim = this.follow(trim, desired, desired > trim ? 1500 : 500)
    }
    if (!optimiser) trim = this.follow(this.trim, 1, 15)
    this.trimStep = (trim - this.trim) / this.size

    // Each boundary gain must be safe for BOTH adjacent windows. Ramping
    // between those bounds catches even a single peak without hard clipping.
    const cap = optimiser && this.peak ? Math.min(1, gain(ceiling) / this.peak) : 1
    const next = Math.min(this.previousCap, cap, this.follow(this.limit, 1, 80))
    this.limitStep = (next - this.limit) / this.size
    this.previousCap = cap
    this.energy = this.compressedEnergy = this.peak = 0
  }

  process(left: Float32Array, right: Float32Array, outLeft: Float32Array, outRight: Float32Array) {
    for (let i = 0; i < outLeft.length; i++) {
      const l = left[i]
      const r = right[i]
      const power = (l * l + r * r) * .5
      this.energy += power
      this.compressedEnergy += power * this.compression ** 2
      this.volume += (this.controls.volume - this.volume) * this.smoothing
      const level = this.compression * this.trim * this.volume
      this.peak = Math.max(this.peak, Math.abs(l * level), Math.abs(r * level))

      const pos = this.index
      outLeft[i] = this.left[pos] * this.limit
      outRight[i] = this.right[pos] * this.limit
      this.left[pos] = l * level
      this.right[pos] = r * level
      this.compression += this.compressionStep
      this.trim += this.trimStep
      this.limit += this.limitStep
      this.index++
      if (this.index === this.size || this.index === this.latency) this.finishWindow()
      if (this.index === this.latency) this.index = 0
    }
  }
}
