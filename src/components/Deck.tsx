import { memo, useRef, useState } from 'react'
import { ChevronDown, Heart, Infinity as InfinityIcon, Pause, Pencil, Play, Repeat2, Square, Volume2, VolumeX } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Slider } from './ui/slider'
import { Hint, Choice } from './Controls'
import { SignalLandscape } from './SignalLandscape'
import { MasterBus } from './MasterBus'
import { MixSettings } from './MixSettings'
import { nameFor, type EditSettings, type Project } from '@/hooks/useProject'
import { scales } from '@/music/types'
import { clamp, roots, time } from '@/lib/utils'
import type { Transport } from '@/hooks/useTransport'

interface Props {
  project: Project
  edit: (title: string, seed: number) => void
  saved: boolean
  onSave: () => void
  update: EditSettings
  transport: Transport
}

const Identification = memo(function Identification({ project, edit, saved, onSave, incoming }:
  Pick<Props, 'project' | 'edit' | 'saved' | 'onSave'> & Pick<Transport, 'incoming'>) {
  const [open, setOpen] = useState(false)
  const { title, settings: { seed } } = project
  return (
    <div className="identity">
      <div className="song-title">
        <h1 title={title} className={title.length > 11 ? 'long-title' : undefined}>{title}</h1>
        <Hint label={saved ? 'Saved in library' : `Save ${title} to library`}>
          <Button aria-label={saved ? 'View in library' : 'Save to library'} size="icon-sm" variant="ghost"
            onClick={onSave}>
            <Heart className="size-5" fill={saved ? 'currentColor' : 'none'} />
          </Button>
        </Hint>
      </div>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button className="seed" aria-label="Edit song name and seed">SEED {seed}<Pencil size={12} /></button>
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={8} aria-label="Edit song">
          <form key={seed} className="grid gap-3" onSubmit={e => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const newSeed = Number(data.get('seed'))
            const newTitle = String(data.get('title')).trim()
            const useGenerated = !newTitle || (newTitle === nameFor(seed) && seed !== newSeed)
            edit(useGenerated ? nameFor(newSeed) : newTitle, newSeed)
            setOpen(false)
          }}>
            <label className="grid gap-1 text-sm">Song name
              <Input name="title" defaultValue={title} maxLength={54} placeholder="Automatic" />
            </label>
            <label className="grid gap-1 text-sm">Seed
              <Input name="seed" type="number" defaultValue={seed} min={1} max={4294967295} required />
            </label>
            <p className="text-xs text-muted-foreground">The same seed and settings recreate the same composition.</p>
            <Button type="submit">Apply</Button>
          </form>
        </PopoverContent>
      </Popover>
      <div className="incoming" role="status">
        {incoming && <>Fading in <span>{incoming}</span></>}
      </div>
    </div>
  )
})

const SettingsBar = memo(function SettingsBar({ settings, update }: { settings: Project['settings']; update: EditSettings }) {
  const { bpm, scale, root, bars } = settings
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <div className="song-settings">
      <Popover>
        <PopoverTrigger asChild>
          <button className="song-setting" aria-label="Tempo">{bpm} BPM <ChevronDown /></button>
        </PopoverTrigger>
        <PopoverContent aria-label="Set tempo">
          <div className="flex items-center gap-3 mb-3">
            <label htmlFor="tempo" className="text-sm flex-1">Tempo (BPM)</label>
            <Input id="tempo" className="w-20" type="number" min={60} max={160} value={typed ?? bpm}
              onFocus={e => e.target.select()}
              onChange={e => {
                const val = e.target.value
                setTyped(val)
                if (+val >= 60 && +val <= 160) update({ bpm: Math.round(+val) }, 'bpm')
              }}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
              onBlur={() => {
                if (typed) update({ bpm: clamp(Math.round(+typed), 60, 160) }, 'bpm')
                setTyped(null)
              }} />
          </div>
          <Slider aria-label="Tempo" value={[bpm]} min={60} max={160}
            onValueChange={([v]) => { setTyped(null); update({ bpm: v }, 'bpm') }} />
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger asChild>
          <button className="song-setting" aria-label="Key and scale">{roots[root]} {scale === 'Harmonic minor' ? 'Harm. min' : scale} <ChevronDown /></button>
        </PopoverTrigger>
        <PopoverContent className="grid gap-4" aria-label="Key and scale">
          <div className="text-sm">Root note</div>
          <div className="grid grid-cols-6 gap-1">
            {roots.map((note, i) => <Button className="w-full" variant={root === i ? 'default' : 'secondary'}
              key={note} size="icon-sm" onClick={() => update({ root: i })}>{note}</Button>)}
          </div>
          <div className="flex items-center justify-between text-sm">Scale
            <Choice items={scales} label="Scale" value={scale} onChange={value => update({ scale: value })} />
          </div>
        </PopoverContent>
      </Popover>
      <Choice items={[8, 16, 32, 64, 96, 128]} value={bars} label="Song length"
        render={v => v + ' bars'} onChange={v => update({ bars: v })} />
    </div>
  )
})

