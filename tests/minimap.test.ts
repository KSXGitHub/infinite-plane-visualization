import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { EN } from '../src/i18n/en.ts'
import {
  bandWidth,
  clash,
  drawMinimap,
  halfAngle,
  type MapView,
  onMap,
  onScreen,
  reachFor,
  runs,
} from '../src/minimap.ts'
import { regionAt } from '../src/places.ts'
import { initial, type Sandbox } from '../src/state.ts'
import { Recorder } from './recorder.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Partial<Sandbox> = {}): Sandbox => Object.assign(initial(), fields)

/** A map 200 px across reaching 100 m, so that one metre is one pixel. */
const METRE: MapView = { x: 0, z: 0, reach: 100, size: 200 }

/** Draw the map for a sandbox, and hand back what the pen was asked to do. */
const draw = (fields: Partial<Sandbox> = {}): Recorder => {
  const pen = new Recorder()
  drawMinimap(pen, EN, sandbox(fields), { size: 160, aspect: 1.5, dpr: 2 })
  return pen
}

describe('reachFor', () => {
  test('reaches furthest from the highest eye and least from the ground', () => {
    ok(reachFor(0) < reachFor(1.7))
    ok(reachFor(1.7) < reachFor(900))
    ok(reachFor(900) < reachFor(3e7))
  })

  /** Below the plane the viewer sees as far as the same height above it. */
  test('reaches the same distance above and below the ground', () => {
    strictEqual(reachFor(-400), reachFor(400))
  })

  /** Without the cap the map would reach further than the sandbox's furthest star. */
  test('stops growing once it reaches a quarter of Earth', () => {
    strictEqual(reachFor(1e20), reachFor(1e30))
  })
})

describe('onMap', () => {
  test('puts the viewer in the middle', () => {
    deepStrictEqual(onMap(METRE, 0, 0), [100, 100])
  })

  /** North is up and east is right, which is what lets the map carry one mark. */
  test('draws north up and east right', () => {
    deepStrictEqual(onMap(METRE, 0, 40), [100, 60])
    deepStrictEqual(onMap(METRE, 40, 0), [140, 100])
  })

  test('scales by how far the map reaches', () => {
    deepStrictEqual(onMap({ ...METRE, reach: 200 }, 0, 40), [100, 80])
  })

  test('follows the viewer', () => {
    deepStrictEqual(onMap({ ...METRE, x: 30, z: 30 }, 30, 70), [100, 60])
  })
})

describe('onScreen', () => {
  test('keeps what falls inside the map and drops what falls outside', () => {
    ok(onScreen(METRE, 90, 90))
    ok(!onScreen(METRE, 110, 0))
  })

  /** A negative margin holds a name clear of the edge it would hang over. */
  test('shrinks the map by a negative margin', () => {
    ok(onScreen(METRE, 95, 0))
    ok(!onScreen(METRE, 95, 0, -10))
  })
})

describe('halfAngle', () => {
  /** A square frame is as wide as it is tall, so it spans half the field of view each way. */
  test('gives half the field of view across a square frame', () => {
    ok(Math.abs(halfAngle(sandbox({ fov: 60 }), 1) - 30) < 1e-9)
  })

  test('spans wider across a wider frame', () => {
    ok(halfAngle(sandbox({ fov: 60 }), 2) > halfAngle(sandbox({ fov: 60 }), 1))
  })

  /** However wide the frame, a viewer never sees behind themselves. */
  test('never reaches a half turn', () => {
    ok(halfAngle(sandbox({ fov: 114 }), 40) < 90)
  })
})

describe('bandWidth', () => {
  test('widens with the frame and with how wide the frame is drawn', () => {
    const narrow = bandWidth(sandbox({ D: 1 }), 1)
    ok(bandWidth(sandbox({ D: 2 }), 1) > narrow)
    ok(bandWidth(sandbox({ D: 1 }), 2) > narrow)
  })
})

describe('clash', () => {
  test('finds boxes that share any of the map', () => {
    ok(clash([0, 0, 10, 10], [5, 5, 10, 10]))
    ok(clash([0, 0, 10, 10], [2, 2, 2, 2]))
  })

  /** Two names that only touch along an edge are both readable. */
  test('lets boxes sit edge to edge', () => {
    ok(!clash([0, 0, 10, 10], [10, 0, 10, 10]))
    ok(!clash([0, 0, 10, 10], [0, 10, 10, 10]))
  })
})

