import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { asDegrees, radiansOf } from '../src/angle.ts'
import {
  edgeAt,
  heightAt,
  type Island,
  ISLANDS,
  kindOf,
  lipRunOf,
  normalAt,
  reachOf,
  weatherAt,
} from '../src/islands.ts'
import { VERTEX } from '../src/life/mesh.ts'
import { limitFor } from '../src/life/models/islands.ts'
import { buildMeshes } from '../src/life/models.ts'
import { LINES } from '../src/life/motion.ts'
import { PLACES, regionAt } from '../src/places.ts'
import { PREVAILING } from '../src/wind.ts'
import { BOXES, FIXTURES } from '../src/world.ts'

/** A spread of bearings to walk an island's outline round, in radians. */
const BEARINGS = Array.from({ length: 180 }, (_, step) => (step / 180) * 2 * Math.PI)

/** How many triangles one island's mesh may cost. */
const BUDGET = 4000

/** A spread of points over an island, in metres east and north of its middle. */
const points = (isle: Island): readonly (readonly [number, number])[] => {
  const found: (readonly [number, number])[] = []
  for (let i = -24; i <= 24; i++) {
    for (let j = -24; j <= 24; j++) {
      found.push([(i / 24) * 1.3 * isle.r, (j / 24) * 1.3 * isle.r])
    }
  }
  return found
}

describe('edgeAt', () => {
  /**
   * The outline is value noise walked round a circle, which closes on itself
   * exactly. A seam would leave the mesh a crack from its middle to its shore.
   */
  test('gives the same waterline at a bearing and a whole turn past it', () => {
    for (const isle of ISLANDS) {
      strictEqual(edgeAt(isle, 0.7), edgeAt(isle, 0.7 + 2 * Math.PI), isle.key)
    }
  })

  /**
   * `r` is the middling distance out to the waterline, and the noise carries
   * the outline between 0.72 and 1.2 of it. Everything that places something
   * on an island leans on those bounds.
   */
  test('keeps the waterline inside the bounds the outline is built to', () => {
    for (const isle of ISLANDS) {
      for (const way of BEARINGS) {
        const edge = edgeAt(isle, way)
        ok(edge >= 0.72 * isle.r && edge <= 1.2 * isle.r, `${isle.key} reaches ${edge} at ${way}`)
      }
    }
  })

  test('gives an outline that is not a circle', () => {
    for (const isle of ISLANDS) {
      const reaches = BEARINGS.map(way => edgeAt(isle, way))
      ok(Math.max(...reaches) - Math.min(...reaches) > 0.1 * isle.r, isle.key)
    }
  })
})

describe('weatherAt', () => {
  /** The swell wraps round something that narrow and cuts every side of it. */
  test('gives a sea stack the weather all the way round', () => {
    const stack = ISLANDS.find(isle => kindOf(isle) === 'seaStack')
    ok(stack !== undefined)
    for (const way of BEARINGS) {
      strictEqual(weatherAt(stack, way), 1, `${stack.key} at ${way}`)
    }
  })

  /** The shore that faces the wind takes the weather; the one behind is in the lee. */
  test('gives the shore facing the prevailing wind more than the one in its lee', () => {
    const isle = ISLANDS.find(one => kindOf(one) !== 'seaStack')
    ok(isle !== undefined)
    strictEqual(weatherAt(isle, radiansOf(PREVAILING)), 1)
    strictEqual(weatherAt(isle, radiansOf(asDegrees(PREVAILING + 180))), 0)
  })
})

