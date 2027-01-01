import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { M, VERTEX } from '../src/life/mesh.ts'
import { buildMeshes } from '../src/life/models.ts'
import { type Catalogue, defineInto, KIND } from '../src/life/registry.ts'

const MESHES = buildMeshes()

/** The longest edge of every triangle in a mesh. */
const longestEdge = (d: readonly number[]): number => {
  let longest = 0
  for (let i = 0; i < d.length; i += 3 * VERTEX) {
    for (let e = 0; e < 3; e++) {
      const a = i + e * VERTEX
      const b = i + ((e + 1) % 3) * VERTEX
      longest = Math.max(longest, Math.hypot(d[a] - d[b], d[a + 1] - d[b + 1], d[a + 2] - d[b + 2]))
    }
  }
  return longest
}

/** How tall a mesh of the catalogue stands, which for an animal is its back or its head. */
const standsTo = (name: string): number => {
  const spec = MESHES.get(name)
  ok(spec?.data)
  let high = 0
  for (let i = 0; i < spec.data.length; i += VERTEX) {
    high = Math.max(high, spec.data[i + 1])
  }
  return high
}

describe('defineInto', () => {
  /**
   * Every mesh is drawn through the bending vertex shader, which moves only
   * the vertices, so a long edge would be drawn straight across a curve.
   */
  test('splits a mesh as it registers it', () => {
    const into: Catalogue = new Map()
    defineInto(into)('wide', M().quad([0, 0, 0], [40, 0, 0], [40, 0, 40], [0, 0, 40], [1, 0, 0]))
    const spec = into.get('wide')
    ok(spec !== undefined && spec.data !== null)
    ok(longestEdge(spec.data) <= 13, `the longest edge is ${longestEdge(spec.data)}`)
  })

  test('takes a limit of its own', () => {
    const into: Catalogue = new Map()
    defineInto(into)('wide', M().quad([0, 0, 0], [40, 0, 0], [40, 0, 40], [0, 0, 40], [1, 0, 0]), { max: 3 })
    const spec = into.get('wide')
    ok(spec !== undefined && spec.data !== null)
    ok(longestEdge(spec.data) <= 3, `the longest edge is ${longestEdge(spec.data)}`)
  })

  test('counts the vertices it registered', () => {
    const into: Catalogue = new Map()
    defineInto(into)('small', M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 0]))
    strictEqual(into.get('small')?.n, 3)
  })

  test('keeps the options it was given', () => {
    const into: Catalogue = new Map()
    defineInto(into)('bird', M().tri([0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 0]), {
      kind: KIND.bird,
      span: 0.4,
      shadow: 1,
    })
    const spec = into.get('bird')
    strictEqual(spec?.kind, KIND.bird)
    strictEqual(spec.span, 0.4)
    strictEqual(spec.shadow, 1)
  })
})

