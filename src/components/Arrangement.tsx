import { memo, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ChartNoAxesColumn, ChevronDown, ChevronLeft, ChevronRight, Drum, Layers, ListMusic, Maximize, Minus, Plus, SlidersHorizontal, Volume2, Waves } from 'lucide-react'
import { Slider } from './ui/slider'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from './ui/select'
import { Choice, Hint, Parameter } from './Controls'
import { directions, isAudible, patternCount, synthBanks, trackIds, type Note, type Settings, type Song, type TrackId } from '@/music/types'
import { defaultSettings } from '@/music/defaults'
import { forms, type Form, type Section } from '@/music/form'
import { machines, padNames, pads } from '@/music/drums'
import { machineStart, resolveVoice, synthRange, synthSettings, voices } from '@/music/voices'
import { phrasingName, styles } from '@/music/styles'
import type { EditSettings, EditTrack } from '@/hooks/useProject'
import type { Transport } from '@/hooks/useTransport'
import type { MidiDevices } from '@/hooks/useMidi'
import { clamp } from '@/lib/utils'

function PulseIcon() {
  return <svg viewBox="0 0 24 24"><path d="M1 17h4V6h6v11h6V6h6" /></svg>
}

function LeadIcon() {
  return <svg viewBox="0 0 24 24"><path d="m1 17 10-11v11L22 6v11" /></svg>
}

const tracks = {
  pulse:   { name: 'Pulse',   color: '#eab66e', icon: PulseIcon, description: 'Primary repeating sequence' },
  counter: { name: 'Counter', color: '#e0cb9f', icon: ChartNoAxesColumn, description: 'Interlocking second sequence' },
  bass:    { name: 'Bass',    color: '#cf895e', icon: Waves, description: 'Bass ostinato' },
  pads:    { name: 'Pads',    color: '#b8b498', icon: Layers, description: 'Sustained, shifting chords' },
  lead:    { name: 'Lead',    color: '#ebbc98', icon: LeadIcon, description: 'Melodic synth phrases' },
  drums:   { name: 'Drums',   color: '#c29963', icon: Drum, description: 'Drum machine and percussion' },
}

type VoiceProps = { id: TrackId; settings: Settings; edit: EditTrack; midi: MidiDevices }
type TrackProps = VoiceProps & Pick<ArrangementProps, 'update' | 'preview'>
const channels = Array.from({ length: 16 }, (_, i) => i + 1)

function midiStatus({ supported, pending, ready, error, outputs }: MidiDevices, outputId: string) {
  if (!supported) return 'Web MIDI requires a compatible browser on HTTPS or localhost.'
  if (pending) return 'Waiting for MIDI access…'
  if (!ready) return error || 'Enable MIDI to reconnect this track.'
  if (!outputs.size) return 'No MIDI outputs found. Connect a synth or enable a virtual MIDI port.'
  return outputId ? 'Output disconnected. Reconnect it or choose another port.'
    : 'Choose a synth or virtual MIDI port to hear this track.'
}

