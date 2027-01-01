import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { basis, H, L, latch, setB, unlatch, view } from '../src/camera.ts'
import { ONE_GRAVITY_TURN } from '../src/constants.ts'
import { dot3, type Vec3 } from '../src/math.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup): Sandbox => Object.assign(initial(), fields)

const near = (a: number, b: number, within = 1e-9): boolean => Math.abs(a - b) < within

/** Compare two directions without minding which zero is signed. */
const sameWay = (a: Vec3, b: Vec3): boolean => a.every((q, i) => near(q, b[i]))

describe('basis', () => {
  test('looks north at a yaw of zero', () => {
    const { f, r, u } = basis(sandbox({ yaw: 0, pitch: 0 }))
    ok(sameWay(f, [0, 0, 1]), `forward: ${f.join()}`)
    ok(sameWay(r, [1, 0, 0]), `right: ${r.join()}`)
    ok(sameWay(u, [0, 1, 0]), `up: ${u.join()}`)
  })

  test('looks east at a yaw of 90 degrees', () => {
    const { f } = basis(sandbox({ yaw: 90, pitch: 0 }))
    ok(near(f[0], 1))
    ok(near(f[2], 0))
  })

  /**
   * The edge-on view and the readout both test the pitch against zero, so
   * level has to be exactly level rather than the 6e-17 that `sin` gives for
   * 180 degrees.
   */
  test('is exactly level at a pitch of zero', () => {
    for (const yaw of [0, 45, 90, 180, 270]) {
      strictEqual(basis(sandbox({ yaw, pitch: 0 })).f[1], 0)
    }
  })

  test('is three unit directions at right angles', () => {
    for (const [yaw, pitch] of [
      [0, 0],
      [37, -22],
      [180, 74],
      [-95, -89],
    ]) {
      const { f, r, u } = basis(sandbox({ yaw, pitch }))
      ok(near(Math.hypot(...f), 1), `f at ${yaw},${pitch}`)
      ok(near(Math.hypot(...r), 1), `r at ${yaw},${pitch}`)
      ok(near(Math.hypot(...u), 1), `u at ${yaw},${pitch}`)
      ok(near(dot3(f, r), 0), `f·r at ${yaw},${pitch}`)
      ok(near(dot3(f, u), 0), `f·u at ${yaw},${pitch}`)
      ok(near(dot3(r, u), 0), `r·u at ${yaw},${pitch}`)
    }
  })

  /** Right stays level however the view is pitched, so the frame never rolls. */
  test('keeps right level at any pitch', () => {
    for (const pitch of [-90, -35, 0, 48, 90]) {
      strictEqual(basis(sandbox({ yaw: 31, pitch })).r[1], 0)
    }
  })
})

describe('L', () => {
  test('reports no turn where there is no gravity', () => {
    strictEqual(L(sandbox({ g: 0 })), 0)
  })

  /** At one standard gravity light turns back over c² / 9.80665 metres. */
  test('turns back over one gravity turn at one standard gravity', () => {
    strictEqual(L(sandbox({ g: 1 })), ONE_GRAVITY_TURN)
    strictEqual(L(sandbox({ g: 2 })), ONE_GRAVITY_TURN / 2)
  })

  /**
   * The falling-light paths are the plane's own geometry, so Earth's pane is
   * always given straight light however the slider stands.
   */
  test('reports no turn on Earth', () => {
    strictEqual(L(sandbox({ g: 1, world: 1 })), 0)
  })
})

describe('H', () => {
  test('leaves the height alone where light travels straight', () => {
    strictEqual(H(sandbox({ h: -1000, g: 0 })), -1000)
  })

  /**
   * Below a depth of L light can never climb back up, so the viewer is held
   * just short of it rather than sent where nothing can be seen.
   */
  test('holds the viewer just short of the depth light cannot climb from', () => {
    const state = sandbox({ h: -1e30, g: 1 })
    strictEqual(H(state), -0.95 * ONE_GRAVITY_TURN)
  })

  test('leaves a depth above that alone', () => {
    strictEqual(H(sandbox({ h: -10, g: 1 })), -10)
  })
})

describe('view with a standing eye', () => {
  test('puts the sight lines at the eye', () => {
    const v = view(sandbox({ b: 0, h: 1.7 }))
    deepStrictEqual(v.start, [0, 1.7, 0])
    deepStrictEqual(v.eye, [0, 1.7, 0])
  })

  /**
   * The focus point is one camera distance ahead, and the camera distance is
   * the height, so the frame grows with it and a step does not change what is
   * in view.
   */
  test('puts the focus point one camera distance ahead', () => {
    const v = view(sandbox({ b: 0, h: 20, yaw: 0, pitch: 0 }))
    strictEqual(v.D, 20)
    strictEqual(v.k, 1 / 20)
    ok(near(v.F[1], 20))
    ok(near(v.F[2], 20))
  })

  /** Close to the ground the camera distance has a floor, or the frame vanishes. */
  test('keeps a camera distance of at least a metre', () => {
    strictEqual(view(sandbox({ b: 0, h: 0.05 })).D, 1)
  })

  /** Sight lines leave one point, so none of them starts apart from the rest. */
  test('starts every falling sight line at one point', () => {
    strictEqual(view(sandbox({ b: 0 })).G, 0)
  })
})

