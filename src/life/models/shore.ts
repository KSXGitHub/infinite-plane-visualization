/**
 * What lives on the sand between the green land and the water.
 *
 * A crab is built facing north like everything else, and walks sideways by
 * being turned a quarter turn as it is placed, which is what a crab does.
 * A hermit crab carries a borrowed whelk shell, so its legs are shorter than
 * a shore crab's and only the front of it shows.
 */

import { M, type P } from '../mesh.ts'
import type { Define } from '../registry.ts'

/** The shell of a shore crab, and the paler underside of its claws. */
const SHELL: P = [0.72, 0.33, 0.24]
const CLAW: P = [0.84, 0.47, 0.34]
const LEG: P = [0.6, 0.27, 0.21]

/** A whelk shell, bleached by the sun and banded. */
const WHELK: P = [0.86, 0.78, 0.66]
const BAND: P = [0.66, 0.54, 0.42]
const SOFT: P = [0.74, 0.44, 0.38]

/**
 * One walking leg, from the body out to the sand.
 *
 * `side` is -1 or 1, `out` how far the foot lands from the body, and `back`
 * how far behind the body the leg reaches, so that one call draws any of them.
 */
const leg = (m: ReturnType<typeof M>, side: number, out: number, back: number, high: number, colour: P): void => {
  const knee: P = [side * out * 0.6, high, back * 0.5]
  m.tube([side * 0.018, high * 0.9, 0], knee, 0.008, 0.006, 4, colour)
  m.tube(knee, [side * out, 0.004, back], 0.006, 0.0035, 4, colour)
}

/** A coconut crab, whose shell is blue in some places and orange in others. */
const COCONUT: P = [0.29, 0.36, 0.62]
const COCONUT_LEG: P = [0.33, 0.29, 0.5]
const COCONUT_CLAW: P = [0.38, 0.33, 0.56]

