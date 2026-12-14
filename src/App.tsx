import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { Download, Folder, Redo2, Share2, Undo2 } from 'lucide-react'
import { TooltipProvider } from './components/ui/tooltip'
import { Button } from './components/ui/button'
import { Hint } from './components/Controls'
import { Arrangement } from './components/Arrangement'
import { Deck } from './components/Deck'
import { Generator } from './components/Generator'
import { ExportDialog, HelpDialog, LibraryDialog, ShareDialog } from './components/ProjectDialogs'
import { readShare, shareUrl } from './lib/share'
import { useProject } from './hooks/useProject'
import { useTransport } from './hooks/useTransport'
import type { Song } from './music/types'

export function App() {
  const [initial] = useState(() => readShare(window.location.hash))
  const [invalidLink, setInvalidLink] = useState(initial === null)
  const session = useProject(initial)
  const { project, song, update, updateTrack, editProject, undo, redo, canUndo, canRedo, saved } = session
  const transport = useTransport(session)
  const [dialog, setDialog] = useState<'help' | 'library' | { url: string } | { song: Song; title: string } | null>(null)
  const [storageError, setStorageError] = useState(false)

  const { seek } = transport
  const { generate: nextSong, shuffleMelody, shuffleVoices } = session
  const generate = useCallback(() => {
    nextSong()
    seek(0)
  }, [nextSong, seek])

  const { save: saveProject } = session
  const save = useCallback(() => {
    if (saved) setDialog('library')
    else setStorageError(!saveProject())
  }, [saved, saveProject])

  const key = useEffectEvent((e: KeyboardEvent) => {
    if (dialog || e.defaultPrevented || e.repeat || e.altKey ||
      (e.target instanceof Element && e.target.closest('input,select,textarea,[role="dialog"],[role="listbox"]'))) return
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() !== 'z') return
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    } else if (e.key === '?') {
      e.preventDefault()
      setDialog('help')
    } else if (e.code === 'Space' && !(e.target instanceof Element && e.target.matches('button:focus-visible'))) {
      e.preventDefault()
      void transport.toggle()
    } else if (e.key === 'g') generate()
  })

  const openShare = useEffectEvent(() => {
    const shared = readShare(window.location.hash)
    setInvalidLink(shared === null)
    if (shared) {
      transport.stop()
      session.load(shared)
      setDialog(null)
    }
  })

  useEffect(() => {
    window.addEventListener('hashchange', openShare)
    return () => window.removeEventListener('hashchange', openShare)
  }, [])

  useEffect(() => {
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const close = () => setDialog(null)
  const [left, right] = transport.playing ? transport.levels.current : [0, 0]
  return (
    <TooltipProvider delayDuration={450}>
      <header>
        <div className="shell topbar">
          <div className="brand"><img alt="" src="/mark.svg" />Berlin School App</div>
          <div className="byline">Algorithmic song generator (math, not AI)</div>
          <div className="history">
            <HelpDialog open={dialog === 'help'} onOpenChange={open => setDialog(open ? 'help' : null)}
              title={project.title} song={song} transport={transport} />
            <Hint label="Undo"><Button aria-label="Undo" size="icon-sm" variant="ghost" disabled={!canUndo} onClick={undo}><Undo2 /></Button></Hint>
            <Hint label="Redo"><Button aria-label="Redo" size="icon-sm" variant="ghost" disabled={!canRedo} onClick={redo}><Redo2 /></Button></Hint>
          </div>
          <Button variant="outline" className="project-action" aria-label="Library" onClick={() => setDialog('library')}><Folder /> <span>Library</span></Button>
          <Button variant="outline" className="project-action" aria-label="Share"
            onClick={() => setDialog({ url: shareUrl(project, window.location) })}><Share2 /> <span>Share</span></Button>
          <Button className="export" aria-label="Export" onClick={() => setDialog({ song, title: project.title })}><Download /> <span>Export</span></Button>
        </div>
      </header>
      <main className="shell">
        {invalidLink && <div role="alert" className="mb-3 text-sm text-orange-300">
          This song link is incomplete or unsupported. <button className="underline" onClick={() => setInvalidLink(false)}>Dismiss</button>
        </div>}
        {(storageError || transport.error) && <div role="alert" className="mb-3 text-sm text-orange-300">
          {transport.error || 'Your browser could not save changes to the library. Check available storage.'}
        </div>}
        <div className="workspace">
          <Deck project={project} edit={editProject} saved={saved} onSave={save}
            update={update} transport={transport} />
          <Generator settings={project.settings} update={update} generate={generate}
            shuffleMelody={shuffleMelody} shuffleVoices={shuffleVoices} />
        </div>
        <Arrangement song={song} midi={transport.midi} edit={updateTrack} update={update} generateTrack={session.generateTrack}
          beat={transport.beat} seek={transport.seek} playing={transport.playing} preview={transport.preview} />
      </main>
      <footer className="shell">
        <div className="meter" aria-hidden>
          {[left, right].map((level, i) => <div key={i}><span style={{ width: Math.sqrt(level) * 100 + '%' }} /></div>)}
        </div>
        <span>Master</span>
        <span className="copyright">© 2026 <a href="https://fredibach.com/" target="_blank" rel="noopener noreferrer">Fredi Bach</a></span>
        <div className="shortcuts"><kbd>Space</kbd> Play / pause <kbd>G</kbd> Generate</div>
      </footer>
      {dialog && typeof dialog === 'object' && ('url' in dialog
        ? <ShareDialog url={dialog.url} close={close} />
        : <ExportDialog {...dialog} close={close} />)}
      {dialog === 'library' && <LibraryDialog library={session.library} close={close} save={save}
        saved={saved} remove={index => setStorageError(!session.remove(index))}
        load={p => { transport.stop(); session.load(p); close() }} />}
    </TooltipProvider>
  )
}
