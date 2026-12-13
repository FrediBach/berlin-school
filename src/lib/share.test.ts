import { expect, it } from 'vitest'
import { defaultSettings } from '@/music/defaults'
import { readShare, shareUrl } from './share'

const location = new URL('https://berlinschool.app/?debug=1#old')

it('round trips a customized song and keeps hardware routing private', () => {
  const settings = defaultSettings()
  settings.form = 'Twin peaks'
  settings.bars = 128
  settings.soundSeed = 1234567890
  settings.masterBus!.ratio = 3.5
  Object.assign(settings.tracks.pulse, { voiceOffset: 2, pattern: 999, midi: { outputId: 'private', channel: 3 } })
  const project = { title: 'Höhenflug 🌒', settings }
  const url = new URL(shareUrl(project, location))
  expect(url.href.length).toBeLessThan(2000)
  expect(url.search).toBe('')
  expect(settings.tracks.pulse.midi).toBeDefined()
  delete settings.tracks.pulse.midi
  expect(readShare(url.hash)).toStrictEqual(project)
})

it('rejects broken links and out-of-range values before composing', () => {
  expect(readShare('#other')).toBeUndefined()
  expect(readShare('#song=1.???')).toBeNull()
  expect(readShare('#song=2.abc')).toBeNull()
  const settings = defaultSettings()
  settings.bars = 99999999
  expect(readShare(new URL(shareUrl({ title: 'Test', settings }, location)).hash)).toBeNull()
})
