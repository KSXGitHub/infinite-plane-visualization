import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { asDegrees, radiansOf } from '../src/angle.ts'
import { edgeAt, heightAt, type Island, ISLANDS, kindOf, normalAt, weatherAt } from '../src/islands.ts'
import { haulOut, nestingOn, stoneOn, wheelingOver, woodOn } from '../src/life/islands.ts'
import { PREVAILING } from '../src/wind.ts'

/** The island with the largest wood on it, which every test of a wood uses. */
const WOODED = ISLANDS.reduce((most, isle) => (woodOn(isle).length > woodOn(most).length ? isle : most))

/** One of the sea stacks, which carry neither wood nor seals. */
const STACK = ISLANDS.find(isle => kindOf(isle) === 'seaStack')

/** Where a point stands, in metres east and north of an island's middle. */
const from = (isle: Island, x: number, z: number): readonly [number, number] => [x - isle.x, z - isle.z]

/** How far out a point stands, as a fraction of the way to the waterline. */
const relOf = (isle: Island, x: number, z: number): number => {
  const [east, north] = from(isle, x, z)
  return Math.hypot(east, north) / edgeAt(isle, Math.atan2(east, north))
}

/** How much of the weather the shore under a point takes. */
const weatherUnder = (isle: Island, x: number, z: number): number => {
  const [east, north] = from(isle, x, z)
  return weatherAt(isle, Math.atan2(east, north))
}

describe('woodOn', () => {
  test('grows a wood on every island that carries one', () => {
    for (const isle of ISLANDS) {
      const trees = woodOn(isle).length
      if (isle.wood === null) {
        strictEqual(trees, 0, isle.key)
      } else {
        ok(trees > 20, `${isle.key} grew ${trees} trees`)
      }
    }
  })

  test('grows nothing on a sea stack', () => {
    ok(STACK !== undefined)
    strictEqual(woodOn(STACK).length, 0)
  })

  /**
   * A tree is drawn standing on the island, so it has to be on the island. It
   * is placed in metres east and north of where the viewer starts, which is
   * tens of kilometres away, so taking the island's own position back off it
   * costs the last bits rather than giving the point it started from.
   */
  test('stands every tree on the land', () => {
    for (const isle of ISLANDS) {
      for (const tree of woodOn(isle)) {
        const [east, north] = from(isle, tree.x, tree.z)
        ok(Math.abs(tree.y - heightAt(isle, east, north)) < 1e-6, `${isle.key} grew a tree off the land`)
        ok(tree.y > 0, `${isle.key} grew a tree at ${tree.y} m`)
      }
    }
  })

  /** Salt spray kills what grows in it, so nothing roots in the splash zone. */
  test('keeps the wood above the ground the spray washes', () => {
    for (const isle of ISLANDS) {
      for (const tree of woodOn(isle)) {
        ok(tree.y > 2.7 + 0.034 * isle.top, `${isle.key} grew a tree at ${tree.y} m`)
      }
    }
  })

  /** A slope too steep holds no soil, and the wind scours the high ground bare. */
  test('keeps the wood off the steep ground and off the scoured top', () => {
    for (const isle of ISLANDS) {
      for (const tree of woodOn(isle)) {
        const [east, north] = from(isle, tree.x, tree.z)
        ok(normalAt(isle, east, north)[1] >= 0.84, `${isle.key} grew a tree on a wall`)
        ok(tree.y <= 0.82 * isle.top, `${isle.key} grew a tree at ${tree.y} of ${isle.top}`)
      }
    }
  })

  test('grows the wood thicker in the lee than facing the weather', () => {
    const trees = woodOn(WOODED)
    const lee = trees.filter(tree => weatherUnder(WOODED, tree.x, tree.z) < 0.4).length
    const weather = trees.filter(tree => weatherUnder(WOODED, tree.x, tree.z) > 0.6).length
    ok(lee > 2 * weather, `${WOODED.key} grew ${lee} in the lee and ${weather} in the weather`)
  })

  /**
   * What bends a tree on an exposed coast is one wind rather than each tree's
   * own, so a wood leans one way. The lean is read from the heading because a
   * mesh is built leaning towards its own +x, a quarter turn round from the
   * heading it is placed at.
   */
  test('leans every tree of a wood the same way, downwind', () => {
    const downwind = radiansOf(asDegrees(PREVAILING + 180))
    for (const tree of woodOn(WOODED)) {
      const off = tree.yaw + Math.PI / 2 - downwind
      ok(Math.abs(off) < 0.45, `${WOODED.key} leaned a tree ${off} off the wind`)
    }
  })

  test('grows trees of more than one size', () => {
    const sizes = new Set(woodOn(WOODED).map(tree => Math.round(tree.size * 20)))
    ok(sizes.size > 4, `${WOODED.key} grew ${sizes.size} sizes`)
  })

  /** An island stands in one place and its wood does not move, so it is kept. */
  test('works the wood out once and keeps it', () => {
    const first = woodOn(WOODED)
    const again = woodOn(WOODED)
    ok(first === again, 'the wood was worked out a second time')
  })
})

