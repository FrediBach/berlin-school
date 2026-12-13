import { Mp3Encoder } from '@breezystack/lamejs'
import type { AudioPacket } from './mp3'

function pcm16(channel: Float32Array) {
  return Int16Array.from(channel, x => Math.max(-32768, Math.min(32767, Math.round(x * 32768))))
}

// A dedicated worker per mix preserves encoder state between packets.
let encoder: Mp3Encoder | undefined
self.onmessage = ({ data }: MessageEvent<AudioPacket>) => {
  encoder ??= new Mp3Encoder(2, data.sampleRate, 320)
  const encoded = encoder.encodeBuffer(pcm16(data.left), pcm16(data.right))
  const parts = [new Uint8Array(encoded)]
  if (data.final) parts.push(new Uint8Array(encoder.flush()))
  self.postMessage(new Blob(parts))
}
