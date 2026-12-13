import type { TrackId } from '../music/types'
import type { TapeVoice } from './mellotron'

// The last value sets pulse duty or the starting slave/master ratio for sync.
export type Vco = [wave: 'saw' | 'pulse' | 'triangle' | 'sync', ratio: number, cents: number, level: number, shape?: number]

export type AnalogPatch = ({ vcos: Vco[] } | { tape: TapeVoice }) & {
  level: number
  amp: [attack: number, decay: number, sustain: number, release: number]
  // Cutoff in Hz at the part's reference pitch. Envelope amount in octaves.
  // Emphasis is Q in dB, or the fraction of critical feedback for a ladder.
  filter: [cutoff: number, emphasis: number, amount: number, attack: number, decay: number, sustain: number]
  filterModel?: 'ladder' | 'two-pole'
  sweep: [octaves: number, hz: number]
  drive: number
  glide?: number
  vibrato?: [cents: number, hz: number]
}

export const analogPatches: Record<Exclude<TrackId, 'drums'>, AnalogPatch[]> = {
  pulse: [
    { // Pulse Train
      vcos: [['pulse', 1, 0, .69, .39], ['saw', 1, 4, .31]],
      level: .46, amp: [.006, .22, .39, .27], drive: 1,
      filter: [440, 5, 2.4, .012, .16, .09], sweep: [.72, .071],
    },
    { // Soft Pluck
      vcos: [['triangle', 1, 0, .67], ['pulse', 2, -3, .33, .25]],
      level: .51, amp: [.01, .28, .2, .59], drive: .78,
      filter: [660, 2, 1.45, .005, .23, .08], sweep: [.58, .12],
    },
    { // Resonant Saw
      vcos: [['saw', 1, 0, .81], ['pulse', .5, 2, .19, .5]],
      level: .41, amp: [.004, .19, .53, .21], drive: 1.21,
      filter: [335, 10.5, 3.35, .009, .23, .04], sweep: [.94, .051],
    },
    { // Step Pulse
      vcos: [['saw', 1, -2, .62], ['pulse', 1, 4, .38, .29]],
      level: .49, amp: [.005, .21, .38, .32], drive: 1.14,
      filter: [420, 7.4, 2.65, .007, .19, .08], sweep: [.82, .083],
    },
    { // Octave Saw
      vcos: [['saw', 1, 0, .56], ['saw', 2, 6, .28], ['triangle', .5, -3, .16]],
      level: .53, amp: [.013, .34, .64, .33], drive: 1.03,
      filter: [620, 4, 1.9, .028, .24, .31], sweep: [.58, .057],
    },
  ],
  counter: [
    { // Silver Reed
      vcos: [['pulse', 1, -2, .48, .22], ['triangle', 1, 4, .52]],
      level: .43, amp: [.017, .27, .44, .42], drive: .8,
      filter: [840, 3, 1.8, .022, .19, .23], sweep: [.69, .093],
    },
    { // Filter Ping
      vcos: [['triangle', 1, 0, .38], ['saw', 1, 0, .62]],
      level: .39, amp: [.003, .29, .13, .71], drive: .76,
      filter: [830, 11, 1.76, .003, .16, .04], sweep: [.52, .054],
    },
    { // Wire Pluck
      vcos: [['saw', 1, -3, .59], ['pulse', 2, 6, .41, .35]],
      level: .54, amp: [.004, .14, .18, .21], drive: 1.12,
      filter: [780, 5.5, 2.85, .006, .12, .06], sweep: [.58, .111],
    },
    { // Drawbars
      vcos: [['pulse', 1, 0, .51, .5], ['triangle', 2, -3, .32], ['triangle', 3, 3, .17]],
      level: .37, amp: [.022, .16, .87, .26], drive: .87,
      filter: [1320, .9, .73, .033, .4, .5], sweep: [.47, .086], vibrato: [4, 5.4],
    },
    { // Orbit
      vcos: [['triangle', 1, -4, .51], ['saw', 1, 5, .27], ['pulse', 2, 9, .22, .23]],
      level: .47, amp: [.071, .54, .62, .93], drive: .7,
      filter: [750, 4.2, 2, .12, .53, .24], sweep: [.68, .042],
    },
  ],
  bass: [
    { // Ladder Bass
      vcos: [['saw', 1, 0, .65], ['pulse', 1, 4, .21, .44], ['triangle', .5, 0, .14]],
      level: .535, amp: [.008, .39, .67, .23], drive: 1.4,
      filter: [148, 4.1, 2.53, .014, .3, .08], sweep: [.43, .055], glide: .032,
    },
    { // Sub Octave
      vcos: [['triangle', 1, 0, .66], ['pulse', 2, -2, .22, .43], ['triangle', .5, 0, .12]],
      level: .51, amp: [.012, .49, .82, .28], drive: .98,
      filter: [160, 2.4, 1.53, .037, .29, .11], sweep: [.33, .064],
    },
    { // Funk Pulse
      vcos: [['pulse', 1, 0, .74, .32], ['saw', 1, -4, .26]],
      level: .48, amp: [.006, .32, .47, .17], drive: 1.25,
      filter: [169, 8.6, 3.3, .012, .225, .03], sweep: [.57, .109], glide: .043,
    },
    { // Saw Bass
      vcos: [['saw', 1, -5, .52], ['saw', 1, 5, .48]],
      level: .535, amp: [.021, .44, .85, .28], drive: 1.32,
      filter: [320, 2.2, 1.7, .08, .48, .37], sweep: [.56, .048],
    },
    { // Short Pluck
      vcos: [['saw', 1, 0, .47], ['triangle', 1, 0, .36], ['pulse', 2, 3, .17, .22]],
      level: .69, amp: [.004, .26, .34, .17], drive: 1.1,
      filter: [191, 5.2, 3.6, .006, .138, .05], sweep: [.49, .081],
    },
  ],
  pads: [
    { // Ensemble
      vcos: [['saw', 1, -8, .4], ['saw', 1, 7, .39], ['pulse', 2, 2, .21, .31]],
      level: .2, amp: [.84, 1.55, .81, 2.53], drive: .79,
      filter: [970, 1.1, 1.31, 1.38, 1.8, .62], sweep: [.57, .039],
    },
    { // Vox Humana
      vcos: [['pulse', 1, 5, .43, .23], ['saw', 1, -6, .33], ['triangle', 2, 3, .24]],
      level: .17, amp: [1.35, 1.8, .92, 2.8], drive: .7,
      filter: [590, 6.4, .94, 1.1, 1.7, .59], sweep: [.34, .072], vibrato: [4, 5.23],
    },
    { // String Choir
      vcos: [['saw', 1, -7, .39], ['saw', 1, 6, .38], ['pulse', 1, 1, .23, .33]],
      level: .207, amp: [.58, 1.2, .84, 2.46], drive: .76,
      filter: [795, 2.1, 1.66, 1.08, 2.27, .51], sweep: [.66, .048],
    },
    { // Slow Horns
      vcos: [['saw', 1, -4, .54], ['pulse', 1, 5, .32, .44], ['saw', 2, -2, .14]],
      level: .19, amp: [.35, 1.3, .62, 1.95], drive: 1.17,
      filter: [448, 4.6, 2.47, .6, 1.03, .23], sweep: [.48, .058],
    },
    { // Glass Organ
      vcos: [['triangle', 1, 0, .47], ['pulse', 1, -4, .32, .32], ['triangle', 2, 5, .21]],
      level: .175, amp: [.16, .83, .9, 1.58], drive: .65,
      filter: [1250, 1.4, .81, .28, .87, .53], sweep: [.51, .067], vibrato: [3, 4.72],
    },
  ],
  lead: [
    { // Ribbon Lead
      vcos: [['pulse', 1, 0, .63, .36], ['triangle', 1, -4, .37]],
      level: .37, amp: [.041, .59, .67, .49], drive: .84,
      filter: [913, 3.4, 1.47, .098, .51, .24], sweep: [.53, .043], glide: .095, vibrato: [13, 5.23],
    },
    { // Solo Saw
      vcos: [['saw', 1, -5, .54], ['saw', 1, 6, .46]],
      level: .44, amp: [.027, .72, .75, .85], drive: 1.1,
      filter: [920, 3.8, 2.14, .09, .49, .41], sweep: [.63, .069], glide: .077, vibrato: [10, 5.53],
    },
    { // Wind Lead
      vcos: [['triangle', 1, 0, .69], ['pulse', 1, 5, .31, .21]],
      level: .39, amp: [.125, .49, .82, .73], drive: .64,
      filter: [795, 4.6, 1.17, .175, .56, .34], sweep: [.47, .063], glide: .06, vibrato: [14, 4.91],
    },
    { // Duet Lead
      vcos: [['saw', 1, -3, .47], ['pulse', 1, 5, .36, .41], ['triangle', 2, 1, .17]],
      level: .42, amp: [.057, .65, .7, .71], drive: 1.01,
      filter: [832, 5.4, 1.83, .085, .71, .28], sweep: [.6, .053], glide: .068, vibrato: [11, 5.12],
    },
    { // Pulse Solo
      vcos: [['pulse', 1, 0, .64, .25], ['saw', .5, -5, .36]],
      level: .39, amp: [.018, .37, .62, .37], drive: 1.21,
      filter: [780, 7.2, 2.6, .026, .35, .11], sweep: [.72, .076], glide: .042, vibrato: [7, 5.8],
    },
  ],
}