describe('runs', () => {
  /** Out at sea nothing grows, so the map paints no cover at all. */
  test('finds nothing growing on the water', () => {
    deepStrictEqual(runs({ x: 4000, z: 0, reach: 500, size: 160 }), [])
  })

  test('finds wood in the wood and meadow in the meadows', () => {
    const covers = new Set(runs({ x: -540, z: 640, reach: 900, size: 160 }).map(found => found.cover))
    ok(covers.has('sunsetWood'), 'the wood is not painted over the wood')
    ok(covers.has('greenMeadows'), 'no meadow is painted around the wood')
  })

  test('keeps every run inside the map', () => {
    for (const found of runs({ x: 0, z: 400, reach: 600, size: 160 })) {
      ok(found.x >= 0 && found.y >= 0, 'a run starts outside the map')
      ok(found.x + found.w <= 160.001 && found.y + found.h <= 160.001, 'a run runs past the map')
    }
  })

  /** What the map paints and what its caption says come from the one function. */
  test('paints what regionAt names at the middle of a cell', () => {
    const view: MapView = { x: 0, z: 400, reach: 600, size: 160 }
    const cells = Math.round(view.size / 4)
    const wide = view.size / cells
    for (const found of runs(view)) {
      const col = Math.round(found.x / wide)
      const row = Math.round(found.y / wide)
      const x = view.x - view.reach + ((col + 0.5) * 2 * view.reach) / cells
      const z = view.z + view.reach - ((row + 0.5) * 2 * view.reach) / cells
      strictEqual(regionAt(x, z), found.cover)
    }
  })
})

/** A place and the viewer are drawn as arcs too, so the wedge is the wide one. */
const wedges = (pen: Recorder): unknown[][] => pen.of('arc').filter(([, , radius]) => Number(radius) > 100)

describe('drawMinimap', () => {
  test('writes which way is north, what the viewer stands in, and which way they face', () => {
    const written = draw({ x: 0, z: 0, yaw: 8 }).written
    ok(written.includes(EN.compassMark.north), 'the north mark is missing')
    ok(written.includes(EN.region.barePlain), 'the region the viewer stands in is missing')
    ok(written.includes(EN.compass.north), 'the way the viewer faces is missing')
  })

  test('names the sea when the viewer stands in it', () => {
    ok(draw({ x: 4000, z: 0 }).written.includes(EN.region.sunriseSea))
  })

  /** The start is under the viewer at the start, so the map names it there. */
  test('names the place the viewer starts on', () => {
    ok(draw().written.includes(EN.place.datumPoint))
  })

  test('leaves off a place the map does not reach', () => {
    ok(!draw({ x: 0, z: 0 }).written.includes(EN.place.beaconLine))
    ok(draw({ x: -160, z: 3000 }).written.includes(EN.place.beaconLine))
  })

  test('spreads a wedge from the viewer while the camera is at the eye', () => {
    strictEqual(wedges(draw({ b: 0 })).length, 1)
  })

  /** A frame a metre or two tall is thinner than a pixel of the map. */
  test('narrows the wedge to a line of sight once the camera is parallel', () => {
    const pen = draw({ b: 1, D: 1 })
    strictEqual(wedges(pen).length, 0)
    deepStrictEqual(pen.of('moveTo'), [[80, 80]])
    strictEqual(pen.of('lineTo').length, 1)
  })

  test('draws the band itself once the frame is wide enough to see', () => {
    const pen = draw({ b: 1, D: 1e4 })
    strictEqual(wedges(pen).length, 0)
    strictEqual(pen.of('lineTo').length, 3)
  })

  test('clears the whole map before drawing it', () => {
    deepStrictEqual(draw().of('clearRect'), [[0, 0, 160, 160]])
  })

  test('scales the drawing by how many device pixels a pixel is', () => {
    deepStrictEqual(draw().of('setTransform'), [[2, 0, 0, 2, 0, 0]])
  })
})
