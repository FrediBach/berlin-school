import { Zip, ZipPassThrough } from 'fflate'

type StereoBuffer = Pick<AudioBuffer, 'length' | 'sampleRate' | 'getChannelData'>
const bytesPerFrame = 6 // two 24-bit channels

function wavHeader(buffer: StereoBuffer) {
  const header = new Uint8Array(44)
  const view = new DataView(header.buffer)
  const text = new TextEncoder()
  const size = buffer.length * bytesPerFrame
  header.set(text.encode('RIFF'), 0)
  view.setUint32(4, size + 36, true)
  header.set(text.encode('WAVEfmt '), 8)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 2, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * bytesPerFrame, true)
  view.setUint16(32, bytesPerFrame, true)
  view.setUint16(34, 24, true)
  header.set(text.encode('data'), 36)
  view.setUint32(40, size, true)
  return header
}

function pcm24(x: number) {
  return Math.max(-0x800000, Math.min(0x7fffff, Math.round(x * 0x800000)))
}

// Stream one PCM chunk at a time to a standalone file or the ZIP writer.
async function writeWav(
  buffer: StereoBuffer,
  signal: AbortSignal,
  progress: (value: number) => void,
  push: (bytes: Uint8Array<ArrayBuffer>, final: boolean) => void,
) {
  push(wavHeader(buffer), false)
  const left = buffer.getChannelData(0)
  const right = buffer.getChannelData(1)
  const frames = 131072
  let lastYield = performance.now()
  for (let start = 0; start < buffer.length; start += frames) {
    signal.throwIfAborted()
    const end = Math.min(start + frames, buffer.length)
    const data = new Uint8Array((end - start) * bytesPerFrame)
    let offset = 0
    for (let i = start; i < end; i++) {
      const l = pcm24(left[i])
      const r = pcm24(right[i])
      data[offset++] = l
      data[offset++] = l >> 8
      data[offset++] = l >> 16
      data[offset++] = r
      data[offset++] = r >> 8
      data[offset++] = r >> 16
    }
    push(data, end === buffer.length)
    progress(end / buffer.length)
    if (performance.now() - lastYield >= 16) {
      await new Promise(resolve => setTimeout(resolve, 0))
      lastYield = performance.now()
    }
  }
}

export async function encodeWav(buffer: StereoBuffer, signal: AbortSignal, progress: (value: number) => void) {
  const parts: Blob[] = []
  await writeWav(buffer, signal, progress, bytes => parts.push(new Blob([bytes])))
  return new Blob(parts, { type: 'audio/wav' })
}

// ZipPassThrough streams each file without buffering the whole set of WAVs.
// Back completed chunks with immutable Blobs so large archives can leave the JS heap.
export class StemArchive {
  private parts: Blob[] = []
  private zip = new Zip((error, data) => {
    if (error) throw error
    this.parts.push(new Blob([data]))
  })

  async append(name: string, buffer: StereoBuffer, signal: AbortSignal, progress: (value: number) => void) {
    const file = new ZipPassThrough(name)
    this.zip.add(file)
    await writeWav(buffer, signal, progress, (bytes, final) => file.push(bytes, final))
  }

  finish() {
    this.zip.end()
    return new Blob(this.parts, { type: 'application/zip' })
  }
}