export const register = (def: Define): void => {
  {
    // A shore crab, 16 cm across the shell, with the eyes on short stalks.
    const m = M()
    m.oval([0, 0.035, 0], [0.08, 0.022, 0.055], SHELL, 10, 6)
    for (const side of [-1, 1]) {
      for (const [out, back, high] of [
        [0.1, 0.045, 0.03],
        [0.105, 0.012, 0.032],
        [0.1, -0.022, 0.03],
        [0.085, -0.052, 0.027],
      ]) {
        leg(m, side, out, back, high, LEG)
      }
      // The claw: an upper arm, a forearm, and two fingers that meet.
      const elbow: P = [side * 0.07, 0.03, 0.055]
      m.tube([side * 0.04, 0.035, 0.04], elbow, 0.011, 0.009, 5, LEG)
      m.oval([side * 0.062, 0.028, 0.092], [0.018, 0.013, 0.03], CLAW, 8, 5)
      for (const finger of [-1, 1]) {
        m.tube(
          [side * 0.062, 0.028 + finger * 0.006, 0.112],
          [side * 0.058, 0.028 + finger * 0.002, 0.136],
          0.005,
          0.002,
          4,
          CLAW,
        )
      }
      // An eye on its stalk, which a crab can fold down but here stands up.
      m.tube([side * 0.022, 0.05, 0.04], [side * 0.026, 0.072, 0.045], 0.0035, 0.003, 4, LEG)
      m.blob([side * 0.026, 0.076, 0.045], 0.007, [0.1, 0.08, 0.1], 3)
    }
    def('crab', m, { max: 0.06 })
  }

  {
    // A hermit crab in a whelk shell, 9 cm from the tip of the shell to the
    // claws. The shell is a cone of rings that narrows and turns as it goes.
    const m = M()
    const rings: P[][] = []
    for (let step = 0; step <= 7; step++) {
      const along = step / 7
      const r = 0.032 * (1 - along) ** 0.75 + 0.004
      const ring: P[] = []
      for (let round = 0; round < 8; round++) {
        const angle = (round / 8) * Math.PI * 2
        ring.push([
          Math.cos(angle) * r + along * 0.012,
          0.03 + Math.sin(angle) * r + along * 0.01,
          -0.012 - along * 0.062,
        ])
      }
      rings.push(ring)
    }
    m.loft(rings, WHELK, { smooth: true })
    // The bands that run round a whelk, drawn as thin rings over the shell.
    for (const along of [0.25, 0.55, 0.8]) {
      const r = 0.032 * (1 - along) ** 0.75 + 0.0055
      m.tube(
        [along * 0.012, 0.03 + along * 0.01 - r, -0.012 - along * 0.062],
        [along * 0.012, 0.03 + along * 0.01 + r, -0.012 - along * 0.062],
        r,
        r,
        8,
        BAND,
      )
    }
    // What comes out of the shell: the front of the body, four legs and a
    // pair of small claws.
    m.oval([0, 0.026, 0.016], [0.026, 0.018, 0.022], SOFT, 8, 5)
    for (const side of [-1, 1]) {
      for (const [out, back, high] of [
        [0.034, 0.03, 0.022],
        [0.032, 0.008, 0.022],
      ]) {
        leg(m, side, out, back, high, SOFT)
      }
      m.tube([side * 0.016, 0.026, 0.03], [side * 0.026, 0.022, 0.05], 0.007, 0.005, 5, SOFT)
      m.oval([side * 0.026, 0.021, 0.056], [0.009, 0.007, 0.013], CLAW, 6, 4)
      m.tube([side * 0.012, 0.04, 0.03], [side * 0.014, 0.05, 0.034], 0.002, 0.0018, 4, SOFT)
    }
    def('hermitCrab', m, { max: 0.05 })
  }

  {
    // A coconut crab, 90 cm from one foot to the other and 20 cm across the
    // shell: the largest thing that walks on land with its skeleton outside.
    // It is a hermit crab that outgrew shells, so its abdomen is its own.
    const m = M()
    m.oval([0, 0.17, 0], [0.1, 0.07, 0.125], COCONUT, 12, 7)
    // The abdomen, tucked under and behind rather than carried in a shell.
    m.oval([0, 0.125, -0.15], [0.075, 0.055, 0.085], COCONUT_LEG, 10, 6)
    for (const side of [-1, 1]) {
      // Four walking legs, each jointed twice, the front pair the longest.
      for (const [out, back, high, reach] of [
        [0.14, 0.09, 0.2, 0.3],
        [0.15, 0.03, 0.21, 0.32],
        [0.14, -0.04, 0.2, 0.3],
        [0.11, -0.11, 0.17, 0.22],
      ]) {
        const hip: P = [side * 0.085, high * 0.85, back]
        const knee: P = [side * out, high + 0.06, back * 1.2]
        m.tube(hip, knee, 0.022, 0.017, 5, COCONUT_LEG)
        m.tube(knee, [side * reach, 0.008, back * 1.35], 0.017, 0.007, 5, COCONUT_LEG)
      }
      // The claws, the left one larger, which is what cracks a husk open.
      const heavy = side < 0 ? 1.25 : 1
      const elbow: P = [side * 0.13, 0.15, 0.13]
      m.tube([side * 0.07, 0.165, 0.09], elbow, 0.03 * heavy, 0.026 * heavy, 6, COCONUT_LEG)
      m.oval([side * 0.115, 0.125, 0.225], [0.045 * heavy, 0.035 * heavy, 0.075], COCONUT_CLAW, 9, 6)
      for (const finger of [-1, 1]) {
        m.tube(
          [side * 0.115, 0.125 + finger * 0.018 * heavy, 0.285],
          [side * 0.1, 0.125 + finger * 0.005, 0.345],
          0.014 * heavy,
          0.005,
          5,
          COCONUT_CLAW,
        )
      }
      m.tube([side * 0.035, 0.21, 0.09], [side * 0.045, 0.255, 0.105], 0.009, 0.008, 5, COCONUT_LEG)
      m.blob([side * 0.045, 0.262, 0.105], 0.016, [0.08, 0.07, 0.09], 5)
    }
    def('coconutCrab', m, { max: 0.14 })
  }
}
