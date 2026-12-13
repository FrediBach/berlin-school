// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SignalLandscape } from './SignalLandscape'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('responds to the audible spectrum and restores the seeded artwork when motion stops', () => {
  const motion = { matches: false }
  vi.stubGlobal('matchMedia', () => motion)
  vi.stubGlobal('ResizeObserver', class {
    constructor(private resize: () => void) {}
    observe() { this.resize() }
    disconnect() {}
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(320)
  vi.spyOn(HTMLCanvasElement.prototype, 'clientHeight', 'get').mockReturnValue(192)

  // Record the geometry without relying on a particular browser's antialiasing.
  const gradient = () => ({ addColorStop() {} })
  let points: number[] = []
  const ctx = {
    scale: vi.fn(), save() {}, restore() {}, translate() {},
    beginPath() {}, stroke() {}, fill() {},
    createLinearGradient: gradient, createRadialGradient: gradient,
    clearRect() { points = [] },
    lineTo(x: number, y: number) { points.push(x, y) },
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)

  let band = 0
  const readSpectrum = vi.fn((bands: Float32Array) => {
    bands.fill(0)
    bands[band] = 1
  })
  const art = (beat: number | null) => <SignalLandscape seed={42} beat={beat} readSpectrum={readSpectrum} />
  const { rerender } = render(art(null))
  const still = points
  expect(still.length).toBeGreaterThan(0)
  expect(readSpectrum).not.toHaveBeenCalled()

  rerender(art(1))
  const bass = points
  expect(bass).not.toEqual(still)
  rerender(art(null))
  expect(points).toEqual(still)
  band = 46
  rerender(art(1))
  expect(points).not.toEqual(bass)

  motion.matches = true
  rerender(art(2))
  expect(points).toEqual(still)
  expect(readSpectrum).toHaveBeenCalledTimes(2)
  expect(ctx.scale).toHaveBeenCalledOnce()
})
