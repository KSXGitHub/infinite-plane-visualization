/**
 * The animals in the sea: a dolphin, a humpback whale, two fish and a turtle.
 *
 * Each body is lofted from rings along its length, with a dark back and a pale
 * belly decided by the normal, and each fin is one double-sided face so that
 * it reads from either side.
 */

import { C, M, type Mesh, type P } from '../mesh.ts'
import type { Define } from '../registry.ts'

/** One ring of a body: how far along, how wide, how tall, and how far off centre. */
type Section = readonly [z: number, w: number, h: number, y?: number]

/**
 * Loft a body from its sections.
 *
 * `side` is the normal's height below which a face takes the belly colour,
 * which is what puts the waterline of the paint where the animal's own is.
 */
const beast = (st: readonly Section[], n: number, top: P, low: P, side = -0.1): Mesh =>
  M().loft(
    st.map(([z, w, h, y = 0]) =>
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * 2 * Math.PI + Math.PI / n
        return [w * Math.cos(a), y + h * Math.sin(a), z] as P
      }),
    ),
    (_, N) => (N[1] < side ? low : top),
    { smooth: true },
  )

/** Add one fin, as a face and a copy `t` to the side of it. */
const fin = (m: Mesh, a: P, b: P, c: P, d: P, col: P, t = 0.02): Mesh =>
  m.quad(a, b, c, d, col).quad([a[0] + t, a[1], a[2]], b, c, [d[0] + t, d[1], d[2]], col)

export const register = (def: Define): void => {
  {
    const s: P = [0.34, 0.39, 0.47]
    const m = beast(
      [
        [-1.28, 0.03, 0.05],
        [-1.0, 0.07, 0.1],
        [-0.6, 0.17, 0.2],
        [-0.1, 0.25, 0.27],
        [0.35, 0.25, 0.26],
        [0.72, 0.19, 0.2],
        [0.92, 0.14, 0.15],
        [1.02, 0.06, 0.06, -0.03],
        [1.28, 0.025, 0.025, -0.04],
      ],
      10,
      s,
      [0.8, 0.82, 0.86],
    )
    fin(m, [0, 0.24, 0.15], [0, 0.52, -0.18], [0, 0.5, -0.24], [0, 0.22, -0.22], s)
    for (const g of [-1, 1]) {
      fin(m, [g * 0.2, -0.1, 0.5], [g * 0.56, -0.24, 0.22], [g * 0.54, -0.24, 0.16], [g * 0.2, -0.1, 0.26], s)
      fin(m, [0, 0, -1.12], [g * 0.33, 0, -1.4], [g * 0.3, 0, -1.46], [0, 0, -1.3], s)
    }
    def('dolphin', m, { kind: 2, thin: 1, span: 1.3 })
  }
  {
    const s: P = [0.2, 0.22, 0.3]
    const b: P = [0.74, 0.74, 0.78]
    const m = beast(
      [
        [-6.9, 0.12, 0.2],
        [-5.6, 0.35, 0.5],
        [-3.6, 0.9, 1.0],
        [-1, 1.5, 1.45],
        [1.6, 1.75, 1.55],
        [3.8, 1.6, 1.35],
        [5.6, 1.1, 0.95],
        [6.6, 0.55, 0.5, -0.05],
        [7.0, 0.15, 0.15, -0.1],
      ],
      12,
      s,
      b,
      -0.35,
    )
    fin(m, [0, 1.35, -1.2], [0, 1.85, -2.0], [0, 1.75, -2.2], [0, 1.1, -2.7], s)
    for (const g of [-1, 1]) {
      fin(
        m,
        [g * 1.5, -0.5, 3.2],
        [g * 4.4, -1.3, 0.9],
        [g * 4.2, -1.35, 0.4],
        [g * 1.5, -0.5, 2.0],
        [0.62, 0.62, 0.68],
        0.1,
      )
      fin(m, [0, 0, -6.4], [g * 2.3, 0.05, -7.9], [g * 2.0, 0.05, -8.3], [0, 0, -7.5], s, 0.1)
    }
    def('whale', m, { kind: 2, thin: 1, span: 7 })
  }
  {
    const m = beast(
      [
        [-0.5, 0.005, 0.06],
        [-0.38, 0.02, 0.035],
        [-0.1, 0.06, 0.1],
        [0.18, 0.065, 0.11],
        [0.4, 0.035, 0.06],
        [0.5, 0.01, 0.015],
      ],
      8,
      [0.36, 0.46, 0.58],
      C.silver,
      0.25,
    )
    fin(m, [0, 0, -0.4], [0, 0.15, -0.62], [0, 0.13, -0.64], [0, 0, -0.5], C.steel, 0.005)
    fin(m, [0, 0, -0.4], [0, -0.15, -0.62], [0, -0.13, -0.64], [0, 0, -0.5], C.steel, 0.005)
    fin(m, [0, 0.1, 0.1], [0, 0.17, -0.06], [0, 0.16, -0.09], [0, 0.09, -0.12], C.steel, 0.005)
    def('fish', m, { kind: 2, thin: 1, span: 0.5 })
    // The flying fish is the same body with the long pectoral fins it glides on.
    const f = M().add(m)
    for (const g of [-1, 1]) {
      f.quad(
        [g * 0.04, 0.03, 0.24],
        [g * 0.62, 0.13, 0.02],
        [g * 0.56, 0.12, -0.1],
        [g * 0.04, 0.03, -0.02],
        [0.62, 0.74, 0.86],
      ).quad(
        [g * 0.03, 0.02, -0.2],
        [g * 0.2, 0.05, -0.32],
        [g * 0.18, 0.05, -0.38],
        [g * 0.03, 0.02, -0.3],
        [0.62, 0.74, 0.86],
      )
    }
    def('flyfish', f, { kind: 2, thin: 1, span: 0.5 })
  }
  {
    const limb: P = [0.38, 0.46, 0.34]
    const m = M()
      .blob([0, 0.02, 0], [0.4, 0.2, 0.5], (_, n) => (n[1] < -0.2 ? C.cream : [0.44, 0.36, 0.28]), 3, 1, 0, 0.03)
      .oval([0, 0.06, 0.62], [0.09, 0.08, 0.13], limb, 6, 4)
    for (const g of [-1, 1]) {
      m.quad([g * 0.3, 0, 0.32], [g * 0.85, -0.05, 0.1], [g * 0.78, -0.05, -0.06], [g * 0.3, 0, 0.12], limb).quad(
        [g * 0.25, 0, -0.35],
        [g * 0.45, -0.04, -0.62],
        [g * 0.34, -0.04, -0.66],
        [g * 0.15, 0, -0.45],
        limb,
      )
    }
    def('turtle', m, { kind: 2, thin: 1, span: 0.6 })
  }
}