describe('stoneOn', () => {
  test('leaves stone on every island', () => {
    for (const isle of ISLANDS) {
      ok(stoneOn(isle).length > 5, `${isle.key} has ${stoneOn(isle).length} blocks`)
    }
  })

  /** A block lies on the rock, above the water or under it, never in the air. */
  test('lays every block on the land', () => {
    for (const isle of ISLANDS) {
      for (const block of stoneOn(isle)) {
        const [east, north] = from(isle, block.x, block.z)
        ok(Math.abs(block.y - heightAt(isle, east, north)) < 1e-6, `${isle.key} left a block off the land`)
      }
    }
  })

  /**
   * The shore that takes the weather is the shore the sea is cutting, so it is
   * the shore the fallen blocks come off. The scree higher up is counted out
   * of this, since frost breaks that loose all the way round.
   */
  test('gathers the fallen stone under the cliffs rather than round the whole coast', () => {
    const isle = ISLANDS.find(one => kindOf(one) === 'island')
    ok(isle !== undefined)
    const fallen = stoneOn(isle).filter(block => relOf(isle, block.x, block.z) > 0.95)
    const weather = fallen.filter(block => weatherUnder(isle, block.x, block.z) > 0.6).length
    const lee = fallen.filter(block => weatherUnder(isle, block.x, block.z) < 0.4).length
    ok(weather > 3 * lee, `${isle.key} left ${weather} under the cliff and ${lee} in the lee`)
  })

  /** Scree is what the frost breaks off steep ground, so it lies on steep ground. */
  test('lays the scree on the steep ground rather than on the turf', () => {
    for (const isle of ISLANDS) {
      for (const block of stoneOn(isle)) {
        if (relOf(isle, block.x, block.z) > 0.9) {
          continue
        }
        const [east, north] = from(isle, block.x, block.z)
        ok(normalAt(isle, east, north)[1] <= 0.88, `${isle.key} left scree on level ground`)
      }
    }
  })

  test('stretches one block differently from the next', () => {
    const stretches = new Set(stoneOn(WOODED).map(block => block.stretch.join()))
    ok(stretches.size > 5, `${WOODED.key} stretched its blocks ${stretches.size} ways`)
  })

  /** One mesh serves for every shade of stone, so each block carries a colour. */
  test('gives every block a colour of its own', () => {
    for (const block of stoneOn(WOODED)) {
      ok(block.tint !== null)
    }
  })
})

