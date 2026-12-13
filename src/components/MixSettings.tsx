import { memo } from 'react'
import { Settings2 } from 'lucide-react'
import type { Transport } from '@/hooks/useTransport'
import { lengths, mixLevel, mixValues, presets, type MixPlan } from '@/music/mix'
import type { Settings } from '@/music/types'
import { Choice, Hint } from './Controls'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

const descriptions = {
  Steady: 'Keep tempo, density and brightness the same as new songs fade in.',
  Build: 'Raise tempo, density and brightness with each song, then hold.',
  'Wind down': 'Lower tempo, density and brightness with each song, then hold.',
  'Rise and fall': 'Tempo, density and brightness peak halfway through, then return to the start and repeat.',
}

function Preview({ plan, settings }: { plan: MixPlan; settings: Settings }) {
  const { songs, preset, step, start = settings } = plan
  const cycle = preset === 'Rise and fall'
  const tempos = Array.from({ length: songs + 1 }, (_, i) => mixValues(start, mixLevel(plan, i)).bpm)
  const low = Math.min(...tempos)
  const range = Math.max(...tempos) - low
  const points = tempos.map((bpm, i) => ({
    x: 6 + 276 * i / songs, y: range ? 42 - 36 * (bpm - low) / range : 24,
  }))
  return (
    <div className="rounded-md bg-black/20 px-3 py-2">
      <svg className="w-full text-primary" viewBox="0 0 288 48" role="img"
        aria-label={`Tempo progression, step ${step} of ${songs}, ${tempos[step]} BPM`}>
        <polyline fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".65"
          points={points.map(({ x, y }) => x + ',' + y).join(' ')} />
        {points.map(({ x, y }, i) => (
          <circle key={i} cx={x} cy={y} r={step === i ? 4.5 : 2.5} stroke="currentColor"
            fill={step === i ? 'currentColor' : 'var(--color-popover)'} />
        ))}
      </svg>
      <div className="flex justify-between text-xs font-mono text-muted-foreground mt-1">
        <span>{start.bpm} BPM</span>
        {cycle && <span>{tempos[songs / 2]} BPM</span>}
        <span>{tempos[songs]} BPM</span>
      </div>
    </div>
  )
}

export const MixSettings = memo(function MixSettings({ mixPlan, configureMix, settings }:
  Pick<Transport, 'mixPlan' | 'configureMix'> & { settings: Settings }) {
  const { preset, songs } = mixPlan
  return (
    <Popover>
      <Hint label={'Mix settings · ' + preset}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Mix settings"
            className={preset === 'Steady' ? 'text-muted-foreground' : 'text-primary'}>
            <Settings2 />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent aria-label="Mix settings" collisionPadding={12} sideOffset={10}
        className="mix-editor grid gap-3 w-[min(22rem,calc(100vw-24px))]">
        <h2>Mix progression</h2>
        <div className="grid grid-cols-2 gap-1" role="group" aria-label="Mix progression">
          {presets.map(name => (
            <Button key={name} size="sm" variant={preset === name ? 'default' : 'secondary'}
              aria-pressed={preset === name} onClick={() => {
                if (name !== preset) configureMix({ preset: name, songs })
              }}>{name}</Button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{descriptions[preset]}</p>
        {preset !== 'Steady' && <>
          <div className="setting-row">
            {preset === 'Rise and fall' ? 'Cycle length' : 'Reach target in'}
            <Choice label="Progression length" items={lengths} value={songs} render={n => n + ' songs'}
              onChange={n => configureMix({ preset, songs: n })} />
          </div>
          <Preview plan={mixPlan} settings={settings} />
        </>}
      </PopoverContent>
    </Popover>
  )
})
