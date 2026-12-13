// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'
import { Player } from './audio'
import { defaultSettings } from './music/defaults'

const button = (name: string) => screen.getByRole('button', { name })
const slider = (name: string) => screen.getByRole('slider', { name })

beforeEach(() => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.scrollIntoView = () => {}
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('edits and recalls the exact project, including generator and mixer values', async () => {
  const user = userEvent.setup()
  render(<App />)
  fireEvent.keyDown(slider('Density'), { key: 'ArrowUp' })
  await user.click(button('Mute Bass'))
  await user.click(button('Save to library'))
  await user.click(button('Generate'))
  expect(screen.queryByText('Nachtfahrt')).toBeNull()
  await user.click(button('Undo'))
  expect(screen.getByText('Nachtfahrt')).toBeTruthy()
  await user.click(button('Redo'))
  expect(screen.queryByText('Nachtfahrt')).toBeNull()
  await user.click(button('Reset'))
  await user.click(button('Mute Bass'))
  await user.click(button('Library'))
  await user.click(within(screen.getByRole('dialog')).getByText('Nachtfahrt'))
  expect(slider('Density').getAttribute('aria-valuenow')).toBe('63')
  expect(button('Mute Bass').getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText('Nachtfahrt')).toBeTruthy()
})

it('changes key, length and per-track activity and allows numeric seeds', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(button('Edit song name and seed'))
  const seed = screen.getByRole('spinbutton', { name: 'Seed' })
  await user.clear(seed)
  await user.type(seed, '42')
  await user.click(button('Apply'))
  expect(screen.getByText('SEED 42')).toBeTruthy()
  await user.click(button('Key and scale'))
  await user.click(button('A'))
  await user.keyboard('{Escape}')
  expect(button('Key and scale').textContent).toContain('A Minor')
  await user.click(screen.getByRole('combobox', { name: 'Song length' }))
  await user.click(await screen.findByRole('option', { name: '8 bars' }))
  expect(slider('Playback position').getAttribute('aria-valuemax')).toBe('32')
  await user.click(button('Counter settings'))
  await user.click(button('Next Counter pattern'))
  expect(within(screen.getByRole('dialog')).getByText('02')).toBeTruthy()
  fireEvent.keyDown(slider('Activity'), { key: 'Home' })
  expect(slider('Activity').getAttribute('aria-valuenow')).toBe('0')
  await user.click(button('Reset track'))
  expect(slider('Activity').getAttribute('aria-valuenow')).toBe('50')
})

it('downloads the arrangement through the export dialog and exposes audio formats', async () => {
  const user = userEvent.setup()
  URL.createObjectURL = vi.fn(() => 'blob:midi')
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  render(<App />)
  await user.click(button('Export'))
  await user.click(button('Download MIDI'))
  await waitFor(() => expect(click).toHaveBeenCalledOnce())
  expect(click.mock.contexts[0]).toMatchObject({ download: 'Nachtfahrt-481516.mid' })
  expect(URL.createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'audio/midi' }))
  await user.click(screen.getByText('Full mix'))
  expect(button('Download MP3')).toBeTruthy()
  await user.click(screen.getByText('Individual stems'))
  expect(button('Download stems')).toBeTruthy()
  await user.click(screen.getByRole('combobox', { name: 'Audio files' }))
  await user.click(await screen.findByRole('option', { name: 'Pads (WAV)' }))
  expect(button('Download WAV')).toBeTruthy()
})

it('operates the audio transport and keyboard controls', async () => {
  const user = userEvent.setup()
  let running = false
  const play = vi.spyOn(Player.prototype, 'play').mockImplementation(async () => { running = true })
  vi.spyOn(Player.prototype, 'isPlaying').mockImplementation(() => running)
  vi.spyOn(Player.prototype, 'pause').mockImplementation(() => { running = false })
  const loop = vi.spyOn(Player.prototype, 'setLoop')
  const seek = vi.spyOn(Player.prototype, 'seek')
  render(<App />)
  await user.keyboard(' ')
  expect(play).toHaveBeenCalledOnce()
  expect(button('Pause')).toBeTruthy()
  await user.click(button('Loop song'))
  expect(loop).toHaveBeenLastCalledWith(true)
  await user.click(button('Stop'))
  expect(button('Play')).toBeTruthy()
  expect(seek).toHaveBeenLastCalledWith(0)
  await user.keyboard('g')
  expect(screen.queryByText('Nachtfahrt')).toBeNull()
  await user.keyboard('{Control>}z{/Control}')
  expect(screen.getByText('Nachtfahrt')).toBeTruthy()
})

