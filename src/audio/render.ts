import type { Song, TrackId } from '../music/types'
import { prepareMaster } from './master'
import { createRack } from './rack'
import { schedule } from './schedule'

const SAMPLE_RATE = 44100
const TAIL = 3

export async function renderAudio(
  song: Song,
  stem?: TrackId,
  signal?: AbortSignal,
  onProgress?: (fraction: number) => void,
): Promise<AudioBuffer> {
  signal?.throwIfAborted()
  const bps = song.settings.bpm / 60
  const length = song.totalBeats / bps + TAIL
  const frames = Math.ceil(length * SAMPLE_RATE)
  const ctx = new OfflineAudioContext(2, frames, SAMPLE_RATE)
  if (!stem && (song.settings.masterBus?.compressor || song.settings.masterBus?.optimiser)) {
    await prepareMaster(ctx)
    signal?.throwIfAborted()
  }
  const rack = createRack(ctx, song.settings, stem)
  rack.fade(length - 0.4, 0.4)

  // Feed long scores in small batches to limit the number of live oscillators.
  // A short lookahead absorbs render quantum rounding at each suspension.
  const chunk = typeof ctx.suspend === 'function' ? 6 : length
  let until = (chunk + 0.1) * bps
  schedule(rack, song, 0, 0, until, { stem })
  const batches: Promise<void>[] = []
  for (let end = chunk; end < length - 0.1; end += chunk) {
    batches.push(ctx.suspend(end).then(async () => {
      try {
        signal?.throwIfAborted()
        onProgress?.(end / length)
        const from = until
        until = (end + chunk + 0.1) * bps
        schedule(rack, song, 0, from, until, { stem })
      } finally {
        // An offline context has no close(). Resume even after cancellation.
        await ctx.resume()
      }
    }))
  }
  try {
    const [buffer] = await Promise.all([ctx.startRendering(), ...batches])
    signal?.throwIfAborted()
    // Align the full mix with beat zero in the stems and MIDI. The last few
    // milliseconds are already faded out in the three-second effects tail.
    if (rack.latency) {
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        buffer.getChannelData(ch).copyWithin(0, rack.latency).fill(0, -rack.latency)
      }
    }
    onProgress?.(1)
    return buffer
  } finally {
    rack.disconnect()
  }
}
