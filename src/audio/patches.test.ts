import { expect, it } from 'vitest'
import { trackIds } from '../music/types'
import { voices } from '../music/voices'
import { kits } from './drums'
import { patches } from './patches'

it.each(trackIds)('covers every selectable %s voice with a distinct patch', id => {
  const bank = id === 'drums' ? kits : patches[id]
  expect(bank).toHaveLength(voices[id].length)
  expect(new Set(bank.map(patch => JSON.stringify(patch))).size).toBe(bank.length)
})