describe('buildMeshes', () => {
  test('builds every mesh the scene refers to', () => {
    for (const name of ['person', 'loco', 'car', 'auto0', 'jet', 'goose', 'ferry', 'grass', 'tree', 'pine']) {
      ok(MESHES.has(name), `the catalogue has no ${name}: ${[...MESHES.keys()].join()}`)
    }
  })

  test('gives every mesh vertices', () => {
    for (const [name, spec] of MESHES) {
      ok(spec.n > 0, `${name} holds no vertices`)
      strictEqual(spec.data?.length, spec.n * VERTEX, `${name} counts its vertices wrongly`)
    }
  })

  /** A mesh whose vertices are not a whole number of triangles cannot be drawn. */
  test('gives every mesh whole triangles', () => {
    for (const [name, spec] of MESHES) {
      strictEqual(spec.n % 3, 0, `${name} holds ${spec.n} vertices`)
    }
  })

  test('splits every mesh to the limit it asked for', () => {
    for (const [name, spec] of MESHES) {
      ok(spec.data !== null)
      const limit = spec.max ?? 13
      ok(longestEdge(spec.data) <= limit, `${name} has an edge of ${longestEdge(spec.data)} against ${limit}`)
    }
  })

  /** Every normal is a direction, so a zero-length one would light nothing. */
  test('gives every vertex a normal of unit length', () => {
    for (const [name, spec] of MESHES) {
      ok(spec.data !== null)
      for (let i = 0; i < spec.data.length; i += VERTEX) {
        const l = Math.hypot(spec.data[i + 3], spec.data[i + 4], spec.data[i + 5])
        ok(Math.abs(l - 1) < 1e-6, `${name} has a normal of length ${l}`)
      }
    }
  })

  /**
   * A red channel above 1.5 is the marker the life vertex shader looks for,
   * which it replaces with one of the four petal colours. Every other channel
   * is a colour the fragment shader can light.
   */
  test('paints every vertex inside the range the shader reads', () => {
    for (const [name, spec] of MESHES) {
      ok(spec.data !== null)
      for (let i = 0; i < spec.data.length; i += VERTEX) {
        if (spec.data[i + 6] > 1.5) {
          continue
        }
        for (let c = 6; c < 9; c++) {
          const x = spec.data[i + c]
          ok(x >= 0 && x <= 1, `${name} has a colour channel of ${x}`)
        }
      }
    }
  })

  /** The petals are the one mesh that asks for a colour of the shader's own. */
  test('marks the petals for the shader to paint', () => {
    const marked = new Set<string>()
    for (const [name, spec] of MESHES) {
      ok(spec.data !== null)
      for (let i = 0; i < spec.data.length; i += VERTEX) {
        if (spec.data[i + 6] > 1.5) {
          marked.add(name)
        }
      }
    }
    strictEqual([...marked].join(), 'flower')
  })

  test('gives every vertex a finite position', () => {
    for (const [name, spec] of MESHES) {
      ok(spec.data !== null)
      for (const x of spec.data) {
        ok(Number.isFinite(x), `${name} holds ${x}`)
      }
    }
  })

  /** A bird is animated by its wings, so it needs half a wingspan to beat over. */
  test('gives every bird a wingspan', () => {
    for (const [name, spec] of MESHES) {
      if (spec.kind === KIND.bird) {
        ok((spec.span ?? 0) > 0, `${name} has no wingspan`)
      }
    }
  })

  test('gives every swimmer a body length', () => {
    for (const [name, spec] of MESHES) {
      if (spec.kind === KIND.swimmer) {
        ok((spec.span ?? 0) > 0, `${name} has no body length`)
      }
    }
  })

  /**
   * An Asian cow shows no tusk, so the ivory is the bull's alone. It is found
   * by the colour rather than by counting vertices, which is what fails if a
   * tusk is ever added to another of them.
   */
  test('gives the tusks to the bull alone', () => {
    const ivory = new Set<string>()
    for (const [name, spec] of MESHES) {
      ok(spec.data !== null)
      for (let i = 0; i < spec.data.length; i += VERTEX) {
        if (spec.data[i + 6] > 0.8 && spec.data[i + 7] > 0.8 && spec.data[i + 8] > 0.7 && name.startsWith('elephant')) {
          ivory.add(name)
        }
      }
    }
    strictEqual([...ivory].join(), 'elephantBull')
  })

  /**
   * A calf is a young elephant and a bull a grown male, so the three stand in
   * that order, and the smallest of them is still taller than a deer.
   */
  test('builds the elephants in the order of their ages', () => {
    ok(standsTo('elephantCalf') < standsTo('elephant'), 'a calf stood as tall as a cow')
    ok(standsTo('elephant') < standsTo('elephantBull'), 'a cow stood as tall as a bull')
    ok(standsTo('elephantCalf') > standsTo('deer'), 'a calf stood no taller than a deer')
  })

  /**
   * The geometry is rebuilt rather than kept, because a graphics context that
   * is lost and restored needs the vertices again.
   */
  test('builds a catalogue of its own each time', () => {
    const again = buildMeshes()
    ok(again !== MESHES)
    strictEqual(again.size, MESHES.size)
    strictEqual(again.get('person')?.n, MESHES.get('person')?.n)
  })

  /**
   * The order reaches the viewer: it is the order the see-through passes draw
   * in, where what is drawn later lies over what came before.
   */
  test('keeps the order the meshes were registered in', () => {
    strictEqual([...buildMeshes().keys()].join(), [...MESHES.keys()].join())
  })
})
