/**
 * The plants, from a blade of grass to a 13 m pine.
 *
 * Each plant has one mesh for near and plainer ones for farther off, named
 * after it with a number: `tree`, `tree2`, `tree3`. The plain ones are what
 * keeps a forest affordable, since a tree a kilometre away covers a pixel.
 *
 * Every vertex's weight is how much the wind moves it, which is zero at the
 * root and greatest at the tip.
 */

import { C, lerp3, M, type Mesh, type P, type Paint, type Weight } from '../mesh.ts'
import type { Define } from '../registry.ts'
import { hash2 } from '../../hash.ts'

const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x))

/** Leaves, whose shade varies with the normal and with where the face sits. */
const leaves =
  (k: P, s: number): Paint =>
  (p, n) =>
    lerp3(k, C.leaf2, clamp(0.35 + n[1] * 0.4 + hash2(Math.floor(p[0] * 9), s) * 0.25))

/** How much the wind moves a vertex, which is nothing at the ground. */
const up =
  (y0: number): Weight =>
  p =>
    clamp((p[1] - y0) / 8) ** 2

/** Add a tapering three-sided trunk `h` tall. */
const post = (m: Mesh, h: number, w: number): Mesh => {
  for (let i = 0; i < 3; i++) {
    const a = i * 2.09
    const b = a + 2.09
    m.quad(
      [w * Math.cos(a), 0, w * Math.sin(a)],
      [w * Math.cos(b), 0, w * Math.sin(b)],
      [w * 0.7 * Math.cos(b), h, w * 0.7 * Math.sin(b)],
      [w * 0.7 * Math.cos(a), h, w * 0.7 * Math.sin(a)],
      C.wood,
      [0, h / 2, 0],
    )
  }
  return m
}

/** Add an eight-faced crown, which is the plainest a broadleaved tree gets. */
const gem = (m: Mesh, c: P, r: P, col: Paint): Mesh => {
  const v = (
    [
      [1, 0, 0],
      [0, 0, 1],
      [-1, 0, 0],
      [0, 0, -1],
    ] as const
  ).map(p => [c[0] + p[0] * r[0], c[1] + p[1] * r[1], c[2] + p[2] * r[2]] as P)
  for (let i = 0; i < 4; i++) {
    for (const y of [1, -1]) {
      m.tri(v[i], v[(i + 1) % 4], [c[0], c[1] + y * r[1], c[2]], col, c)
    }
  }
  return m
}

/**
 * Add one blade of grass: a tapering strip bending away along `a`.
 *
 * It is drawn as three faces rather than one so that the colour runs from the
 * root to the tip, and each vertex's weight is how far up it sits squared.
 */
const blade = (m: Mesh, a: number, l: number, w: number, bend: number, c0: P, c1: P, x = 0, z = 0): Mesh => {
  const d = [Math.cos(a), Math.sin(a)]
  const p = (t: number, s: number): P => [
    x + d[0] * bend * t * t - d[1] * s * w * (1 - t),
    l * t,
    z + d[1] * bend * t * t + d[0] * s * w * (1 - t),
  ]
  const cm = lerp3(c0, c1, 0.5)
  const faces: readonly (readonly [readonly P[], P])[] = [
    [[p(0, -1), p(0, 1), p(0.55, 1)], c0],
    [[p(0, -1), p(0.55, 1), p(0.55, -1)], cm],
    [[p(0.55, -1), p(0.55, 1), p(1, 0)], c1],
  ]
  for (const [q, k] of faces) {
    for (const v of q) {
      m.v(v, [0, 1, 0], k, (v[1] / l) ** 2)
    }
  }
  return m
}

/** A pine seen from far enough that its branches are one `n`-sided cone. */
const cone = (n: number, y0: number, r0: number): Mesh => {
  const m = M()
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI
    const b = ((i + 1) / n) * 2 * Math.PI
    m.tri(
      [r0 * Math.cos(a), y0, r0 * Math.sin(a)],
      [r0 * Math.cos(b), y0, r0 * Math.sin(b)],
      [0, 13.6, 0],
      lerp3([0.13, 0.34, 0.27], [0.22, 0.43, 0.31], hash2(i, 5)),
      [0, y0, 0],
    )
  }
  return m
}