describe('heightAt', () => {
  /**
   * The waterline is where the land reaches the plane, and is the only place
   * it does. A point is handed over as a pair of lengths rather than as a
   * bearing and a reach, so the waterline is asked for through a sine and a
   * cosine and comes back a rounding error either side of nothing.
   */
  test('reaches nothing at the waterline and stands above it inside', () => {
    for (const isle of ISLANDS) {
      for (const way of BEARINGS) {
        const edge = edgeAt(isle, way)
        const at = heightAt(isle, edge * Math.sin(way), edge * Math.cos(way))
        ok(Math.abs(at) < 1e-9, `${isle.key} stands at ${at} on its waterline at ${way}`)
        const inside = 0.9 * edge
        ok(heightAt(isle, inside * Math.sin(way), inside * Math.cos(way)) > 0, `${isle.key} inside at ${way}`)
      }
    }
  })

  test('goes under the water outside the waterline', () => {
    for (const isle of ISLANDS) {
      const way = 1.1
      const out = 1.02 * edgeAt(isle, way)
      ok(heightAt(isle, out * Math.sin(way), out * Math.cos(way)) < 0, isle.key)
    }
  })

  /**
   * The rock stops a few metres down rather than going on to a sea floor,
   * which is what `lipRunOf` measures the reach of.
   */
  test('stops at the lip however far out it is asked', () => {
    for (const isle of ISLANDS) {
      const way = 2.4
      const edge = edgeAt(isle, way)
      const deep = heightAt(isle, (edge + 500) * Math.sin(way), (edge + 500) * Math.cos(way))
      const lip = heightAt(
        isle,
        (edge + 1.2 * lipRunOf(isle)) * Math.sin(way),
        (edge + 1.2 * lipRunOf(isle)) * Math.cos(way),
      )
      strictEqual(deep, lip, isle.key)
      ok(deep < 0, isle.key)
    }
  })

  /** `top` is the height the land is built up to, so nothing stands above it. */
  test('never stands higher than the island is built to', () => {
    for (const isle of ISLANDS) {
      for (const [east, north] of points(isle)) {
        ok(heightAt(isle, east, north) <= isle.top, `${isle.key} at ${east},${north}`)
      }
    }
  })

  /** The high ground is in the middle, which is what the sea has cut least. */
  test('carries its high ground within a quarter of the top', () => {
    for (const isle of ISLANDS) {
      const peak = Math.max(...points(isle).map(([east, north]) => heightAt(isle, east, north)))
      ok(peak > 0.75 * isle.top, `${isle.key} reaches only ${peak} of ${isle.top}`)
    }
  })

  /**
   * A cliff stands where the weather comes from and a shore shallow enough for
   * sand lies in the lee, so near the waterline the two shores are at
   * different heights.
   */
  test('leaves a cliff facing the weather and a slope in the lee', () => {
    for (const isle of ISLANDS) {
      if (kindOf(isle) === 'seaStack') {
        continue
      }
      const near = (way: number): number => {
        const reach = 0.985 * edgeAt(isle, way)
        return heightAt(isle, reach * Math.sin(way), reach * Math.cos(way))
      }
      const cliff = near(radiansOf(PREVAILING))
      const beach = near(radiansOf(asDegrees(PREVAILING + 180)))
      ok(cliff > 8 * beach, `${isle.key} stands at ${cliff} facing the weather and ${beach} in the lee`)
    }
  })
})

describe('normalAt', () => {
  test('gives a direction of unit length', () => {
    for (const isle of ISLANDS) {
      for (const [east, north] of points(isle)) {
        const normal = normalAt(isle, east, north)
        const length = Math.hypot(normal[0], normal[1], normal[2])
        ok(Math.abs(length - 1) < 1e-9, `${isle.key} gave ${length}`)
      }
    }
  })

  /** A cliff is a wall, and a wall's normal has little of the upward in it. */
  test('reads the cliff as steeper than the shore in the lee', () => {
    for (const isle of ISLANDS) {
      if (kindOf(isle) === 'seaStack') {
        continue
      }
      const flat = (way: number): number => {
        const reach = 0.99 * edgeAt(isle, way)
        return normalAt(isle, reach * Math.sin(way), reach * Math.cos(way))[1]
      }
      ok(flat(radiansOf(PREVAILING)) < flat(radiansOf(asDegrees(PREVAILING + 180))), isle.key)
    }
  })
})

