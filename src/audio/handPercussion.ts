import type { Machine } from '../music/drums'
import { filter, noise, render, tau } from './drumDsp'

// The clap retriggers a fast envelope several times over a much slower
// wash of the same noise. Move the upper band forward on the 909.
function clap(machine: Machine, accent: number) {
  const bright = machine === 'TR-909'
  const white = noise(910 + accent)
  const mid = filter('bandpass', bright ? 1280 : 1000, bright ? .95 : 1.45)
  const snap = filter('bandpass', bright ? 3100 : 2270, .9)
  const spacing = bright ? .009 : .0105
  return render(.46, t => {
    const x = white()
    const body = mid(x)
    const edge = snap(x)
    const age = t - Math.min(3, Math.floor(t / spacing)) * spacing
    const hit = Math.exp(-age / (bright ? .0028 : .0036))
    const tail = Math.exp(-t / (bright ? .068 : .051))
    const burst = body + edge * ((bright ? .66 : .35) + accent * .13)
    return .68 * Math.tanh(2.3 * (hit * burst + tail * (.45 * body + .12 * edge)))
  })
}

function stick(machine: Machine, clave: boolean) {
  const cr = machine === 'CR-78'
  const ring = (t: number, hz: number, decay: number) => Math.sin(tau * hz * t) * Math.exp(-t / decay)
  if (clave) return render(.08, t => .57 * ring(t, cr ? 2630 : 2500, cr ? .0078 : .011))
  if (cr) return render(.032, t => .64 * ring(t, 1480, .0023) + .12 * ring(t, 3820, .001))
  // Multiple resonances running into the same clipping stage.
  const nine = machine === 'TR-909'
  return render(.095, t => {
    const shell = nine
      ? ring(t, 485, .009) + .61 * ring(t, 915, .006) + .8 * ring(t, 1770, .004)
      : ring(t, 455, .0045) + .86 * ring(t, 1667, .0035)
    return .59 * Math.tanh(1.7 * shell)
  })
}

function cowbell(machine: Machine) {
  const cr = machine === 'CR-78'
  const band = filter('bandpass', cr ? 920 : 2470, .83)
  // Round the square waves before filtering, retaining the two pitches
  // under the short bright attack.
  const wave = (cycles: number) => Math.tanh(2.6 * Math.sin(tau * cycles))
  return render(.39, t => {
    const pair = wave(t * (cr ? 555 : 540)) + wave(t * 800)
    const strike = Math.exp(-t / (cr ? .022 : .014))
    const ring = Math.exp(-t / (cr ? .046 : .062))
    const tone = (.34 * strike + .13 * ring) * band(pair) + .08 * pair * ring
    return cr ? .54 * tone : tone
  })
}

function shaker(machine: Machine, tambourine: boolean, accent: number) {
  const white = noise(7870 + accent)
  const hiss = filter('highpass', machine === 'CR-78' ? 4800 : 5900)
  const rattle = filter('bandpass', tambourine ? 5310 : 3890, tambourine ? 5.8 : 1.4)
  const decay = tambourine ? .091 : .014
  return render(decay * 7, t => {
    const x = white()
    const attack = 1 - Math.exp(-t / .0011)
    const strike = tambourine ? Math.exp(-t / .033) * Math.sin(tau * 63 * t) * .48 : 0
    const grains = .28 * hiss(x) + .43 * rattle(x)
    return grains * (tambourine ? 1 + strike : 1.5) * attack * Math.exp(-t / decay)
  })
}

// A falling pulse train excites the same pair of resonances on every ridge.
function guiro() {
  const scrape = filter('bandpass', 2570, 6)
  const wood = filter('bandpass', 1430, 4)
  return render(.26, t => {
    const phase = 125 * t - 100 * t * t
    const pulse = phase % 1 < .055 ? 1 : 0
    const env = Math.min(1, t / .035) * Math.exp(-Math.max(0, t - .089) / .034)
    return (1.36 * scrape(pulse) + .94 * wood(pulse)) * env
  })
}

export function handPercussion(machine: Machine, midi: number, accent: number) {
  switch (midi) {
    case 37: return stick(machine, false)
    case 39: return clap(machine, accent)
    case 54: return shaker(machine, true, accent)
    case 56: return cowbell(machine)
    case 70: return shaker(machine, false, accent)
    case 73: return guiro()
    case 75: return stick(machine, true)
    default: throw new Error('Unknown percussion note ' + midi)
  }
}
