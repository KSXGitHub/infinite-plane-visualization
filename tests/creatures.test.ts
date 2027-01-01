import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  coconutCrabs,
  foragers,
  herd,
  PALM_STRAND,
  perchers,
  perchIn,
  shoreCrabs,
  trait,
  wander,
  WET_SAND,
} from '../src/life/creatures.ts'
import { plantAt, WOOD_TREES } from '../src/life/flora.ts'
import { forest, meadow } from '../src/terrain.ts'

/** A clock value with no meaning of its own, so that a test reads one moment. */
const NOW = 20

describe('trait', () => {
  /** The same creature gets the same number however often it is asked for. */
  test('answers the same number for the same creature', () => {
    strictEqual(trait(3, 1), trait(3, 1))
  })

  /** Two kinds with the same number are different creatures, not one. */
  test('tells the kinds apart', () => {
    ok(trait(3, 1) !== trait(3, 2))
  })

  test('stays between 0 and 1', () => {
    for (let which = 0; which < 50; which++) {
      const value = trait(which, which % 7)
      ok(value >= 0 && value < 1, `trait(${which}) was ${value}`)
    }
  })
})

describe('wander', () => {
  /**
   * A creature faces where it is going. The heading is compared with the
   * direction between two nearby moments rather than with a stored value, so
   * the test fails if the two ever stop being the same motion.
   */
  test('heads the way it travels', () => {
    for (const at of [0.3, 1.1, 2.7, 4.2]) {
      const step = 1e-4
      const here = wander(at, 3, 1, 2.3)
      const next = wander(at + step, 3, 1, 2.3)
      const travelled = Math.atan2(next.dx - here.dx, next.dz - here.dz)
      const apart = Math.abs(((travelled - here.yaw + Math.PI) % (2 * Math.PI)) - Math.PI)
      ok(apart < 0.01, `at ${at} the heading was ${apart} rad off the travel`)
    }
  })

  /**
   * Nothing wanders out of its patch. The two circles the path is built from
   * carry the whole offset, so neither axis passes their two radii added
   * together, which is 1.45 times the reach the caller asked for.
   */
  test('stays within the reach it was given on each axis', () => {
    for (let step = 0; step < 400; step++) {
      const { dx, dz } = wander(step * 0.37, 5, 1, 2.3)
      ok(Math.abs(dx) <= 5 * 1.45, `wandered ${dx} east from a reach of 5`)
      ok(Math.abs(dz) <= 5 * 1.45, `wandered ${dz} north from a reach of 5`)
    }
  })
})

describe('shoreCrabs', () => {
  /**
   * Crabs belong on the sand between the green land and the water. The band
   * is widened by the reach a crab wanders, since a crab that has walked is
   * still a crab on the sand.
   */
  test('keeps every crab on the sand', () => {
    for (const placed of shoreCrabs(NOW, 0, 300)) {
      ok(placed.x > PALM_STRAND[0] - 2, `${placed.mesh} was at ${placed.x}, inland of the sand`)
      ok(placed.x < WET_SAND[1] + 2, `${placed.mesh} was at ${placed.x}, out in the sea`)
    }
  })

  /** The dock stands on the shore, so no crab is placed where it is. */
  test('leaves the dock clear', () => {
    for (const placed of shoreCrabs(NOW, 142, 200)) {
      ok(Math.abs(placed.z - 142) > 38, `a crab stood at ${placed.z}, on the dock`)
    }
  })

  /**
   * A shore crab walks sideways, so it is turned a quarter turn from the way
   * it goes, while a hermit crab carries a shell and walks forwards. The
   * travel is taken between two nearby moments, which the two lists describe
   * in the same order because what is placed does not depend on the clock.
   */
  test('walks a shore crab sideways and a hermit crab forwards', () => {
    const step = 1e-4
    const here = shoreCrabs(NOW, 0, 300)
    const next = shoreCrabs(NOW + step, 0, 300)
    strictEqual(here.length, next.length)
    let checked = 0
    for (const [index, crab] of here.entries()) {
      const after = next[index]
      strictEqual(crab.mesh, after.mesh)
      const moved = Math.hypot(after.x - crab.x, after.z - crab.z)
      if (crab.doing !== null || moved < 1e-9) {
        continue
      }
      const travelled = Math.atan2(after.x - crab.x, after.z - crab.z)
      const want = crab.mesh === 'crab' ? Math.PI / 2 : 0
      const apart = Math.abs(((travelled + want - crab.yaw + Math.PI) % (2 * Math.PI)) - Math.PI)
      ok(apart < 0.02, `a ${crab.mesh} was turned ${apart} rad from where it walked`)
      checked++
    }
    ok(checked > 3, `only ${checked} crabs were walking`)
  })

  test('places both the shore crabs and the hermit crabs', () => {
    const kinds = new Set(shoreCrabs(NOW, 0, 300).map(placed => placed.mesh))
    ok(kinds.has('crab'))
    ok(kinds.has('hermitCrab'))
  })

  /**
   * A crab scuttles and then stops, so a stretch of shore holds some of each
   * at any one moment.
   */
  test('has some crabs moving and some still', () => {
    const doings = new Set(shoreCrabs(NOW, 0, 600).map(placed => placed.doing))
    ok(doings.has('resting'))
    ok(doings.has(null))
  })
})

