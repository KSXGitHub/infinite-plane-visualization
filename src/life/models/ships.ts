/**
 * The ships, from a 11 m sailing boat to a 300 m container ship.
 *
 * A hull is lofted from rings along its length, which is what gives it a
 * rounded bow and a flat stern, and the waterline stripe comes from the height
 * each face sits at rather than from a second mesh.
 */

import { C, M, type Mesh, type P } from '../mesh.ts'
import type { Define } from '../registry.ts'
import { hash2 } from '../../hash.ts'

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

interface HullOptions {
  readonly col?: P
  /** The waterline stripe. */
  readonly boot?: P
  readonly deck?: P
  /** How much the bow rises above the deck. */
  readonly bow?: number
  /** How wide the stern is, as a fraction of the beam. */
  readonly stern?: number
  /** How deep it sits, in metres. */
  readonly draft?: number
}

/** Loft a hull `L` long, `B` wide and `H` tall onto a mesh. */
export const hull = (m: Mesh, L: number, B: number, H: number, o: HullOptions = {}): Mesh => {
  const { col = C.navy, boot = C.red, deck = C.wood, bow = 1.3, stern = 0.82, draft = 1.2 } = o
  const lv = [-draft, H * 0.3, H * 0.37, H]
  const N = 11
  const rings: P[][] = []
  for (let i = 0; i <= N; i++) {
    const u = i / N
    const w =
      (B / 2) *
      (u < 0.12
        ? mix(stern, 1, u / 0.12)
        : u < 0.66
          ? 1
          : Math.max(0.015, Math.sqrt(Math.max(0, 1 - ((u - 0.66) / 0.34) ** 2))))
    const rise = 1 + (bow - 1) * Math.max(0, (u - 0.55) / 0.45) ** 2
    const z = -L / 2 + L * u
    const pt = (s: number, y: number, k: number): P => [
      s * w * (0.8 + (0.2 * k) / 3),
      k === 3 ? y * rise : y,
      z + (u > 0.8 ? (u - 0.8) * L * 0.16 * (k / 3 - 0.5) : 0),
    ]
    // The ring runs up the port side and down the starboard side, so that
    // consecutive rings loft into faces rather than into a crossed band.
    const port: P[] = []
    for (let k = lv.length - 1; k >= 0; k--) {
      port.push(pt(-1, lv[k], k))
    }
    rings.push([...port, ...lv.map((y, k) => pt(1, y, k))])
  }
  return m.loft(rings, (p, n) => (n[1] > 0.75 ? deck : p[1] < H * 0.3 ? boot : p[1] < H * 0.37 ? C.white : col))
}

/** Stack containers between `z0` and `z1`, in rows `hw` either side of the middle. */
export const boxes = (m: Mesh, z0: number, z1: number, hw: number, y: number, rows: number, seed: number): Mesh => {
  const cs: P[] = [C.gold, [0.93, 0.44, 0.38], C.teal, C.white, C.navy, [0.8, 0.3, 0.4], [0.45, 0.6, 0.66]]
  const nx = Math.max(1, Math.floor((hw * 2) / 2.6))
  let k = seed
  for (let z = z0; z + 12.2 <= z1; z += 12.9) {
    for (let i = 0; i < nx; i++) {
      const high = 1 + Math.floor(hash2(k++, seed) * rows)
      const x = (i - (nx - 1) / 2) * 2.55
      for (let j = 0; j < high; j++) {
        m.box([x, y + 1.3 + j * 2.6, z + 6.1], [1.2, 1.28, 6.05], cs[Math.floor(hash2(k++, 9) * cs.length)])
      }
    }
  }
  return m
}

/** Stack a deckhouse of `floors` storeys at `z`, each with a band of windows. */
export const house = (m: Mesh, z: number, w: number, d: number, y: number, floors: number, fh = 2.9): Mesh => {
  for (let i = 0; i < floors; i++) {
    const k = 1 - i * 0.06
    m.box([0, y + fh * (i + 0.5), z], [w * k, fh * 0.47, d * k], C.white).box(
      [0, y + fh * (i + 0.58), z],
      [w * k + 0.06, fh * 0.13, d * k + 0.06],
      C.glass,
    )
  }
  return m
}

