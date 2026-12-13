import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Player } from '@/audio'
import { clamp } from '@/lib/utils'
import { currentPlan, defaultMix, nextMixStep, type MixPlan } from '@/music/mix'
import type { Machine } from '@/music/drums'
import type { Settings, Song, TrackId } from '@/music/types'
import { nameFor, type useProject } from './useProject'
import { useMidi } from './useMidi'

type Session = Pick<ReturnType<typeof useProject>, 'song' | 'prepareNext' | 'advance'>
type Preview = Exclude<TrackId, 'drums'> | { machine: Machine; note: number }

export function useTransport({ song, prepareNext, advance }: Session) {
  const player = useRef<Player | null>(null)
  const midi = useMidi()
  const [beat, setBeat] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [mode, setMode] = useState<'once' | 'loop' | 'mix'>('once')
  const loop = mode === 'loop'
  const mix = mode === 'mix'
  const [plan, setPlan] = useState(defaultMix)
  const mixPlan = useMemo(() => currentPlan(plan, song.settings), [plan, song.settings])
  const configureMix = useCallback(({ preset, songs }: Pick<MixPlan, 'preset' | 'songs'>) => {
    setPlan({ preset, songs, step: 0 })
  }, [])
  function setLoop(enabled: boolean) {
    if (mix) configureMix(plan)
    setMode(enabled ? 'loop' : 'once')
  }
  function setMix(enabled: boolean) {
    if (!enabled) configureMix(plan)
    setMode(enabled ? 'mix' : 'once')
  }
  const mixing = useMemo(() => mix ? {
    prepare(current: Settings, seed?: number) {
      return prepareNext(nextMixStep(plan, current).settings, seed)
    },
    advance(next: Song, position: number, previous: Settings) {
      // Only count completed handoffs. A new selection during the fade
      // starts from the incoming song, once it becomes the main song.
      setPlan(active => active === plan ? nextMixStep(plan, previous).plan : active)
      advance(next)
      setBeat(position)
    },
  } : undefined, [advance, mix, plan, prepareNext])
  const [error, setError] = useState('')
  const levels = useRef<[number, number]>([0, 0])

  useEffect(() => {
    const pauseOnExit = () => player.current?.pause()
    window.addEventListener('pagehide', pauseOnExit)
    return () => {
      window.removeEventListener('pagehide', pauseOnExit)
      player.current?.dispose()
      player.current = null
    }
  }, [])

  useLayoutEffect(() => {
    player.current?.setMidiOutputs(midi.outputs)
  }, [midi.outputs])

  useLayoutEffect(() => {
    player.current?.setLoop(loop)
    player.current?.setMix(mixing)
  }, [loop, mixing])

  useLayoutEffect(() => {
    player.current?.setSong(song)
    setBeat(position => Math.min(song.totalBeats, position))
  }, [song])

  useEffect(() => {
    const engine = player.current
    if (!playing || !engine) return
    let frame: number
    let lastFrame = -Infinity
    const tick = (now: number) => {
      // Transport visuals use a lower refresh rate than the audio clock.
      if (now - lastFrame >= 1000 / 32 || !engine.isPlaying()) {
        levels.current = engine.getLevels()
        setBeat(engine.getBeat())
        lastFrame = now
      }
      if (engine.isPlaying()) frame = requestAnimationFrame(tick)
      else setPlaying(false)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  const seek = useCallback((next: number) => {
    const position = clamp(next, 0, song.totalBeats)
    player.current?.seek(position)
    setBeat(position)
  }, [song.totalBeats])

  const readSpectrum = useCallback((bands: Float32Array<ArrayBuffer>) => {
    player.current?.readSpectrum(bands)
  }, [])

  const preview = useCallback(async (sound: Preview) => {
    setError('')
    try {
      const engine = player.current ??= new Player()
      if (typeof sound === 'string') await engine.previewVoice(sound, song.settings)
      else await engine.previewDrum(sound.machine, sound.note, song.settings.master, song.settings.bpm)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not preview this sound.')
    }
  }, [song.settings])

  function pause() {
    const engine = player.current
    if (engine) {
      engine.pause()
      setBeat(engine.getBeat())
    }
    setPlaying(false)
  }

  function stop() {
    pause()
    seek(0)
    if (mix) setMix(false)
  }

  async function toggle() {
    if (playing) return pause()
    setError('')
    try {
      const engine = player.current ??= new Player()
      engine.setMidiOutputs(midi.outputs)
      engine.setLoop(loop)
      engine.setMix(mixing)
      await engine.play(song, beat >= song.totalBeats ? 0 : beat)
      setPlaying(engine.isPlaying())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start this browser’s audio engine.')
    }
  }

  const masterLevels = playing ? player.current?.getMasterLevels() : undefined
  const next = playing && mix ? player.current?.getIncoming() : undefined
  const incoming = next && nameFor(next.settings.seed)
  return { playing, beat, seek, toggle, pause, stop, loop, setLoop, mix, setMix, incoming, error, levels, masterLevels,
    readSpectrum, mixPlan, configureMix, midi, preview }
}

export type Transport = ReturnType<typeof useTransport>
