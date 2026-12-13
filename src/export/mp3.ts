export interface AudioPacket {
  left: Float32Array
  right: Float32Array
  sampleRate: number
  final: boolean
}

export async function encodeMp3(buffer: AudioBuffer, signal: AbortSignal, progress: (value: number) => void) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./mp3.worker.ts', import.meta.url), { type: 'module' })
  const parts: Blob[] = []
  try {
    // Keep one packet in flight. Never transfer the AudioBuffer's own memory
    // or make a second full-sized copy of a long mix.
    const frames = 1152 * 64
    for (let start = 0; start < buffer.length; start += frames) {
      signal.throwIfAborted()
      const end = Math.min(start + frames, buffer.length)
      const left = new Float32Array(end - start)
      const right = new Float32Array(end - start)
      buffer.copyFromChannel(left, 0, start)
      buffer.copyFromChannel(right, 1, start)
      const packet: AudioPacket = { left, right, sampleRate: buffer.sampleRate, final: end === buffer.length }
      let abort: () => void
      const part = new Promise<Blob>((resolve, reject) => {
        abort = () => reject(signal.reason)
        worker.onmessage = (event: MessageEvent<Blob>) => resolve(event.data)
        worker.onerror = event => reject(new Error(event.message || 'MP3 encoder failed'))
        worker.onmessageerror = () => reject(new Error('Could not read encoded MP3'))
        worker.postMessage(packet, [left.buffer, right.buffer])
        signal.addEventListener('abort', abort)
      })
      parts.push(await part.finally(() => signal.removeEventListener('abort', abort)))
      progress(end / buffer.length)
    }
    return new Blob(parts, { type: 'audio/mpeg' })
  } finally {
    worker.terminate()
  }
}
