/**
 * The train: a locomotive and the carriages behind it.
 *
 * The body is lofted from one cross-section repeated along the length, and the
 * livery comes from the height and the normal of each face, so the roof, the
 * band and the skirt are painted without a second mesh.
 */

import { C, M, type Mesh, type P } from '../mesh.ts'
import type { Define } from '../registry.ts'

/** The outline of the body, half-width against height. */
const OUTLINE: readonly (readonly [number, number])[] = [
  [-1.42, 1.0],
  [-1.45, 2.4],
  [-1.4, 3.2],
  [-0.95, 3.85],
  [0, 4.02],
  [0.95, 3.85],
  [1.4, 3.2],
  [1.45, 2.4],
  [1.42, 1.0],
]

/** The body's cross-section at `z`, narrowed by `k` and flattened by `top`. */
const section = (z: number, k = 1, top = 1): P[] => OUTLINE.map(([x, y]) => [x * k, 1 + (y - 1) * top, z])

const livery = (p: P, n: P): P =>
  n[1] > 0.55 ? [0.74, 0.74, 0.8] : p[1] < 1.5 ? C.dark : p[1] < 2.2 ? [0.88, 0.27, 0.25] : C.cream

/** Add a bogie at `z`: the frame and its four wheels. */
const bogie = (m: Mesh, z: number): Mesh => {
  m.box([0, 0.72, z], [1.1, 0.22, 1.5], C.ink)
  for (const s of [-1, 1]) {
    for (const d of [-1.1, 1.1]) {
      m.tube([s * 0.72, 0.46, z + d], [s * 0.84, 0.46, z + d], 0.46, 0.46, 10, C.steel)
    }
  }
  return m
}

export const register = (def: Define): void => {
  const car = M()
  car.loft([section(-10.9), section(-3.6), section(3.6), section(10.9)], livery)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      car.box([s * 1.43, 2.72, -7.6 + i * 2.17], [0.035, 0.42, 0.78], C.glass)
    }
    for (const z of [-9.7, 9.7]) {
      car.box([s * 1.43, 2.25, z], [0.04, 1.0, 0.5], [0.7, 0.2, 0.22])
    }
  }
  bogie(car, -7.6)
  bogie(car, 7.6).box([0, 0.85, 0], [1.1, 0.28, 3.6], C.ink).box([0, 2.1, 11.15], [0.55, 1, 0.28], C.ink)
  def('car', car, { shadow: 1 })

  const loco = M()
  loco.loft(
    [
      section(-10.8),
      section(-3),
      section(5.5),
      section(8.4, 0.98, 0.97),
      section(10, 0.86, 0.74),
      section(10.9, 0.66, 0.42),
    ],
    livery,
  )
  for (const s of [-1, 1]) {
    loco
      .box([s * 1.44, 2.75, 6.2], [0.035, 0.4, 0.9], C.glass)
      .box([s * 0.62, 1.55, 10.75], [0.17, 0.13, 0.14], [1, 1, 0.85])
    for (let i = 0; i < 5; i++) {
      loco.box([s * 1.43, 2.6, -8 + i * 2.3], [0.035, 0.5, 0.8], C.steel)
    }
  }
  loco
    .quad([-0.9, 3.62, 9.15], [0.9, 3.62, 9.15], [0.82, 2.95, 10.08], [-0.82, 2.95, 10.08], C.glass, [0, 2, 5])
    .box([0, 4.05, -3], [0.7, 0.16, 3], C.steel)
  bogie(loco, -7.2)
  bogie(loco, 6.6)
  def('loco', loco, { shadow: 1 })
}
