import { useCallback, useMemo, useState } from 'react'
import { compose } from '@/music/compose'
import { freshSeed, newMelody, newTrack, withSongSeed } from '@/music/variation'
import { defaultSettings } from '@/music/defaults'
import { trackIds, type Settings, type Song, type TrackId, type TrackSettings } from '@/music/types'

export interface Project {
  title: string
  settings: Settings
}

interface History {
  past: Project[]
  present: Project
  future: Project[]
  lastEdit?: { key: string; time: number }
}

const first = ['Nacht', 'Zeit', 'Fern', 'Licht', 'Schatten', 'West', 'Klang', 'Raum', 'Mond', 'Winter', 'Traum', 'Nord', 'Höhen', 'Stadt', 'Sternen', 'Sonnen']
const last = ['fahrt', 'raum', 'licht', 'strom', 'welle', 'wind', 'flug', 'linie', 'spiel', 'werk', 'feld', 'kreis', 'signal', 'klang', 'spur', 'punkt']

export function nameFor(seed: number) {
  if (seed === 481516) return 'Nachtfahrt'
  const i = seed % first.length
  const j = Math.floor(seed / first.length) % last.length
  const suffix = last[j] === first[i].toLowerCase() ? last[j + 1] : last[j]
  return first[i] + suffix
}

function entropy() {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

function nextSeed(settings: Settings, title: string) {
  let seed = freshSeed(settings, 'song', entropy())
  while (nameFor(seed) === title) seed = freshSeed(settings, 'song', seed + 1)
  return seed
}

// Saved projects from the first release contain the original settings only.
// Keep their old scoring and patches until the user asks for another seed.
function restore(entry: Project): Project {
  const { title, settings } = entry
  if (settings.version) return entry
  const tracks = defaultSettings().tracks
  for (const id of trackIds) tracks[id] = { ...tracks[id], ...settings.tracks[id] }
  return { title, settings: { ...settings, tracks, version: 1, soundSeed: null, leadStyle: 'Auto', synth: undefined } }
}

const storageKey = 'klangwerk.library.v1'

function readLibrary(): Project[] {
  try {
    const items = JSON.parse(localStorage.getItem(storageKey) || '[]')
    if (Array.isArray(items)) {
      return items.filter(item => typeof item?.title === 'string' && trackIds.every(id => item.settings?.tracks?.[id])).map(restore)
    }
  } catch { /* Private browsing may block storage. */ }
  return []
}

export function useProject(initial?: Project | null) {
  const [library, setLibrary] = useState<Project[]>(readLibrary)
  const [history, setHistory] = useState<History>(() => ({
    past: [], present: initial ?? { title: 'Nachtfahrt', settings: defaultSettings() }, future: [],
  }))
  const { present: project, past, future } = history
  const { settings } = project
  const song = useMemo(() => compose(settings), [settings])

  const change = useCallback((edit: (p: Project) => Project, key?: string) => {
    const time = performance.now()
    setHistory(h => {
      const next = edit(h.present)
      if (JSON.stringify(next) === JSON.stringify(h.present)) return h
      // Coalesce the many values from a single continuous gesture into one undo.
      const extend = key && h.lastEdit?.key === key && time - h.lastEdit.time < 500
      return {
        past: extend ? h.past : [...h.past.slice(-49), h.present], present: next, future: [],
        lastEdit: key ? { key, time } : undefined,
      }
    })
  }, [])

  const update = useCallback((patch: Partial<Settings>, group?: string) => {
    change(p => ({ ...p, settings: { ...p.settings, ...patch } }), group)
  }, [change])
  const updateTrack = useCallback((id: TrackId, patch: Partial<TrackSettings>, group?: string) => {
    change(p => {
      const { settings } = p
      const tracks = { ...settings.tracks, [id]: { ...settings.tracks[id], ...patch } }
      return { ...p, settings: { ...settings, tracks } }
    }, group ? id + group : undefined)
  }, [change])

  const undo = () => setHistory(h => h.past.length ? {
    past: h.past.slice(0, -1), present: h.past.at(-1)!, future: [h.present, ...h.future],
  } : h)
  const redo = () => setHistory(h => h.future.length ? {
    past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1),
  } : h)
  const editProject = useCallback((title: string, seed: number) => change(p => ({
    title, settings: seed === p.settings.seed ? p.settings : withSongSeed(p.settings, seed),
  })), [change])
  const generate = useCallback(() => {
    const seed = nextSeed(settings, project.title)
    editProject(nameFor(seed), seed)
  }, [editProject, project.title, settings])
  // Preparing the next score must leave the visible project and its heart alone.
  const prepareNext = useCallback((current: Settings, seed = nextSeed(current, project.title)) =>
    compose(withSongSeed(current, seed)), [project.title])
  const advance = useCallback((next: Song) => {
    change(() => ({ title: nameFor(next.settings.seed), settings: next.settings }))
  }, [change])
  const generateTrack = useCallback((id: TrackId) => {
    updateTrack(id, newTrack(song, id, entropy()))
  }, [song, updateTrack])
  const shuffleVoices = useCallback(() => {
    update({ soundSeed: freshSeed(settings, 'voices', entropy()) })
  }, [settings, update])
  const shuffleMelody = useCallback(() => update(newMelody(settings)), [settings, update])
  const load = (p: Project) => change(() => p)

  const saveLibrary = useCallback((next: Project[]) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setLibrary(next)
      return true
    } catch {
      return false
    }
  }, [])
  const remove = (i: number) => saveLibrary(library.filter((_, index) => index !== i))
  // Serialize saved snapshots only when the library changes, even during a long slider drag.
  const entries = useMemo(() => library.map(project => ({ key: JSON.stringify(project), project })), [library])
  const savedKeys = useMemo(() => new Set(entries.map(entry => entry.key)), [entries])
  const saved = useMemo(() => savedKeys.size > 0 && savedKeys.has(JSON.stringify(project)), [savedKeys, project])
  const save = useCallback(() => saved || saveLibrary([project, ...library]), [saved, project, library, saveLibrary])

  return { project, song, update, updateTrack, editProject, load, undo, redo, canUndo: !!past.length, canRedo: !!future.length,
    library: entries, save, remove, saved, generate, prepareNext, advance, generateTrack, shuffleVoices, shuffleMelody }
}

export type EditSettings = ReturnType<typeof useProject>['update']
export type EditTrack = ReturnType<typeof useProject>['updateTrack']
