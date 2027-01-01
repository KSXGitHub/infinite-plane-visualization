/**
 * The elephants that feed along the tree line.
 *
 * These are Asian elephants rather than African ones, since the Asian is the
 * one that lives along a forest edge like the one they stand on, and the mesh
 * says so: the back arches to its highest point in the middle, the forehead
 * carries two domes, and an ear ends well short of the shoulder. An African
 * elephant has a dipped back, one sloping forehead and an ear that reaches
 * its shoulder.
 *
 * A bull and a calf are meshes of their own rather than a cow at another
 * scale, because they differ from her by more than a size. A bull carries
 * tusks, which an Asian cow does not show, and a calf has a head and legs
 * that are large for its body and a trunk that is short for its head.
 *
 * Each faces north, as every mesh here does, and is placed turned to whichever
 * way the animal happens to be walking.
 */

import { M, type Mesh, type P } from '../mesh.ts'
import type { Define } from '../registry.ts'

/**
 * The longest edge these meshes keep, in metres.
 *
 * Half a metre leaves the bent light path by 0.31 mm at the strongest pull
 * the panel reaches, where light turns back within 100 m, and by a thirtieth
 * of that where it turns back within a kilometre. Neither shows on an animal
 * 2.8 m tall.
 */
const SHORTEST = 0.5

const HIDE: P = [0.44, 0.42, 0.41]
const UNDER: P = [0.33, 0.31, 0.31]
const DARK: P = [0.18, 0.16, 0.15]
const IVORY: P = [0.86, 0.84, 0.76]

/**
 * A smooth-sided egg, cut into rings short enough that the splitter leaves it
 * alone.
 *
 * The splitter halves an edge by averaging its two ends, and the average of
 * two normals that point apart is shorter than either, which on a smooth-sided
 * egg is every edge it has. An animal this large carries edges the splitter
 * would reach, so the egg is cut finely enough in the first place and keeps
 * the normals it was built with.
 *
 * Each ring is cut to the limit over the square root of two, because the
 * diagonal of the four-sided face between two rings is an edge of both the
 * triangles it is drawn as, and it is the longest of the three. Both counts
 * are upper bounds on what that asks for, since a step of an angle moves a
 * point by at most that angle times the largest radius it turns about.
 */
const egg = (m: Mesh, c: P, r: P, col: P): void => {
  const step = SHORTEST / Math.SQRT2
  const wide = Math.max(r[0], r[1])
  m.oval(
    c,
    r,
    col,
    Math.max(8, Math.ceil((2 * Math.PI * wide) / step)),
    Math.max(5, Math.ceil((Math.PI * Math.hypot(wide, r[2])) / step)),
  )
}

/**
 * The barrel of the body, sized from `back`, the height of the spine.
 *
 * It is two eggs rather than one: the second is shorter and rides a little
 * higher than the first, which lifts the middle of the back into the arch an
 * Asian elephant carries and an African one does not.
 */
const barrel = (m: Mesh, back: number, long: number, wide: number): void => {
  egg(m, [0, back * 0.66, -0.06 * long], [wide, back * 0.34, long], HIDE)
  egg(m, [0, back * 0.69, 0.04 * long], [wide * 0.84, back * 0.34, long * 0.72], HIDE)
  egg(m, [0, back * 0.48, -0.04 * long], [wide * 0.84, back * 0.18, long * 0.85], UNDER)
}

/**
 * The head on its neck, reaching from the shoulder to where the trunk starts.
 *
 * `from` is where the neck leaves the shoulder, `at` the middle of the skull
 * and `r` how large that skull is, so one call draws a head held low over the
 * grass and a head held up watching.
 */
const head = (m: Mesh, from: P, at: P, r: number): void => {
  egg(m, from, [r * 1.12, r * 1.08, r * 1.04], HIDE)
  egg(m, at, [r * 0.99, r * 1.08, r * 0.86], HIDE)
  for (const side of [-1, 1]) {
    // One of the two domes of the forehead, the ear behind it, and an eye
    // where the skull meets the trunk.
    m.blob([at[0] + side * 0.45 * r, at[1] + 0.76 * r, at[2] - 0.06 * r], 0.48 * r, HIDE, side + 3)
    egg(m, [at[0] + side * 1.2 * r, at[1] - 0.04 * r, at[2] - 0.66 * r], [0.12 * r, 0.82 * r, 0.6 * r], HIDE)
    m.blob([at[0] + side * 0.74 * r, at[1] + 0.14 * r, at[2] + 0.42 * r], 0.08 * r, DARK, side + 7)
  }
}

/**
 * The trunk, as a chain of tubes along a curve that bows by `bow` metres.
 *
 * It is a chain of short tubes rather than one long one so that it bends, and
 * it tapers along its length: the end that reaches the grass is a third as
 * thick as the end at the skull.
 */
