/**
 * The road traffic: two cars, a delivery truck and a bus.
 *
 * A car body is lofted from four rectangles along its length, which gives it a
 * tapered nose and tail, and the cabin is four glass panels over it. The paint
 * is left white in the mesh and tinted per instance, so one mesh serves every
 * colour on the road.
 */

import { C, M, type Mesh, type P } from '../mesh.ts'
import type { Define } from '../registry.ts'

/** The colour a tinted face is painted with before the instance tints it. */
const TINTED: P = [1, 1, 1]

/** Add four wheels of radius `r` at the given offsets along the body. */
const wheels = (m: Mesh, x: number, zs: readonly number[], r: number): Mesh => {
  for (const s of [-1, 1]) {
    for (const z of zs) {
      m.tube([s * (x - 0.2), r, z], [s * x, r, z], r, r, 9, C.ink)
    }
  }
  return m
}

/**
 * A car body `len` long and `2 * w` wide.
 *
 * `h0` is where the skirt starts, `h1` the waistline and `h2` the roof.
 * `cab` is where the windscreen, the roof and the rear window meet, as four
 * positions along the length.
 */
const body = (
  len: number,
  w: number,
  h0: number,
  h1: number,
  h2: number,
  cab: readonly [number, number, number, number],
): Mesh => {
  const m = M()
  const r = (z: number, k: number, a: number, b: number): P[] => [
    [-w * k, a, z],
    [-w * k, b, z],
    [w * k, b, z],
    [w * k, a, z],
  ]
  m.loft(
    [
      r(-len / 2, 0.9, 0.42, h1 * 0.92),
      r(-len / 2 + 0.35, 1, h0, h1),
      r(len / 2 - 0.7, 1, h0, h1 * 0.96),
      r(len / 2, 0.86, 0.4, h1 * 0.74),
    ],
    TINTED,
    { w: 1 },
  )
  const [a, b, c, d] = cab
  m.quad([-w * 0.96, h1 * 0.95, a], [w * 0.96, h1 * 0.95, a], [w * 0.8, h2, b], [-w * 0.8, h2, b], C.glass, [0, 0, 0])
    .quad([-w * 0.96, h1 * 0.93, d], [w * 0.96, h1 * 0.93, d], [w * 0.8, h2, c], [-w * 0.8, h2, c], C.glass, [0, 0, 0])
    .quad([-w * 0.8, h2, b], [w * 0.8, h2, b], [w * 0.8, h2, c], [-w * 0.8, h2, c], TINTED, [0, 0, 0], 1)
  for (const s of [-1, 1]) {
    m.quad(
      [s * w * 0.96, h1 * 0.95, a],
      [s * w * 0.8, h2, b],
      [s * w * 0.8, h2, c],
      [s * w * 0.96, h1 * 0.93, d],
      C.glass,
      [0, h1, 0],
    )
      .box([s * w * 0.62, h1 * 0.7, len / 2 - 0.06], [0.18, 0.09, 0.07], [1, 1, 0.85])
      .box([s * w * 0.68, h1 * 0.78, -len / 2 + 0.02], [0.17, 0.09, 0.06], C.red)
  }
  return m
}

export const register = (def: Define): void => {
  def('auto0', wheels(body(4.4, 0.9, 0.3, 0.92, 1.44, [-1.75, -0.95, 0.45, 1.15]), 0.91, [-1.35, 1.35], 0.33), {
    shadow: 1,
  })
  def('auto1', wheels(body(4.5, 0.94, 0.36, 1.06, 1.72, [-2.1, -1.75, 0.3, 1.05]), 0.95, [-1.38, 1.38], 0.37), {
    shadow: 1,
  })
  def(
    'auto2',
    wheels(
      M()
        .box([0, 1.95, -0.9], [1.12, 1.25, 2.35], C.white)
        .box([0, 1.45, 2.3], [1.05, 0.85, 0.75], TINTED, 1)
        .box([0, 1.75, 2.42], [1.0, 0.36, 0.7], C.glass)
        .box([0, 0.62, 0], [0.95, 0.14, 3.0], C.ink),
      1.08,
      [-1.9, 2.1],
      0.44,
    ),
    { shadow: 1 },
  )
  const bus = M()
    .box([0, 1.75, 0], [1.25, 1.3, 5.6], TINTED, 1)
    .box([0, 2.15, 0], [1.27, 0.48, 5.35], C.glass)
    .box([0, 2.05, 5.58], [1.1, 0.75, 0.06], C.glass)
    .box([0, 3.1, 0], [1.15, 0.08, 5.4], C.white)
  def('auto3', wheels(bus, 1.27, [-3.4, 3.6], 0.5), { shadow: 1 })
}
