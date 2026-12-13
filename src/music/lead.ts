import { arrange, type Section } from './form'
import { scaleIntervals, type Chord } from './harmony'
import { patternSeed, stream } from './random'
import { onset } from './rhythm'
import { resolveStyle, type Style } from './styles'
import type { Note, Settings } from './types'

interface Phrasing {
  center: number
  gate: number
  rhythms: number[][] // sixteenth-note positions within a bar
  contours: number[][] // relative scale degrees, independent of key and rhythm
}

const phrasing: Record<Style, Phrasing> = {
  Lyrical: {
    center: 71, gate: 0.94,
    rhythms: [[0, 6, 8, 12], [2, 4, 10], [0, 8, 11, 12], [0, 10, 12], [4, 8]],
    contours: [[0, 1, 2, 4, 3, 2, 1, 2], [0, 3, 2, 1, 2, 1, 0, -1], [0, -1, 0, 2, 1, 3, 2, 1]],
  },
  Floating: {
    center: 76, gate: 0.89,
    rhythms: [[0], [4], [0, 12], [2], [0, 8]],
    contours: [[0, 4, 2, 1], [0, 1, -2, -3], [0, 2, 3, 1]],
  },
  Syncopated: {
    center: 70, gate: 0.57,
    rhythms: [[2, 5, 8, 14], [0, 3, 6, 10, 13], [3, 6, 11, 14], [0, 5, 7, 10], [2, 7, 10, 13]],
    contours: [[0, 0, 2, 0, 1], [0, 2, 2, 1, -1], [0, -1, 0, 3, 3, 2]],
  },
  Cascading: {
    center: 73, gate: 0.79,
    rhythms: [[0, 2, 4, 5, 6, 8], [2, 4, 6, 8, 12, 14], [0, 6, 8, 9, 10, 12], [0, 1, 2, 4, 8, 10, 12]],
    contours: [[0, 1, 2, 3, 4, 2], [0, 1, 2, 1, 0, -1, -2], [0, 2, 1, 3, 2, 4, 3]],
  },
  Angular: {
    center: 69, gate: 0.42,
    rhythms: [[0, 3, 8, 10], [0, 6, 12], [2, 4, 10, 11], [0, 4, 9, 14], [1, 7, 12]],
    contours: [[0, 5, -1, 3], [0, -3, 3, -2, 4, 0], [0, 4, 0, 6, 1, 5]],
  },
  Echoes: {
    center: 74, gate: 0.63,
    rhythms: [[0, 2, 6], [0, 5, 8], [2, 6], [0, 3, 4, 8], [4, 6, 9]],
    contours: [[0, 2, 3, 1], [0, -1, 2, 4], [0, 3, 1, 0]],
  },
}

function choose<T>(items: T[], random: () => number) {
  return items[Math.floor(random() * items.length)]
}

// Build a two-bar hook. The call and answer share a contour but can articulate
// different parts of it. Echoes repeat the call one bar later, more softly.
function motif(style: Style, random: () => number) {
  const { rhythms, contours, gate } = phrasing[style]
  const call = choose(rhythms, random)
  const answer = style === 'Echoes' ? call : choose(rhythms, random)
  const line = choose(contours, random)
  const sign = random() < 0.5 ? 1 : -1
  const shift = choose([-2, -1, 0, 1, 2], random)
  const events: { step: number; degree: number; gate: number; velocity: number }[] = []
  for (const [i, step] of call.entries()) {
    events.push({
      step, degree: line[i % line.length] * sign,
      gate: gate * (0.88 + 0.12 * random()), velocity: 0.59 + 0.1 * random() + (i ? 0 : 0.1),
    })
  }
  for (const [i, step] of answer.entries()) {
    if (style === 'Echoes') {
      events.push({ ...events[i], step: step + 16, velocity: events[i].velocity * 0.66 })
    } else {
      events.push({
        step: step + 16, degree: shift + line[(i + call.length) % line.length] * sign,
        gate: gate * (0.85 + 0.15 * random()), velocity: 0.56 + 0.12 * random() + (i ? 0 : 0.1),
      })
    }
  }
  return events
}