const Master = memo(function Master({ value, update }: { value: number; update: EditSettings }) {
  const previous = useRef(80)
  const change = (master: number) => update({ master }, 'master')
  return (
    <>
      <Hint label={value ? 'Mute master' : 'Unmute master'}>
        <button aria-label={value ? 'Mute master' : 'Unmute master'}
          onClick={() => {
            if (value) previous.current = value
            change(value ? 0 : previous.current)
          }}>
          {value ? <Volume2 /> : <VolumeX />}
        </button>
      </Hint>
      <Slider className="fader" aria-label="Master volume" value={[value]}
        onValueChange={([v]) => change(v)} aria-valuetext={value + '%'} />
    </>
  )
})

export function Deck(props: Props) {
  const { project, update, transport } = props
  const { settings } = project
  const { playing, beat, seek, stop, loop, setLoop, mix, setMix, toggle } = transport
  const total = settings.bars * 4
  const clock = (at: number) => time(at * 60 / settings.bpm)
  return (
    <section aria-label="Playback" className="panel deck">
      <div className="display">
        <SignalLandscape seed={settings.seed} beat={playing ? beat : null} readSpectrum={transport.readSpectrum} />
        <Identification project={project} edit={props.edit} saved={props.saved} onSave={props.onSave} incoming={transport.incoming} />
        <div className="position">
          <span>{clock(beat)}</span>
          <Slider aria-label="Playback position" className="scrub" aria-valuetext={clock(beat)}
            value={[beat]} step={.01} max={total} onValueChange={([v]) => seek(v)} />
          <span>{clock(total)}</span>
        </div>
      </div>
      <div className="transport">
        <div className="player-buttons">
          <Hint label={playing ? 'Pause (Space)' : 'Play (Space)'}>
            <Button variant="default" size="icon-lg" className="play" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
              {playing ? <Pause fill="currentColor" /> : <Play className="ml-0.5" fill="currentColor" />}
            </Button>
          </Hint>
          <Hint label="Stop and return to start">
            <Button size="icon" variant="ghost" aria-label="Stop" onClick={stop}><Square fill="currentColor" /></Button>
          </Hint>
          <Hint label={loop ? 'Disable loop' : 'Loop song'}>
            <Button size="icon" variant="ghost" aria-label="Loop song" aria-pressed={loop}
              onClick={() => setLoop(!loop)}><Repeat2 className="size-5" /></Button>
          </Hint>
          <Hint label={mix ? 'Disable continuous mix' : 'Generate and crossfade into new songs'}>
            <Button variant="ghost" className="mix" aria-label="Mix mode" aria-pressed={mix}
              onClick={() => setMix(!mix)}><InfinityIcon className="size-5" /> Mix</Button>
          </Hint>
          <MixSettings mixPlan={transport.mixPlan} configureMix={transport.configureMix} settings={settings} />
        </div>
        <SettingsBar settings={settings} update={update} />
        <div className="master">
          <Master value={settings.master} update={update} />
          <MasterBus settings={settings.masterBus} update={update} levels={transport.masterLevels} />
        </div>
      </div>
    </section>
  )
}
