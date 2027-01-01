import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { bend, fall, pick, project } from '../src/projection.ts'
import { L, view } from '../src/camera.ts'
import { EARTH_RADIUS, ONE_GRAVITY_TURN } from '../src/constants.ts'
import type { Vec3 } from '../src/math.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'
import { FIXTURES } from '../src/world.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup): Sandbox => Object.assign(initial(), fields)

const near = (a: number, b: number, within = 1e-9): boolean => Math.abs(a - b) < within

describe('project under straight light', () => {
  /**
   * The focus point is what the camera looks at, so it lands in the middle of
   * the frame whatever the camera is doing.
   */
  test('puts the focus point at the middle of the frame', () => {
    for (const state of [
      sandbox({ b: 0, h: 1.7, yaw: 20, pitch: -8 }),
      sandbox({ b: 0.4, D: 70, Fy: 3, yaw: 20, pitch: -8 }),
    ]) {
      const v = view(state)
      const p = project(state, v, v.F, false)
      ok(p !== null)
      ok(near(p[0], 0), `across: ${p[0]}`)
      ok(near(p[1], 0), `up: ${p[1]}`)
    }
  })

  /** Half a frame up is where the top edge is, which is what `half` means. */
  test('puts a point half a frame above the focus point at the top edge', () => {
    const state = sandbox({ b: 0, h: 10, yaw: 0, pitch: 0 })
    const v = view(state)
    const up: Vec3 = [v.F[0] + v.u[0] * v.half, v.F[1] + v.u[1] * v.half, v.F[2] + v.u[2] * v.half]
    const p = project(state, v, up, false)
    ok(p !== null)
    ok(near(p[1], 1), `up: ${p[1]}`)
  })

  /** Nothing behind the camera has a sight line to the frame. */
  test('reports nothing for a point behind the camera', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: 0 })
    const v = view(state)
    strictEqual(project(state, v, [0, 1.7, -1000], false), null)
  })

  /**
   * In parallel projection distance no longer changes size, so a point moved
   * along the view stays where it was on the frame.
   */
  test('ignores distance in parallel projection', () => {
    const state = sandbox({ b: 1, D: 70, Fy: 0, yaw: 0, pitch: -35.264 })
    const v = view(state)
    const at: Vec3 = [10, 0, 20]
    const first = project(state, v, at, false)
    const further: Vec3 = [at[0] + v.f[0] * 5000, at[1] + v.f[1] * 5000, at[2] + v.f[2] * 5000]
    const second = project(state, v, further, false)
    ok(first !== null && second !== null)
    ok(near(first[0], second[0], 1e-6), `across: ${first[0]} then ${second[0]}`)
    ok(near(first[1], second[1], 1e-6), `up: ${first[1]} then ${second[1]}`)
  })
})

describe('project under falling light', () => {
  /**
   * Every falling sight line leaves the eye, so a point is replaced by a proxy
   * one half-frame-metre out along the direction the light arrives from, and
   * the ordinary projection then handles it.
   */
  test('places a point ahead of a standing eye', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: 0, g: 1 })
    const p = project(state, view(state), [0, 0, 1e6], false)
    ok(p !== null)
    ok(Math.abs(p[0]) < 1e-9, `across: ${p[0]}`)
  })

  /** From under the ground the far half of the arc is behind the ceiling. */
  test('reports nothing for a point behind the ceiling', () => {
    const state = sandbox({ b: 0, h: -6, yaw: 0, pitch: 0, g: 1 })
    strictEqual(project(state, view(state), [0, -1e12, 1e12], false), null)
  })

  /** A retreated camera has no single eye, so the sight line is searched for. */
  test('places a point for a retreated camera', () => {
    const state = sandbox({ b: 0.5, D: 4000, Fy: 0, yaw: 0, pitch: 20, g: 1e6 })
    const p = project(state, view(state), [0, 0, 1e6], false)
    ok(p !== null)
    ok(Math.abs(p[0]) < 1e-9, `across: ${p[0]}`)
  })
})