const trunk = (m: Mesh, from: P, to: P, thick: number, bow: number): void => {
  const via: P = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + bow * 0.3, (from[2] + to[2]) / 2 + bow]
  const at = (t: number): P => [
    (1 - t) * (1 - t) * from[0] + 2 * (1 - t) * t * via[0] + t * t * to[0],
    (1 - t) * (1 - t) * from[1] + 2 * (1 - t) * t * via[1] + t * t * to[1],
    (1 - t) * (1 - t) * from[2] + 2 * (1 - t) * t * via[2] + t * t * to[2],
  ]
  const pieces = 8
  const wide = (t: number): number => thick * (1 - 0.66 * t)
  for (let i = 0; i < pieces; i++) {
    m.tube(at(i / pieces), at((i + 1) / pieces), wide(i / pieces), wide((i + 1) / pieces), 7, HIDE)
  }
}

/**
 * One leg: a straight column from the body to the ground, with a foot on it.
 *
 * Nothing this heavy carries the angled, jointed leg a deer does, so the bones
 * stand one above another and the leg reads as a pillar.
 */
const leg = (m: Mesh, x: number, z: number, top: number, thick: number): void => {
  m.tube([x, top, z], [x, 0.1, z], thick, thick * 0.84, 8, HIDE)
  egg(m, [x, 0.09, z], [thick * 1.16, 0.09, thick * 1.24], HIDE)
}

/** The tail, which hangs from the rump and ends in a tuft of coarse hair. */
const tail = (m: Mesh, at: P, drop: number): void => {
  m.tube(at, [at[0], at[1] - drop, at[2] - 0.12], 0.055, 0.03, 6, HIDE)
  egg(m, [at[0], at[1] - drop - 0.08, at[2] - 0.13], [0.045, 0.11, 0.045], DARK)
}

/** One tusk, leaving the jaw downward and curving out, forward and up again. */
const tusk = (m: Mesh, from: P, side: number): void => {
  const low: P = [from[0] + side * 0.1, from[1] - 0.4, from[2] + 0.22]
  const mid: P = [from[0] + side * 0.2, from[1] - 0.52, from[2] + 0.58]
  const end: P = [from[0] + side * 0.3, from[1] - 0.34, from[2] + 0.82]
  m.tube(from, low, 0.08, 0.068, 7, IVORY)
  m.tube(low, mid, 0.068, 0.045, 7, IVORY)
  m.tube(mid, end, 0.045, 0.016, 7, IVORY)
}

export const register = (def: Define): void => {
  {
    // A cow with her trunk down in the grass, 2.5 m at the top of her back,
    // which is a grown Asian female.
    const m = M()
    barrel(m, 2.42, 1.3, 0.74)
    head(m, [0, 1.88, 1.04], [0, 1.92, 1.46], 0.46)
    trunk(m, [0, 1.74, 1.78], [0, 0.07, 2.04], 0.18, 0.4)
    for (const side of [-1, 1]) {
      leg(m, side * 0.44, 0.74, 1.22, 0.22)
      leg(m, side * 0.47, -0.8, 1.2, 0.24)
    }
    tail(m, [0, 1.78, -1.4], 0.92)
    def('elephant', m, { max: SHORTEST, shadow: 1 })
  }

  {
    // A bull with his head up, 2.8 m at the top of his back, heavier through
    // the body, and carrying the tusks only a male Asian elephant shows.
    const m = M()
    barrel(m, 2.76, 1.44, 0.82)
    head(m, [0, 2.24, 1.14], [0, 2.5, 1.58], 0.52)
    trunk(m, [0, 2.22, 1.98], [0, 0.72, 2.02], 0.2, 0.62)
    for (const side of [-1, 1]) {
      leg(m, side * 0.49, 0.82, 1.4, 0.25)
      leg(m, side * 0.52, -0.88, 1.38, 0.27)
      tusk(m, [side * 0.19, 2.06, 1.94], side)
    }
    tail(m, [0, 2.04, -1.54], 1.04)
    def('elephantBull', m, { max: SHORTEST, shadow: 1 })
  }

  {
    // A calf, 1 m at the top of its back. Its head and its legs are large for
    // its body and its trunk is short for its head, which is how a young one
    // is told from a small grown one.
    const m = M()
    barrel(m, 1.02, 0.52, 0.31)
    head(m, [0, 0.8, 0.43], [0, 0.86, 0.63], 0.23)
    trunk(m, [0, 0.78, 0.79], [0, 0.18, 0.88], 0.08, 0.16)
    for (const side of [-1, 1]) {
      leg(m, side * 0.19, 0.3, 0.56, 0.085)
      leg(m, side * 0.2, -0.34, 0.55, 0.09)
    }
    tail(m, [0, 0.76, -0.58], 0.34)
    def('elephantCalf', m, { max: SHORTEST, shadow: 1 })
  }
}
