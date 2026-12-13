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
  const frames = 1152 * 64
  let start = 0
  // The encoder is stateful. Send the next packet only when it returns the previous one.
  function send() {
    signal.throwIfAborted()
    const end = Math.min(start + frames, buffer.length)
    const left = new Float32Array(end - start)
    const right = new Float32Array(end - start)
    buffer.copyFromChannel(left, 0, start)
    buffer.copyFromChannel(right, 1, start)
    const packet: AudioPacket = { left, right, sampleRate: buffer.sampleRate, final: end === buffer.length }
    worker.postMessage(packet, [left.buffer, right.buffer])
    start = end
  }

  let abort: () => void
  try {
    await new Promise<void>((resolve, reject) => {
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort)
      worker.onerror = event => reject(new Error(event.message || 'MP3 encoder failed'))
      worker.onmessageerror = () => reject(new Error('Could not read encoded MP3'))
      worker.onmessage = (event: MessageEvent<Blob>) => {
        try {
          parts.push(event.data)
          progress(start / buffer.length)
          if (start < buffer.length) send()
          else resolve()
        } catch (error) {
          reject(error)
        }
      }
      if (buffer.length) send()
      else resolve()
    })
    return new Blob(parts, { type: 'audio/mpeg' })
  } finally {
    signal.removeEventListener('abort', abort!)
    worker.terminate()
  }
}
