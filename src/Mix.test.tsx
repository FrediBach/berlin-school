// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { schedule } from './audio/schedule'

// Run the real player clock and capture the score sent to each audio rack.
vi.mock('./audio/schedule', () => ({ schedule: vi.fn() }))
vi.mock('./audio/rack', () => ({
  createRack: (context: AudioContext) => ({
    output: { context, connect() {}, gain: { value: 1 } },
    update() {}, fade() {}, disconnect() {},
  }),
}))

class Clock {
  sampleRate = 48000
  get currentTime() { return Date.now() / 1000 }
  createChannelSplitter() { return { connect() {} } }
  createAnalyser() { return { frequencyBinCount: 512, getFloatTimeDomainData() {} } }
  async resume() {}
  async close() {}
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('saves the displayed song through a crossfade and restores liked songs after stopping and reloading', async () => {
  vi.useFakeTimers({ now: 0 })
  vi.stubGlobal('AudioContext', Clock)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  })

  const button = (name: string) => screen.getByRole('button', { name })
  const title = () => screen.getByRole('heading', { level: 1 }).textContent!
  const elapse = (seconds: number) => act(() => { vi.advanceTimersByTime(seconds * 1000) })
  const { unmount } = render(<App />)
  fireEvent.click(button('Mute Bass'))
  fireEvent.click(button('Loop song'))
  fireEvent.click(button('Mix mode'))
  expect(button('Loop song').getAttribute('aria-pressed')).toBe('false')
  await act(async () => { fireEvent.click(button('Play')) })
  expect(button('Pause')).toBeTruthy()
  const first = { title: title(), settings: vi.mocked(schedule).mock.lastCall![1].settings }

  // At 96 BPM the default song lasts 160 seconds, including a five-second overlap.
  elapse(157)
  const incoming = screen.getByRole('status').textContent
  expect(incoming).toContain('Fading in')
  expect(title()).toBe(first.title)
  fireEvent.click(button('Save to library'))
  expect(button('View in library')).toBeTruthy()

  elapse(4)
  const second = { title: title(), settings: vi.mocked(schedule).mock.lastCall![1].settings }
  expect(second.settings.seed).not.toBe(first.settings.seed)
  expect(second.title).not.toBe(first.title)
  expect(incoming).toContain(second.title)
  fireEvent.click(button('Save to library'))
  elapse(155)
  expect(title()).not.toBe(second.title)
  fireEvent.click(button('Stop'))
  expect(button('Mix mode').getAttribute('aria-pressed')).toBe('false')
  expect(JSON.parse(localStorage.getItem('klangwerk.library.v1')!)).toEqual([second, first])
  unmount()

  render(<App />)
  for (const liked of [second, first]) {
    fireEvent.click(button('Library'))
    fireEvent.click(within(screen.getByRole('dialog')).getByText(liked.title))
    expect(title()).toBe(liked.title)
    expect(screen.getByText('SEED ' + liked.settings.seed)).toBeTruthy()
    expect(button('Mute Bass').getAttribute('aria-pressed')).toBe('true')
    expect(button('View in library')).toBeTruthy()
  }
})

it('applies presets at handoff and keeps a change during the fade for the following song', async () => {
  vi.useFakeTimers({ now: 0 })
  vi.stubGlobal('AudioContext', Clock)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  const button = (name: string) => screen.getByRole('button', { name })
  const elapse = (seconds: number) => act(() => { vi.advanceTimersByTime(seconds * 1000) })
  render(<App />)
  fireEvent.click(button('Mix settings'))
  expect(button('Steady').getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(button('Build'))
  expect(within(screen.getByRole('dialog')).getByText('108 BPM')).toBeTruthy()
  fireEvent.click(button('Mix settings'))
  expect(button('Mix mode').getAttribute('aria-pressed')).toBe('false')
  expect(button('Undo').hasAttribute('disabled')).toBe(true)
  fireEvent.click(button('Mix mode'))
  await act(async () => { fireEvent.click(button('Play')) })
  elapse(157)
  expect(button('Tempo').textContent).toContain('96 BPM')
  await act(async () => { fireEvent.click(button('Pause')) })
  await act(async () => { fireEvent.click(button('Play')) })
  fireEvent.click(button('Mix settings'))
  fireEvent.click(button('Wind down'))
  fireEvent.click(button('Mix settings'))
  fireEvent.click(button('Mute Bass'))
  elapse(4)
  expect(button('Tempo').textContent).toContain('99 BPM')
  expect(screen.getByRole('slider', { name: 'Density' }).getAttribute('aria-valuenow')).toBe('67')
  elapse(151)
  expect(button('Tempo').textContent).toContain('96 BPM')
  expect(button('Mute Bass').getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(button('Stop'))
  fireEvent.click(button('Mix settings'))
  expect(button('Wind down').getAttribute('aria-pressed')).toBe('true')
  expect(within(screen.getByRole('dialog')).getByText('84 BPM')).toBeTruthy()
})
