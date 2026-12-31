import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { C, lerp3, M, type P, VERTEX } from '../src/life/mesh.ts'

/** How many vertices a mesh holds. */
const count = (d: readonly number[]): number => d.length / VERTEX

/** One vertex, as position, normal, colour and weight. */
const vertex = (d: readonly number[], i: number): { p: P; n: P; c: P; w: number } => ({
  p: [d[i * VERTEX], d[i * VERTEX + 1], d[i * VERTEX + 2]],
  n: [d[i * VERTEX + 3], d[i * VERTEX + 4], d[i * VERTEX + 5]],
  c: [d[i * VERTEX + 6], d[i * VERTEX + 7], d[i * VERTEX + 8]],
  w: d[i * VERTEX + 9],
})

/** A square ring at height `y`, which a loft is skinned over. */
const ring = (y: number, r: number): P[] => [
  [r, y, 0],
  [0, y, r],
  [-r, y, 0],
  [0, y, -r],
]

/** The longest edge of every triangle in a mesh. */
const longestEdge = (d: readonly number[]): number => {
  let longest = 0
  for (let i = 0; i < count(d); i += 3) {
    for (let e = 0; e < 3; e++) {
      const a = vertex(d, i + e).p
      const b = vertex(d, i + ((e + 1) % 3)).p
      longest = Math.max(longest, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))
    }
  }
  return longest
}

describe('lerp3', () => {
  test('reports each colour at the ends', () => {
    deepStrictEqual(lerp3([1, 0, 0], [0, 0, 1], 0), [1, 0, 0])
    deepStrictEqual(lerp3([1, 0, 0], [0, 0, 1], 1), [0, 0, 1])
  })

  test('blends between them', () => {
    deepStrictEqual(lerp3([0, 0, 0], [1, 1, 1], 0.25), [0.25, 0.25, 0.25])
  })
})

describe('tri', () => {
  test('writes three vertices of ten floats each', () => {
    const m = M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], C.red)
    strictEqual(count(m.d), 3)
  })

  test('gives every vertex the face colour', () => {
    const m = M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], C.red)
    for (let i = 0; i < 3; i++) {
      deepStrictEqual(vertex(m.d, i).c, [...C.red])
    }
  })

  /**
   * The normal comes out of the face, so it is at a right angle to both its
   * edges whichever way the corners are wound.
   */
  test('puts the normal at a right angle to the face', () => {
    const m = M().tri([0, 0, 0], [2, 0, 0], [0, 0, 3], C.red)
    const n = vertex(m.d, 0).n
    ok(Math.abs(n[0]) < 1e-12 && Math.abs(n[2]) < 1e-12, `the normal is ${n.join()}`)
    ok(Math.abs(Math.abs(n[1]) - 1) < 1e-12, `the normal is ${n.join()}`)
  })

  /**
   * A point inside the solid turns the normal away from it, so a face wound
   * either way still faces outwards.
   */
  test('turns the normal away from a point inside the solid', () => {
    const wound = M().tri([0, 0, 0], [2, 0, 0], [0, 0, 3], C.red, [1, -1, 1])
    const other = M().tri([0, 0, 0], [0, 0, 3], [2, 0, 0], C.red, [1, -1, 1])
    ok(vertex(wound.d, 0).n[1] > 0, 'the normal points into the solid')
    const a = vertex(wound.d, 0).n
    const b = vertex(other.d, 0).n
    ok(
      a.every((q, i) => Math.abs(q - b[i]) < 1e-12),
      `${a.join()} against ${b.join()}`,
    )
  })

  /** A colour given as a function is asked once per face, not once per corner. */
  test('asks a painting function for one colour a face', () => {
    let asked = 0
    M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], () => {
      asked++
      return C.red
    })
    strictEqual(asked, 1)
  })

  /** A weight given as a function is asked for each corner of the face. */
  test('asks a weighing function for each corner', () => {
    const m = M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], C.red, null, p => p[0])
    strictEqual(vertex(m.d, 0).w, 0)
    strictEqual(vertex(m.d, 1).w, 1)
    strictEqual(vertex(m.d, 2).w, 0)
  })

  /**
   * Two corners on one point leave a face with no direction to face. Without
   * the guard the normal would be three `NaN`s, which spread through the frame
   * the moment one is drawn.
   */
  test('gives a face with no area a normal of no length', () => {
    const m = M().tri([0, 0, 0], [0, 0, 0], [1, 0, 0], C.red)
    deepStrictEqual(vertex(m.d, 0).n, [0, 0, 0])
  })

  test('gives every corner no weight by default', () => {
    const m = M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], C.red)
    strictEqual(vertex(m.d, 0).w, 0)
  })
})