/** What an island of that radius is called, every other field left alone. */
const kindAt = (r: number): string => kindOf({ ...ISLANDS[0], r })

describe('kindOf', () => {
  test('calls an island by how wide it is', () => {
    strictEqual(kindAt(20), 'seaStack')
    strictEqual(kindAt(44), 'seaStack')
    strictEqual(kindAt(45), 'islet')
    strictEqual(kindAt(199), 'islet')
    strictEqual(kindAt(200), 'island')
  })
})

describe('reachOf', () => {
  /** An island is drawn while its own height is still about a pixel of the frame. */
  test('reaches further for a higher island', () => {
    ok(reachOf({ ...ISLANDS[0], top: 300 }) > reachOf({ ...ISLANDS[0], top: 100 }))
  })

  /** An island a reader cannot see from where they start is an island nobody finds. */
  test('reaches every island from where the viewer starts', () => {
    for (const isle of ISLANDS) {
      ok(reachOf(isle) > Math.hypot(isle.x, isle.z), `${isle.key} is out of its own reach`)
    }
  })

  /** Everything else alive is given up by 60 km, and the largest island is not. */
  test('reaches past everything alive for the largest island', () => {
    ok(Math.max(...ISLANDS.map(reachOf)) > 6e4)
  })
})

describe('ISLANDS', () => {
  test('names every island once', () => {
    strictEqual(new Set(ISLANDS.map(isle => isle.key)).size, ISLANDS.length)
  })

  test('gives every island a seed of its own', () => {
    strictEqual(new Set(ISLANDS.map(isle => isle.seed)).size, ISLANDS.length)
  })

  /** An island is land in the sea, so the whole of it stands in the sea. */
  test('puts every island out in the water', () => {
    for (const isle of ISLANDS) {
      strictEqual(regionAt(isle.x - 1.2 * isle.r, isle.z), 'sunriseSea', `${isle.key} reaches the shore`)
    }
  })

  test('leaves water between one island and the next', () => {
    for (let one = 0; one < ISLANDS.length; one++) {
      for (let other = one + 1; other < ISLANDS.length; other++) {
        const a = ISLANDS[one]
        const b = ISLANDS[other]
        const gap = Math.hypot(a.x - b.x, a.z - b.z) - 1.2 * (a.r + b.r)
        ok(gap > 0, `${a.key} and ${b.key} overlap by ${-gap} m`)
      }
    }
  })

  /** A vessel steers round an island, so no island stands on a shipping lane. */
  test('keeps every island off the shipping lanes', () => {
    for (const isle of ISLANDS) {
      for (const lane of LINES) {
        ok(Math.abs(isle.x - lane.x) > 1.2 * isle.r + 40, `${isle.key} stands on the lane at ${lane.x} m`)
      }
    }
  })

  /** Only an island wide enough to hold soil out of the spray holds a wood. */
  test('gives a wood to nothing smaller than an islet', () => {
    for (const isle of ISLANDS) {
      if (kindOf(isle) === 'seaStack') {
        strictEqual(isle.wood, null, isle.key)
      }
    }
  })

  test('grows more than one species across the islands', () => {
    const woods = new Set(ISLANDS.map(isle => isle.wood).filter(wood => wood !== null))
    ok(woods.size > 1, `only ${[...woods].join()} grows`)
  })

  test('gives every island a place the map can name', () => {
    for (const isle of ISLANDS) {
      const place = PLACES.find(one => one.key === isle.key)
      ok(place !== undefined, `${isle.key} is on no map`)
      strictEqual(place.x, isle.x)
      strictEqual(place.z, isle.z)
    }
  })
})

