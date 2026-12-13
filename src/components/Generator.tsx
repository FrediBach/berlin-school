import { memo, useRef, type KeyboardEvent } from 'react'
import { AudioLines, Music2, RotateCcw, Shuffle } from 'lucide-react'
import { Button } from './ui/button'
import { Hint } from './Controls'
import { clamp } from '@/lib/utils'
import { defaultSettings } from '@/music/defaults'
import type { EditSettings } from '@/hooks/useProject'
import { trackIds, type Settings } from '@/music/types'

const controls = {
  density: ['Density', 'How many notes play'],
  variation: ['Variation', 'Pattern changes and harmonic movement'],
  swing: ['Swing', 'Delay alternating sixteenth notes'],
  brightness: ['Brightness', 'Open or close the low-pass filter'],
  delay: ['Delay', 'Tempo-synced echoes'],
  reverb: ['Reverb', 'Amount of reverberation'],
} as const
type KnobId = keyof typeof controls

const ids = Object.keys(controls) as KnobId[]
const defaults = defaultSettings()

function Dial({ id, value, update }: { id: KnobId; value: number; update: EditSettings }) {
  const start = useRef({ x: 0, y: 0, value: 0 })
  const [name, description] = controls[id]
  function change(next: number) {
    update({ [id]: clamp(Math.round(next), 0, 100) }, id)
  }
  function key(event: KeyboardEvent) {
    const step = event.shiftKey ? 10 : 1
    const keys: Record<string, number> = {
      ArrowRight: value + step, ArrowUp: value + step,
      ArrowLeft: value - step, ArrowDown: value - step,
      Home: 0, End: 100, PageUp: value + 10, PageDown: value - 10,
    }
    if (event.key in keys) {
      event.preventDefault()
      change(keys[event.key])
    }
  }

  return (
    <div className="dial">
      <Hint label={description + ' · Drag to adjust'}>
        <div className="dial-control" role="slider" tabIndex={0} aria-label={name}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-valuetext={value + '%'}
          onKeyDown={key} onDoubleClick={() => change(defaults[id])}
          onPointerDown={event => {
            if (event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            start.current = { x: event.clientX, y: event.clientY, value }
          }}
          onPointerUp={event => {
            // A tap on the outer scale jumps to that position. A drag uses
            // relative movement, so a finger can start anywhere on the dial.
            if (event.button !== 0 || Math.hypot(start.current.x - event.clientX, start.current.y - event.clientY) > 3) return
            const box = event.currentTarget.getBoundingClientRect()
            const dx = event.clientX - box.left - box.width / 2
            const dy = event.clientY - box.top - box.height / 2
            if (Math.hypot(dx, dy) < box.width * .31) return
            const angle = Math.atan2(dx, -dy) * 180 / Math.PI
            if (Math.abs(angle) <= 145) change((angle + 135) / 2.7)
          }}
          onPointerMove={event => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
            const { x, y, value: initial } = start.current
            change(initial + (y - event.clientY + event.clientX - x) * (event.shiftKey ? .15 : .78))
          }}
        >
          <svg viewBox="0 0 80 80" aria-hidden="true">
            <g fill="none" transform="rotate(135 40 40)" strokeWidth="3" strokeLinecap="round">
              <circle cx="40" cy="40" r="35" pathLength="400" stroke="#3c3d3e" strokeDasharray="300 400" />
              {value > 0 && <circle cx="40" cy="40" r="35" pathLength="400" stroke="var(--primary)" strokeDasharray={value * 3 + ' 400'} />}
            </g>
          </svg>
          <div className="dial-face">
            <span className="dial-pointer" style={{ transform: 'rotate(' + (value * 2.7 - 135) + 'deg)' }} />
            <span className="dial-value">{value}</span>
          </div>
        </div>
      </Hint>
      <span className="dial-label">{name}</span>
    </div>
  )
}

export const Generator = memo(function Generator({ settings, update, generate, shuffleMelody, shuffleVoices }: {
  settings: Settings
  update: EditSettings
  generate: () => void
  shuffleMelody: () => void
  shuffleVoices: () => void
}) {
  const hasAuto = trackIds.some(id => settings.tracks[id].voice === 'Auto')
  return (
    <section className="panel generator" aria-label="Generator">
      <div className="section-heading">
        <h2>Generator</h2>
        <Hint label="Reset the six knobs to their defaults">
          <Button variant="ghost" size="sm" className="reset" onClick={() => {
            update(Object.fromEntries(ids.map(key => [key, defaults[key]])))
          }}><RotateCcw /> Reset</Button>
        </Hint>
      </div>
      <div className="dials">
        {ids.map(id => <Dial key={id} id={id} value={settings[id]} update={update} />)}
      </div>
      <div className="generate-actions">
        <Hint label="New song with fresh patterns and sounds (G)">
          <Button className="generate" onClick={generate}><Shuffle /> Generate</Button>
        </Hint>
        <Hint label="New lead melody over the same arrangement">
          <Button variant="outline" aria-label="New melody" onClick={shuffleMelody}><Music2 /> Melody</Button>
        </Hint>
        <Hint label={hasAuto ? 'Change automatic voices and keep the same notes' : 'Set a track voice to Auto to shuffle it'}>
          <Button variant="outline" aria-label="Shuffle voices" aria-disabled={!hasAuto}
            onClick={() => { if (hasAuto) shuffleVoices() }}><AudioLines /> Voices</Button>
        </Hint>
      </div>
    </section>
  )
})
