import { useCallback, useMemo, useState } from 'react'
import { compose } from '@/music/compose'
import { defaultSettings } from '@/music/defaults'
import { trackIds, type Settings, type TrackId, type TrackSettings } from '@/music/types'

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

export function freshSeed(title: string) {
  let seed: number
  do {
    seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1
  } while (nameFor(seed) === title)
  return seed
}

const storageKey = 'klangwerk.library.v1'

function readLibrary(): Project[] {
  try {
    const items = JSON.parse(localStorage.getItem(storageKey) || '[]')
    if (Array.isArray(items)) {
      return items.filter(item => typeof item?.title === 'string' && trackIds.every(id => item.settings?.tracks?.[id]))
    }
  } catch { /* Private browsing may block storage. */ }
  return []
}

export function useProject() {
  const [library, setLibrary] = useState<Project[]>(readLibrary)
  const [history, setHistory] = useState<History>(() => ({
    past: [], present: { title: 'Nachtfahrt', settings: defaultSettings() }, future: [],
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
    title, settings: { ...p.settings, seed },
  })), [change])
  const load = (p: Project) => change(() => p)

  const saveLibrary = (next: Project[]) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setLibrary(next)
      return true
    } catch {
      return false
    }
  }
  const remove = (i: number) => saveLibrary(library.filter((_, index) => index !== i))
  const savedIndex = useMemo(() => {
    const current = JSON.stringify(project)
    return library.findIndex(entry => JSON.stringify(entry) === current)
  }, [library, project])
  const save = () => savedIndex !== -1 || saveLibrary([project, ...library])

  return { project, song, update, updateTrack, editProject, load, undo, redo, canUndo: !!past.length, canRedo: !!future.length,
    library, save, remove, savedIndex }
}

export type EditSettings = ReturnType<typeof useProject>['update']
export type EditTrack = ReturnType<typeof useProject>['updateTrack']
