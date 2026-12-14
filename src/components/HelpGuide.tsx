import { Tabs } from 'radix-ui'
import {
  AudioLines, BookOpen, Cable, ChevronDown, ChevronLeft, ChevronRight, Disc3,
  Download, Headphones, Keyboard, ListMusic, Pause, Piano, Play, SlidersHorizontal, Waves,
} from 'lucide-react'
import { Button } from './ui/button'
import {
  ArrangementGuide, BerlinSchool, GeneratorGuide, History, Instruments, MidiGuide,
  PlaybackGuide, QuickStart, SaveAndExport, Shortcuts,
} from './HelpTopics'
import { roots } from '@/lib/utils'
import type { Transport } from '@/hooks/useTransport'
import type { Section } from '@/music/form'
import type { Song } from '@/music/types'
import './help.css'

export type GuideProps = {
  title: string
  song: Song
  transport: Pick<Transport, 'beat' | 'seek' | 'playing' | 'toggle' | 'error'>
}

const cues: Record<Section['name'], string> = {
  Prelude: 'Listen for two sustained notes a fifth apart before the pulse enters.',
  Pulse: 'Listen for the bass settling under the repeating pattern.',
  Theme: 'Pick out the lead melody. Listen for its opening call and answer.',
  Ascent: 'Follow the rising lead as the patterns grow busier.',
  Drift: 'The bass, drums and counter fall away. The call slows to half speed.',
  Return: 'Hear the theme again over the counter before the bass returns.',
  Summit: 'The arrangement reaches its peak. Can you still follow the pulse?',
  Coda: 'Listen for the last fragments of the melody settling on the home note.',
}

function ListeningGuide({ title, song, transport }: GuideProps) {
  const { sections, settings: { bpm, root, scale, bars } } = song
  const { playing, toggle, beat, seek, error } = transport
  const bar = Math.min(bars - 1, Math.floor(beat / 4))
  return (
    <>
      <div className="guide-player">
        <Button size="icon-lg" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </Button>
        <div className="min-w-0">
          <h3 className="truncate" title={title}>{title}</h3>
          <p>{bpm} BPM · {roots[root]} {scale} · {bars} bars</p>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {sections ? <>
        <p>Press Play and choose a section to jump there. These cues follow your current arrangement.
          Muted or soloed tracks will change what you hear.</p>
        <div className="guide-cues">
          {sections.map(({ name, start, end }) =>
            <button key={start} aria-current={bar >= start && bar < end ? 'true' : undefined}
              onClick={() => seek(start * 4)}>
              <span><span className="sr-only">Jump to</span> Bar {start + 1}</span>{' '}
              <strong>{name}</strong>{' '}
              <span>{cues[name]}</span>
            </button>
          )}
        </div>
      </> : <p>This older song has no named sections. Follow the notes in Arrangement, or choose
        <strong> Generate</strong> outside Help to try the listening guide on a new song.</p>}
    </>
  )
}

const topics = [
  { name: 'Quick start', icon: BookOpen, Page: QuickStart },
  { name: 'Listening guide', icon: Headphones, Page: ListeningGuide },
  { name: 'Berlin School', icon: Waves, Page: BerlinSchool },
  { name: 'History & listening', icon: Disc3, Page: History },
  { name: 'Generator', icon: SlidersHorizontal, Page: GeneratorGuide },
  { name: 'Arrangement', icon: ListMusic, Page: ArrangementGuide },
  { name: 'Instruments', icon: Piano, Page: Instruments },
  { name: 'Playback & mix', icon: AudioLines, Page: PlaybackGuide },
  { name: 'Save & export', icon: Download, Page: SaveAndExport },
  { name: 'MIDI', icon: Cable, Page: MidiGuide },
  { name: 'Shortcuts & tips', icon: Keyboard, Page: Shortcuts },
]

export default function HelpGuide({ index, setIndex, ...guide }: GuideProps & {
  index: number
  setIndex: (index: number) => void
}) {
  return (
    <Tabs.Root className="help-body" orientation="vertical" value={String(index)} onValueChange={v => setIndex(Number(v))}>
      <Tabs.List className="help-topics" aria-label="Help topics">
        {topics.map(({ name, icon: Icon }, i) =>
          <Tabs.Trigger key={name} value={String(i)}><Icon size={16} />{name}</Tabs.Trigger>
        )}
      </Tabs.List>
      <div className="help-picker">
        <Button size="icon" variant="ghost" aria-label="Previous topic" disabled={index === 0}
          onClick={() => setIndex(index - 1)}><ChevronLeft /></Button>
        <label>
          <select aria-label="Help topic" value={topics[index].name} onChange={e => setIndex(e.target.selectedIndex)}>
            {topics.map(({ name }) => <option key={name}>{name}</option>)}
          </select>
          <ChevronDown size={16} />
        </label>
        <Button size="icon" variant="ghost" aria-label="Next topic" disabled={index === topics.length - 1}
          onClick={() => setIndex(index + 1)}><ChevronRight /></Button>
      </div>
      {topics.map(({ name, Page }, i) =>
        <Tabs.Content key={name} className="help-page" value={String(i)}>
          <Page {...guide} />
        </Tabs.Content>
      )}
    </Tabs.Root>
  )
}
