/**
 * Building a mesh out of triangles.
 *
 * Every mesh here is written as solids, lofts and lumpy balls rather than
 * loaded from a file, so that the whole scene is one bundle and every shape
 * can be read as the code that makes it.
 *
 * Each vertex carries a position, a normal, a colour and one weight. What the
 * weight means is the mesh's own business: the wing shaders read it as the
 * distance from the body, the plants as how much the wind moves that vertex,
 * and the foam as how opaque it is.
 */

import { hash2 } from '../hash.ts'

/** A point or a direction in model space: +z forward, +x right, +y up. */
export type P = readonly [number, number, number]

/** A colour, or a function of the face's middle and its normal. */
export type Paint = P | ((p: P, n: P) => P)

/** A weight, or a function of the vertex. */
export type Weight = number | ((p: P) => number)

export interface LoftOptions {
  readonly w?: Weight | undefined
  /** Whether to cap both ends. Defaults to true. */
  readonly ends?: boolean | undefined
  /** Whether each normal points away from its ring's middle rather than out of
   * the face, which rounds a tube off. Defaults to false. */
  readonly smooth?: boolean | undefined
}

/** The named colours the scene is painted from. */
export const C = {
  white: [0.98, 0.96, 0.94],
  cream: [1, 0.92, 0.8],
  dark: [0.22, 0.15, 0.36],
  ink: [0.17, 0.13, 0.24],
  red: [0.86, 0.22, 0.2],
  coral: [0.98, 0.55, 0.42],
  gold: [0.98, 0.8, 0.36],
  navy: [0.17, 0.2, 0.42],
  teal: [0.1, 0.46, 0.52],
  grey: [0.62, 0.6, 0.66],
  steel: [0.45, 0.44, 0.52],
  glass: [0.2, 0.28, 0.42],
  wood: [0.5, 0.34, 0.3],
  leaf: [0.27, 0.5, 0.28],
  leaf2: [0.36, 0.6, 0.3],
  silver: [0.8, 0.86, 0.9],
} as const satisfies Record<string, P>

/** How many floats each vertex takes: position, normal, colour, weight. */
export const VERTEX = 10

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: P): P => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const middle = (ps: readonly P[]): P => [
  ps.reduce((s, p) => s + p[0], 0) / ps.length,
  ps.reduce((s, p) => s + p[1], 0) / ps.length,
  ps.reduce((s, p) => s + p[2], 0) / ps.length,
]

const paint = (col: Paint, p: P, n: P): P => (typeof col === 'function' ? col(p, n) : col)
const weigh = (w: Weight | undefined, p: P): number => (typeof w === 'function' ? w(p) : (w ?? 0))

/** Blend between two colours. */
export const lerp3 = (a: P, b: P, t: number): P => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

export class Mesh {
  /** The vertices, laid out as the GPU reads them. */
  d: number[] = []