it('auditions new voices and melodies independently, preserving manual selections and snapshots', async () => {
  const user = userEvent.setup()
  const names = () => Array.from(document.querySelectorAll('.instrument small'), el => el.textContent)
  render(<App />)
  const before = names()
  await user.click(button('Shuffle voices'))
  const after = names()
  expect(after).toHaveLength(6)
  expect(after.every((name, i) => name !== before[i])).toBe(true)
  await user.click(button('New melody'))
  expect(names()).toEqual(after)
  await user.click(button('Lead settings'))
  const choose = async (label: string, name: string) => {
    await user.click(screen.getByRole('combobox', { name: label }))
    await user.click(await screen.findByRole('option', { name }))
  }
  await choose('Lead voice', 'Breath Flute')
  await choose('Lead phrasing', 'Echoes')
  await user.keyboard('{Escape}')
  await user.click(button('Save to library'))
  const saved = names()
  await user.click(button('Generate'))
  expect(names()[4]).toBe('Breath Flute')
  await user.click(button('Library'))
  await user.click(within(screen.getByRole('dialog')).getByText('Nachtfahrt'))
  expect(names()).toEqual(saved)
  await user.click(button('Lead settings'))
  expect(screen.getByRole('combobox', { name: 'Lead phrasing' }).textContent).toBe('Echoes')
  await user.click(button('Reset track'))
  expect(screen.getByRole('combobox', { name: 'Lead phrasing' }).textContent).toContain('Auto')
  expect(screen.getByRole('combobox', { name: 'Lead voice' }).textContent).toContain('Auto')
})

it('switches automatic synth voices while keeping a pinned Analog voice and the drum kit', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(button('Lead settings'))
  await user.click(screen.getByRole('combobox', { name: 'Lead voice' }))
  const banks = within(await screen.findByRole('listbox')).getAllByRole('group')
  expect(within(banks[0]).getByText('Analog')).toBeTruthy()
  expect(within(banks[1]).getByRole('option', { name: 'Breath Flute' })).toBeTruthy()
  await user.click(within(banks[0]).getByRole('option', { name: 'Ribbon Lead' }))
  await user.keyboard('{Escape}')
  const kit = button('Edit Drums').textContent
  const pulse = button('Edit Pulse').textContent
  await user.click(button('Analog synth settings'))
  await user.click(button('Original'))
  expect(button('Original').getAttribute('aria-pressed')).toBe('true')
  await user.keyboard('{Escape}')
  expect(button('Original synth settings')).toBeTruthy()
  expect(button('Edit Pulse').textContent).not.toBe(pulse)
  expect(within(button('Edit Lead')).getByText('Ribbon Lead')).toBeTruthy()
  expect(button('Edit Drums').textContent).toBe(kit)
})

it('recalls the analog controls and resets only their sliders', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(button('Analog synth settings'))
  const controls = ['Drive', 'Drift', 'Motion', 'Ensemble']
  const values = () => controls.map(name => slider(name).getAttribute('aria-valuenow'))
  const defaults = values()
  for (const name of controls) fireEvent.keyDown(slider(name), { key: 'End' })
  await user.keyboard('{Escape}')
  await user.click(button('Save to library'))
  await user.click(button('Analog synth settings'))
  await user.click(button('Original'))
  await user.click(button('Reset sliders'))
  expect(values()).toEqual(defaults)
  expect(button('Original').getAttribute('aria-pressed')).toBe('true')
  await user.keyboard('{Escape}')
  await user.click(button('Library'))
  await user.click(within(screen.getByRole('dialog')).getByText('Nachtfahrt'))
  await user.click(button('Analog synth settings'))
  expect(values()).toEqual(['100', '100', '100', '100'])
})

it('opens an unversioned library entry with its original sounds and keeps them on a melody edit', async () => {
  const user = userEvent.setup()
  const old = JSON.parse(JSON.stringify(defaultSettings()))
  delete old.version
  delete old.leadStyle
  delete old.soundSeed
  delete old.synth
  for (const id in old.tracks) delete old.tracks[id].voice
  localStorage.setItem('klangwerk.library.v1', JSON.stringify([{ title: 'First session', settings: old }]))
  render(<App />)
  await user.click(button('Library'))
  await user.click(screen.getByText('First session'))
  expect(button('Original synth settings')).toBeTruthy()
  const patches = () => Array.from(document.querySelectorAll('.instrument small'), el => el.textContent)
  const original = ['Analog Pulse', 'Soft Chime', 'Round Bass', 'Warm Strings', 'Velvet Lead', 'Analog']
  expect(patches()).toEqual(original)
  await user.click(button('New melody'))
  expect(patches()).toEqual(original)
  await user.click(button('Generate'))
  expect(patches().every((name, i) => name !== original[i])).toBe(true)
  await user.click(button('Undo'))
  expect(patches()).toEqual(original)
})
