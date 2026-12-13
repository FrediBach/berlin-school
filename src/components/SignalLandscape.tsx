import { memo, useEffect, useRef } from 'react'

// A seed-specific landscape, drawn in depth order so distant contours
// disappear behind nearer ridges. Only re-render on a resize or a new song.
function landscape(canvas: HTMLCanvasElement, seed: number) {
  const ctx = canvas.getContext('2d')
  const { clientWidth: w, clientHeight: h } = canvas
  if (!ctx || !w || !h) return
  const dpr = Math.max(2, Math.min(3, window.devicePixelRatio))
  canvas.width = w * dpr
  canvas.height = h * dpr
  ctx.scale(dpr, dpr)
  let state = seed
  const random = () => ((state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296)
  const phase = random() * 6.28
  const sunX = w * (w < 500 ? .77 : .705)
  const sunY = h * .375
  const radius = Math.min(h * .219, w * .124)
  const sky = ctx.createRadialGradient(sunX, sunY, radius * .5, sunX, sunY, w * .56)
  sky.addColorStop(0, '#1a2210')
  sky.addColorStop(.4, '#10160e')
  sky.addColorStop(1, '#0b0d0d')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#c8e2ce'
  for (let i = 0; i < w * .65; i++) {
    const size = random() ** 4 * 1 + .36
    ctx.globalAlpha = .15 + random() * .6
    ctx.fillRect(w * random(), h * random() * .65, size, size)
  }
  ctx.globalAlpha = .28
  for (let i = 1; i <= 6; i++) {
    const x = Math.round(random() * w)
    const y = Math.round(random() * .53 * h)
    ctx.fillRect(x - 2, y, 5, .75)
    ctx.fillRect(x, y - 2, .75, 5)
  }
  ctx.globalAlpha = 1
  ctx.save()
  ctx.beginPath()
  ctx.arc(sunX, sunY, radius, 0, Math.PI * 2)
  ctx.clip()
  const sun = ctx.createLinearGradient(sunX, sunY - radius, sunX, sunY + radius)
  sun.addColorStop(0, '#dbff84')
  sun.addColorStop(.63, '#bcff36')
  sun.addColorStop(1, '#8cc723')
  ctx.fillStyle = sun
  ctx.fillRect(sunX - radius, sunY - radius, radius * 2, radius * 1.03)
  for (let i = 0; i < 12; i++) {
    ctx.fillRect(sunX - radius, sunY + radius * (.03 + i * .09), radius * 2, radius * (.085 - .005 * i))
  }
  ctx.restore()

  const { sin, exp } = Math
  const ridge = (x: number, width: number) => exp(-((x / width) ** 2))
  const cols = Math.ceil(w / 1.8)
  const rows = 65
  const ground = '#0b0e0c'
  let prev: number[] = []
  for (let row = 0; row < rows; row++) {
    const z = row / (rows - 1)
    const points = []
    for (let i = 0; i <= cols; i++) {
      const x = i / cols
      const a = x * 13 + z * 3 + phase
      const b = x * 23 - z * 7
      const rough = sin(2.1 * b + phase + sin(a)) * .016 + sin(a * 7 + b) * .009 +
        sin(b * 9 + 2 * sin(a * 4)) * .006 + sin(43 * a - z * 30) * .003
      const ripple = sin(a) * .032 + sin(b + phase + sin(4 * a) * .12) * .026
      const mountain =
        .26 * ridge(x - .51 + .165 * z, .1) * ridge(z - .21, .23) +
        .235 * ridge(x - .93 - z * .15, .138) * ridge(z - .14, .28) +
        .164 * ridge(x - .22 - .16 * z, .13) * ridge(z - .36, .25) +
        .26 * ridge(x - .81 - .12 * z, .165) * ridge(z - .56, .27) +
        .218 * ridge(x - .04 + .22 * z, .21) * ridge(z - .52, .39) +
        .23 * ridge(x - .22 - z * .45, .145) * ridge(z - .85, .35)
      points.push(h * (.548 + .16 * z + .59 * z * z - mountain +
        (ripple + rough) * (1.35 - z) * (.66 + mountain * 2.9)))
    }
    ctx.beginPath()
    points.forEach((y, i) => ctx.lineTo(i / cols * w, y))
    ctx.lineTo(w, h + 1)
    ctx.lineTo(0, h + 1)
    ctx.closePath()
    ctx.fillStyle = ground
    ctx.fill()
    ctx.lineWidth = .85
    const alpha = .25 + .64 * ridge(z - .34, .24) + .4 * ridge(z - .8, .21)
    ctx.strokeStyle = 'rgba(184,255,52,' + alpha + ')'
    ctx.stroke()
    if (prev.length) {
      ctx.beginPath()
      for (let i = 0; i < cols; i += 4) {
        if (points[i] < prev[i]) continue
        ctx.moveTo(i / cols * w, points[i])
        ctx.lineTo(i / cols * w, prev[i])
      }
      ctx.lineWidth = .55
      ctx.strokeStyle = 'rgba(170,242,53,' + alpha * .47 + ')'
      ctx.stroke()
    }
    prev = points
  }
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
