import { lazy, Suspense, useRef, useState } from 'react'
import { AudioLines, Check, CircleHelp, Copy, Download, Files, Heart, Piano, Trash2 } from 'lucide-react'
import { Choice, Hint } from './Controls'
import { Input } from './ui/input'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from './ui/dialog'
import { roots, time } from '@/lib/utils'
import type { Project } from '@/hooks/useProject'
import { isAudible, trackIds, type Song, type TrackId } from '@/music/types'
import { phrasingName } from '@/music/styles'
import { resolveVoice, voices } from '@/music/voices'
import type { ExportFormat } from '@/export'
import type { GuideProps } from './HelpGuide'

const HelpGuide = lazy(() => import('./HelpGuide'))

export function HelpDialog({ open, onOpenChange, ...guide }: GuideProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [index, setIndex] = useState(0)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Hint label="Help (?)">
        <DialogTrigger asChild>
          <Button className="help-trigger" variant="ghost" size="sm" aria-label="Help" aria-keyshortcuts="?">
            <CircleHelp /><span>Help</span>
          </Button>
        </DialogTrigger>
      </Hint>
      <DialogContent className="help-dialog gap-0 p-0 sm:max-w-[54rem]">
        <DialogTitle><img alt="" src="/mark.svg" />Help &amp; listening guide</DialogTitle>
        <DialogDescription className="sr-only">
          Explore the music, follow your song and learn the controls. Choose a help topic to begin.
        </DialogDescription>
        <Suspense fallback={<p role="status" className="p-6 text-muted-foreground">Loading help…</p>}>
          <HelpGuide {...guide} index={index} setIndex={setIndex} />
        </Suspense>
      </DialogContent>
    </Dialog>
  )
}

export function ShareDialog({ url, close }: { url: string; close: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setStatus('copied')
    } catch {
      input.current?.select()
      setStatus('manual')
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) close() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share song</DialogTitle>
          <DialogDescription>
            Anyone with this link can open and edit a copy of your song. MIDI device settings stay on this device.
          </DialogDescription>
        </DialogHeader>
        <Input ref={input} aria-label="Song link" readOnly value={url} onClick={event => event.currentTarget.select()} />
        <Button onClick={copy} aria-live="polite">
          {status === 'copied' ? <><Check /> Copied</> : <><Copy /> Copy link</>}
        </Button>
        {status === 'manual' && <p role="status" className="text-sm">Copy the selected link manually.</p>}
      </DialogContent>
    </Dialog>
  )
}

const formats = {
  midi: { label: 'Multitrack MIDI', spec: 'Six instrument tracks and a tempo map', icon: Piano, extension: '.mid' },
  mp3: { label: 'Full mix', spec: 'Stereo MP3 · 320 kbps · 44.1 kHz', icon: AudioLines, extension: '.mp3' },
  stems: { label: 'Individual stems', spec: 'Six stereo WAV files · 24-bit · 44.1 kHz', icon: Files, extension: '.zip' },
}
const ids = Object.keys(formats) as ExportFormat[]

function exportDetails(song: Song, format: ExportFormat, stem: TrackId | 'all') {
  const { settings } = song
  const seconds = song.totalBeats * 60 / settings.bpm
  const single = format === 'stems' && stem !== 'all' ? stem : undefined
  const included = single ? [single] : trackIds
  const bytesPerSecond = format === 'mp3' ? 320000 / 8 : 44100 * 2 * 3 * included.length
  const mb = Math.ceil((seconds + 3) * bytesPerSecond / 1e6)
  const silent = format !== 'midi' && (settings.master === 0 || included.every(id => !song.notes[id].length ||
    settings.tracks[id].volume === 0 || (format === 'mp3' && !isAudible(settings, id))))
  return { seconds, single, mb, silent }
}