describe('project on the round Earth', () => {
  /**
   * The ball is drawn by dropping each point by how far the surface curves
   * away, so a point on the ground far off sits lower than the plane's would.
   */
  test('drops a far point by the curve of the surface', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: 0 })
    const v = view(state)
    const at: Vec3 = [0, 0, 20000]
    const flat = project(state, v, at, false)
    const curved = project(state, v, at, true)
    ok(flat !== null && curved !== null)
    ok(curved[1] < flat[1], `${curved[1]} is not below ${flat[1]}`)
    // 20 km out the surface has dropped about 31 m.
    const drop = (20000 * 20000) / (2 * EARTH_RADIUS)
    ok(drop > 31 && drop < 32, `the drop is ${drop}`)
  })
})

describe('fall', () => {
  const g = ONE_GRAVITY_TURN

  /** Light leaving level from a height comes down, so there is a distance to report. */
  test('reports where a level sight line meets the ground', () => {
    const o = fall([0, 1.7, 0], [0, 0, 1], g, false)
    ok(o !== null)
    ok(o.t > 0, `distance ${o.t}`)
    strictEqual(o.T, 0)
    strictEqual(o.m, 1)
  })

  /**
   * Straight up has no horizontal direction to fall along, and the horizontal
   * floor is what keeps the arithmetic from dividing by zero.
   */
  test('measures straight up against the horizontal floor', () => {
    const o = fall([0, 1.7, 0], [0, 1, 0], g, false)
    ok(o !== null)
    strictEqual(o.m, 1e-4)
  })

  /** Below the depth light cannot climb from there is no arc to report. */
  test('reports nothing from below the depth light cannot climb from', () => {
    strictEqual(fall([0, -2 * g, 0], [0, 0, 1], g, false), null)
  })

  /** Looking down from a height, the near crossing is where the ground is met. */
  test('reports the nearer crossing looking down', () => {
    const steep = fall([0, 1000, 0], [0, -1, 1], g, false)
    const level = fall([0, 1000, 0], [0, 0, 1], g, false)
    ok(steep !== null && level !== null)
    ok(steep.t < level.t, `${steep.t} is not nearer than ${level.t}`)
  })

  /**
   * From under the ground the sight line is inside the arc, so the crossing
   * asked for is the one it rose out of rather than the one ahead.
   */
  test('reports the crossing behind when asked for the low one', () => {
    const high = fall([0, 50, 0], [0, 0, 1], g, false)
    const low = fall([0, 50, 0], [0, 0, 1], g, true)
    ok(high !== null && low !== null)
    strictEqual(low.t, high.up)
    ok(low.t <= 0, `the near crossing is at ${low.t}`)
  })
})

describe('bend', () => {
  /**
   * `bend` answers the opposite question to `project`: which sight line passes
   * through a point. Putting a point on a known sight line and asking where it
   * lands is what checks the bisection.
   */
  test('finds the sight line a point on the ground sits on', () => {
    const state = sandbox({ b: 1, D: 4000, Fy: 0, yaw: 0, pitch: -20, g: 1e5 })
    const v = view(state)
    const g = L(state)
    const o = fall(v.start, v.f, g, false)
    ok(o !== null)
    const at: Vec3 = [v.start[0] + (v.f[0] / o.m) * o.t, 0, v.start[2] + (v.f[2] / o.m) * o.t]
    const p = bend(v, at[0], at[1], at[2], g)
    ok(p !== null)
    ok(near(p[0], 0, 1e-6), `across: ${p[0]}`)
    ok(near(p[1], 0, 1e-6), `up: ${p[1]}`)
  })

  /** Nothing behind the camera has a bent sight line to the frame either. */
  test('reports nothing for a point behind the camera', () => {
    const state = sandbox({ b: 0.5, D: 4000, Fy: 0, yaw: 0, pitch: 20, g: 1e5 })
    strictEqual(bend(view(state), 0, 0, -1e12, L(state)), null)
  })

  /** A sight line that leaves going down turns the search the other way round. */
  test('finds the sight line of a point below a view that looks down', () => {
    const state = sandbox({ b: 0.5, D: 4000, Fy: 0, yaw: 0, pitch: -20, g: 1e6 })
    const p = bend(view(state), 0, 0, 1e6, L(state))
    ok(p !== null)
    ok(Number.isFinite(p[0]) && Number.isFinite(p[1]), `${p[0]}, ${p[1]}`)
  })

  /** Past the search limit a label is no longer worth placing. */
  test('reports nothing outside the frame it was asked to search', () => {
    const state = sandbox({ b: 1, D: 4000, Fy: 0, yaw: 0, pitch: -20, g: 1e5 })
    const v = view(state)
    strictEqual(bend(v, 0, 0, -1e9, L(state), 1), null)
  })
})