export const register = (def: Define): void => {
  {
    // A 120 m feeder container ship, which is also the ship that stands at
    // each fixed distance along the viewing bearing.
    const m = hull(M(), 120, 18, 10, { bow: 1.35 })
    boxes(m, -20, 44, 8, 10, 3, 5)
    house(m, -36, 8, 8, 10, 5)
      .box([0, 25.7, -35], [9.3, 1.1, 4], C.white)
      .box([0, 25.9, -35], [9.4, 0.5, 4.1], C.glass)
      .box([0, 21, -49], [2.6, 8, 3], C.coral)
      .box([0, 28.2, -49], [2.7, 1, 3.1], C.navy)
      .box([0, 29, -35], [0.25, 3, 0.25], C.white)
      .box([0, 19, 53], [0.3, 7, 0.3], C.white)
    def('ship', m, { shadow: 1 })
  }
  {
    const m = hull(M(), 300, 42, 20, { col: [0.12, 0.36, 0.4], bow: 1.25, draft: 2 })
    boxes(m, -90, 118, 20, 20, 6, 21)
    boxes(m, -140, -112, 20, 20, 4, 77)
    house(m, -101, 18, 7, 20, 11)
      .box([0, 53, -101], [21, 1.4, 5], C.white)
      .box([0, 53.2, -101], [21.1, 0.7, 5.1], C.glass)
      .box([0, 34, -114], [4, 13, 4], C.coral)
    def('boxship', m)
  }
  {
    const m = hull(M(), 240, 40, 13, {
      col: [0.46, 0.16, 0.2],
      deck: [0.52, 0.3, 0.3],
      bow: 1.3,
      draft: 2,
    }).box([0, 14, 20], [1.2, 1, 85], C.grey)
    for (let z = -50; z < 100; z += 25) {
      m.box([0, 13.8, z], [15, 0.3, 0.5], C.grey)
    }
    m.box([-6, 19, 25], [0.5, 6, 0.5], C.gold).box([6, 19, 25], [0.5, 6, 0.5], C.gold)
    house(m, -96, 16, 9, 13, 7).box([0, 27, -110], [3, 9, 3], C.coral)
    def('tanker', m)
  }
  {
    const m = hull(M(), 72, 15, 6, { col: C.white, boot: C.navy, bow: 1.2, draft: 1 })
    for (let i = 0; i < 3; i++) {
      const l = 28 - i * 4
      m.box([0, 7.3 + i * 2.7, -3 - i], [7 - i * 0.4, 1.3, l], C.white).box(
        [0, 7.6 + i * 2.7, -3 - i],
        [7.05 - i * 0.4, 0.55, l - 1],
        C.glass,
      )
    }
    m.box([0, 15.2, 14], [6.4, 1.2, 4], C.white)
      .box([0, 15.4, 14], [6.5, 0.6, 4.1], C.glass)
      .box([0, 17, -14], [2, 2.6, 2.6], C.coral)
    def('ferry', m, { max: 9 })
  }
  {
    const m = hull(M(), 14, 4.4, 1.7, {
      col: [0.16, 0.48, 0.62],
      boot: [0.8, 0.24, 0.22],
      bow: 1.75,
      draft: 0.5,
    })
      .box([0, 2.9, -2.6], [1.3, 1.25, 1.7], C.white)
      .box([0, 3.35, -2.6], [1.33, 0.4, 1.73], C.glass)
      .box([0, 4.25, -2.6], [1.5, 0.1, 1.95], C.coral)
      .tube([0, 1.6, 1], [0, 7.6, 0.6], 0.09, 0.05, 4, C.wood)
      .tube([0, 2.4, 1], [0, 6.2, -5.8], 0.06, 0.04, 4, C.wood)
      .tube([-0.1, 2.2, 1.2], [3.6, 6.4, 1.6], 0.05, 0.03, 4, C.wood)
      .tube([0.1, 2.2, 1.2], [-3.6, 6.4, 1.6], 0.05, 0.03, 4, C.wood)
      .box([0.5, 1.95, 2.8], [0.7, 0.3, 0.6], C.gold)
    def('fisher', m, { shadow: 1 })
  }
  {
    const m = hull(M(), 11, 3.4, 1.1, {
      col: C.white,
      boot: C.navy,
      deck: C.cream,
      bow: 1.25,
      stern: 0.7,
      draft: 0.4,
    })
      .box([0, 1.45, -0.6], [0.9, 0.35, 1.8], C.white)
      .tube([0, 1, 0.8], [0, 14, 0.5], 0.09, 0.05, 4, C.grey)
      .tube([0, 2.1, 0.7], [0, 2, -4.2], 0.06, 0.05, 4, C.grey)
    m.tri([0.02, 13.6, 0.45], [0.02, 2.3, 0.6], [0.55, 2.2, -4.1], C.white)
    m.tri([-0.02, 12.4, 0.75], [-0.02, 1.5, 5.6], [-0.5, 1.9, 1.2], C.coral)
    def('sail', m, { thin: 1 })
  }
}
