/**
 * The deer that graze the open grass beside the wood.
 *
 * There are two of them because a grazing animal and a resting one differ by
 * more than an angle: the resting one has its legs folded under it and its
 * belly on the ground, which no turning of the standing one produces.
 *
 * Both face north, as every mesh here does, and are placed turned to whichever
 * way the animal happens to be looking.
 */

import { M, type Mesh, type P } from '../mesh.ts'
import type { Define } from '../registry.ts'

const COAT: P = [0.56, 0.4, 0.28]
const BELLY: P = [0.78, 0.68, 0.56]
const DARK: P = [0.34, 0.24, 0.18]
const ANTLER: P = [0.7, 0.62, 0.5]

/** The body, from the rump at the back to the shoulder at the front. */
const body = (m: Mesh, high: number): void => {
  m.oval([0, high, -0.05], [0.19, 0.25, 0.62], COAT, 10, 7)
  m.oval([0, high - 0.15, -0.05], [0.15, 0.1, 0.5], BELLY, 8, 5)
  m.oval([0, high + 0.03, 0.52], [0.16, 0.19, 0.22], COAT, 9, 6)
  // The tail, which a deer holds down until something startles it.
  m.tube([0, high + 0.12, -0.62], [0, high - 0.02, -0.74], 0.035, 0.015, 5, BELLY)
}

/**
 * The head on its neck, reaching from the shoulder to wherever it is looking.
 *
 * `to` is where the muzzle ends, so one call draws a head down in the grass
 * and a head up watching, which is the difference between the two poses.
 */
const head = (m: Mesh, from: P, to: P, antlers: boolean): void => {
  m.tube(from, [to[0], to[1] + 0.12, to[2] - 0.12], 0.1, 0.07, 7, COAT)
  m.oval([to[0], to[1] + 0.09, to[2] - 0.09], [0.07, 0.08, 0.14], COAT, 8, 5)
  m.oval(to, [0.045, 0.05, 0.06], DARK, 7, 5)
  for (const side of [-1, 1]) {
    // An ear, set back and turned outward, and an eye on the side of the head.
    m.oval([to[0] + side * 0.075, to[1] + 0.17, to[2] - 0.16], [0.02, 0.055, 0.035], COAT, 6, 4)
    m.blob([to[0] + side * 0.06, to[1] + 0.12, to[2] - 0.02], 0.018, [0.06, 0.05, 0.07], 3)
    if (antlers) {
      // A young stag's antlers: a beam that forks once, which is what a deer
      // of two or three years carries.
      const base: P = [to[0] + side * 0.05, to[1] + 0.2, to[2] - 0.16]
      const fork: P = [to[0] + side * 0.14, to[1] + 0.42, to[2] - 0.22]
      m.tube(base, fork, 0.022, 0.014, 5, ANTLER)
      m.tube(fork, [to[0] + side * 0.26, to[1] + 0.56, to[2] - 0.18], 0.013, 0.006, 4, ANTLER)
      m.tube(fork, [to[0] + side * 0.1, to[1] + 0.62, to[2] - 0.3], 0.012, 0.005, 4, ANTLER)
    }
  }
}

/** One leg, from the body down to the ground, with a joint halfway. */
const leg = (m: Mesh, at: P, foot: P, thick: number): void => {
  const joint: P = [(at[0] + foot[0]) / 2, at[1] * 0.45, (at[2] + foot[2]) / 2 + 0.06]
  m.tube(at, joint, thick, thick * 0.7, 5, COAT)
  m.tube(joint, [foot[0], 0.03, foot[2]], thick * 0.7, thick * 0.45, 5, COAT)
  m.oval([foot[0], 0.03, foot[2]], [thick * 0.5, 0.03, thick * 0.7], DARK, 6, 4)
}

export const register = (def: Define): void => {
  {
    // A deer with its head down in the grass: 1.5 m from nose to rump and
    // 1.1 m at the shoulder, which is a red deer hind.
    const m = M()
    body(m, 0.85)
    head(m, [0, 0.92, 0.66], [0, 0.18, 1.05], false)
    for (const side of [-1, 1]) {
      leg(m, [side * 0.12, 0.72, 0.42], [side * 0.14, 0, 0.46], 0.055)
      leg(m, [side * 0.13, 0.72, -0.34], [side * 0.15, 0, -0.42], 0.06)
    }
    def('deer', m, { max: 0.35 })
  }

  {
    // A deer with its head up, watching, and antlers: a stag stands guard
    // while the rest of the herd has its head down.
    const m = M()
    body(m, 0.9)
    head(m, [0, 0.98, 0.7], [0, 1.42, 1.04], true)
    for (const side of [-1, 1]) {
      leg(m, [side * 0.13, 0.76, 0.44], [side * 0.14, 0, 0.5], 0.06)
      leg(m, [side * 0.14, 0.76, -0.36], [side * 0.16, 0, -0.44], 0.065)
    }
    def('stag', m, { max: 0.35 })
  }

  {
    // A deer lying down: the legs folded under the body, the belly on the
    // ground, the head up. A resting deer keeps watching.
    const m = M()
    m.oval([0, 0.3, -0.05], [0.22, 0.2, 0.6], COAT, 10, 7)
    m.oval([0, 0.14, -0.05], [0.18, 0.09, 0.5], BELLY, 8, 5)
    m.oval([0, 0.34, 0.5], [0.17, 0.17, 0.2], COAT, 9, 6)
    head(m, [0, 0.42, 0.62], [0, 0.78, 0.96], false)
    for (const side of [-1, 1]) {
      // A folded foreleg shows as the knee and the shin lying along the
      // ground in front of the animal.
      m.tube([side * 0.15, 0.26, 0.4], [side * 0.17, 0.1, 0.56], 0.055, 0.045, 5, COAT)
      m.tube([side * 0.17, 0.1, 0.56], [side * 0.16, 0.06, 0.78], 0.045, 0.03, 5, COAT)
      m.oval([side * 0.16, 0.05, 0.8], [0.03, 0.025, 0.045], DARK, 6, 4)
      // The hind leg is tucked against the flank, so only the hock shows.
      m.oval([side * 0.2, 0.2, -0.3], [0.055, 0.1, 0.18], COAT, 7, 5)
    }
    m.tube([0, 0.4, -0.58], [0, 0.3, -0.7], 0.035, 0.015, 5, BELLY)
    def('deerResting', m, { max: 0.35 })
  }
}