  v(p: P, n: P, c: P, w: number): void {
    this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], w)
  }

  /**
   * Add one triangle.
   *
   * `inside` is a point inside the solid, which turns the normal away from it
   * however the three corners are wound.
   */
  tri(a: P, b: P, c: P, col: Paint, inside?: P | null, w: Weight = 0): this {
    const m = middle([a, b, c])
    let n = unit(cross(sub(b, a), sub(c, a)))
    if (inside && dot(n, sub(m, inside)) < 0) {
      n = [-n[0], -n[1], -n[2]]
    }
    const k = paint(col, m, n)
    for (const p of [a, b, c]) {
      this.v(p, n, k, weigh(w, p))
    }
    return this
  }

  /** Add one four-sided face, which takes one colour across both triangles. */
  quad(a: P, b: P, c: P, d: P, col: Paint, inside?: P | null, w?: Weight): this {
    let flat = col
    if (typeof col === 'function') {
      const m = middle([a, b, c, d])
      let n = unit(cross(sub(c, a), sub(d, b)))
      if (inside && dot(n, sub(m, inside)) < 0) {
        n = [-n[0], -n[1], -n[2]]
      }
      flat = col(m, n)
    }
    return this.tri(a, b, c, flat, inside, w).tri(a, c, d, flat, inside, w)
  }

  /** Add a box around `c` reaching `h` along each axis. */
  box(c: P, h: P, col: Paint, w?: Weight): this {
    const p = (x: number, y: number, z: number): P => [c[0] + x * h[0], c[1] + y * h[1], c[2] + z * h[2]]
    for (const s of [-1, 1]) {
      this.quad(p(s, -1, -1), p(s, 1, -1), p(s, 1, 1), p(s, -1, 1), col, c, w)
        .quad(p(-1, s, -1), p(1, s, -1), p(1, s, 1), p(-1, s, 1), col, c, w)
        .quad(p(-1, -1, s), p(1, -1, s), p(1, 1, s), p(-1, 1, s), col, c, w)
    }
    return this
  }

  /** Skin over a row of rings, each the same length. */
  loft(rings: readonly (readonly P[])[], col: Paint, options: LoftOptions = {}): this {
    const { w, ends = true, smooth = false } = options
    const cs = rings.map(middle)
    for (let i = 0; i + 1 < rings.length; i++) {
      const A = rings[i]
      const B = rings[i + 1]
      const n = A.length
      const o: P = [(cs[i][0] + cs[i + 1][0]) / 2, (cs[i][1] + cs[i + 1][1]) / 2, (cs[i][2] + cs[i + 1][2]) / 2]
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n
        if (smooth) {
          const q: readonly (readonly [P, P])[] = [
            [A[j], cs[i]],
            [A[k], cs[i]],
            [B[k], cs[i + 1]],
            [B[j], cs[i + 1]],
          ]
          for (const t of [0, 1, 2, 0, 2, 3]) {
            const [p, c] = q[t]
            const N = unit(sub(p, c))
            this.v(p, N, paint(col, p, N), weigh(w, p))
          }
        } else {
          this.quad(A[j], A[k], B[k], B[j], col, o, w)
        }
      }
    }
    if (ends) {
      const caps: readonly (readonly [readonly P[], P, P])[] = [
        [rings[0], cs[0], cs[1]],
        [rings[rings.length - 1], cs[cs.length - 1], cs[cs.length - 2]],
      ]
      for (const [r, c, o] of caps) {
        for (let j = 0; j < r.length; j++) {
          this.tri(c, r[j], r[(j + 1) % r.length], col, o, w)
        }
      }
    }
    return this
  }

  /** Add a tube of `n` sides from `a` to `b`. */
  tube(a: P, b: P, ra: number, rb: number, n: number, col: Paint, w?: Weight): this {
    const f = unit(sub(b, a))
    const s = unit(cross(f, Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    const t = cross(f, s)
    const ring = (c: P, r: number): P[] =>
      Array.from({ length: n }, (_, i) => {
        const q = (i / n) * 2 * Math.PI
        const co = Math.cos(q)
        const si = Math.sin(q)
        return [
          c[0] + r * (co * s[0] + si * t[0]),
          c[1] + r * (co * s[1] + si * t[1]),
          c[2] + r * (co * s[2] + si * t[2]),
        ] as P
      })
    return this.loft([ring(a, ra), ring(b, rb)], col, { w })
  }

  /**
   * Add a lumpy ball, which is what every clump of leaves is made of.
   *
   * It starts as an icosahedron, is split once more when `more` is set, and
   * each corner is then pushed in or out by the shared hash, so that the same
   * seed always gives the same lumps.
   */
  blob(c: P, r: number | P, col: Paint, seed = 1, more = 0, w: Weight = 0, rough = 0.16): this {
    const g = (1 + Math.sqrt(5)) / 2
    const vs: P[] = (
      [
        [-1, g, 0],
        [1, g, 0],
        [-1, -g, 0],
        [1, -g, 0],
        [0, -1, g],
        [0, 1, g],
        [0, -1, -g],
        [0, 1, -g],
        [g, 0, -1],
        [g, 0, 1],
        [-g, 0, -1],
        [-g, 0, 1],
      ] as const
    ).map(unit)
    const faces: readonly (readonly [number, number, number])[] = [
      [0, 11, 5],
      [0, 5, 1],
      [0, 1, 7],
      [0, 7, 10],
      [0, 10, 11],
      [1, 5, 9],
      [5, 11, 4],
      [11, 10, 2],
      [10, 7, 6],
      [7, 1, 8],
      [3, 9, 4],
      [3, 4, 2],
      [3, 2, 6],
      [3, 6, 8],
      [3, 8, 9],
      [4, 9, 5],
      [2, 4, 11],
      [6, 2, 10],
      [8, 6, 7],
      [9, 8, 1],
    ]
    let fs: (readonly [P, P, P])[] = faces.map(f => [vs[f[0]], vs[f[1]], vs[f[2]]] as const)
    if (more) {
      const halfway = (p: P, q: P): P => unit([p[0] + q[0], p[1] + q[1], p[2] + q[2]])
      fs = fs.flatMap(([a, b, cc]) => {
        const x = halfway(a, b)
        const y = halfway(b, cc)
        const z = halfway(cc, a)
        return [
          [a, x, z],
          [b, y, x],
          [cc, z, y],
          [x, y, z],
        ] as const
      })
    }
    const R: P = typeof r === 'number' ? [r, r, r] : r
    const at = (p: P): P => {
      const k =
        1 -
        rough +
        2 * rough * hash2(Math.round(p[0] * 50) + seed * 7, Math.round(p[1] * 50) * 31 + Math.round(p[2] * 50))
      return [c[0] + p[0] * R[0] * k, c[1] + p[1] * R[1] * k, c[2] + p[2] * R[2] * k]
    }
    for (const f of fs) {
      this.tri(at(f[0]), at(f[1]), at(f[2]), col, c, w)
    }
    return this
  }

  /** Add a smooth-sided egg around `c` with radii `r`. */
  oval(c: P, r: P, col: Paint, n = 8, m = 5, w?: Weight): this {
    const rs: P[][] = []
    for (let i = 0; i <= m; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / m
      const k = Math.max(0.02, Math.cos(a))
      rs.push(
        Array.from({ length: n }, (_, j) => {
          const q = (j / n) * 2 * Math.PI
          return [c[0] + r[0] * k * Math.cos(q), c[1] + r[1] * k * Math.sin(q), c[2] + r[2] * Math.sin(a)] as P
        }),
      )
    }
    return this.loft(rs, col, { smooth: true, w })
  }

  /**
   * Halve every edge longer than `len`.
   *
   * The vertex shader moves each corner along the light path and the edge
   * between two corners is still drawn straight, so a long edge cuts the
   * corner. Halving the longest edge of a triangle gives the triangle beside
   * it the same new corner, which leaves no gap along the seam.
   */
  split(len: number): this {
    const d = this.d
    const out: number[] = []
    const todo: [number[], number[], number[]][] = []
    for (let i = 0; i < d.length; i += 3 * VERTEX) {
      todo.push([d.slice(i, i + VERTEX), d.slice(i + VERTEX, i + 2 * VERTEX), d.slice(i + 2 * VERTEX, i + 3 * VERTEX)])
    }
    while (todo.length) {
      const t = todo.pop()!
      const e = [0, 1, 2].map(i => {
        const a = t[i]
        const b = t[(i + 1) % 3]
        return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
      })
      const l = Math.max(...e)
      if (l <= len) {
        for (const v of t) {
          for (const x of v) {
            out.push(x)
          }
        }
        continue
      }
      const i = e.indexOf(l)
      const a = t[i]
      const b = t[(i + 1) % 3]
      const c = t[(i + 2) % 3]
      const m = a.map((x, k) => (x + b[k]) / 2)
      todo.push([a, m, c], [m, b, c])
    }
    this.d = out
    return this
  }

  /** Add another mesh, turned by `yaw`, scaled by `s` and moved. */
  add(m: Mesh, dx = 0, dy = 0, dz = 0, yaw = 0, s = 1): this {
    const a = Math.sin(yaw)
    const b = Math.cos(yaw)
    const d = m.d
    for (let i = 0; i < d.length; i += VERTEX) {
      this.d.push(
        (d[i] * b + d[i + 2] * a) * s + dx,
        d[i + 1] * s + dy,
        (d[i + 2] * b - d[i] * a) * s + dz,
        d[i + 3] * b + d[i + 5] * a,
        d[i + 4],
        d[i + 5] * b - d[i + 3] * a,
        d[i + 6],
        d[i + 7],
        d[i + 8],
        d[i + 9],
      )
    }
    return this
  }
}

export const M = (): Mesh => new Mesh()