describe('BOXES', () => {
  /** The fixtures are drawn from their own list; the boxes are only aimed at. */
  test('holds every fixture and a stack of boxes for each island', () => {
    ok(BOXES.length > FIXTURES.length)
    for (const fixture of FIXTURES) {
      ok(BOXES.includes(fixture))
    }
  })

  test('stands the boxes of an island where the island is', () => {
    for (const isle of ISLANDS) {
      const mine = BOXES.filter(box => box.x === isle.x && box.z === isle.z)
      ok(mine.length > 1, `${isle.key} has ${mine.length} boxes`)
      for (const box of mine) {
        strictEqual(box.mesh, kindOf(isle), isle.key)
      }
    }
  })

  /**
   * Each box is as high as the land is on average round the circle it covers,
   * so a box is never taller than the island it stands for, and a narrower box
   * is always the taller of the two.
   */
  test('stacks the boxes, each narrower and higher than the one under it', () => {
    for (const isle of ISLANDS) {
      const mine = BOXES.filter(box => box.x === isle.x && box.z === isle.z)
      for (let step = 1; step < mine.length; step++) {
        ok(mine[step].size[0] < mine[step - 1].size[0], `${isle.key} box ${step} is no narrower`)
        ok(mine[step].size[1] > mine[step - 1].size[1], `${isle.key} box ${step} is no higher`)
      }
      for (const box of mine) {
        ok(2 * box.size[1] <= isle.top, `${isle.key} has a box ${2 * box.size[1]} m high`)
        ok(box.size[0] < isle.r, `${isle.key} has a box ${box.size[0]} m wide`)
      }
    }
  })
})

describe('limitFor', () => {
  /** An island no larger than a ship keeps the limit every other mesh keeps. */
  test('keeps the default limit for a small island', () => {
    strictEqual(limitFor({ ...ISLANDS[0], r: 20 }), 13)
  })

  test('keeps a ninth of the radius for a large one', () => {
    strictEqual(limitFor({ ...ISLANDS[0], r: 450 }), 50)
  })
})

describe('the island meshes', () => {
  const meshes = buildMeshes()

  test('builds one mesh under each island name', () => {
    for (const isle of ISLANDS) {
      ok(meshes.has(isle.key), `${isle.key} has no mesh`)
    }
  })

  test('builds one mesh for everything that stands on an island', () => {
    for (const name of ['boulder', 'seal', 'stonePine', 'holmOak', 'seaBuckthorn']) {
      ok(meshes.has(name), `${name} has no mesh`)
    }
  })

  /**
   * An island is the largest thing in the scene and is drawn from further out
   * than anything else, so its mesh is held to a budget: the limit each one is
   * split to was chosen to arrive inside this, and halving the limit would
   * quadruple the count and break it.
   */
  test('builds every island inside its triangle budget', () => {
    for (const isle of ISLANDS) {
      const spec = meshes.get(isle.key)
      ok(spec !== undefined && spec.data !== null)
      const triangles = spec.data.length / (3 * VERTEX)
      ok(triangles < BUDGET, `${isle.key} holds ${triangles} triangles`)
    }
  })

  /** Every corner stands within the island's own reach, lip and all. */
  test('keeps every vertex on the island it belongs to', () => {
    for (const isle of ISLANDS) {
      const spec = meshes.get(isle.key)
      ok(spec !== undefined && spec.data !== null)
      const out = 1.2 * isle.r + lipRunOf(isle) + 1
      for (let i = 0; i < spec.data.length; i += VERTEX) {
        const away = Math.hypot(spec.data[i], spec.data[i + 2])
        ok(away <= out, `${isle.key} reaches ${away} of ${out}`)
        ok(spec.data[i + 1] <= isle.top, `${isle.key} stands ${spec.data[i + 1]} above ${isle.top}`)
      }
    }
  })

  /** The lip is what puts the seam at the waterline where the plane hides it. */
  test('carries the rock of every island under the water', () => {
    for (const isle of ISLANDS) {
      const spec = meshes.get(isle.key)
      ok(spec !== undefined && spec.data !== null)
      let lowest = 0
      for (let i = 1; i < spec.data.length; i += VERTEX) {
        lowest = Math.min(lowest, spec.data[i])
      }
      ok(lowest < -1, `${isle.key} stops at ${lowest}`)
    }
  })
})
