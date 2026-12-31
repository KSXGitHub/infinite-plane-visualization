/**
 * The water a moving thing leaves behind: a wake and a spreading ring.
 *
 * Both are flat sheets whose vertex weight is how opaque that vertex is, so
 * each fades out at its edge rather than ending at a line.
 */

import { M, type P } from '../mesh.ts'
import type { Define } from '../registry.ts'

const FOAM: P = [0.93, 0.98, 0.98]

export const register = (def: Define): void => {
  {
    // Two trails spreading back from the bow, each 20 pieces long.
    const m = M()
    for (const g of [-1, 1]) {
      for (let i = 0; i < 20; i++) {
        const st = (u: number): readonly [number, number, number, number] => [
          g * (0.045 + 0.17 * u),
          -0.46 - 1.6 * u,
          0.025 + 0.05 * u,
          0.62 * (1 - u) ** 1.5,
        ]
        const [x, z, w, a] = st(i / 20)
        const [X, Z, Q, A] = st((i + 1) / 20)
        const strip: readonly (readonly [P, number])[] = [
          [[x - w, 0, z], 0],
          [[x, 0, z], a],
          [[X, 0, Z], A],
          [[x - w, 0, z], 0],
          [[X, 0, Z], A],
          [[X - Q, 0, Z], 0],
          [[x, 0, z], a],
          [[x + w, 0, z], 0],
          [[X + Q, 0, Z], 0],
          [[x, 0, z], a],
          [[X + Q, 0, Z], 0],
          [[X, 0, Z], A],
        ]
        for (const v of strip) {
          m.v(v[0], [0, 1, 0], FOAM, v[1])
        }
      }
    }
    def('wake', m, { thin: 1 })
  }
  {
    // A ring: opaque at seven tenths of the radius, clear at the middle and
    // clear again at the rim.
    const r = M()
    const N = 22
    for (let i = 0; i < N; i++) {
      const p = (k: number, q: number): P => [
        q * Math.cos((k / N) * 2 * Math.PI),
        0,
        q * Math.sin((k / N) * 2 * Math.PI),
      ]
      for (const [q0, q1, a, b] of [
        [0.7, 0.88, 0, 0.9],
        [0.88, 1, 0.9, 0],
      ]) {
        for (const [k, q, al] of [
          [i, q0, a],
          [i + 1, q0, a],
          [i + 1, q1, b],
          [i, q0, a],
          [i + 1, q1, b],
          [i, q1, b],
        ]) {
          r.v(p(k, q), [0, 1, 0], FOAM, al)
        }
      }
    }
    def('ring', r, { thin: 1 })
  }
}