function MidiOptions({ id, settings, edit, midi }: VoiceProps) {
  const route = settings.tracks[id].midi
  if (!route) return null
  const { outputs, supported, ready, pending, connect } = midi
  const selected = outputs.get(route.outputId)
  return (
    <div className="grid gap-2 rounded-md border p-2">
      <div className="setting-row">
        Channel
        <Choice label="MIDI channel" items={channels} value={route.channel}
          onChange={channel => edit(id, { midi: { ...route, channel } })} />
      </div>
      {ready && outputs.size > 0 && (
        <div className="setting-row gap-2">
          Output
          <Select value={selected?.id ?? ''} onValueChange={outputId => edit(id, { midi: { ...route, outputId } })}>
            <SelectTrigger className="min-w-0" aria-label="MIDI output"><SelectValue placeholder="Choose output" /></SelectTrigger>
            <SelectContent position="popper" collisionPadding={10} className="max-w-[calc(100vw-20px)]">
              {Array.from(outputs.values(), port =>
                <SelectItem key={port.id} value={port.id}>{port.name || port.id}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      {!selected && <p role="status" className="text-xs text-muted-foreground">{midiStatus(midi, route.outputId)}</p>}
      {supported && !ready && !pending && <Button variant="outline" size="sm" onClick={connect}>Connect MIDI</Button>}
    </div>
  )
}

function VoiceChoice({ id, settings, edit, midi }: VoiceProps) {
  const { voice, midi: route } = settings.tracks[id]
  const active = synthSettings(settings).bank
  const groups = id === 'drums' ? [
    { bank: 'Drum machines', start: machineStart, count: machines.length },
    { bank: 'Original', start: 0, count: machineStart },
  ] : [active, ...synthBanks.filter(bank => bank !== active)].map(bank => ({ bank, ...synthRange(id, bank) }))
  function select(value: string) {
    if (value === 'MIDI') {
      edit(id, { midi: { outputId: '', channel: id === 'drums' ? 10 : trackIds.indexOf(id) + 1 } })
      void midi.connect()
    } else {
      edit(id, { voice: value === 'Auto' ? 'Auto' : Number(value), midi: undefined })
    }
  }
  const choices = voices[id].map(({ name }, index) =>
    <SelectItem key={name} value={String(index)}>{name}</SelectItem>
  )
  return (
    <Select value={route ? 'MIDI' : String(voice)} onValueChange={select}>
      <SelectTrigger aria-label={tracks[id].name + ' voice'}><SelectValue /></SelectTrigger>
      <SelectContent position="popper" align="start">
        <SelectItem value="Auto">
          {voice === 'Auto' ? 'Auto · ' + voices[id][resolveVoice(settings, id)].name : 'Auto'}
        </SelectItem>
        <SelectItem value="MIDI">MIDI</SelectItem>
        {groups.map(({ bank, start, count }) =>
          <SelectGroup key={bank}>
            <SelectSeparator />
            <SelectLabel>{bank}</SelectLabel>
            {choices.slice(start, start + count)}
          </SelectGroup>
        )}
      </SelectContent>
    </Select>
  )
}

function TrackSound({ preview, ...props }: VoiceProps & Pick<TrackProps, 'preview'>) {
  const { id, settings } = props
  const machine = id === 'drums' && !settings.tracks[id].midi
    ? machines[resolveVoice(settings, id) - machineStart]?.name : undefined
  return (
    <>
      <p className="-mt-2 mb-1 text-muted-foreground text-xs">
        {machine ? 'Tap a pad to preview the dry sound.' : tracks[id].description}
      </p>
      <div className="setting-row">
        {id === 'drums' ? 'Kit' : 'Voice'}
        <VoiceChoice {...props} />
      </div>
      <MidiOptions {...props} />
      {machine && (
        <div className="drum-pads" role="group" aria-label={machine + ' preview pads'}>
          {pads[machine].map(note => (
            <Button key={note} variant="outline" size="xs" aria-label={'Preview ' + padNames[note]}
              onClick={() => preview({ machine, note })}>{padNames[note]}</Button>
          ))}
        </div>
      )}
    </>
  )
}

function TrackEditor({ id, settings, edit, update, midi, preview }: TrackProps) {
  const track = settings.tracks[id]
  const reset = () => update({
    tracks: { ...settings.tracks, [id]: defaultSettings().tracks[id] },
    ...(id === 'lead' && { leadStyle: 'Auto' }),
  })
  const { name } = tracks[id]
  const sequenced = id !== 'pads' && id !== 'lead'
  const { pan, activity, steps, octave, volume, direction, pattern } = track
  return (
    <PopoverContent aria-label={name + ' settings'} className={'track-editor grid gap-3' + (id === 'drums' ? ' drum-editor' : '')} align="end" sideOffset={8}>
      <div className="flex justify-between items-center">
        <h3 className="font-medium">{name}</h3>
        <div className="flex items-center gap-1">
          {id !== 'drums' && !track.midi && (
            <Button size="xs" variant="outline" aria-label={'Preview ' + name + ' voice'} onClick={() => preview(id)}>
              <Volume2 /> Preview
            </Button>
          )}
          <Button size="xs" variant="ghost" className="text-muted-foreground" onClick={reset}>Reset track</Button>
        </div>
      </div>
      <TrackSound id={id} settings={settings} edit={edit} midi={midi} preview={preview} />
      {id === 'lead' && <div className="setting-row">
        Phrasing
        <Choice label="Lead phrasing" items={['Auto', ...styles] as const}
          value={settings.leadStyle} onChange={leadStyle => update({ leadStyle })}
          render={v => v === 'Auto' && settings.leadStyle === 'Auto' ? 'Auto · ' + phrasingName(settings) : v} />
      </div>}
      <div className="setting-row">
        {id === 'pads' ? 'Voicing' : 'Pattern'}
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" aria-label={'Previous ' + name + ' pattern'}
            onClick={() => edit(id, { pattern: pattern - 1 })} disabled={pattern === 1}><ChevronLeft /></Button>
          <span className="font-mono w-9 text-center">{String(pattern).padStart(2, '0')}</span>
          <Button variant="outline" size="icon-sm" aria-label={'Next ' + name + ' pattern'}
            onClick={() => edit(id, { pattern: pattern + 1 })} disabled={pattern === patternCount}><ChevronRight /></Button>
        </div>
      </div>
      <Parameter label="Activity" value={activity} onChange={v => edit(id, { activity: v }, 'activity')} />
      {sequenced && <Parameter label="Steps" value={steps} min={3} max={16} display={String(steps)}
        onChange={v => edit(id, { steps: v }, 'steps')} />}
      {sequenced && id !== 'drums' && <div className="setting-row">
        Direction <Choice label="Direction" value={direction} items={directions} onChange={v => edit(id, { direction: v })} />
      </div>}
      {id !== 'drums' && <div className="setting-row">
        Octave <Choice label="Octave" items={[-1, 0, 1]} value={octave} render={v => v > 0 ? '+1' : v} onChange={v => edit(id, { octave: v })} />
      </div>}
      <div className="border-t pt-3">
        <Parameter label="Volume" value={volume} onChange={v => edit(id, { volume: v }, 'volume')} />
      </div>
      {track.midi ? <p className="text-muted-foreground text-xs">Volume scales note velocity. Set pan on your synth or in your DAW.</p>
        : <Parameter label="Pan" min={-100} value={pan} display={pan ? Math.abs(pan) + (pan < 0 ? ' L' : ' R') : 'Center'}
          onChange={v => edit(id, { pan: v }, 'pan')} />}
    </PopoverContent>
  )
}

function Lane({ id, settings, edit, update, generateTrack, midi, preview }: TrackProps & Pick<ArrangementProps, 'generateTrack'>) {
  const track = settings.tracks[id]
  const voice = track.midi
    ? (midi.outputs.has(track.midi.outputId) ? 'MIDI' : 'MIDI offline') + ' · Ch ' + track.midi.channel
    : voices[id][resolveVoice(settings, id)].name
  const { icon: Icon, name, color } = tracks[id]
  const generateLabel = 'Generate ' + name
  const [open, setOpen] = useState(false)
  return (
    <div className="lane" style={{ '--lane': color } as CSSProperties}>
      <Popover open={open} onOpenChange={setOpen}>
        <div className="track-label">
          <button className="instrument" onClick={() => setOpen(!open)} aria-label={'Edit ' + name} aria-expanded={open}>
            <Icon /><span>{name}<small>{voice}</small></span>
          </button>
          <div className="mix-switches">
            {(['mute', 'solo'] as const).map(mode => {
              const label = (mode === 'mute' ? 'Mute ' : 'Solo ') + name
              return <Hint key={mode} label={label}>
                <button className={mode} aria-label={label} aria-pressed={track[mode]}
                  onClick={() => edit(id, { [mode]: !track[mode] })}>
                  {mode === 'mute' ? 'M' : 'S'}
                </button>
              </Hint>
            })}
            <Hint label={generateLabel}>
              <button className="generate" aria-label={generateLabel} onClick={() => generateTrack(id)}>G</button>
            </Hint>
          </div>
        </div>
        <div className="track-mix">
          <Slider className="fader" value={[track.volume]} aria-label={name + ' volume'}
            aria-valuetext={track.volume + '%'} onValueChange={([v]) => edit(id, { volume: v }, 'volume')} />
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={name + ' settings'}><SlidersHorizontal /></Button>
          </PopoverTrigger>
        </div>
        <TrackEditor id={id} settings={settings} edit={edit} update={update} midi={midi} preview={preview} />
      </Popover>
    </div>
  )
}

// The lanes use the generated notes directly. Leave a short gap at each
// articulation, even at a scale where a sixteenth note is only one pixel.
function roll(ctx: CanvasRenderingContext2D, notes: Note[], width: number, height: number, beats: number, color: string) {
  if (!notes.length) return
  const pitches = notes.map(note => note.midi)
  const low = Math.min(...pitches)
  const range = Math.max(1, Math.max(...pitches) - low)
  ctx.fillStyle = color
  for (const note of notes) {
    const x = note.beat * width / beats
    const y = (height - 3) * (1 - (note.midi - low) / range)
    ctx.globalAlpha = Math.min(1, note.velocity * .7 + .5)
    ctx.fillRect(x, y, Math.max(2.4, note.duration * width / beats - .6), 2.5)
  }
}

const PianoRoll = memo(function PianoRoll({ song, zoom }: { song: Song; zoom: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const draw = () => {
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      const ratio = Math.min(2, 15000 / Math.max(w, 1))
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
      ctx.scale(ratio, ratio)
      const laneHeight = h / trackIds.length
      const { bars } = song.settings
      const span = bars > 32 ? 8 : 4
      const sections = song.sections ?? Array.from({ length: bars / span }, (_, i) => ({ start: i * span, end: (i + 1) * span }))
      for (const [index, id] of trackIds.entries()) {
        const { color } = tracks[id]
        ctx.save()
        ctx.translate(0, laneHeight * index)
        const inactive = !isAudible(song.settings, id) || !song.settings.tracks[id].volume
        ctx.fillStyle = color
        ctx.globalAlpha = inactive ? .022 : .085
        for (const { start, end } of sections) {
          ctx.fillRect(start * w / bars + 1, 5, (end - start) * w / bars - 2, laneHeight - 10)
        }
        const pad = Math.max(9, laneHeight * .22)
        ctx.translate(0, pad)
        roll(ctx, song.notes[id], w, laneHeight - 2 * pad, song.totalBeats, inactive ? '#5e574b' : color)
        ctx.restore()
      }
    }
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [song, zoom])
  return <canvas ref={ref} className="piano-roll" aria-hidden />
})

interface ArrangementProps {
  song: Song
  midi: MidiDevices
  preview: Transport['preview']
  edit: EditTrack
  update: EditSettings
  generateTrack: (id: TrackId) => void
  beat: number
  seek: (beat: number) => void
  playing: boolean
}

const Lanes = memo(function Lanes({ song, ...actions }: Pick<ArrangementProps, 'song' | 'edit' | 'update' | 'generateTrack' | 'midi' | 'preview'>) {
  return trackIds.map(id => <Lane key={id} settings={song.settings} id={id} {...actions} />)
})

const SectionJump = memo(function SectionJump({ sections, bar, jump }: {
  sections: Section[]; bar: number; jump: (start: number) => void
}) {
  const [open, setOpen] = useState(false)
  const current = sections.find(s => bar <= s.end)!
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className="section-jump" aria-label={'Jump to section, currently ' + current.name}>
        {current.name} <ChevronDown size={13} />
      </PopoverTrigger>
      <PopoverContent aria-label="Jump to section" className="w-48 p-1" align="start">
        {sections.map(s => (
          <Button key={s.start} variant="ghost" size="sm" aria-current={s === current}
            aria-label={s.name + ' from bar ' + (s.start + 1)}
            className="w-full justify-between aria-[current=true]:text-primary"
            onClick={() => { setOpen(false); jump(s.start) }}>
            {s.name}
            <span className="font-mono text-xs text-muted-foreground">
              {s.start + 1 === s.end ? s.end : `${s.start + 1}–${s.end}`}
            </span>
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  )
})

const Ruler = memo(function Ruler({ bars, zoom }: { bars: number; zoom: number }) {
  const division = Math.max(1, Math.round(bars / 16 / zoom))
  const labels = Array.from({ length: Math.ceil(bars / division) }, (_, i) => division * i)
  return (
    <div className="ruler">
      {labels.map((n, i) => <span key={n} className={i % 4 ? (i % 2 ? 'minor' : 'half') : ''}
        style={{ left: n * 100 / bars + '%' }}>{n + 1}</span>)}
    </div>
  )
})

const formDescriptions: Record<Form, string> = {
  Auto: 'Let the song seed choose the section order.',
  'Slow build': 'Build from a pulse to one late peak without a break.',
  'Twin peaks': 'Drop to a quiet passage between two peaks.',
  Ambient: 'Alternate the melody with spacious breaks and skip the peak.',
}

function FormChoice({ form = 'Auto', update }: { form?: Form; update: EditSettings }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="form-choice" aria-label={'Song structure, ' + form}>
          <ListMusic /><span>{form}</span><ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Song structure" className="w-72 p-1" collisionPadding={10}>
        {forms.map(option => (
          <button key={option} aria-pressed={form === option}
            className="grid w-full gap-1 rounded-sm p-2 text-left text-sm hover:bg-accent aria-pressed:text-primary"
            onClick={() => {
              update({ form: option === 'Auto' ? undefined : option })
              setOpen(false)
            }}>
            {option}
            <span className="text-xs text-muted-foreground">{formDescriptions[option]}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )
}

export function Arrangement({ song, edit, update, generateTrack, beat, seek, playing, midi, preview }: ArrangementProps) {
  const [zoom, setZoom] = useState(1)
  const scroll = useRef<HTMLDivElement>(null)
  const { bars } = song.settings
  const progress = beat / song.totalBeats
  const bar = Math.min(bars, 1 + Math.floor(beat / 4))
  const jump = useCallback((start: number) => {
    seek(start * 4)
    const el = scroll.current
    if (el && zoom > 1) el.scrollLeft = start / bars * el.scrollWidth
  }, [bars, seek, zoom])

  useEffect(() => {
    const el = scroll.current
    if (!el || !playing || zoom === 1) return
    const x = progress * el.scrollWidth
    if (x - el.scrollLeft >= el.clientWidth || x < el.scrollLeft) {
      el.scrollLeft = x - 5
    }
  }, [progress, playing, zoom])

  function zoomTo(next: number) {
    setZoom(next)
    const node = scroll.current!
    requestAnimationFrame(() => {
      node.scrollLeft = (progress * next - .25) * node.clientWidth
    })
  }

  function scrubPosition(el: HTMLDivElement, clientX: number) {
    const { left, width } = el.getBoundingClientRect()
    seek(clamp((clientX - left) / width, 0, 1) * song.totalBeats)
  }

  return (
    <section className="panel arrangement" aria-label="Arrangement">
      <div className="section-heading">
        <div className="flex items-center gap-2 sm:gap-4">
          <h2>Arrangement</h2>
          {song.sections && <FormChoice form={song.settings.form} update={update} />}
          <span className="bar-count">BAR <b>{String(bar).padStart(2, '0')}</b> / {bars}</span>
        </div>
        <div className="zoom">
          <Button variant="ghost" size="icon-sm" aria-label="Zoom out" disabled={zoom === 1} onClick={() => zoomTo(zoom / 2)}><Minus /></Button>
          <Slider className="fader" aria-label="Timeline zoom" min={0} max={3} value={[Math.log2(zoom)]}
            onValueChange={([n]) => zoomTo(2 ** n)} aria-valuetext={zoom + '×'} />
          <Button variant="ghost" size="icon-sm" aria-label="Zoom in" disabled={zoom === 8} onClick={() => zoomTo(zoom * 2)}><Plus /></Button>
          <Hint label="Fit entire song">
            <Button variant="ghost" size="icon-sm" aria-label="Fit entire song" onClick={() => zoomTo(1)}><Maximize /></Button>
          </Hint>
        </div>
      </div>
      <div className="tracks">
        {song.sections && <SectionJump sections={song.sections} bar={bar} jump={jump} />}
        <Lanes song={song} edit={edit} update={update} generateTrack={generateTrack} midi={midi} preview={preview} />
        <div className="timeline" ref={scroll}>
          <div className="score" style={{ width: zoom * 100 + '%' }}
            onPointerDown={e => {
              if (e.button !== 0 || e.pointerType === 'touch') return
              e.currentTarget.setPointerCapture(e.pointerId)
              scrubPosition(e.currentTarget, e.clientX)
            }}
            onPointerCancel={e => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
            }}
            onPointerUp={e => {
              if (e.pointerType === 'touch') scrubPosition(e.currentTarget, e.clientX)
            }}
            onPointerMove={e => {
              if (e.pointerType !== 'touch' && e.currentTarget.hasPointerCapture(e.pointerId)) scrubPosition(e.currentTarget, e.clientX)
            }}
          >
            <Ruler bars={bars} zoom={zoom} />
            <PianoRoll song={song} zoom={zoom} />
            <div className="playhead" style={{ left: progress * 100 + '%' }} />
          </div>
        </div>
      </div>
      <div className="sr-only" aria-live="polite">{playing ? 'Playing' : 'Stopped'}</div>
      <div className="sr-only">Click the timeline to seek.</div>
    </section>
  )
}