function chordTone(chord: Chord, midi: number) {
  const interval = (midi - chord.bass) % 12
  return interval === 0 || interval === chord.third || interval === chord.fifth
}

// Snap held notes and accents to the triad. Shorter notes can pass through
// any degree in the selected scale.
function pitch(scale: number[], target: number, chord?: Chord, avoid?: number) {
  const index = Math.min(scale.length - 1, Math.max(0, target))
  const direction = avoid !== undefined && scale[index] > avoid ? 1 : -1
  for (let d = 0; d < scale.length; d++) {
    for (const degree of [index + d * direction, index - d * direction]) {
      const midi = scale[degree]
      if (midi !== undefined && midi !== avoid && (!chord || chordTone(chord, midi))) return midi
    }
  }
  return scale[index]
}

interface Phrase {
  startBar: number
  endBar: number
  events: ReturnType<typeof motif>
  shift: number
  inversion: number
  rhythmBar: number // Repeat the same rests when the theme returns.
}

function registerShift(name: Section['name'], position: number, develop: boolean) {
  switch (name) {
    case 'Ascent': return 2 + position % 3
    case 'Summit': return 4
    case 'Drift':
    case 'Coda': return -2
    default: return develop ? 2 : 0
  }
}

function* phrases(settings: Settings, sections: Section[] | undefined, style: Style,
  random: () => number, intensity: (bar: number) => number): Generator<Phrase> {
  const seed = patternSeed(settings, 'lead')
  const variation = settings.variation / 100
  const echo = style === 'Echoes'
  const theme = motif(style, random)
  const reply = motif(style, random)

  if (!sections) {
    // Previously saved scores alternate three independent hooks every eight bars.
    const hooks = [theme, reply, motif(style, random)]
    const form = choose([[0, 1, 0, 2], [0, 0, 1, 2], [0, 1, 2, 1], [0, 2, 1, 0]], random)
    for (let startBar = 0; startBar < settings.bars; startBar += 2) {
      const phrase = stream(seed, 20, startBar)
      const position = (startBar / 2) % form.length
      const events = hooks[form[position]]
      const phraseEnergy = intensity(startBar) + stream(seed, 22, startBar)()
      if (position > 0 && phraseEnergy < (echo ? 1.35 : 1.1)) continue
      const answer = position === 0 || echo || phraseEnergy >= 1.65
      const develop = position > 0 && phrase() < variation
      const shift = develop ? choose([-3, -2, 2, 3], phrase) : 0
      const inversion = develop && phrase() < 0.5 ? -1 : 1
      yield { startBar, endBar: startBar + (answer ? 2 : 1), events, shift, inversion, rhythmBar: startBar }
    }
    return
  }

  // Keep the opening gesture in every movement. Change its answer, sequence it
  // upwards, then let just the call hang over the quiet middle at half speed.
  const call = theme.filter(event => event.step < 16)
  const alternate = echo ? theme : call.concat(reply.filter(event => event.step >= 16))
  const suspended = call.map(event => ({
    ...event, step: event.step * 2, gate: Math.max(event.gate, .86), velocity: event.velocity * .83,
  }))
  const closing = suspended.slice(0, 2)
  const themeBar = sections.find(section => section.name === 'Theme')?.start
  for (const { name, start, end } of sections) {
    if (name === 'Prelude' || name === 'Pulse') continue
    const fragment = name === 'Drift' ? suspended : name === 'Coda' ? closing : undefined
    const threshold = fragment ? 1.62 : echo ? 1.35 : 1.12
    for (let startBar = start; startBar < end; startBar += 2) {
      const position = (startBar - start) / 2
      const energy = intensity(startBar) + stream(seed, 22, startBar)()
      if (position > 0 && energy < threshold) continue
      const stateTheme = position === 0 && (name === 'Theme' || name === 'Return')
      const change = stream(seed, 20, startBar)
      const develop = !stateTheme && !fragment && change() < variation
      const answer = stateTheme || echo || fragment || energy >= 1.65
      const shift = registerShift(name, position, develop)
      const inversion = develop && change() < .5 ? -1 : 1
      // Occasionally give the answering figure both bars to itself. Keep
      // the original call at the summit so the two gestures can trade places.
      const solo = develop && (name === 'Ascent' || position % 2 === 1)
      const events = fragment ?? (solo ? reply : develop ? alternate : theme)
      const rhythmBar = stateTheme ? (themeBar ?? startBar) : startBar
      yield { startBar, endBar: Math.min(end, startBar + (answer ? 2 : 1)), events, shift, inversion, rhythmBar }
    }
  }
}

