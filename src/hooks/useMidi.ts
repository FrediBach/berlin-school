import { useCallback, useEffect, useMemo, useState } from 'react'

function connectedOutputs(access: MIDIAccess) {
  const outputs = new Map<string, MIDIOutput>()
  access.outputs.forEach(port => {
    if (port.state === 'connected') outputs.set(port.id, port)
  })
  return outputs
}

export function useMidi() {
  const [access, setAccess] = useState<MIDIAccess>()
  const [outputs, setOutputs] = useState(() => new Map<string, MIDIOutput>())
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const supported = typeof navigator.requestMIDIAccess === 'function' && window.isSecureContext !== false

  const connect = useCallback(async () => {
    if (!supported || access || pending) return
    setPending(true)
    setError('')
    try {
      const midi = await navigator.requestMIDIAccess({ sysex: false })
      setOutputs(connectedOutputs(midi))
      setAccess(midi)
    } catch {
      setError('Could not access MIDI. Check the MIDI permission in your browser and try again.')
    } finally {
      setPending(false)
    }
  }, [access, pending, supported])

  useEffect(() => {
    if (!access) return
    const refresh = () => setOutputs(connectedOutputs(access))
    access.addEventListener('statechange', refresh)
    return () => access.removeEventListener('statechange', refresh)
  }, [access])

  return useMemo(() => ({ supported, ready: !!access, outputs, pending, error, connect }),
    [supported, access, outputs, pending, error, connect])
}

export type MidiDevices = ReturnType<typeof useMidi>
