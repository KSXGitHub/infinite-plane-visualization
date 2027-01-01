import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { EN } from '../src/i18n/en.ts'
import {
  bandWidth,
  clampZoom,
  clash,
  drawMinimap,
  type MapView,
  northAt,
  offMap,
  onMap,
  onScreen,
  PAINT,
  reachFor,
  runs,
  wedgeHalfAngle,
  ZOOM_IN,
  ZOOM_OUT,
} from '../src/minimap.ts'
import { edgeAt, type Island, ISLANDS } from '../src/islands.ts'
import { regionAt } from '../src/places.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'
import { Recorder } from './recorder.ts'
import { asDegrees } from '../src/angle.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup = {}): Sandbox => Object.assign(initial(), fields)

/** A map 200 px across reaching 100 m, so that one metre is one pixel. */
const METRE: MapView = { x: 0, z: 0, yaw: asDegrees(0), reach: 100, size: 200 }

/** Draw the map for a sandbox, and hand back what the pen was asked to do. */
const draw = (fields: Setup = {}): Recorder => {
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

describe('onMap with the map turned', () => {
  /** Ahead is up, so facing east puts the ground to the east at the top. */
  test('draws what is ahead at the top', () => {
    const [mx, my] = onMap({ ...METRE, yaw: asDegrees(90) }, 40, 0)
    ok(Math.abs(mx - 100) < 1e-9)
    ok(Math.abs(my - 60) < 1e-9)
  })

  test('draws what is behind at the bottom', () => {
    const [, my] = onMap({ ...METRE, yaw: asDegrees(90) }, -40, 0)
    ok(Math.abs(my - 140) < 1e-9)
  })

  /** Facing east puts north on the left, which is what a walker expects. */
  test('puts north on the left of a viewer facing east', () => {
    const [mx] = onMap({ ...METRE, yaw: asDegrees(90) }, 0, 40)
    ok(Math.abs(mx - 60) < 1e-9)
  })

  test('puts the viewer in the middle however the map is turned', () => {
    for (const yaw of [0, 37, 90, 180, 300]) {
      const [mx, my] = onMap({ ...METRE, yaw: asDegrees(yaw) }, 0, 0)
      ok(Math.abs(mx - 100) < 1e-9 && Math.abs(my - 100) < 1e-9, `the middle moved at yaw ${yaw}`)
    }
  })
})

describe('offMap', () => {
  test('undoes onMap however the map is turned', () => {
    for (const yaw of [0, 37, 90, 180, 300]) {
      const view = { ...METRE, x: 12, z: -34, yaw: asDegrees(yaw) }
      for (const [x, z] of [
        [0, 0],
        [40, -15],
        [-70, 60],
      ]) {
        const [mx, my] = onMap(view, x, z)
        const [back, there] = offMap(view, mx, my)
        ok(Math.abs(back - x) < 1e-9 && Math.abs(there - z) < 1e-9, `(${x}, ${z}) did not come back at yaw ${yaw}`)
      }
    }
  })
})

describe('northAt', () => {
  test('rides the rim as the map turns away from north', () => {
    const [topX, topY] = northAt(200, asDegrees(0))
    ok(Math.abs(topX - 100) < 1e-9 && topY < 100, 'north is not at the top of a map facing north')
    const [leftX, leftY] = northAt(200, asDegrees(90))
    ok(leftX < 100 && Math.abs(leftY - 100) < 1e-9, 'north is not on the left of a map facing east')
    const [, downY] = northAt(200, asDegrees(180))
    ok(downY > 100, 'north is not at the bottom of a map facing south')
  })

  test('keeps the mark inside the disc', () => {
    for (const yaw of [0, 45, 90, 137, 180, 270]) {
      const [mx, my] = northAt(200, asDegrees(yaw))
      ok(Math.hypot(mx - 100, my - 100) < 100, `the mark left the disc at yaw ${yaw}`)
    }
  })
})

describe('zoom', () => {
  test('halves what the map covers for each step in', () => {
    ok(Math.abs(reachFor(1.7, 1) * 2 - reachFor(1.7, 0)) < 1e-9)
    ok(Math.abs(reachFor(1.7, -1) / 2 - reachFor(1.7, 0)) < 1e-9)
  })

  test('goes no further than the steps it allows', () => {
    strictEqual(reachFor(1.7, ZOOM_IN + 5), reachFor(1.7, ZOOM_IN))
    strictEqual(reachFor(1.7, ZOOM_OUT - 5), reachFor(1.7, ZOOM_OUT))
  })

  test('clampZoom rounds to a step and holds it between the two ends', () => {
    strictEqual(clampZoom(1.4), 1)
    strictEqual(clampZoom(99), ZOOM_IN)
    strictEqual(clampZoom(-99), ZOOM_OUT)
  })
})

describe('onScreen', () => {
  /** The map is a disc, so a corner of its square falls outside it. */
  test('keeps what falls inside the disc and drops what falls outside', () => {
    ok(onScreen(METRE, 90, 0))
    ok(!onScreen(METRE, 110, 0))
    ok(!onScreen(METRE, 90, 90))
  })

  /** A negative margin holds a name clear of the edge it would hang over. */
  test('shrinks the map by a negative margin', () => {
    ok(onScreen(METRE, 95, 0))
    ok(!onScreen(METRE, 95, 0, -10))
  })
})

describe('wedgeHalfAngle', () => {
  /** A square frame is as wide as it is tall, so it spans half the field of view each way. */
  test('gives half the field of view across a square frame at the horizon', () => {
    ok(Math.abs(wedgeHalfAngle(sandbox({ fov: 60, pitch: 0 }), 1) - 30) < 1e-9)
  })

  test('spans wider across a wider frame', () => {
    const square = sandbox({ fov: 60, pitch: 0 })
    ok(wedgeHalfAngle(square, 2) > wedgeHalfAngle(square, 1))
  })

  /**
   * Looking down 30 degrees through a 60-degree square frame puts the bottom
   * corners of the frame 45 degrees off the heading, worked out by rotating
   * the corner ray by hand. A wedge drawn from the frame's own half-angle
   * alone would claim 30 and leave the rest of the ground in view unmarked.
   */
  test('reaches the corners of a frame tilted off the horizon', () => {
    ok(Math.abs(wedgeHalfAngle(sandbox({ fov: 60, pitch: -30 }), 1) - 45) < 1e-9)
  })

  /**
   * Light that falls brings down the rays above the horizon as surely as
   * those below it, so a frame tilted up reaches as far round as one tilted
   * down by as much.
   */
  test('treats a frame tilted up like one tilted down where light falls', () => {
    const down = wedgeHalfAngle(sandbox({ fov: 60, pitch: -20, g: 1 }), 1)
    const up = wedgeHalfAngle(sandbox({ fov: 60, pitch: 20, g: 1 }), 1)
    ok(Math.abs(down - up) < 1e-9, `down spans ${down} and up spans ${up}`)
    ok(down > wedgeHalfAngle(sandbox({ fov: 60, pitch: 0, g: 1 }), 1))
  })

  /**
   * Under straight light only the part of the frame below the horizon reaches
   * the ground, and that part sits near the middle of the frame, where the
   * rays are closest to the heading.
   */
  test('narrows where straight light leaves only the frame below the horizon', () => {
    const level = wedgeHalfAngle(sandbox({ fov: 60, pitch: 0, g: 0 }), 1)
    ok(wedgeHalfAngle(sandbox({ fov: 60, pitch: 20, g: 0 }), 1) < level)
  })

  /** Straight light above the horizon reaches the sky, so such a frame holds no ground. */
  test('gives no wedge where straight light shows only sky', () => {
    strictEqual(wedgeHalfAngle(sandbox({ fov: 60, pitch: 31, g: 0 }), 1), 0)
    ok(wedgeHalfAngle(sandbox({ fov: 60, pitch: 29, g: 0 }), 1) > 0)
  })

  /** A camera pointed far enough down has ground in every direction around it. */
  test('covers every way round for a camera pointed far enough down', () => {
    strictEqual(wedgeHalfAngle(sandbox({ fov: 60, pitch: -70 }), 1), 180)
  })

  /** However wide the frame, a viewer looking at the horizon never sees behind themselves. */
  test('never reaches a half turn from the horizon', () => {
    ok(wedgeHalfAngle(sandbox({ fov: 114, pitch: 0 }), 40) < 90)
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
    deepStrictEqual(runs({ x: 4000, z: 0, yaw: asDegrees(0), reach: 500, size: 160 }), [])
  })

  test('finds wood in the wood and meadow in the meadows', () => {
    const covers = new Set(
      runs({ x: -540, z: 640, yaw: asDegrees(0), reach: 900, size: 160 }).map(found => found.cover),
    )
    ok(covers.has('sunsetWood'), 'the wood is not painted over the wood')
    ok(covers.has('greenMeadows'), 'no meadow is painted around the wood')
  })

  test('keeps every run inside the map', () => {
    for (const found of runs({ x: 0, z: 400, yaw: asDegrees(0), reach: 600, size: 160 })) {
      ok(found.x >= 0 && found.y >= 0, 'a run starts outside the map')
      ok(found.x + found.w <= 160.001 && found.y + found.h <= 160.001, 'a run runs past the map')
    }
  })

  /** What the map paints and what its caption says come from the one function. */
  test('paints what regionAt names at the middle of a cell', () => {
    const view: MapView = { x: 0, z: 400, yaw: asDegrees(0), reach: 600, size: 160 }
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

/** How many paths the map closed, of which the wedge and the band are each one. */
const closings = (pen: Recorder): number => pen.of('closePath').length

/** A place and the viewer are drawn as arcs too, so the wedge is the wide one. */
const wedges = (pen: Recorder): unknown[][] => pen.of('arc').filter(([, , radius]) => Number(radius) > 100)

/**
 * The straight path drawn last, which is the wedge.
 *
 * The ground's sea and ways are drawn as straight paths too, and all of them
 * are drawn before the wedge, so the last one begins at the final `moveTo`.
 */
const lastPath = (pen: Recorder): unknown[][] => {
  const from = pen.calls.map(([called]) => called).lastIndexOf('moveTo')
  return pen.calls
    .slice(from)
    .filter(([called]) => called === 'moveTo' || called === 'lineTo')
    .map(([, ...args]) => args)
}

describe('the captions over the ground', () => {
  /**
   * The disc narrows away from its middle, so a caption written near the rim
   * would run out over the edge. Every one of them is held inside instead.
   */
  test('keeps every word inside the disc', () => {
    const pen = new Recorder()
    drawMinimap(pen, EN, { ...initial(), x: 0, z: 60, yaw: asDegrees(90) }, { size: 168, aspect: 1.3, dpr: 1 })
    const mid = 84
    for (const [text, left, top] of pen.of('fillText')) {
      const wide = String(text).length * 7
      const x = Number(left)
      const y = Number(top)
      for (const [cx, cy] of [
        [x, y],
        [x + wide, y],
        [x, y + 11],
        [x + wide, y + 11],
      ] as const) {
        ok(Math.hypot(cx - mid, cy - mid) <= mid, `${String(text)} runs outside the disc`)
      }
    }
  })
})

describe('a map too small for its words', () => {
  /**
   * A word wider than the disc cannot be written anywhere inside it, so it is
   * left out rather than drawn over the rim.
   */
  test('leaves out a caption the disc cannot hold', () => {
    const pen = new Recorder()
    drawMinimap(pen, EN, sandbox({ x: 0, z: 60, yaw: 90 }), { size: 40, aspect: 1.3, dpr: 1 })
    const written = new Set(pen.of('fillText').map(([text]) => String(text)))
    ok(!written.has(EN.region.greenMeadows), 'the region caption was written anyway')
    ok(!written.has(EN.compass.east), 'the facing caption was written anyway')
    ok(written.has(EN.compassMark.north), 'the north mark should still fit')
  })

  /**
   * A place name is written beside its dot only where the chord across the
   * disc at that height holds it, so the same spot names the painted square
   * on a disc of 168 pixels and names nothing at all on one of 80.
   */
  test('leaves out a place name the disc cannot hold', () => {
    const names = new Set(Object.values(EN.place))
    const placesOn = (size: number): string[] => {
      const pen = new Recorder()
      drawMinimap(pen, EN, sandbox({ x: 62, z: 120, yaw: 0 }), { size, aspect: 1.3, dpr: 1 })
      return pen
        .of('fillText')
        .map(([text]) => String(text))
        .filter(text => names.has(text))
    }
    ok(placesOn(168).includes(EN.place.paintedSquare), 'the wide disc should name the square')
    deepStrictEqual(placesOn(80), [], 'the narrow disc named a place it cannot hold')
  })
})

/** How wide the map every `draw` builds is, in pixels. */
const WIDE = 160

/** Every point a path was traced through, in the order the pen was given them. */
const traced = (pen: Recorder): readonly (readonly [number, number])[] =>
  pen.calls
    .filter(([called]) => called === 'moveTo' || called === 'lineTo')
    .map(([, x, y]) => [Number(x), Number(y)] as const)

/** Where an island's waterline falls on the map drawn for a sandbox. */
const outlineOn = (state: Sandbox, isle: Island): readonly (readonly [number, number])[] => {
  const view: MapView = { x: state.x, z: state.z, yaw: state.yaw, reach: reachFor(state.h, state.mapZoom), size: WIDE }
  return Array.from({ length: 28 }, (_, corner) => {
    const way = (2 * Math.PI * corner) / 28
    const edge = edgeAt(isle, way)
    return onMap(view, isle.x + edge * Math.sin(way), isle.z + edge * Math.cos(way))
  })
}

/** The map drawn for a sandbox, as the pen wrote it down. */
const mapAt = (state: Sandbox): Recorder => {
  const pen = new Recorder()
  drawMinimap(pen, EN, state, { size: WIDE, aspect: 1.5, dpr: 2 })
  return pen
}

/** How many corners of an island's outline the pen was asked to trace. */
const cornersDrawn = (state: Sandbox, isle: Island): number => {
  const drawn = traced(mapAt(state))
  return outlineOn(state, isle).filter(([x, y]) => drawn.some(([mx, my]) => Math.hypot(mx - x, my - y) < 0.01)).length
}

describe('drawIslands', () => {
  /**
   * The outline is read from the same waterline the island's own mesh is built
   * to, so the map draws land exactly where there is land to stand on.
   */
  test('traces the waterline of an island the map reaches', () => {
    const isle = ISLANDS[0]
    strictEqual(cornersDrawn(sandbox({ x: isle.x, z: isle.z }), isle), 28)
  })

  test('leaves off an island the map does not reach', () => {
    strictEqual(cornersDrawn(sandbox({ x: 0, z: 0 }), ISLANDS[0]), 0)
  })

  /** An island that carries a wood is drawn as the wood, and a bare one as rock. */
  test('draws a wooded island as a wood and a bare one as rock', () => {
    const wooded = ISLANDS.find(isle => isle.wood !== null)
    const bare = ISLANDS.find(isle => isle.wood === null)
    ok(wooded !== undefined && bare !== undefined)
    const over = sandbox({ x: wooded.x, z: wooded.z, h: 900 })
    strictEqual(cornersDrawn(over, wooded), 28)
    ok(mapAt(over).fills.includes(PAINT.wood), 'no wood was painted')
    ok(mapAt(sandbox({ x: bare.x, z: bare.z })).fills.includes(PAINT.rock), 'no rock was painted')
  })
})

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

  /**
   * Straight light above the horizon reaches the sky, so a camera aimed there
   * has no ground in the frame and the map draws no wedge over it.
   */
  test('draws no wedge where straight light shows only sky', () => {
    strictEqual(wedges(draw({ b: 0, g: 0, pitch: 80 })).length, 0)
    // The band is closed before it is filled, so a parallel frame holding no
    // ground closes one path fewer than the same frame aimed at the horizon.
    strictEqual(closings(draw({ b: 1, D: 1e4, g: 0, pitch: 80 })), closings(draw({ b: 1, D: 1e4, g: 0, pitch: 0 })) - 1)
  })

  /**
   * Light that falls brings the rays above the horizon back down, so the same
   * camera that shows only sky under straight light has ground in its frame
   * once the light bends.
   */
  test('draws the wedge over sky once the light falls', () => {
    strictEqual(wedges(draw({ b: 0, g: 1, pitch: 80 })).length, 1)
  })

  /** A frame a metre or two tall is thinner than a pixel of the map. */
  test('narrows the wedge to a line of sight once the camera is parallel', () => {
    const pen = draw({ b: 1, D: 1 })
    strictEqual(wedges(pen).length, 0)
    deepStrictEqual(lastPath(pen), [
      [80, 80],
      [80, 80 - 240],
    ])
  })

  test('draws the band itself once the frame is wide enough to see', () => {
    const pen = draw({ b: 1, D: 1e4 })
    strictEqual(wedges(pen).length, 0)
    // The band runs straight up the map, so its two sides share each x.
    const path = lastPath(pen)
    strictEqual(path.length, 4)
    for (const [, y] of path.slice(0, 2)) {
      strictEqual(y, 80)
    }
    for (const [, y] of path.slice(2)) {
      strictEqual(y, 80 - 240)
    }
    ok(Number(path[0][0]) < 80 && Number(path[1][0]) > 80, 'the band is not spread across the middle')
  })

  test('clears the whole map before drawing it', () => {
    deepStrictEqual(draw().of('clearRect'), [[0, 0, 160, 160]])
  })

  test('scales the drawing by how many device pixels a pixel is', () => {
    deepStrictEqual(draw().of('setTransform'), [[2, 0, 0, 2, 0, 0]])
  })
})