describe('view with a retreated camera', () => {
  test('puts the focus point on the axis at its own height', () => {
    const v = view(sandbox({ b: 0.5, D: 70, Fy: 3 }))
    deepStrictEqual(v.F, [0, 3, 0])
  })

  /**
   * `b` at 1 is parallel projection exactly: one over the camera distance is
   * zero, and sight lines start side by side rather than at a point.
   */
  test('is parallel projection exactly at b of 1', () => {
    const v = view(sandbox({ b: 1, D: 70, Fy: 0 }))
    strictEqual(v.k, 0)
    strictEqual(v.G, 1)
  })

  test('has no point far enough back to be the camera in parallel projection', () => {
    strictEqual(view(sandbox({ b: 1, D: 70 })).lm, -1e30)
  })

  /** Between the two the camera sits one over k back along the sight line. */
  test('puts the camera behind the frame as it retreats', () => {
    const v = view(sandbox({ b: 0.5, D: 70, Fy: 0, yaw: 0, pitch: 0 }))
    ok(v.k > 0)
    strictEqual(v.lm, 70 - 1 / v.k)
    ok(v.lm < 0)
  })

  /**
   * Under falling light the sight lines do not meet at a camera, so the eye
   * the air and the sphere of view use is where they start instead.
   */
  test('puts the eye where the sight lines start under falling light', () => {
    const v = view(sandbox({ b: 0.5, D: 70, Fy: 0, g: 1, yaw: 0, pitch: -20 }))
    ok(near(v.eye[0], v.start[0]))
    ok(near(v.eye[2], v.start[2]))
  })

  test('puts the eye at the camera under straight light', () => {
    const state = sandbox({ b: 0.5, D: 70, Fy: 0, yaw: 0, pitch: -20 })
    const v = view(state)
    const { f } = basis(state)
    ok(near(v.eye[2], -f[2] / v.k))
  })

  /** The eye is kept clear of the ground plane, as a standing one is. */
  test('keeps the eye clear of the ground', () => {
    const v = view(sandbox({ b: 1, D: 70, Fy: 0, yaw: 0, pitch: 0 }))
    strictEqual(v.eye[1], 0.05)
  })
})

describe('latch and unlatch', () => {
  /** Retreating and returning should leave the viewer where they were. */
  test('return the viewer to where they stood', () => {
    const state = sandbox({ x: 12, z: -40, h: 30, yaw: 25, pitch: -18 })
    const before = { ...state }
    latch(state)
    state.b = 0.4
    unlatch(state)
    ok(near(state.x, before.x, 1e-6), `x: ${state.x}`)
    ok(near(state.z, before.z, 1e-6), `z: ${state.z}`)
    ok(near(state.h, before.h, 1e-6), `h: ${state.h}`)
    strictEqual(state.b, 0)
  })

  test('leave a camera that has already retreated alone', () => {
    const state = sandbox({ b: 0.5, D: 70, x: 5 })
    latch(state)
    strictEqual(state.x, 5)
    strictEqual(state.D, 70)
  })

  /**
   * Looking up from above the plane there is nothing ahead to aim at, so the
   * view is levelled rather than the focus point put behind the viewer.
   */
  test('level a view that points away from the plane', () => {
    const state = sandbox({ h: 100, pitch: 30 })
    latch(state)
    strictEqual(state.pitch, 0)
  })

  test('leave a view that points at the plane alone', () => {
    const state = sandbox({ h: 100, pitch: -30 })
    latch(state)
    strictEqual(state.pitch, -30)
  })

  /**
   * Under falling light looking up from above the ground does meet it again,
   * so the view is not levelled there.
   */
  test('leave a view up into falling light alone', () => {
    const state = sandbox({ h: 100, pitch: 30, g: 1 })
    latch(state)
    strictEqual(state.pitch, 30)
  })

  /**
   * Looking down at the ground puts the focus point on it, and exactly on it,
   * since the edge-on view and the readout both test the height against zero.
   *
   * A pitch of -1.4326 degrees from 1,000 m up is where the camera distance
   * meets its own clamp, and the arithmetic there leaves 1.1e-13 rather than
   * zero; the guard is what rounds that away.
   */
  test('put a focus point close to the ground exactly on it', () => {
    for (const pitch of [-45, -30, -1.4326]) {
      const state = sandbox({ h: 1000, pitch })
      latch(state)
      strictEqual(state.Fy, 0, `at a pitch of ${pitch}`)
    }
  })

  /** Looking level from a height keeps the focus point at that height. */
  test('keep a level focus point at the height it was', () => {
    const state = sandbox({ h: 1000, pitch: 0 })
    latch(state)
    strictEqual(state.Fy, 1000)
  })

  test('hold the height the slider reaches when returning', () => {
    const state = sandbox({ b: 1, D: 1e26, Fy: 0, yaw: 0, pitch: -45 })
    unlatch(state)
    strictEqual(state.h, 3e7)
  })
})

describe('setB', () => {
  test('latches on the way off the eye', () => {
    const state = sandbox({ h: 50, pitch: -20 })
    setB(state, 0.3)
    strictEqual(state.b, 0.3)
    ok(state.D > 0)
  })

  test('unlatches on the way back to the eye', () => {
    const state = sandbox({ h: 50, pitch: -20 })
    setB(state, 0.3)
    setB(state, 0)
    strictEqual(state.b, 0)
  })

  test('moves between two retreated positions without latching again', () => {
    const state = sandbox({ h: 50, pitch: -20 })
    setB(state, 0.3)
    const was = state.D
    setB(state, 0.8)
    strictEqual(state.b, 0.8)
    strictEqual(state.D, was)
  })

  test('holds the slider between its ends', () => {
    const state = sandbox({ b: 0.5, D: 70 })
    setB(state, 4)
    strictEqual(state.b, 1)
    setB(state, -4)
    strictEqual(state.b, 0)
  })
})
