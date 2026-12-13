import { memo, useRef, type KeyboardEvent } from 'react'
import { AudioLines, Music2, RotateCcw, Shuffle, SlidersHorizontal } from 'lucide-react'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { Hint, Parameter } from './Controls'
import { clamp } from '@/lib/utils'
import { defaultSettings } from '@/music/defaults'
import { defaultSynth, synthSettings } from '@/music/voices'
import type { EditSettings } from '@/hooks/useProject'
import { synthBanks, trackIds, type Settings } from '@/music/types'

const controls = {
  density: ['Density', 'How many notes play'],
  variation: ['Variation', 'Motif changes, harmonic movement and filter sweeps'],
  swing: ['Swing', 'Delay alternating sixteenth notes'],
  brightness: ['Brightness', 'Open or close the low-pass filter'],
  delay: ['Delay', 'Tempo-synced echoes'],
  reverb: ['Reverb', 'Amount of reverberation'],
} as const
type KnobId = keyof typeof controls

const ids = Object.keys(controls) as KnobId[]
const defaults = defaultSettings()
const dialTicks = Array.from({ length: 51 }, (_, i) => i * 2)

const analogControls = [
  ['drive', 'Drive'], ['drift', 'Drift'], ['motion', 'Motion'], ['ensemble', 'Ensemble'],
] as const

function SynthEditor({ settings, update }: { settings: Settings; update: EditSettings }) {
  const synth = synthSettings(settings)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="synth-bank" aria-label={synth.bank + ' synth settings'}>
          <SlidersHorizontal /> {synth.bank}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Synth settings" className="synth-editor grid gap-3" align="end" sideOffset={8} collisionPadding={12}>
        <h3 className="font-medium">Voice bank</h3>
        <div role="group" aria-label="Voice bank" className="grid grid-cols-3 gap-1">
          {synthBanks.map(bank =>
            <Button key={bank} size="sm" variant={synth.bank === bank ? 'default' : 'secondary'}
              aria-pressed={synth.bank === bank} onClick={() => update({ synth: { ...synth, bank } })}>
              {bank}
            </Button>
          )}
        </div>
        <p className="text-muted-foreground text-xs">
          Only synth tracks set to Auto follow this bank. Try Vintage for Moog, ARP and Mellotron sounds.
        </p>
        <div className="flex justify-between items-center border-t pt-3">
          <h3 className="font-medium">Analog controls</h3>
          <Button size="xs" variant="ghost" className="text-muted-foreground"
            onClick={() => update({ synth: { ...defaultSynth, bank: synth.bank } })}>Reset sliders</Button>
        </div>
        {analogControls.map(([id, label]) =>
          <Parameter key={id} label={label} value={synth[id]}
            onChange={v => update({ synth: { ...synth, [id]: v } }, 'synth-' + id)} />
        )}
        <p className="text-muted-foreground text-xs">
          On Analog and Vintage voices, Drive adds saturation, Drift varies tuning and Motion sweeps the filters.
          Ensemble widens the pads.
        </p>
      </PopoverContent>
    </Popover>
  )
}

const Dial = memo(function Dial({ id, value, update }: { id: KnobId; value: number; update: EditSettings }) {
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
          onPointerCancel={event => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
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
            {dialTicks.map(tick => (
              <line key={tick} x1="40" x2="40" y1={tick % 10 ? 3 : 0} y2="11"
                transform={`rotate(${tick * 2.7 - 135} 40 40)`}
                stroke={value > 0 && tick <= value ? 'var(--primary)' : 'var(--tick)'} strokeWidth="1.65" />
            ))}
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
})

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
        <SynthEditor settings={settings} update={update} />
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