describe('nestingOn', () => {
  /** A nest is on the rock of a cliff, which is the shore that takes the weather. */
  test('nests the birds on the weather shore', () => {
    for (const isle of ISLANDS) {
      for (const bird of nestingOn(isle, 0)) {
        ok(weatherUnder(isle, bird.x, bird.z) >= 0.6, `${isle.key} nested a bird in the lee`)
      }
    }
  })

  test('sits every bird on the rock rather than in the air', () => {
    for (const isle of ISLANDS) {
      for (const bird of nestingOn(isle, 0)) {
        const [east, north] = from(isle, bird.x, bird.z)
        ok(Math.abs(bird.y - heightAt(isle, east, north) - 0.2) < 1e-9, `${isle.key} nested a bird off the rock`)
        ok(bird.y > 0, `${isle.key} nested a bird at ${bird.y} m`)
      }
    }
  })

  /**
   * Seabirds nest in colonies: a few stretches of cliff hold all of them and
   * the rest of the coast holds none. A coast they were spread evenly round
   * would have them at every bearing.
   */
  test('gathers the birds into colonies rather than spreading them round', () => {
    ok(STACK !== undefined)
    const quarters = new Set(
      nestingOn(STACK, 0).map(bird => {
        const [east, north] = from(STACK, bird.x, bird.z)
        return Math.floor((Math.atan2(east, north) / (2 * Math.PI) + 1) * 16) % 16
      }),
    )
    ok(quarters.size <= 6, `the birds sit in ${quarters.size} of the 16 bearings`)
  })

  test('sits with its wings folded rather than beating them', () => {
    ok(STACK !== undefined)
    for (const bird of nestingOn(STACK, 0)) {
      strictEqual(bird.beat, 0)
      strictEqual(bird.fold, 1)
      strictEqual(bird.resting, true)
    }
  })

  /** A bird shifts about on its ledge as the clock runs, without leaving it. */
  test('keeps every bird on its ledge and turns it as the clock runs', () => {
    ok(STACK !== undefined)
    const before = nestingOn(STACK, 0)
    const after = nestingOn(STACK, 30)
    ok(before.length > 0)
    for (let one = 0; one < before.length; one++) {
      strictEqual(after[one].x, before[one].x)
      strictEqual(after[one].y, before[one].y)
    }
    ok(
      before.some((bird, one) => bird.yaw !== after[one].yaw),
      'not one of them moved',
    )
  })
})

describe('wheelingOver', () => {
  test('flies every bird over the island rather than away from it', () => {
    for (const isle of ISLANDS) {
      for (const bird of wheelingOver(isle, 17)) {
        const away = Math.hypot(...from(isle, bird.x, bird.z))
        ok(away > 0.9 * isle.r && away < 1.7 * isle.r, `${isle.key} flew a bird ${away} out`)
        ok(bird.y > isle.top * 0.4, `${isle.key} flew a bird at ${bird.y} m`)
      }
    }
  })

  /** It rides one circle, so its distance from the middle is the same at any moment. */
  test('holds each bird to its own circle as the clock runs', () => {
    const isle = WOODED
    const before = wheelingOver(isle, 0)
    const after = wheelingOver(isle, 40)
    for (let one = 0; one < before.length; one++) {
      const was = Math.hypot(...from(isle, before[one].x, before[one].z))
      const now = Math.hypot(...from(isle, after[one].x, after[one].z))
      ok(Math.abs(was - now) < 1e-6, `bird ${one} went from ${was} to ${now}`)
      ok(before[one].yaw !== after[one].yaw, `bird ${one} never turned`)
    }
  })

  /** A bird banks into its turn, and the two ways round bank opposite ways. */
  test('banks each bird the way it turns', () => {
    const rolls = new Set(wheelingOver(WOODED, 0).map(bird => Math.sign(bird.roll)))
    strictEqual(rolls.size, 2)
  })
})

describe('haulOut', () => {
  /** A seal cannot walk, so it needs a shore it can get up out of the water. */
  test('hauls out nothing on a sea stack', () => {
    ok(STACK !== undefined)
    strictEqual(haulOut(STACK, 0).length, 0)
  })

  test('hauls out on every island that has a shore', () => {
    for (const isle of ISLANDS) {
      if (kindOf(isle) !== 'seaStack') {
        ok(haulOut(isle, 0).length > 0, `${isle.key} hauled out none`)
      }
    }
  })

  /** They come out on the shore in the lee, and lie near enough to be back in. */
  test('lays every seal on the sheltered shore at the water', () => {
    for (const isle of ISLANDS) {
      for (const seal of haulOut(isle, 0)) {
        ok(weatherUnder(isle, seal.x, seal.z) < 0.4, `${isle.key} hauled a seal out under its cliff`)
        const [east, north] = from(isle, seal.x, seal.z)
        const rel = Math.hypot(east, north) / edgeAt(isle, Math.atan2(east, north))
        ok(rel > 0.97 && rel <= 1, `${isle.key} hauled a seal out ${rel} of the way to the shore`)
        ok(seal.y >= 0, `${isle.key} hauled a seal under the water`)
      }
    }
  })

  test('turns a seal about where it lies as the clock runs', () => {
    const before = haulOut(WOODED, 0)
    const after = haulOut(WOODED, 200)
    for (let one = 0; one < before.length; one++) {
      strictEqual(after[one].x, before[one].x)
      ok(after[one].yaw !== before[one].yaw, `seal ${one} never moved`)
    }
  })
})
