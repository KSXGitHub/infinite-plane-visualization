import { describe, test } from 'node:test'
import { ok, strictEqual } from 'node:assert'
import { PLACES, regionAt } from '../src/places.ts'
import { forest, meadow } from '../src/terrain.ts'

/** A spread of points over the land, for finding one of a given kind. */
const PATCHES: readonly (readonly [number, number])[] = Array.from({ length: 4000 }, (_, i) => [
  -900 + (i % 50) * 20,
  ((i / 50) | 0) * 15,
])

describe('regionAt', () => {
  /** The sea starts where the ground shader starts painting water. */
  test('calls everything east of 80 m the sea', () => {
    strictEqual(regionAt(81, 0), 'sunriseSea')
    strictEqual(regionAt(4000, -9000), 'sunriseSea')
    ok(regionAt(79, 0) !== 'sunriseSea')
  })

  /** Between where the land stops being green and where the water starts. */
  test('calls the strip under the water line the shore', () => {
    strictEqual(regionAt(70, 0), 'longShore')
    strictEqual(regionAt(65, 400), 'longShore')
  })

  /** Inland of 64 m the shore has not started, whatever is growing there. */
  test('keeps the shore off the land behind it', () => {
    strictEqual(regionAt(63, 0), 'barePlain')
    strictEqual(regionAt(20, 400), 'greenMeadows')
  })

  test('calls a point inside the forest the wood', () => {
    ok(forest(-540, 640) > 0, 'the middle of the forest is not inside it')
    strictEqual(regionAt(-540, 640), 'sunsetWood')
  })

  /** The wood wins over the meadow, since its trees stand in meadow grass. */
  test('names the wood where a point is both wood and meadow', () => {
    const both = PATCHES.find(([x, z]) => forest(x, z) > 0 && meadow(x, z) > 0.4)
    ok(both !== undefined, 'no sampled point was both')
    strictEqual(regionAt(both[0], both[1]), 'sunsetWood')
  })

  test('calls open green ground the meadows', () => {
    const green = PATCHES.find(([x, z]) => forest(x, z) <= 0 && meadow(x, z) > 0.4 && x <= 64)
    ok(green !== undefined, 'no sampled point was open meadow')
    strictEqual(regionAt(green[0], green[1]), 'greenMeadows')
  })

  /** Far from the coast the land is not green at all, so nothing grows there. */
  test('calls ground with no meadow on it the bare plain', () => {
    strictEqual(regionAt(0, 0), 'barePlain')
    strictEqual(regionAt(-5000, 0), 'barePlain')
    strictEqual(regionAt(0, 9000), 'barePlain')
  })
})

describe('PLACES', () => {
  test('names every place once', () => {
    strictEqual(new Set(PLACES.map(p => p.key)).size, PLACES.length)
  })

  /** The start is the point every coordinate in the sandbox is measured from. */
  test('puts the start at the origin', () => {
    const start = PLACES.find(p => p.kind === 'start')
    ok(start !== undefined)
    strictEqual(start.x, 0)
    strictEqual(start.z, 0)
  })

  test('puts the dock buildings east of the coast road', () => {
    for (const key of ['slipwayShed', 'containerYard', 'quayCranes'] as const) {
      const place = PLACES.find(p => p.key === key)
      ok(place !== undefined, `${key} is not placed`)
      ok(place.x > 40, `${key} stands west of the coast road`)
    }
  })
})
