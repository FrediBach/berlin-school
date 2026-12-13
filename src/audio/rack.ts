import { isAudible, trackIds, type Settings, type SynthSettings, type TrackId } from '../music/types'
import { isAnalog, resolveVoice, synthSettings } from '../music/voices'
import type { SynthListener } from './analog'
import { createEnsemble } from './ensemble'
import { createMaster } from './master'
import { noiseBuffer } from './voices'

const sends: Record<TrackId, [echo: number, room: number]> = {
  pulse: [0.82, 0.45],
  counter: [0.95, 0.72],
  bass: [0.05, 0.09],
  pads: [0.24, 0.93],
  lead: [0.88, 0.85],
  drums: [0.08, 0.23],
}

const impulses = new WeakMap<BaseAudioContext, AudioBuffer>()

function hall(context: BaseAudioContext) {
  const cached = impulses.get(context)
  if (cached) return cached
  const impulse = noiseBuffer(context, 2.6, true)
  for (let ch = 0; ch < 2; ch++) {
    const samples = impulse.getChannelData(ch)
    for (let i = 0; i < samples.length; i++) {
      const t = i / context.sampleRate
      samples[i] *= t < 0.024 ? 0 : Math.exp(-2.8 * t)
    }
  }
  impulses.set(context, impulse)
  return impulse
}

function send(input: AudioNode, destination: AudioNode, amount: number) {
  const gain = input.context.createGain()
  gain.gain.value = amount
  input.connect(gain).connect(destination)
}

// Keep the original safety curve on every output, including stems and bypass.
const saturation = Float32Array.from({ length: 2049 }, (_, i) => {
  const x = i / 1024 - 1
  const excess = Math.abs(x) - 0.82
  return excess <= 0 ? x : Math.sign(x) * (0.82 + 0.15 * Math.tanh(excess / 0.15))
})

export function createRack(ctx: BaseAudioContext, initial: Settings, stem?: TrackId) {
  const noise = noiseBuffer(ctx, 1)
  const master = ctx.createBiquadFilter()
  master.Q.value = -3
  const bus = createMaster(ctx, initial, !!stem)
  const limiter = ctx.createWaveShaper()
  limiter.curve = saturation
  const output = ctx.createGain()
  master.connect(bus.node).connect(limiter).connect(output).connect(ctx.destination)

  const echo = ctx.createDelay(1)
  // Keep the feedback line stereo even before the first instrument enters.
  echo.channelCountMode = 'explicit'
  echo.channelCount = 2
  const damping = ctx.createBiquadFilter()
  damping.frequency.value = 3400
  const echoLevel = ctx.createGain()
  echo.connect(damping).connect(echoLevel).connect(master)
  send(damping, echo, 0.38)

  const room = ctx.createConvolver()
  room.normalize = false
  room.buffer = hall(ctx)
  const roomLevel = ctx.createGain()
  room.connect(roomLevel).connect(master)
  send(echoLevel, room, 0.24)

  const channels = {} as Record<TrackId, { gain: GainNode; pan: StereoPannerNode }>
  for (const id of trackIds) {
    const gain = ctx.createGain()
    const pan = ctx.createStereoPanner()
    gain.connect(pan).connect(master)
    send(pan, echo, sends[id][0])
    send(pan, room, sends[id][1])
    channels[id] = { gain, pan }
  }

  const listeners = 'startRendering' in ctx ? undefined : new Set<SynthListener>()
  let previousSynth: SynthSettings | undefined
  let ensemble: ReturnType<typeof createEnsemble> | undefined

  function update(settings: Settings, smooth = true) {
    const now = ctx.currentTime
    const set = (param: AudioParam, value: number) => {
      if (!smooth) param.value = value
      else param.setTargetAtTime(value, now, 0.014)
    }
    for (const id of trackIds) {
      const track = settings.tracks[id]
      const audible = track.activity > 0 && (stem ? id === stem : isAudible(settings, id))
      set(channels[id].gain.gain, audible ? (track.volume / 100) ** 1.5 : 0)
      set(channels[id].pan.pan, track.pan / 100)
    }
    const synth = synthSettings(settings)
    const pads = isAnalog('pads', resolveVoice(settings, 'pads'))
    if (pads && (!stem || stem === 'pads')) ensemble ??= createEnsemble(ctx, channels.pads.pan, master)
    ensemble?.setDepth(pads ? synth.ensemble / 100 : 0, smooth)
    if (synth !== previousSynth) {
      listeners?.forEach(apply => apply(synth))
      previousSynth = synth
    }
    set(master.frequency, 750 * 22 ** (settings.brightness / 100))
    set(echo.delayTime, (60 / settings.bpm) * 0.75)
    set(echoLevel.gain, settings.delay / 100)
    set(roomLevel.gain, (settings.reverb / 100) * Math.sqrt(18 / ctx.sampleRate))
    if (smooth) bus.update?.(settings)
  }
  update(initial, false)

  // Crossfade the changed channels. Keep their panners and effect tails live.
  function releaseVoices(settings: Settings, ids: readonly TrackId[] = trackIds) {
    for (const id of ids) {
      const channel = channels[id]
      const old = channel.gain
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.012)
      window.setTimeout(() => old.disconnect(), 100)
      channel.gain = ctx.createGain()
      channel.gain.gain.value = 0
      channel.gain.connect(channel.pan)
    }
    update(settings)
  }

  function fade(at: number, seconds: number, target = 0) {
    // A seek, pause or mode change can interrupt either side of a crossfade.
    // Hold the audible gain before replacing its ramp to avoid a jump to unity.
    const gain = output.gain
    const level = gain.value
    gain.cancelScheduledValues(ctx.currentTime)
    gain.setValueAtTime(level, at)
    gain.linearRampToValueAtTime(target, at + seconds)
  }

  function disconnect() {
    listeners?.clear()
    ensemble?.disconnect()
    damping.disconnect()
    room.disconnect()
    bus.dispose?.()
    bus.node.disconnect()
    output.disconnect()
  }

  return { channels, noise, output, listeners, update, releaseVoices, fade, disconnect,
    masterLevels: bus.levels, latency: bus.latency }
}

export type Rack = ReturnType<typeof createRack>
