import { memo, useEffect, useEffectEvent, useRef } from 'react'
import type { Transport } from '@/hooks/useTransport'
import { stream } from '@/music/random'

const turn = Math.PI * 2
const bandCount = 48

interface Props {
  seed: number
  beat: number | null
  readSpectrum: Transport['readSpectrum']
}

function createDisc(ctx: CanvasRenderingContext2D, radius: number, phase: number, cycles: number) {
  const count = Math.min(172, Math.round(radius * 1.55))
  const pitch = turn * radius / count
  const spokes = Array.from({ length: count }, (_, i) => {
    const angle = i * turn / count
    const wave = Math.sin(angle * cycles + phase) * .07 + Math.cos(angle - phase) * .1
    const width = pitch * (.19 + .046 * Math.cos(angle + phase))
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    // Mirror the spectrum up both sides, from bass at six o'clock to treble at twelve.
    const band = Math.acos(dy) / Math.PI * (bandCount - 1)
    const point = (r: number, offset: number) =>
      ctx.lineTo(dx * radius * r - dy * offset, dy * radius * r + dx * offset)
    return { point, width, wave, a: Math.floor(band), b: Math.ceil(band), mix: band % 1 }
  })
  const gold = ctx.createLinearGradient(-radius, radius, radius, -radius)
  gold.addColorStop(0, '#ad7540')
  gold.addColorStop(.36, '#eabf80')
  gold.addColorStop(.62, '#d09a5b')
  gold.addColorStop(1, '#f3cc94')

  return (levels: Float32Array, energy: number) => {
    ctx.fillStyle = gold
    for (const { point, width, wave, a, b, mix } of spokes) {
      const power = (levels[a] * (1 - mix) + levels[b] * mix) ** 2
      const inner = .46 + energy * .08 - power * .25
      const outer = 1 - energy * .18 + power * .25
      const middle = (inner + outer) / 2 + wave * (outer - inner) / .54
      const bulge = width * middle + pitch * .08
      ctx.globalAlpha = 1 - energy * .22 + power * .22
      ctx.beginPath()
      point(inner, -width * .5)
      point(middle, -bulge)
      point(outer, -width)
      point(outer, width)
      point(middle, bulge)
      point(inner, width * .5)
      ctx.fill()
    }
  }
}

// Keep the backing store, gradients and seeded geometry for the life of this size.
function landscape(canvas: HTMLCanvasElement, seed: number, readSpectrum: Props['readSpectrum']) {
  const ctx = canvas.getContext('2d')
  const { clientWidth: w, clientHeight: h } = canvas
  if (!ctx || !w || !h) return
  const dpr = Math.max(2, Math.min(3, window.devicePixelRatio))
  canvas.width = w * dpr
  canvas.height = h * dpr
  ctx.scale(dpr, dpr)

  const random = stream(seed, 0)
  const phase = random() * turn
  const offset = random() * .12
  const x = w * (w < 500 ? .764 : .72)
  const y = h * .45
  const radius = Math.min(h * .397, w * .192)
  const disc = createDisc(ctx, radius, phase, 2 + Math.floor(random() * 4))
  const ink = ctx.createRadialGradient(x, y, radius, x, y, radius * 1.6)
  ink.addColorStop(0, '#d7a36300')
  ink.addColorStop(1, '#d7a363')

  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const step = Math.max(2, Math.ceil(w / 240))
  const bands = new Float32Array(bandCount)
  const levels = new Float32Array(bands.length)
  let lastBeat: number | null = null
  let resting = false

  return (beat: number | null) => {
    if (motion?.matches) beat = null
    if (beat === null && resting) return
    if (beat === null) bands.fill(0)
    else readSpectrum(bands)

    // Clear the previous sound on a seek or loop. Otherwise let peaks fall
    // more slowly than they rise, so even a brief note leaves a visible trace.
    if (beat === null || lastBeat === null || Math.abs(beat - lastBeat) > .5) levels.fill(0)
    lastBeat = beat
    let bass = 0
    let mids = 0
    let treble = 0
    for (let i = 0; i < levels.length; i++) {
      const value = Math.max(bands[i], levels[i] * .76)
      levels[i] = value
      if (i < 11) bass = Math.max(bass, value)
      else if (i < 31) mids = Math.max(mids, value)
      else treble = Math.max(treble, value)
    }
    const peak = Math.max(bass, mids, treble)
    if (peak < .01) {
      if (resting) return
      levels.fill(0)
      bass = mids = treble = 0
    }
    resting = peak < .01
    const energy = resting ? 0 : Math.min(1, peak * 2)
    const drift = (beat ?? 0) * turn / 16
    ctx.clearRect(0, 0, w, h)

    // Crossfade from the original contours to three overlapping waves. Their
    // phases follow the transport and their heights follow the audible mix.
    ctx.strokeStyle = ink
    ctx.lineWidth = .72
    for (let i = 0; i < 30; i++) {
      const t = i / 29
      ctx.beginPath()
      for (let col = 0; col <= w + step; col += step) {
        const u = col / w
        const swell = turn * (u * 1.72 + t * .34 + offset)
        const ripple = turn * (u * 3.2 - t * .25) + phase
        const still = energy === 1 ? 0 : Math.sin(swell) * .105 + Math.sin(ripple) * .046
        const live = energy === 0 ? 0 : Math.sin(swell + drift) * (.062 + bass * .068) +
          Math.sin(ripple - drift * 2) * (.022 + mids * .045) +
          Math.sin(turn * (u * 6 + t * .5) + drift * 4) * treble * .024
        ctx.lineTo(col, h * (.62 + t * .18 + still * (1 - energy) + live * energy))
      }
      ctx.globalAlpha = .19 + (.42 + treble * .18) * Math.sin(Math.PI * t)
      ctx.stroke()
    }

    ctx.save()
    ctx.translate(x, y)
    disc(levels, energy)
    ctx.restore()
  }
}

export const SignalLandscape = memo(function SignalLandscape({ seed, beat, readSpectrum }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const render = useRef<ReturnType<typeof landscape>>(undefined)
  const draw = useEffectEvent(() => render.current?.(beat))

  useEffect(() => {
    const canvas = ref.current!
    const observer = new ResizeObserver(() => {
      render.current = landscape(canvas, seed, readSpectrum)
      draw()
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [seed, readSpectrum])

  // Reuse the transport's animation clock. Pausing restores the printed sleeve.
  useEffect(() => { draw() }, [beat])
  return <canvas className="landscape" aria-hidden ref={ref} />
})