export function lead(settings: Settings, chords: Chord[], intensity: (bar: number) => number,
  sections = arrange(settings)): Note[] {
  const seed = patternSeed(settings, 'lead')
  const random = stream(seed, 4)
  const style = resolveStyle(settings)
  const intervals = new Set(scaleIntervals(settings.scale))
  const scale = Array.from({ length: 34 }, (_, i) => 56 + i)
    .filter(midi => intervals.has((midi - settings.root) % 12))
  const center = phrasing[style].center + Math.floor(random() * 11) - 5
  const home = scale.findIndex(midi => midi >= center)
  const transpose = settings.tracks.lead.octave * 12
  const variation = settings.variation / 100
  const echo = style === 'Echoes'
  const notes: Note[] = []

  for (const phrase of phrases(settings, sections, style, random, intensity)) {
    const { startBar, endBar, events, shift, inversion, rhythmBar } = phrase
    const start = pitch(scale, home + shift, chords[startBar])
    const origin = scale.indexOf(start)
    let previous: number | undefined
    for (const [i, event] of events.entries()) {
      const bar = startBar + Math.floor(event.step / 16)
      if (bar >= settings.bars - 1 || bar >= endBar) break
      const energy = intensity(bar)
      if (!energy) continue
      const first = i === 0 || (events[i - 1].step < 16 && event.step >= 16)
      const change = stream(seed, 21, rhythmBar * 16 + (echo ? event.step % 16 : event.step))
      const threshold = change() * (first ? 0.56 : 1.08)
      const entry = i === 0 && (sections !== undefined || startBar === 0)
      if (!entry && threshold > energy) continue
      const step = startBar * 16 + event.step
      const beat = onset(settings, step)
      const next = Math.min((bar + 1) * 16, startBar * 16 + (events[i + 1]?.step ?? 32))
      const target = origin + inversion * event.degree
      const anchor = first || step % 8 === 0 || next - step >= 4
      // Keep the line moving when several degrees map to the same chord tone.
      // Syncopation uses repeated notes, and an echo restates its opening pitch.
      const repeat = style === 'Syncopated' || (echo && first)
      const midi = pitch(scale, target, anchor ? chords[bar] : undefined, repeat ? undefined : previous)
      const flourish = !sections && next - step >= 5 && change() < variation * energy * 0.42
      const end = onset(settings, flourish ? next - 2 : next)
      notes.push({ beat, midi: midi + transpose, duration: (end - beat) * event.gate, velocity: event.velocity })
      previous = midi
      if (flourish) {
        const neighbor = scale.indexOf(midi) + (change() < 0.5 ? -1 : 1)
        previous = pitch(scale, neighbor, undefined, midi)
        notes.push({ beat: end, midi: previous + transpose, duration: 0.38, velocity: event.velocity * 0.76 })
      }
    }
  }
  if (intensity(settings.bars - 1) > 0) {
    const tonics = scale.filter(midi => midi % 12 === settings.root)
    const tonic = tonics.reduce((a, b) => Math.abs(a - center) < Math.abs(b - center) ? a : b)
    notes.push({ beat: (settings.bars - 1) * 4, midi: tonic + transpose, duration: 3.8, velocity: sections ? .52 : .66 })
  }
  return notes
}
