import type { Direction, Note, Settings } from './types'

export function onset(settings: Settings, step: number) {
  // A fully swung pair of sixteenths has a 2:1 ratio.
  return step / 4 + (step % 2) * settings.swing / 1200
}

export function phase(step: number, steps: number, direction: Direction, random: number) {
  switch (direction) {
    case 'Forward': return step % steps
    case 'Reverse': return steps - 1 - step % steps
    case 'Random': return Math.floor(steps * random)
    case 'Pendulum': return steps - 1 - Math.abs(steps - 1 - step % (2 * steps - 2))
  }
}

export function appendMono(notes: Note[], note: Note) {
  const last = notes.at(-1)
  if (last) last.duration = Math.min(last.duration, (note.beat - last.beat) * 0.94)
  notes.push(note)
}
