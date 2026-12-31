/**
 * The aircraft, and the contrail behind a jet.
 *
 * A wing or a tailplane is one lofted panel, tapering and thinning from root
 * to tip. The contrail is 60 pieces reaching 14 km back, each fading as it
 * widens, which is why it is drawn with the see-through pass rather than as a
 * solid.
 */

import { C, M, type Mesh, type P } from '../mesh.ts'
import type { Define } from '../registry.ts'

/**
 * Loft one panel from `a` to `b`.
 *
 * `ca` and `cb` are its chord at each end and `t` its thickness at the root,
 * which thins to two fifths of that at the tip.
 */
const aerofoil = (p: P, c: number, k: number): P[] => [
  [p[0], p[1], p[2] + c * 0.5],
  [p[0], p[1] + k, p[2] + c * 0.12],
  [p[0], p[1], p[2] - c * 0.5],
  [p[0], p[1] - k * 0.4, p[2] + c * 0.12],
]

const panel = (m: Mesh, a: P, b: P, ca: number, cb: number, t: number, col: P): Mesh =>
  m.loft([aerofoil(a, ca, t), aerofoil(b, cb, t * 0.4)], col)

/** The jet's fin, as a rectangle at height `a` around position `b`. */
const fin = (a: number, b: number): P[] => [
  [-0.18, a, b + 2.4],
  [0.18, a, b + 2.4],
  [0.18, a, b - 2.4],
  [-0.18, a, b - 2.4],
]

/** A rectangle across the fuselage at `z`, from height `a` to height `b`. */
const slab = (z: number, w: number, a: number, b: number): P[] => [
  [-w, a, z],
  [-w, b, z],
  [w, b, z],
  [w, a, z],
]

export const register = (def: Define): void => {
  {
    const m = M()
    const rs = (
      [
        [-18.8, 0.15, 2.0],
        [-15, 0.85, 1.3],
        [-10, 1.65, 0.4],
        [-6, 1.97, 0],
        [10, 1.97, 0],
        [14, 1.85, -0.05],
        [16.6, 1.35, -0.25],
        [18.2, 0.65, -0.45],
        [18.8, 0.1, -0.55],
      ] as const
    ).map(([z, r, y]) =>
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * 2 * Math.PI
        return [r * Math.cos(a), y + r * Math.sin(a), z] as P
      }),
    )
    m.loft(
      rs,
      (p, n) => (Math.abs(p[1] - 0.45) < 0.32 && Math.abs(n[0]) > 0.6 && p[2] > -11 && p[2] < 14.5 ? C.glass : C.white),
      { smooth: false },
    )
    for (const s of [-1, 1]) {
      panel(m, [s * 1.6, -1, 0.8], [s * 17.9, 0.9, -5.6], 6.6, 1.6, 0.5, C.silver)
      panel(m, [s * 0.6, 1.2, -15.6], [s * 6.2, 1.6, -18], 3.4, 1.3, 0.2, C.silver)
      m.tube([s * 5.75, -2.1, 0.3], [s * 5.75, -2.1, 4.4], 0.8, 1.08, 10, C.coral)
    }
    m.loft(
      [
        fin(1.6, -14.6),
        [
          [-0.08, 7.6, -16.9],
          [0.08, 7.6, -16.9],
          [0.08, 7.6, -19],
          [-0.08, 7.6, -19],
        ],
      ],
      C.coral,
    )
    def('jet', m)
  }
  {
    const m = M()
    m.loft(
      [
        slab(-4.6, 0.08, 0.75, 1.05),
        slab(-1.4, 0.52, 0.3, 1.25),
        slab(-0.6, 0.56, 0.2, 1.72),
        slab(0.9, 0.56, 0.2, 1.72),
        slab(1.5, 0.5, 0.25, 1.15),
        slab(3.2, 0.4, 0.35, 1.0),
      ],
      (p, n) => (p[1] > 1.2 && n[1] < 0.6 ? C.glass : C.white),
    )
    for (const s of [-1, 1]) {
      panel(m, [s * 0.1, 1.8, 0.4], [s * 5.5, 1.95, 0.35], 1.6, 1.15, 0.16, C.white)
      m.tube([s * 0.52, 0.35, 0.4], [s * 2.6, 1.8, 0.4], 0.04, 0.04, 4, C.grey)
      panel(m, [s * 0.05, 0.9, -4.1], [s * 1.7, 0.9, -4.2], 1.1, 0.75, 0.06, C.white)
      m.tube([s * 0.3, 0.3, 0], [s * 1.15, -0.55, 0], 0.05, 0.04, 4, C.grey).tube(
        [s * 1.08, -0.6, 0],
        [s * 1.22, -0.6, 0],
        0.2,
        0.2,
        8,
        C.ink,
      )
    }
    m.loft(
      [
        [
          [-0.05, 1, -3.4],
          [0.05, 1, -3.4],
          [0.05, 1, -4.6],
          [-0.05, 1, -4.6],
        ],
        [
          [-0.03, 2.3, -4.1],
          [0.03, 2.3, -4.1],
          [0.03, 2.3, -4.9],
          [-0.03, 2.3, -4.9],
        ],
      ],
      C.coral,
    )
      .box([0, 0.68, 3.28], [1.0, 0.06, 0.02], C.ink)
      .tube([0, 0.68, 3.2], [0, 0.68, 3.5], 0.14, 0.02, 6, C.coral)
    def('cessna', m)
  }
  {
    // The contrail: two ribbons, one from each pair of engines, each widening
    // and fading along 14 km. Both are drawn twice, once flat and once upright,
    // so that the trail reads as a band from any angle.
    const m = M()
    const N = 60
    const LENGTH = 14000
    const WHITE: P = [1, 0.98, 0.97]
    for (const x0 of [-5.75, 5.75]) {
      for (let i = 0; i < N; i++) {
        const st = (u: number): readonly [number, number, number] => [
          -45 - LENGTH * u * u,
          1.2 + 44 * u ** 1.1,
          0.85 * (1 - u) ** 1.4 * Math.min(1, u * N * 0.9),
        ]
        const [z0, w0, a0] = st(i / N)
        const [z1, w1, a1] = st((i + 1) / N)
        for (const [ux, uy] of [
          [1, 0],
          [0, 1],
        ]) {
          const p = (z: number, w: number, s: number): P => [x0 + s * w * ux, -2 + s * w * uy, z]
          const q: readonly (readonly [P, number])[] = [
            [p(z0, w0, -1), 0],
            [p(z0, w0, 0), a0],
            [p(z1, w1, 0), a1],
            [p(z1, w1, -1), 0],
            [p(z0, w0, 1), 0],
            [p(z1, w1, 1), 0],
          ]
          for (const t of [0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2]) {
            m.v(q[t][0], [0, 1, 0], WHITE, q[t][1])
          }
        }
      }
    }
    def('trail', m, { thin: 1, max: 1e9 })
  }
}
