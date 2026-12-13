// Three delay taps in parallel. Each gets a 120° offset on the slow sweep,
// with a gentler, faster ripple travelling in the opposite direction.
const tapTimes = [0.0083, 0.0127, 0.0179]
const waves = new WeakMap<BaseAudioContext, PeriodicWave[]>()

function modulation(ctx: BaseAudioContext) {
  const cached = waves.get(ctx)
  if (cached) return cached
  const result = tapTimes.map((_, i) => {
    const phase = 2 * Math.PI * i / tapTimes.length
    const real = new Float32Array(58)
    const imag = new Float32Array(58)
    // Two partials of one LFO give 0.535 Hz and 6.099 Hz. A normalized
    // waveform bounds the delay excursion independently of the tap time.
    real[5] = Math.sin(phase)
    imag[5] = Math.cos(phase)
    real[57] = -0.06 * Math.sin(phase)
    imag[57] = 0.06 * Math.cos(phase)
    return ctx.createPeriodicWave(real, imag)
  })
  waves.set(ctx, result)
  return result
}

/** Parallel wet return. Connect after the panner so each side preserves its input level. */
export function createEnsemble(ctx: BaseAudioContext, input: AudioNode, output: AudioNode) {
  const highpass = ctx.createBiquadFilter()
  highpass.type = 'highpass'
  highpass.frequency.value = 125
  highpass.Q.value = -3
  highpass.channelCountMode = 'explicit'
  highpass.channelCount = 2
  const lowpass = ctx.createBiquadFilter()
  lowpass.frequency.value = 4900
  lowpass.Q.value = -3
  const split = ctx.createChannelSplitter(2)
  const merge = ctx.createChannelMerger(2)
  const wet = ctx.createGain()
  wet.gain.value = 0
  input.connect(highpass).connect(lowpass).connect(split)
  merge.connect(wet).connect(output)

  const start = ctx.currentTime
  const oscillators = modulation(ctx).map((wave, i) => {
    const lfo = ctx.createOscillator()
    lfo.setPeriodicWave(wave)
    lfo.frequency.value = 0.107
    for (const channel of [0, 1]) {
      const tap = ctx.createDelay(0.025)
      tap.delayTime.value = tapTimes[i] + channel * 0.00073
      const amount = ctx.createGain()
      // Opposite pitch motion, with both audio signals in positive polarity.
      amount.gain.value = channel === 0 ? 0.00205 : -0.00205
      lfo.connect(amount).connect(tap.delayTime)
      split.connect(tap, channel).connect(merge, 0, channel)
    }
    lfo.start(start)
    return lfo
  })

  function setDepth(depth: number, smooth: boolean) {
    const level = 0.355 * Math.min(1, Math.max(0, depth))
    if (smooth) wet.gain.setTargetAtTime(level, ctx.currentTime, 0.025)
    else wet.gain.value = level
  }

  function disconnect() {
    if (!oscillators.length) return
    for (const lfo of oscillators.splice(0)) {
      lfo.stop()
      lfo.disconnect()
    }
    input.disconnect(highpass)
    wet.disconnect()
  }

  return { setDepth, disconnect }
}
