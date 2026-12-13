import { Power, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { Hint, Parameter } from './Controls'
import { bypassedMasterBus, defaultMasterBus } from '@/music/defaults'
import type { MasterBusSettings } from '@/music/types'
import type { MasterLevels } from '@/audio/dynamics'
import type { EditSettings } from '@/hooks/useProject'

const stages = [
  {
    key: 'compressor', name: 'Compressor',
    sliders: [
      ['threshold', 'Threshold', -36, -6, 1, ' dB'],
      ['ratio', 'Ratio', 1, 6, .5, ':1'],
      ['attack', 'Attack', 5, 100, 5, ' ms'],
      ['release', 'Release', 50, 600, 25, ' ms'],
    ],
  },
  {
    key: 'optimiser', name: 'Loudness optimiser',
    sliders: [
      ['target', 'Target level', -24, -12, 1, ' dB RMS'],
      ['ceiling', 'Ceiling', -6, -.5, .5, ' dBFS'],
    ],
  },
] as const

function Reading({ label, value = 0, bipolar = false }: { label: string; value?: number; bipolar?: boolean }) {
  const width = Math.min(100, Math.abs(value) / 12 * 100)
  const left = bipolar ? 50 - (value < 0 ? width : 0) : 0
  return (
    <div>
      <span>{label}</span>
      <div className="font-mono text-foreground">{bipolar && value >= .05 ? '+' : ''}{(Math.round(value * 10) / 10).toFixed(1)} dB</div>
      <div className="bus-scale" aria-hidden><div style={{ marginLeft: left + '%', width: width + '%' }} /></div>
    </div>
  )
}

export function MasterBus({ settings = bypassedMasterBus, levels, update }: {
  settings?: MasterBusSettings; levels?: MasterLevels; update: EditSettings
}) {
  return (
    <Popover>
      <Hint label="Master bus settings">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Master bus settings"
            className={settings.compressor || settings.optimiser ? 'bus-active' : undefined}>
            <SlidersHorizontal />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent aria-label="Master bus" align="end" sideOffset={10} collisionPadding={12}
        className="bus-editor grid gap-3 w-[min(23rem,calc(100vw-24px))]">
        <div className="flex items-center justify-between">
          <h2>Master bus</h2>
          <Button size="xs" variant="ghost" aria-label="Reset master bus" className="text-muted-foreground"
            onClick={() => update({ masterBus: { ...defaultMasterBus } })}>
            <RotateCcw /> Reset
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-4 text-xs text-muted-foreground">
          <Reading label="Reduction" value={levels?.reduction} />
          <Reading label="Auto gain" value={levels?.trim} bipolar />
          <Reading label="Limiting" value={levels?.limiting} />
        </div>
        {stages.map(({ key, name, sliders }) => (
          <section key={key} className="border-t pt-3">
            <div className="flex items-center justify-between mb-2">
              <h3>{name}</h3>
              <Button size="xs" variant="outline" aria-label={name} aria-pressed={settings[key]}
                onClick={() => update({ masterBus: { ...settings, [key]: !settings[key] } })}>
                <Power /> {settings[key] ? 'On' : 'Off'}
              </Button>
            </div>
            <div className="bus-controls grid grid-cols-2 gap-x-6 gap-y-1">
              {sliders.map(([id, label, min, max, step, unit]) =>
                <Parameter key={id} label={label} value={settings[id]} display={settings[id] + unit}
                  min={min} max={max} step={step} disabled={!settings[key]}
                  onChange={v => update({ masterBus: { ...settings, [id]: v } }, 'bus-' + id)} />
              )}
            </div>
          </section>
        ))}
        <p className="text-xs text-muted-foreground">
          Auto gain adjusts by up to ±6 dB before the master fader. The ceiling limits peaks after it.
        </p>
      </PopoverContent>
    </Popover>
  )
}
