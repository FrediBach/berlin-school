import { renderAudio } from '../audio'
import { trackIds, type Song, type TrackId } from '../music/types'
import { encodeMidi, trackName } from './midi'
import { encodeMp3 } from './mp3'
import { encodeWav, StemArchive } from './stems'

export type ExportFormat = 'midi' | 'mp3' | 'stems'
type Progress = (progress: number, message: string) => void

function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = name
  try {
    document.body.append(link)
    link.click()
  } finally {
    link.remove()
    // Allow time for the browser to start consuming a large archive.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}

async function mix(song: Song, signal: AbortSignal, report: Progress) {
  const audio = await renderAudio(song, undefined, signal, p => report(0.5 * p, 'Rendering mix'))
  return encodeMp3(audio, signal, p => report(0.5 + 0.5 * p, 'Encoding MP3'))
}

async function stems(song: Song, signal: AbortSignal, report: Progress) {
  const archive = new StemArchive()
  // Render sequentially, retaining only one uncompressed audio buffer at a time.
  async function appendTrack(id: TrackId, index: number) {
    signal.throwIfAborted()
    const name = trackName(id)
    const label = `${name} · ${index + 1}/${trackIds.length}`
    const file = `${String(index + 1).padStart(2, '0')} ${name}.wav`
    const audio = await renderAudio(song, id, signal, p =>
      report((index + p * 0.9) / trackIds.length, `Rendering ${label}`))
    await archive.append(file, audio, signal, p =>
      report((index + 0.9 + p * 0.1) / trackIds.length, `Packing ${label}`))
  }
  let pending = Promise.resolve()
  trackIds.forEach((id, index) => {
    pending = pending.then(() => appendTrack(id, index))
  })
  await pending
  return archive.finish()
}

export async function exportSong(
  song: Song,
  format: ExportFormat,
  filename: string,
  signal: AbortSignal,
  onProgress: Progress,
  stem?: TrackId,
) {
  signal.throwIfAborted()
  onProgress(0, 'Preparing export')
  const name = filename.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Berlin School App'
  if (format === 'midi') {
    const midi = encodeMidi(song)
    signal.throwIfAborted()
    download(new Blob([midi], { type: 'audio/midi' }), `${name}.mid`)
  } else if (format === 'stems' && stem) {
    const audio = await renderAudio(song, stem, signal, p => onProgress(p * 0.9, 'Rendering ' + trackName(stem)))
    const blob = await encodeWav(audio, signal, p => onProgress(0.9 + p * 0.1, 'Encoding WAV'))
    signal.throwIfAborted()
    download(blob, name + '-' + trackName(stem) + '.wav')
  } else {
    const blob = await (format === 'mp3' ? mix : stems)(song, signal, onProgress)
    signal.throwIfAborted()
    download(blob, format === 'mp3' ? `${name}.mp3` : `${name}-stems.zip`)
  }
  onProgress(1, 'Download started')
}
