import { memo, useEffect, useRef } from 'react'
import { stream } from '@/music/random'

const turn = Math.PI * 2

// The two edges of each spoke follow the same envelope, like a waveform
// wrapped around a disc. Vary the width without disturbing the circular rims.
function disc(ctx: CanvasRenderingContext2D, radius: number, phase: number, cycles: number) {
  const count = Math.min(172, Math.round(radius * 1.55))
  const pitch = turn * radius / count
  const gold = ctx.createLinearGradient(-radius, radius, radius, -radius)
  gold.addColorStop(0, '#ad7540')
  gold.addColorStop(.36, '#eabf80')
  gold.addColorStop(.62, '#d09a5b')
  gold.addColorStop(1, '#f3cc94')
  ctx.fillStyle = gold

  for (let i = 0; i < count; i++) {
    const angle = i * turn / count
    const wave = Math.sin(angle * cycles + phase) * .07 + Math.cos(angle - phase) * .1
    const middle = .73 + wave
    const width = pitch * (.19 + .046 * Math.cos(angle + phase))
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const point = (r: number, offset: number) =>
      ctx.lineTo(dx * radius * r - dy * offset, dy * radius * r + dx * offset)
    const peak = width * middle + pitch * .08
    ctx.beginPath()
    point(.46, -width * .5)
    point(middle, -peak)
    point(1, -width)
    point(1, width)
    point(middle, peak)
    point(.46, width * .5)
    ctx.fill()
  }
}

// Render only when the song or the size of the sleeve changes.
function landscape(canvas: HTMLCanvasElement, seed: number) {
  const ctx = canvas.getContext('2d')
  const { clientWidth: w, clientHeight: h } = canvas
  if (!ctx || !w || !h) return
  const dpr = Math.max(2, Math.min(3, window.devicePixelRatio))
  canvas.width = w * dpr
  canvas.height = h * dpr
  ctx.scale(dpr, dpr)

  const random = stream(seed, 0)
  const phase = random() * turn
  const x = w * (w < 500 ? .764 : .72)
  const y = h * .45
  const radius = Math.min(h * .397, w * .192)

  // Fine, interleaved contours disappear into the space around the disc.
  const ink = ctx.createRadialGradient(x, y, radius, x, y, radius * 1.6)
  ink.addColorStop(0, '#d7a36300')
  ink.addColorStop(1, '#d7a363')
  ctx.strokeStyle = ink
  ctx.lineWidth = .72
  const offset = random() * .12
  for (let i = 0; i < 30; i++) {
    const t = i / 29
    ctx.beginPath()
    for (let col = 0; col <= w + 2; col += 2) {
      const u = col / w
      const swell = Math.sin(turn * (u * 1.72 + t * .34 + offset)) * .105
      const ripple = Math.sin(turn * (u * 3.2 - t * .25) + phase) * .046
      ctx.lineTo(col, h * (.62 + t * .18 + swell + ripple))
    }
    ctx.globalAlpha = .19 + .42 * Math.sin(Math.PI * t)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.translate(x, y)
  disc(ctx, radius, phase, 2 + Math.floor(random() * 4))
}

export const SignalLandscape = memo(function SignalLandscape({ seed }: { seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const observer = new ResizeObserver(() => landscape(canvas, seed))
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [seed])
  return <canvas className="landscape" aria-hidden ref={ref} />
})