describe('pick', () => {
  /** Looking down at the plane, the crosshair is on the ground. */
  test('finds the ground under a level view from a standing eye', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: -5 })
    const k = pick(state, view(state), false, FIXTURES)
    strictEqual(k.what, 'ground')
    ok(k.t > 0, `distance ${k.t}`)
  })

  /** Past 80 m east the ground is sea, which the readout says instead. */
  test('calls the ground sea past the shore', () => {
    const state = sandbox({ b: 0, x: 500, h: 1.7, yaw: 0, pitch: -5 })
    const k = pick(state, view(state), false, FIXTURES)
    strictEqual(k.what, 'sea')
  })

  /** Looking up from above the plane there is nothing but sky to find. */
  test('finds nothing looking up from a standing eye', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: 30 })
    const k = pick(state, view(state), false, FIXTURES)
    strictEqual(k.what, null)
  })

  /** From below, the ground is a ceiling, and the crosshair says which side. */
  test('names the underside from below the ground', () => {
    const state = sandbox({ b: 0, h: -6, yaw: 0, pitch: 7 })
    const k = pick(state, view(state), false, FIXTURES)
    strictEqual(k.what, 'ground')
    strictEqual(k.under, true)
  })

  /**
   * The harbour is drawn as one mesh, so without a box for each of its parts
   * the crosshair names the ground or the sea wherever it is aimed there.
   * Each case stands where a reader would and aims at one part, and pins how
   * far off it is as well as what it is called, since the parts sit in a row
   * and a box of the wrong size is still hit by a sight line down that row.
   */
  test('names each part of the dock it is aimed at, and says how far', () => {
    for (const [what, away, fields] of [
      // The quay from the apron, from further back along it, and from the
      // sea, which together pin its length, its height and its seaward edge.
      ['quay', 9.6, { x: 120, z: 125, yaw: 20, pitch: -4 }],
      ['quay', 34.02, { x: 120, z: 100, yaw: 0, pitch: -2 }],
      ['quay', 29.13, { x: 140, z: 175, yaw: 185, pitch: -2 }],
      // Each crane in turn, and one from high up, which pins the mast.
      ['gantryCrane', 42.58, { x: 120, z: 125, yaw: 80, pitch: 15 }],
      ['gantryCrane', 23.9, { x: 150, z: 125, yaw: 35, pitch: 40 }],
      ['gantryCrane', 23.67, { x: 208, z: 110, yaw: 0, pitch: 30 }],
      // The shed's wall and its roof.
      ['slipwayShed', 13.43, { x: 72, z: 122, yaw: 240, pitch: -4 }],
      ['slipwayShed', 11.9, { x: 72, z: 122, yaw: 265, pitch: 12 }],
      // The containers from three sides, which pin the stack's whole footprint.
      ['containerStack', 14.15, { x: 62, z: 185, yaw: 170, pitch: -4 }],
      ['containerStack', 22.93, { x: 90, z: 158, yaw: 270, pitch: -3 }],
      ['containerStack', 16.11, { x: 62, z: 130, yaw: 0, pitch: -2 }],
    ] as const) {
      const state = sandbox({ b: 0, h: 1.7, ...fields })
      const k = pick(state, view(state), false, FIXTURES)
      strictEqual(k.what, what, `from ${fields.x}, ${fields.z} at ${fields.yaw}°`)
      ok(Math.abs(k.t - away) < 0.01, `${what} read ${k.t} away rather than ${away}`)
    }
  })

  /** On Earth the ball is what a sight line meets, and it has a far side. */
  test('finds the ball on the round Earth', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: -5, world: 1 })
    const k = pick(state, view(state), true, FIXTURES)
    strictEqual(k.what, 'ground')
  })

  /**
   * The first fixture is a person 8 m out on a bearing of -13 degrees, so
   * aiming along that bearing finds them rather than the ground behind.
   */
  test('finds a fixture the crosshair is on', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: -13, pitch: -1 })
    const k = pick(state, view(state), false, FIXTURES)
    strictEqual(k.what, 'person')
    ok(k.t > 7 && k.t < 9, `distance ${k.t}`)
  })

  /**
   * Everyone on the plane is 1.7 m tall, as the viewer is, so a level sight
   * line from a standing eye grazes the top of every head and meets neither
   * them nor the ground. This is the sandbox's first claim, and the readout
   * says 'Looking along the plane' for it.
   */
  test('finds nothing along a level view from a standing eye', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: -13, pitch: 0 })
    const k = pick(state, view(state), false, FIXTURES)
    strictEqual(k.what, null)
  })

  /** A fixture is found under falling light as it is under straight light. */
  test('finds a fixture under falling light', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: -13, pitch: -1, g: 1e8 })
    const k = pick(state, view(state), false, FIXTURES)
    strictEqual(k.what, 'person')
    ok(k.t > 7 && k.t < 9, `distance ${k.t}`)
  })

  /** Under falling light a level view from the eye still comes down somewhere. */
  test('finds the ground under falling light', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: 0, g: 1 })
    const k = pick(state, view(state), false, FIXTURES)
    strictEqual(k.what, 'ground')
    ok(k.t > 0, `distance ${k.t}`)
  })

  /**
   * How much the light of what the crosshair found is shifted. Straight light
   * shifts nothing, so the ratio is exactly one.
   */
  test('reports no shift under straight light', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: -5 })
    strictEqual(pick(state, view(state), false, FIXTURES).s, 1)
  })

  test('reports a shift under falling light', () => {
    const state = sandbox({ b: 0, h: 400, yaw: 0, pitch: -5, g: 1e6 })
    const k = pick(state, view(state), false, FIXTURES)
    ok(k.s !== 1, `the ratio is ${k.s}`)
  })
})

