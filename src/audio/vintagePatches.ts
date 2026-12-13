import type { TrackId } from '../music/types'
import type { AnalogPatch } from './analogPatches'

// The order within each part matches the Vintage group in music/voices.
export const vintagePatches: Record<Exclude<TrackId, 'drums'>, AnalogPatch[]> = {
  pulse: [
    { // ARP 2600 Pluck
      vcos: [['pulse', 1, 0, .52, .19], ['triangle', 1, 3, .32], ['saw', 2, -2, .16]],
      level: .49, amp: [.003, .17, .16, .23], drive: .86,
      filter: [530, 8.2, 3.1, .004, .105, .04], sweep: [.63, .105],
    },
    { // SH-101 Pulse
      vcos: [['pulse', 1, 0, .54, .39], ['saw', 1, 0, .16], ['pulse', .5, 0, .3, .5]],
      level: .39, amp: [.005, .24, .43, .145], drive: 1.06,
      filter: [295, 6.5, 3.8, .008, .21, .13], sweep: [.92, .073],
    },
    { // Moog Modular
      vcos: [['saw', 1, 0, .56], ['saw', 2, -5, .22], ['pulse', .5, 3, .22, .46]],
      level: .46, amp: [.005, .31, .36, .29], drive: 1.55, filterModel: 'ladder',
      filter: [375, .51, 3.4, .014, .24, .03], sweep: [.91, .047],
    },
  ],
  counter: [
    { // Oberheim SEM
      vcos: [['saw', 1, -6, .54], ['pulse', 1, 7, .46, .27]],
      level: .4, amp: [.024, .37, .32, .42], drive: .68, filterModel: 'two-pole',
      filter: [735, 4.1, 2.1, .056, .26, .16], sweep: [.69, .055],
    },
    { // Moog Bells
      vcos: [['triangle', 1, 0, .57], ['triangle', 3, 6, .26], ['triangle', 4, -9, .17]],
      level: .46, amp: [.004, .5, .09, .86], drive: .59, filterModel: 'ladder',
      filter: [1050, .22, 2.42, .006, .28, .03], sweep: [.36, .078],
    },
    { // ARP Sync
      vcos: [['sync', 1, 0, .62, 2.85], ['pulse', 1, 0, .38, .29]],
      level: .43, amp: [.005, .22, .27, .31], drive: .97, filterModel: 'two-pole',
      filter: [1020, 2.4, 2.25, .008, .19, .18], sweep: [.58, .114],
    },
  ],
  bass: [
    { // Minimoog Bass
      vcos: [['saw', 1, -3, .51], ['saw', 1, 5, .24], ['pulse', .5, 0, .25, .48]],
      level: .55, amp: [.006, .32, .71, .19], drive: 1.84, filterModel: 'ladder',
      filter: [158, .23, 3.35, .009, .22, .055], sweep: [.36, .069], glide: .045,
    },
    { // ARP 2600 Bass
      vcos: [['pulse', 1, 0, .59, .28], ['saw', 2, -4, .23], ['triangle', 1, 3, .18]],
      level: .45, amp: [.004, .27, .44, .13], drive: 1.19,
      filter: [183, 7.5, 3.75, .018, .147, .12], sweep: [.61, .097],
    },
    { // Moog Taurus
      vcos: [['saw', 1, -2, .61], ['saw', 1, 3, .39]],
      level: .58, amp: [.042, .75, .93, .51], drive: 1.63, filterModel: 'ladder',
      filter: [142, .11, 1.85, .115, .71, .23], sweep: [.27, .039],
    },
  ],
  pads: [
    { // Solina Strings
      vcos: [['saw', 1, 0, .63], ['saw', 2, 0, .37]],
      level: .155, amp: [.28, .96, .94, 1.88], drive: .49, filterModel: 'two-pole',
      filter: [2350, -.9, .57, .41, 1.4, .54], sweep: [.22, .056], vibrato: [3, 6.1],
    },
    { // Mellotron Choir
      tape: 'choir', level: .17, amp: [.205, 1.23, .86, .74], drive: .37,
      filter: [2550, -2.5, .47, .28, .87, .23], sweep: [.16, .072],
    },
    { // Mellotron Strings
      tape: 'strings', level: .175, amp: [.135, 1.15, .9, .58], drive: .45,
      filter: [3180, -2.1, .32, .089, .55, .18], sweep: [.21, .049],
    },
    { // CS-80 Brass
      vcos: [['saw', 1, -6, .48], ['saw', 1, 6, .37], ['pulse', 2, -4, .15, .33]],
      level: .21, amp: [.51, 1.95, .72, 2.16], drive: .91, filterModel: 'two-pole',
      filter: [315, 3.1, 3.46, .8, 1.52, .38], sweep: [.62, .033], vibrato: [6, 4.83],
    },
  ],
  lead: [
    { // Minimoog Lead
      vcos: [['saw', 1, -5, .44], ['saw', 1, 6, .34], ['pulse', 2, -2, .22, .41]],
      level: .42, amp: [.018, .52, .78, .43], drive: 1.47, filterModel: 'ladder',
      filter: [812, .36, 2.77, .057, .46, .32], sweep: [.48, .053], glide: .125, vibrato: [15, 5.36],
    },
    { // ARP Odyssey
      vcos: [['sync', 1, 0, .68, 4.1], ['saw', 1, 0, .32]],
      level: .43, amp: [.011, .55, .7, .36], drive: .94, filterModel: 'two-pole',
      filter: [1170, 3, 2.5, .021, .58, .33], sweep: [.51, .078], glide: .056, vibrato: [9, 5.82],
    },
    { // Mellotron Flute
      tape: 'flute', level: .35, amp: [.058, .48, .8, .29], drive: .32,
      filter: [2480, -2.4, .42, .069, .27, .31], sweep: [.19, .081],
    },
  ],
}