describe('quad', () => {
  test('writes two triangles', () => {
    const m = M().quad([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], C.red)
    strictEqual(count(m.d), 6)
  })

  /** One colour across both triangles, or the face would read as two. */
  test('takes one colour across both triangles', () => {
    let asked = 0
    const m = M().quad([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], (p, n) => {
      asked++
      return [p[0], n[1], asked]
    })
    strictEqual(asked, 1)
    deepStrictEqual(vertex(m.d, 0).c, vertex(m.d, 5).c)
  })
})

describe('box', () => {
  /** Six sides of two triangles of three vertices each. */
  test('writes six sides', () => {
    strictEqual(count(M().box([0, 0, 0], [1, 1, 1], C.red).d), 36)
  })

  /** Every face of a box faces outwards, which the middle of the box fixes. */
  test('faces every side outwards', () => {
    const m = M().box([0, 5, 0], [1, 2, 3], C.red)
    for (let i = 0; i < count(m.d); i++) {
      const { p, n } = vertex(m.d, i)
      const out = [p[0] - 0, p[1] - 5, p[2] - 0]
      ok(out[0] * n[0] + out[1] * n[1] + out[2] * n[2] > 0, `vertex ${i} faces inwards`)
    }
  })

  test('reaches the half-extents it was given', () => {
    const m = M().box([0, 0, 0], [1, 2, 3], C.red)
    let far: P = [0, 0, 0]
    for (let i = 0; i < count(m.d); i++) {
      const { p } = vertex(m.d, i)
      far = [Math.max(far[0], Math.abs(p[0])), Math.max(far[1], Math.abs(p[1])), Math.max(far[2], Math.abs(p[2]))]
    }
    deepStrictEqual(far, [1, 2, 3])
  })
})

describe('loft', () => {
  test('skins between each pair of rings', () => {
    const open = M().loft([ring(0, 1), ring(1, 1)], C.red, { ends: false })
    strictEqual(count(open.d), 4 * 6)
  })

  /** Both ends are capped by default, which is what closes a solid. */
  test('caps both ends by default', () => {
    const capped = M().loft([ring(0, 1), ring(1, 1)], C.red)
    const open = M().loft([ring(0, 1), ring(1, 1)], C.red, { ends: false })
    ok(count(capped.d) > count(open.d), 'the ends were not capped')
  })

  /**
   * A smooth normal points away from its ring's middle rather than out of the
   * face, which rounds a tube off instead of showing each facet.
   */
  test('points a smooth normal away from the middle of its ring', () => {
    const smooth = M().loft([ring(0, 1), ring(1, 1)], C.red, { ends: false, smooth: true })
    const { p, n } = vertex(smooth.d, 0)
    ok(Math.abs(n[1]) < 1e-12, `the normal is ${n.join()}`)
    ok(p[0] * n[0] + p[2] * n[2] > 0.9, `the normal is ${n.join()} at ${p.join()}`)
  })
})

describe('tube', () => {
  test('writes a ring of faces between the two ends', () => {
    const m = M().tube([0, 0, 0], [0, 3, 0], 1, 0.5, 6, C.steel)
    ok(count(m.d) > 0)
    ok(count(m.d) % 3 === 0, 'the vertices do not divide into triangles')
  })

  /** A tube narrows to its far radius, so the far ring is the smaller one. */
  test('narrows from one radius to the other', () => {
    const m = M().tube([0, 0, 0], [0, 10, 0], 2, 0.5, 8, C.steel)
    let nearWidest = 0
    let farWidest = 0
    for (let i = 0; i < count(m.d); i++) {
      const { p } = vertex(m.d, i)
      const r = Math.hypot(p[0], p[2])
      if (p[1] < 1) {
        nearWidest = Math.max(nearWidest, r)
      }
      if (p[1] > 9) {
        farWidest = Math.max(farWidest, r)
      }
    }
    ok(Math.abs(nearWidest - 2) < 1e-9, `the near end is ${nearWidest} across`)
    ok(Math.abs(farWidest - 0.5) < 1e-9, `the far end is ${farWidest} across`)
  })
})