describe('what the crosshair aims at under falling light', () => {
  /**
   * A fixture the light passes over is not what the crosshair is on, even
   * where the straight line to it would have crossed its box. The viewer
   * stands by the railway looking a little up, under gravity weak enough
   * that the light rises over a figure ahead and comes down on the sea.
   */
  test('passes over a fixture the light path clears', () => {
    const state = sandbox({ g: 1e-4, h: 0.5, pitch: 1, yaw: 45, x: -6, z: 159, b: 0 })
    strictEqual(pick(state, view(state), false, FIXTURES).what, 'sea')
  })

  /**
   * From above the plane every falling sight line comes back down to it, so
   * the crosshair always has a ground to report, whichever way it is turned.
   * The fixtures are only ever tested against a sight line that has one.
   */
  test('always finds the ground from above the plane', () => {
    for (const g of [1e-3, 1, 1e3]) {
      for (const pitch of [-89, -45, 0, 45, 89]) {
        for (const h of [0.5, 1.7, 1e3, 1e6]) {
          const state = sandbox({ g, h, pitch, yaw: 30, b: 0 })
          const v = view(state)
          ok(fall(v.start, v.f, L(state), v.start[1] < 0), `g ${g}, pitch ${pitch}, height ${h} found no ground`)
        }
      }
    }
  })
})
