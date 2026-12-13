import { useCallback, useEffect, useRef, useState } from 'react'
import { Player } from '@/audio'
import { clamp } from '@/lib/utils'
import type { Song } from '@/music/types'

export function useTransport(song: Song) {
  const player = useRef<Player | null>(null)
  const [beat, setBeat] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState(false)
  const [error, setError] = useState('')
  const levels = useRef<[number, number]>([0, 0])

  useEffect(() => () => {
    player.current?.dispose()
    player.current = null
  }, [])

  useEffect(() => {
    player.current?.setSong(song)
    setBeat(position => Math.min(song.totalBeats, position))
  }, [song])

  useEffect(() => { player.current?.setLoop(loop) }, [loop])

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
  }

  async function toggle() {
    if (playing) return pause()
    setError('')
    try {
      const engine = player.current ??= new Player()
      engine.setLoop(loop)
      await engine.play(song, beat >= song.totalBeats ? 0 : beat)
      setPlaying(engine.isPlaying())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start this browser’s audio engine.')
    }
  }

  const masterLevels = playing ? player.current?.getMasterLevels() : undefined
  return { playing, beat, seek, toggle, pause, stop, loop, setLoop, error, levels, masterLevels, readSpectrum }
}

export type Transport = ReturnType<typeof useTransport>
