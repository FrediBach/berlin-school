import type { Machine } from '../music/drums'
import { filter, noise, render, tau } from './drumDsp'

// Phase integral for a pitch falling exponentially by "drop" Hz. A stronger
// trigger can move the attack without detuning the settled resonance.
function phase(t: number, hz: number, drop: number, fall: number) {
  return tau * (hz * t + drop * fall * (1 - Math.exp(-t / fall)))
}

function ring(t: number, hz: number, decay: number) {
  return Math.sin(tau * hz * t) * Math.exp(-t / decay)
}

function kick(machine: Machine, accent: number) {
  const couple = filter('highpass', 16)
  switch (machine) {
    case 'CR-78':
      return render(.28, t => {
        const body = Math.sin(phase(t, 62.5, 9 + 6 * accent, .004))
        const tap = .075 * ring(t, 780, .0014)
        return couple(.94 * Math.tanh(1.18 * body * Math.exp(-t / .043) + tap))
      })
    case 'TR-808':
      // The trigger briefly doubles the resonant frequency. Keep phase
      // continuous at the switch back to the sub and let the pitch sag.
      return render(1.18, t => {
        const sweep = phase(t, 49.5, 5, .046) + tau * 49.5 * Math.min(t, .005 + .001 * accent)
        const tone = Math.sin(sweep) * (.68 * Math.exp(-t / .168) + .17 * Math.exp(-t / .027))
        const click = (.13 + .07 * accent) * ring(t, 1410, .0007)
        return couple(.93 * Math.tanh(tone + click))
      })
    case 'TR-909': {
      const white = noise(909 + accent)
      const beater = filter('bandpass', 3650, 1.25)
      return render(.59, t => {
        const pitch = phase(t, 52, 113 + 23 * accent, .012) + phase(t, 0, 154, .002)
        const body = Math.sin(pitch) * Math.exp(-t / .071)
        const strike = beater(white()) * Math.exp(-t / .0032) + .35 * ring(t, 1830, .0009)
        return couple(.89 * Math.tanh(1.18 * body + (.75 + .28 * accent) * strike * Math.min(1, t / .00018)))
      })
    }
    case 'TR-606':
      // Two separately damped resonators make the short, hollow knock.
      return render(.31, t => {
        const low = ring(t, 60, .045)
        const knock = ring(t, 112, .014)
        return couple(.86 * Math.tanh(1.06 * low + (.58 + .18 * accent) * knock))
      })
  }
}

function snare(machine: Machine, accent: number) {
  const white = noise(1701 + accent)
  const snap = 1 + .2 * accent
  switch (machine) {
    case 'CR-78': {
      const wires = filter('bandpass', 2630, 1.35)
      return render(.19, t => {
        const drum = .34 * ring(t, 340, .023)
        const buzz = 1.04 * wires(white()) * Math.exp(-t / .028)
        return Math.tanh(drum + snap * buzz) * Math.min(1, t / .00025)
      })
    }
    case 'TR-808': {
      // Two nearly octave-spaced bridged-T rings under a longer snappy tail.
      const wires = filter('highpass', 1820)
      const air = filter('lowpass', 9400)
      return render(.32, t => {
        const body = .29 * ring(t, 175, .032) + .2 * ring(t, 342, .02)
        const buzz = .49 * air(wires(white())) * Math.exp(-t / .049)
        return Math.tanh(body + snap * buzz) * Math.min(1, t / .0004)
      })
    }
    case 'TR-909': {
      // Both reset VCOs follow the same pitch bend. The clocked, two-level
      // noise goes through separate low and high bands with different tails.
      const low = filter('lowpass', 1480)
      const high = filter('highpass', 3100)
      const air = filter('lowpass', 10500)
      return render(.39, t => {
        const pitch = phase(t, 184, 96, .006)
        const body = .28 * Math.sin(pitch) * Math.exp(-t / .052)
          + .2 * Math.sin(1.65 * pitch) * Math.exp(-t / .029)
        const bits = Math.sign(white())
        const buzz = .45 * low(bits) * Math.exp(-t / .024)
          + .23 * air(high(bits)) * Math.exp(-t / .059)
        return Math.tanh(body + snap * buzz) * Math.min(1, t / .0005)
      })
    }
    case 'TR-606': {
      const wires = filter('highpass', 3050)
      return render(.29, t => {
        const body = .35 * Math.sin(phase(t, 178, 55, .008)) * Math.exp(-t / .027)
        const buzz = .37 * wires(white()) * Math.exp(-t / .043)
        return Math.tanh(body + snap * buzz) * Math.min(1, t / .00025)
      })
    }
  }
}

// Fundamental frequency and amplitude time constant in seconds. The short
// CR-78 bongos ring for about 40 ms before dropping 20 dB.
const tuning: Record<Machine, Record<number, [hz: number, decay: number]>> = {
  'CR-78': { 60: [600, .018], 61: [400, .018], 64: [208, .065] },
  'TR-808': {
    45: [90, .087], 47: [135, .058], 50: [185, .046],
    62: [400, .034], 63: [280, .043], 64: [185, .078],
  },
  'TR-909': { 45: [96, .105], 47: [133, .086], 50: [188, .068] },
  'TR-606': { 45: [111, .064], 50: [168, .048] },
}

function tom(machine: Machine, midi: number, accent: number) {
  const [hz, decay] = tuning[machine][midi]
  if (midi >= 60) {
    // Bongos and congas have a clean pitched attack and no noise bed.
    const level = midi <= 61 ? .76 : .55
    return render(decay * 7, t => {
      const pitch = phase(t, hz, hz * (.12 + .05 * accent), .004)
      const strike = .13 * ring(t, hz * 2.13, .003)
      return Math.tanh(level * Math.sin(pitch) * Math.exp(-t / decay) + strike)
    })
  }
  const white = noise(532 * midi + accent)
  const dust = filter('lowpass', 1650)
  if (machine === 'TR-909') {
    return render(decay * 7, t => {
      const pitch = phase(t, hz, hz * (.58 + .08 * accent), .025)
      const body = .44 * Math.sin(pitch) * Math.exp(-t / decay)
        + .21 * Math.sin(1.52 * pitch) * Math.exp(-t / .04)
        + .14 * Math.sin(2.17 * pitch) * Math.exp(-t / .016)
      const attack = .64 * dust(Math.sign(white())) * Math.exp(-t / .012)
      return Math.tanh(body + attack * Math.min(1, t / .00025))
    })
  }
  const drumatix = machine === 'TR-606'
  return render(decay * 8, t => {
    const pitch = phase(t, hz, hz * ((drumatix ? .44 : .24) + .06 * accent), .017)
    const tone = .55 * Math.sin(pitch) * Math.exp(-t / decay)
    // The filtered noise tail outlasts the membrane, like a little room.
    const room = (drumatix ? .26 : .17) * dust(white()) * Math.exp(-t / (decay * 1.23))
    return Math.tanh(tone + room * Math.min(1, t / .00025))
  })
}

export function skin(machine: Machine, midi: number, variant: number) {
  if (midi === 36) return kick(machine, variant)
  if (midi === 38) return snare(machine, variant)
  return tom(machine, midi, variant)
}