describe('coconutCrabs', () => {
  /** A coconut crab lives among the palms, which grow in the strand. */
  test('keeps every crab among the palms', () => {
    for (const placed of coconutCrabs(NOW, 0, 900)) {
      ok(placed.x > PALM_STRAND[0] - 3, `a coconut crab was at ${placed.x}`)
      ok(placed.x < PALM_STRAND[1] + 3, `a coconut crab was at ${placed.x}`)
    }
  })

  /**
   * One shelters by day and this plane's Sun never sets, so a stretch of
   * strand holds few of them. The count is a ceiling on how many a viewer
   * meets, not a reference value: it may fall without the rule breaking.
   */
  test('places few of them', () => {
    ok(coconutCrabs(NOW, 0, 900).length < 12)
  })

  /**
   * A coconut crab moves slowly and stands still for long stretches, which is
   * what something walking with its skeleton outside does.
   */
  test('has some crabs still', () => {
    ok(coconutCrabs(NOW, 0, 2000).some(placed => placed.doing === 'resting'))
  })
})

describe('herd', () => {
  /**
   * Salt spray kills what a deer eats, so a herd stands inland of the tree
   * line rather than on the shore. The sea begins 80 m east, and the green
   * has faded out well before it.
   */
  test('puts no deer by the sea', () => {
    for (const placed of herd(NOW, 40, 0, 2000)) {
      ok(placed.x < 0, `a deer stood at ${placed.x}, within sight of the sea`)
    }
  })

  /** A herd stands on grass, because grass is what it is there to eat. */
  test('stands every deer on grass', () => {
    for (const placed of herd(NOW, -1200, 400, 900)) {
      ok(meadow(placed.x, placed.z) > 0.2, `a deer stood where the grass was ${meadow(placed.x, placed.z)}`)
    }
  })

  /** The trees are behind a grazing herd rather than over it. */
  test('keeps the herds out of the wood', () => {
    for (const placed of herd(NOW, -1200, 400, 900)) {
      ok(forest(placed.x, placed.z) < 0, `a deer stood ${forest(placed.x, placed.z)} inside the wood`)
    }
  })

  /** Some of a herd is lying down at any moment, and the rest has its head down. */
  test('has some deer resting and some grazing', () => {
    const doings = new Set(herd(NOW, -1200, 400, 900).map(placed => placed.doing))
    ok(doings.has('resting'))
    ok(doings.has('grazing'))
  })

  /** A resting deer is drawn lying down, which is its own mesh. */
  test('draws a resting deer lying down', () => {
    for (const placed of herd(NOW, -1200, 400, 900)) {
      strictEqual(placed.doing === 'resting', placed.mesh === 'deerResting')
    }
  })

  /** A stag keeps its head up while the rest of the herd grazes. */
  test('gives a herd a stag', () => {
    ok(herd(NOW, -1200, 400, 900).some(placed => placed.mesh === 'stag'))
  })
})

describe('perchIn', () => {
  /**
   * A bird perches in a tree a viewer can see. The test compares the perch
   * with the wood's own placement rather than with a stored position, so it
   * fails if the two ever stop describing one tree.
   */
  test('perches in the tree the wood draws', () => {
    let found = 0
    for (let cellX = -80; cellX < -40; cellX++) {
      for (let cellZ = 60; cellZ < 80; cellZ++) {
        const tree = plantAt(WOOD_TREES, cellX, cellZ)
        const perch = perchIn(cellX, cellZ)
        if (!tree) {
          strictEqual(perch, null)
          continue
        }
        ok(perch)
        strictEqual(perch.z, tree.z)
        ok(Math.abs(perch.x - tree.x) < tree.size, 'the perch left its own tree')
        ok(perch.y > 0, 'the perch was at or below the ground')
        found++
      }
    }
    ok(found > 0, 'no tree was found to perch in')
  })

  /** A cell of the plain holds no tree, so there is nothing to perch in. */
  test('answers nothing where no tree grows', () => {
    strictEqual(perchIn(0, 0), null)
  })
})