describe('blob', () => {
  test('writes a closed shape', () => {
    const m = M().blob([0, 1, 0], 1, C.leaf)
    ok(count(m.d) > 30, `only ${count(m.d)} vertices`)
  })

  /** The same seed gives the same shape, so a plant does not flicker. */
  test('gives the same shape for the same seed', () => {
    deepStrictEqual(M().blob([0, 0, 0], 1, C.leaf, 7).d, M().blob([0, 0, 0], 1, C.leaf, 7).d)
  })

  test('gives a different shape for a different seed', () => {
    const first = M().blob([0, 0, 0], 1, C.leaf, 7).d
    const second = M().blob([0, 0, 0], 1, C.leaf, 8).d
    ok(
      first.some((x, i) => x !== second[i]),
      'both seeds gave one shape',
    )
  })

  /** A blob with no roughness is a ball, so every vertex is one radius out. */
  test('is a ball where nothing roughens it', () => {
    const m = M().blob([0, 0, 0], 2, C.leaf, 1, 0, 0, 0)
    for (let i = 0; i < count(m.d); i++) {
      const { p } = vertex(m.d, i)
      ok(Math.abs(Math.hypot(p[0], p[1], p[2]) - 2) < 1e-9, `vertex ${i} is ${Math.hypot(...p)} out`)
    }
  })

  /** Three radii stretch the ball along each axis, which makes a seed or a leaf. */
  test('stretches along each axis where given three radii', () => {
    const m = M().blob([0, 0, 0], [1, 3, 1], C.leaf, 1, 0, 0, 0)
    let tall = 0
    let wide = 0
    for (let i = 0; i < count(m.d); i++) {
      const { p } = vertex(m.d, i)
      tall = Math.max(tall, Math.abs(p[1]))
      wide = Math.max(wide, Math.abs(p[0]))
    }
    // The shape is built from an icosahedron, whose vertices do not include
    // the poles, so the three radii set the proportions rather than the reach.
    ok(Math.abs(tall / wide - 3) < 1e-9, `${wide} across and ${tall} tall`)
  })
})

describe('oval', () => {
  test('writes a closed shape', () => {
    ok(count(M().oval([0, 0, 0], [1, 2, 1], C.gold).d) > 30)
  })
})

describe('split', () => {
  /**
   * The vertex shader moves each vertex along the light path, and the edge
   * between two vertices is still drawn straight, so a long edge cuts the
   * corner of the curve.
   */
  test('halves every edge longer than the limit', () => {
    const m = M().quad([0, 0, 0], [40, 0, 0], [40, 0, 40], [0, 0, 40], C.red)
    ok(longestEdge(m.d) > 40, 'the test shape is already short enough')
    m.split(8)
    ok(longestEdge(m.d) <= 8, `the longest edge is ${longestEdge(m.d)}`)
  })

  test('leaves a mesh that is already short enough alone', () => {
    const before = M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], C.red).d.slice()
    const after = M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], C.red).split(8).d
    deepStrictEqual(after, before)
  })

  /** Splitting adds vertices in the plane of the face, so the shape is unchanged. */
  test('keeps the shape it split', () => {
    const m = M().quad([0, 2, 0], [40, 2, 0], [40, 2, 40], [0, 2, 40], C.red).split(8)
    for (let i = 0; i < count(m.d); i++) {
      const { p, c } = vertex(m.d, i)
      strictEqual(p[1], 2, `vertex ${i} left the plane`)
      ok(p[0] >= 0 && p[0] <= 40 && p[2] >= 0 && p[2] <= 40, `vertex ${i} left the square`)
      deepStrictEqual(c, [...C.red], `vertex ${i} changed colour`)
    }
  })

  /** A split vertex takes the average of the two it sits between. */
  test('blends the normal and the weight of the two vertices it sits between', () => {
    const m = M()
      .tri([0, 0, 0], [40, 0, 0], [0, 0, 40], C.red, null, p => p[0] / 40)
      .split(8)
    for (let i = 0; i < count(m.d); i++) {
      const { p, w } = vertex(m.d, i)
      ok(Math.abs(w - p[0] / 40) < 1e-9, `vertex ${i} weighs ${w} at ${p[0]} m`)
    }
  })
})

describe('add', () => {
  test('moves another mesh into place', () => {
    const part = M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], C.red)
    const whole = M().add(part, 10, 20, 30)
    deepStrictEqual(vertex(whole.d, 0).p, [10, 20, 30])
  })

  test('scales another mesh', () => {
    const part = M().tri([0, 0, 0], [2, 0, 0], [0, 0, 2], C.red)
    const whole = M().add(part, 0, 0, 0, 0, 3)
    deepStrictEqual(vertex(whole.d, 1).p, [6, 0, 0])
  })

  /** A turn moves the normals with the positions, or the light goes wrong. */
  test('turns the normals with the positions', () => {
    const part = M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], C.red)
    const whole = M().add(part, 0, 0, 0, Math.PI / 2)
    const { p, n } = vertex(whole.d, 1)
    ok(Math.abs(p[0]) < 1e-12 && Math.abs(p[2] + 1) < 1e-12, `the corner moved to ${p.join()}`)
    ok(Math.abs(Math.hypot(...n) - 1) < 1e-12, `the normal is ${n.join()}`)
  })

  test('keeps the colour and the weight of what it adds', () => {
    const part = M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], C.gold, null, 0.5)
    const whole = M().add(part, 5, 0, 0, 1, 2)
    deepStrictEqual(vertex(whole.d, 0).c, [...C.gold])
    strictEqual(vertex(whole.d, 0).w, 0.5)
  })
})