export function ExportDialog({ song, title, close }: { song: Song; title: string; close: () => void }) {
  const [format, setFormat] = useState<ExportFormat>('midi')
  const [stem, setStem] = useState<TrackId | 'all'>('all')
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = useRef<AbortController | null>(null)
  const { settings } = song
  const { seconds, single, mb, silent } = exportDetails(song, format, stem)

  async function download() {
    const controller = new AbortController()
    current.current = controller
    setBusy(true)
    setError('')
    setProgress(0)
    setStatus('Preparing')
    try {
      const { exportSong } = await import('@/export')
      await exportSong(song, format, title + '-' + settings.seed, controller.signal, (fraction, message) => {
        if (controller.signal.aborted) return
        setProgress(fraction)
        setStatus(message)
      }, single)
    } catch (err) {
      if (!controller.signal.aborted) {
        setStatus('')
        setError(err instanceof Error ? err.message : 'Export failed. Try a shorter song.')
      }
    } finally {
      current.current = null
      setBusy(false)
      if (controller.signal.aborted) setStatus('')
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) close() }}>
      <DialogContent showCloseButton={!busy} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export song</DialogTitle>
          <DialogDescription className="truncate">{title} · {settings.bpm} BPM · {time(seconds)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {ids.map(id => {
            const { label, spec, icon: Icon, extension } = formats[id]
            return <button key={id} className="format" aria-pressed={id === format} disabled={busy}
              onClick={() => { setFormat(id); setError(''); setStatus('') }}>
              <Icon size={21} />
              <div className="flex-1"><div>{label}</div><small>{spec}</small></div>
              <span className="font-mono text-xs text-muted-foreground">{id === 'stems' && single ? '.wav' : extension}</span>
            </button>
          })}
        </div>
        {format === 'stems' && !busy && <div className="setting-row">
          Audio files
          <Choice label="Audio files" value={stem} items={['all', ...trackIds] as const}
            render={id => id === 'all' ? 'All tracks (ZIP)' : id[0].toUpperCase() + id.slice(1) + ' (WAV)'}
            onChange={id => { setStem(id); setStatus(''); setError('') }} />
        </div>}
        <p className="text-sm text-muted-foreground">
          {format === 'midi' ? 'All tracks are included. Assign instruments in your DAW to play the notes.'
            : (format === 'stems' ? 'Stems keep master volume but bypass compression, loudness processing, mute and solo.'
              : 'Includes master bus processing, mute and solo.') +
              ' Adds 3 seconds for effect tails. About ' + mb + ' MB.'}
        </p>
        {busy ? (
          <>
            <div className="flex justify-between text-sm" role="status">{status}<span>{Math.floor(progress * 100)}%</span></div>
            <progress value={progress} className="h-1 w-full accent-primary" />
            <Button variant="outline" onClick={() => { setStatus('Cancelling'); current.current?.abort() }}>Cancel export</Button>
          </>
        ) : (
          <>
            {status && <p role="status" className="flex items-center gap-2 text-primary text-sm"><Check size={16} /> {status}</p>}
            {(error || silent) && <p role="alert" className="text-sm text-orange-300">{error || 'Your mix is silent. Check volume and active tracks.'}</p>}
            <Button size="lg" disabled={silent} onClick={download}><Download /> Download {single ? 'WAV' : format === 'stems' ? 'stems' : format.toUpperCase()}</Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function LibraryDialog({ library, load, remove, close, save, saved }: {
  library: { key: string; project: Project }[]; load: (p: Project) => void; remove: (index: number) => void; close: () => void; save: () => void; saved: boolean
}) {
  const [removing, setRemoving] = useState(-1)
  return (
    <Dialog open onOpenChange={open => { if (!open) close() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Library</DialogTitle>
          <DialogDescription>Songs saved in this browser, including all generator and mix settings.</DialogDescription>
        </DialogHeader>
        <Button disabled={saved} variant={saved ? 'outline' : 'default'} onClick={() => { setRemoving(-1); save() }}>
          <Heart fill={saved ? 'currentColor' : 'none'} />{saved ? 'Current song saved' : 'Save current song'}
        </Button>
        {library.length > 0 && <div className="grid max-h-[50vh] overflow-y-auto">
          {library.map(({ key, project: { title, settings } }, i) => (
            <div key={key} className="flex gap-2 items-center border-t py-3">
              <button onClick={() => load(library[i].project)} className="text-left min-w-0 flex-1 hover:text-primary">
                <div className="font-medium truncate">{title}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {roots[settings.root]} {settings.scale} · {settings.bpm} BPM · {settings.bars} bars · {settings.seed}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {phrasingName(settings)} #{settings.tracks.lead.pattern} · {voices.lead[resolveVoice(settings, 'lead')].name} · {voices.pulse[resolveVoice(settings, 'pulse')].name}
                </div>
              </button>
              {removing === i ? <>
                <Button variant="ghost" size="sm" onClick={() => setRemoving(-1)}>Cancel</Button>
                <Button variant="destructive" size="sm" onClick={() => { remove(i); setRemoving(-1) }}>Remove</Button>
              </> : <Button size="icon-sm" variant="ghost" onClick={() => setRemoving(i)} aria-label={'Remove ' + title}><Trash2 /></Button>}
            </div>
          ))}
        </div>}
      </DialogContent>
    </Dialog>
  )
}