describe('perchers', () => {
  test('puts birds in the wood', () => {
    ok(perchers(NOW, -540, 640, 180).length > 0)
  })

  /** A bird in a tree is above the ground, not on it. */
  test('keeps every bird off the ground', () => {
    for (const placed of perchers(NOW, -540, 640, 180)) {
      ok(placed.y > 1, `a ${placed.mesh} sat at ${placed.y} m`)
    }
  })

  /**
   * A bird that is only visiting is away for most of its round, so the count
   * of birds in one stretch of wood falls and rises rather than holding
   * steady as the birds that stay would.
   */
  test('draws fewer birds while the visitors are away', () => {
    const counts = []
    for (let at = 0; at < 260; at += 6) {
      counts.push(perchers(at, -540, 640, 180).length)
    }
    ok(Math.min(...counts) < Math.max(...counts), 'the count never changed')
  })

  /** Nothing is placed further off than the caller asked for. */
  test('places nothing beyond its reach', () => {
    for (const placed of perchers(NOW, -540, 640, 120)) {
      ok(Math.hypot(placed.x + 540, placed.z - 640) <= 140)
    }
  })

  /**
   * A visiting bird is drawn flying in and out rather than appearing on the
   * branch. While it is off the branch it is above every perch near it, its
   * own tree's included, which is what fails if it is left at branch height.
   */
  test('lifts a visiting bird above the perches around it', () => {
    const perches = []
    for (let cellX = -80; cellX < -40; cellX++) {
      for (let cellZ = 50; cellZ < 90; cellZ++) {
        const perch = perchIn(cellX, cellZ)
        if (perch) {
          perches.push(perch)
        }
      }
    }
    let flying = 0
    for (let at = 0; at < 120; at += 1.5) {
      for (const placed of perchers(at, -540, 640, 180)) {
        if (placed.doing !== null) {
          continue
        }
        const near = perches.filter(perch => Math.hypot(perch.x - placed.x, perch.z - placed.z) < 20)
        if (near.length > 0 && near.every(perch => placed.y > perch.y + 2)) {
          flying++
        }
      }
    }
    ok(flying > 0, 'no visiting bird was ever above the perches around it')
  })

  /**
   * A bird that is only visiting is drawn flying while it is off the branch,
   * so that it is seen to arrive and to leave.
   */
  test('names a bird as perching only once it is on the branch', () => {
    const seen = new Set<string | null>()
    for (let at = 0; at < 120; at += 1.5) {
      for (const placed of perchers(at, -540, 640, 180)) {
        seen.add(placed.doing)
      }
    }
    ok(seen.has('perching'))
    ok(seen.has(null))
  })
})

describe('foragers', () => {
  /** Each bird sets out from inside the wood, which is where it shelters. */
  test('sends birds out from the wood', () => {
    const list = foragers(NOW, -540, 640, 700)
    ok(list.length > 0)
  })

  /** A bird out over the grass is flying, so it is drawn off the ground. */
  test('keeps every bird in the air', () => {
    for (const placed of foragers(NOW, -540, 640, 700)) {
      ok(placed.y > 1, `a ${placed.mesh} flew at ${placed.y} m`)
    }
  })

  /**
   * Nothing is drawn while a bird is in the canopy, so the count falls and
   * rises over a round rather than holding steady.
   */
  test('draws fewer birds while some are inside the wood', () => {
    const counts = []
    for (let at = 0; at < 200; at += 7) {
      counts.push(foragers(at, -540, 640, 700).length)
    }
    ok(Math.min(...counts) < Math.max(...counts))
  })

  /** A bird faces the way it flies rather than holding one heading. */
  test('turns the birds as they go round', () => {
    const headings = new Set<number>()
    for (let at = 0; at < 60; at += 3) {
      for (const placed of foragers(at, -540, 640, 700)) {
        headings.add(Math.round(placed.yaw * 10))
      }
    }
    ok(headings.size > 5, `the birds took only ${headings.size} headings`)
  })
})