/** Where a palm's trunk is at height `y`, which leans as it rises. */
const trunk = (y: number): P => [0.9 * (y / 8.5) ** 2, y, 0.25 * (y / 8.5) ** 2]

export const register = (def: Define): void => {
  def(
    'tree',
    M()
      .tube([0, 0, 0], [0.25, 4.6, 0.1], 0.3, 0.17, 6, C.wood, up(0))
      .tube([0.2, 3.4, 0.1], [1.7, 5.4, 0.6], 0.12, 0.06, 4, C.wood, up(0))
      .blob([0.2, 7.2, 0], [3.1, 2.7, 3.0], leaves(C.leaf, 1), 1, 1, up(0))
      .blob([2.0, 5.9, 0.8], [1.8, 1.4, 1.7], leaves(C.leaf, 2), 2, 0, up(0))
      .blob([-1.7, 6.0, -0.9], [1.9, 1.5, 1.8], leaves(C.leaf, 3), 3, 0, up(0))
      .blob([-0.4, 9.2, 0.5], [1.8, 1.5, 1.8], leaves(C.leaf, 4), 4, 0, up(0)),
    { kind: 3, shadow: 1 },
  )
  def('tree2', post(M(), 5, 0.28).blob([0, 7.1, 0], [3.2, 3.5, 3.2], leaves(C.leaf, 1), 7, 0), { kind: 3 })
  def('tree3', gem(M(), [0, 6.6, 0], [3.5, 4.0, 3.5], leaves(C.leaf, 1)), { kind: 3 })

  const pine = M().tube([0, 0, 0], [0, 12, 0], 0.26, 0.05, 5, C.wood, up(0))
  for (let i = 0; i < 5; i++) {
    const y = 2.6 + i * 2.1
    const r = 2.5 - i * 0.42
    const n = 9
    const ring = Array.from({ length: n }, (_, j) => {
      const a = (j / n) * 2 * Math.PI + i
      const k = r * (0.86 + 0.28 * hash2(j, i))
      return [k * Math.cos(a), y - 0.3 * hash2(i, j), k * Math.sin(a)] as P
    })
    for (let j = 0; j < n; j++) {
      pine
        .tri(
          ring[j],
          ring[(j + 1) % n],
          [0, y + 3.2, 0],
          lerp3([0.13, 0.34, 0.27], [0.24, 0.46, 0.32], hash2(j, i + 5)),
          [0, y, 0],
          up(0),
        )
        .tri(ring[j], ring[(j + 1) % n], [0, y + 0.3, 0], [0.1, 0.24, 0.22], [0, y + 3, 0], up(0))
    }
  }
  def('pine', pine, { kind: 3, shadow: 1 })

  def('pine2', post(cone(6, 2.2, 2.5), 3, 0.26), { kind: 3 })
  def('pine3', cone(4, 1.2, 2.5), { kind: 3 })

  const palm = M()
  for (let i = 0; i < 6; i++) {
    palm.tube(
      trunk(i * 1.42),
      trunk(i * 1.42 + 1.42),
      0.24 - i * 0.02,
      0.23 - i * 0.02,
      5,
      i % 2 ? [0.55, 0.42, 0.38] : [0.5, 0.37, 0.34],
      up(0),
    )
  }
  const top = trunk(8.5)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 2 * Math.PI + 0.3 * hash2(i, 2)
    const l = 3.5 + 0.7 * hash2(i, 3)
    const droop = 1.6 + 1.1 * hash2(i, 4)
    const pt = (s: number, o: number, d: number): P => [
      top[0] + Math.cos(a) * l * s - Math.sin(a) * o,
      top[1] + 0.9 * Math.sin(s * 2.0) - droop * s * s - d,
      top[2] + Math.sin(a) * l * s + Math.cos(a) * o,
    ]
    for (let k = 0; k < 4; k++) {
      const s = k / 4
      const t = (k + 1) / 4
      const w = 0.5 * Math.sin(Math.PI * (0.12 + 0.86 * s))
      const v = 0.5 * Math.sin(Math.PI * (0.12 + 0.86 * t))
      for (const g of [-1, 1]) {
        palm.quad(
          pt(s, 0, 0),
          pt(t, 0, 0),
          pt(t, g * v, v * 0.5),
          pt(s, g * w, w * 0.5),
          k % 2 ? [0.33, 0.58, 0.32] : [0.28, 0.52, 0.3],
          null,
          q => 0.5 + (0.8 * Math.hypot(q[0] - top[0], q[2] - top[2])) / 4,
        )
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    palm.blob(
      [top[0] + 0.24 * Math.cos(i * 1.6), top[1] - 0.25, top[2] + 0.24 * Math.sin(i * 1.6)],
      0.16,
      [0.56, 0.4, 0.28],
      i,
      0,
      1,
    )
  }
  def('palm', palm, { kind: 3, thin: 1, shadow: 1 })

  const scrub: P = [0.25, 0.47, 0.3]
  def(
    'bush',
    M()
      .blob([0, 0.55, 0], [0.85, 0.62, 0.8], leaves(scrub, 1), 5, 0, 0.2)
      .blob([0.65, 0.4, 0.3], [0.55, 0.45, 0.5], leaves(scrub, 2), 6, 0, 0.2)
      .blob([-0.5, 0.38, -0.35], [0.55, 0.42, 0.55], leaves(scrub, 3), 7, 0, 0.2),
    { kind: 3, shadow: 1 },
  )

  const grass = M()
  for (let i = 0; i < 8; i++) {
    blade(
      grass,
      i * 0.82,
      0.24 + 0.2 * hash2(i, 1),
      0.016,
      0.06 + 0.14 * hash2(i, 2),
      [0.2, 0.42, 0.24],
      [0.58, 0.78, 0.36],
      0.26 * (hash2(i, 3) - 0.5),
      0.26 * (hash2(i, 4) - 0.5),
    )
  }
  def('grass', grass, { kind: 3, thin: 1 })

  const dune = M()
  for (let i = 0; i < 9; i++) {
    blade(
      dune,
      i * 0.7,
      0.55 + 0.4 * hash2(i, 1),
      0.018,
      0.2 + 0.3 * hash2(i, 2),
      [0.52, 0.54, 0.34],
      [0.86, 0.8, 0.5],
      0.2 * (hash2(i, 3) - 0.5),
      0.2 * (hash2(i, 4) - 0.5),
    )
  }
  def('dune', dune, { kind: 3, thin: 1 })

  const flower = M()
  for (let j = 0; j < 4; j++) {
    const x = 0.3 * (hash2(j, 5) - 0.5)
    const z = 0.3 * (hash2(j, 6) - 0.5)
    const l = 0.22 + 0.16 * hash2(j, 7)
    blade(flower, j, l, 0.01, 0, [0.22, 0.42, 0.25], [0.4, 0.6, 0.32], x, z)
    // The head is five petals, painted with a colour the vertex shader
    // replaces with one of its own for each plant.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 2 * Math.PI
      const b = a + 0.9
      const petal: readonly P[] = [
        [x, l, z],
        [x + 0.055 * Math.cos(a), l + 0.02, z + 0.055 * Math.sin(a)],
        [x + 0.055 * Math.cos(b), l + 0.02, z + 0.055 * Math.sin(b)],
      ]
      for (const v of petal) {
        flower.v(v, [0, 1, 0], [2, 2, 2], 1)
      }
    }
  }
  def('flower', flower, { kind: 3, thin: 1 })

  const fern = M()
  for (let i = 0; i < 9; i++) {
    blade(
      fern,
      i * 0.72,
      0.42 + 0.2 * hash2(i, 8),
      0.075,
      0.55 + 0.2 * hash2(i, 9),
      [0.14, 0.36, 0.24],
      [0.34, 0.6, 0.32],
    )
  }
  def('fern', fern, { kind: 3, thin: 1 })
}
