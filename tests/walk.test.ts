import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { frame } from '../src/scales.ts'
import { initial, type Sandbox } from '../src/state.ts'
import { walk, zoomBy } from '../src/walk.ts'

/** How long one frame is taken to last, in seconds. */
const DT = 0.5

/** The stick at rest, which is where it is for a walk on the keys alone. */
const RESTING: readonly [number, number] = [0, 0]

const standing = (fields: Partial<Sandbox> = {}): Sandbox =>
  Object.assign(initial(), { b: 0, h: 1.7, x: 0, z: 0, yaw: 0 }, fields)

describe('walking', () => {
  test('stands still with nothing held', () => {
    const state = standing()
    strictEqual(walk(state, new Set(), RESTING, DT), false)
    strictEqual(state.x, 0)
    strictEqual(state.z, 0)
  })

  /**
   * The plane is x east, y up and z north, and a yaw of 0 faces north, so
   * walking forward from there adds to `z` and leaves `x` where it was.
   */
  test('walks north with the view facing north', () => {
    const state = standing()
    ok(walk(state, new Set(['KeyW']), RESTING, DT))
    ok(state.z > 0, `z: ${state.z}`)
    ok(Math.abs(state.x) < 1e-9, `x: ${state.x}`)
  })

  test('walks east with the view facing north', () => {
    const state = standing()
    ok(walk(state, new Set(['KeyD']), RESTING, DT))
    ok(state.x > 0, `x: ${state.x}`)
    ok(Math.abs(state.z) < 1e-9, `z: ${state.z}`)
  })

  /** A yaw of 90 faces east, so forward from there is east. */
  test('walks east with the view facing east', () => {
    const state = standing({ yaw: 90 })
    ok(walk(state, new Set(['KeyW']), RESTING, DT))
    ok(state.x > 0, `x: ${state.x}`)
    ok(Math.abs(state.z) < 1e-9, `z: ${state.z}`)
  })

  test('walks back and left for the keys that face the other way', () => {
    const back = standing()
    ok(walk(back, new Set(['KeyS']), RESTING, DT))
    ok(back.z < 0, `z: ${back.z}`)
    const left = standing()
    ok(walk(left, new Set(['KeyA']), RESTING, DT))
    ok(left.x < 0, `x: ${left.x}`)
  })

  test('walks the same way for the arrows as for the letters', () => {
    const letters = standing()
    const arrows = standing()
    walk(letters, new Set(['KeyW', 'KeyD']), RESTING, DT)
    walk(arrows, new Set(['ArrowUp', 'ArrowRight']), RESTING, DT)
    strictEqual(arrows.x, letters.x)
    strictEqual(arrows.z, letters.z)
  })

  /** Holding both of a pair cancels them rather than going twice as fast. */
  test('stands still with both of a pair held', () => {
    const state = standing()
    strictEqual(walk(state, new Set(['KeyW', 'KeyS', 'KeyA', 'KeyD']), RESTING, DT), false)
    strictEqual(state.z, 0)
  })

  test('walks where the stick is pushed', () => {
    const state = standing()
    ok(walk(state, new Set(), [1, -1], DT))
    ok(state.x > 0 && state.z > 0, `x: ${state.x}, z: ${state.z}`)
  })

  test('walks faster with shift held', () => {
    const plain = standing()
    const quick = standing()
    walk(plain, new Set(['KeyW']), RESTING, DT)
    walk(quick, new Set(['KeyW', 'ShiftLeft']), RESTING, DT)
    ok(quick.z > plain.z, `${quick.z} should be past ${plain.z}`)
  })

  /** The walk is by however long the frame took, so twice as long is twice as far. */
  test('walks twice as far over twice as long a frame', () => {
    const short = standing()
    const long = standing()
    walk(short, new Set(['KeyW']), RESTING, DT)
    walk(long, new Set(['KeyW']), RESTING, 2 * DT)
    ok(Math.abs(long.z - 2 * short.z) < 1e-9, `${long.z} should be twice ${short.z}`)
  })

  /**
   * Far above the plane a step covers more ground, so that crossing what is
   * in view takes about as long from any height. Near it the speed stops
   * falling, so that standing is not slower than a crawl.
   */
  test('walks further from higher up', () => {
    const low = standing({ h: 100 })
    const high = standing({ h: 10000 })
    walk(low, new Set(['KeyW']), RESTING, DT)
    walk(high, new Set(['KeyW']), RESTING, DT)
    ok(high.z > low.z, `${high.z} should be past ${low.z}`)
  })

  test('walks at the slowest speed from an eye height', () => {
    const standing17 = standing({ h: 1.7 })
    const standing01 = standing({ h: 0.1 })
    walk(standing17, new Set(['KeyW']), RESTING, DT)
    walk(standing01, new Set(['KeyW']), RESTING, DT)
    strictEqual(standing01.z, standing17.z)
  })
})

describe('climbing', () => {
  test('climbs with E and sinks with Q', () => {
    const up = standing()
    ok(walk(up, new Set(['KeyE']), RESTING, DT))
    ok(up.h > 1.7, `h: ${up.h}`)
    const down = standing()
    ok(walk(down, new Set(['KeyQ']), RESTING, DT))
    ok(down.h < 1.7, `h: ${down.h}`)
  })

  /**
   * A step that would land within a hand's breadth of the plane is carried on
   * to that breadth the far side, so that the eye is never in the surface,
   * where the ground would fill the frame. A step from 0.5 m lands there.
   */
  test('carries a step through the plane to a hand past it going down', () => {
    const state = standing({ h: 0.5 })
    walk(state, new Set(['KeyQ']), RESTING, DT)
    strictEqual(state.h, -0.05)
  })

  test('carries a step through the plane to a hand past it going up', () => {
    const state = standing({ h: -0.5 })
    walk(state, new Set(['KeyE']), RESTING, DT)
    strictEqual(state.h, 0.05)
  })

  /** The climb stops at the height the slider itself reaches. */
  test('climbs no higher than the slider reaches', () => {
    const state = standing({ h: 2.9e7 })
    for (let i = 0; i < 100; i++) {
      walk(state, new Set(['KeyE']), RESTING, 10)
    }
    strictEqual(state.h, 3e7)
  })

  test('sinks no deeper than the slider reaches', () => {
    const state = standing({ h: -2.9e7 })
    for (let i = 0; i < 100; i++) {
      walk(state, new Set(['KeyQ']), RESTING, 10)
    }
    strictEqual(state.h, -3e7)
  })
})

describe('the camera away from the eye', () => {
  test('walks over the ground at a pace set by the frame', () => {
    const near = Object.assign(initial(), { b: 1, yaw: 0, x: 0, z: 0, fov: 50, D: 20 })
    const far = Object.assign(initial(), { b: 1, yaw: 0, x: 0, z: 0, fov: 50, D: 2000 })
    walk(near, new Set(['KeyW']), RESTING, DT)
    walk(far, new Set(['KeyW']), RESTING, DT)
    ok(far.z > near.z, `${far.z} should be past ${near.z}`)
  })

  /** E and Q push the frame rather than the eye, because there is no eye. */
  test('grows and shrinks the frame rather than the height', () => {
    const state = Object.assign(initial(), { b: 1, h: 1.7, fov: 50, D: 100 })
    const was = frame(state)
    walk(state, new Set(['KeyE']), RESTING, DT)
    ok(frame(state) > was, `${frame(state)} should be past ${was}`)
    strictEqual(state.h, 1.7)
  })
})

describe('zooming', () => {
  test('narrows and widens the field of view at the eye', () => {
    const state = Object.assign(initial(), { b: 0, fov: 50 })
    zoomBy(state, 0.5)
    ok(Math.abs(state.fov - 25) < 1e-9, `fov: ${state.fov}`)
    zoomBy(state, 2)
    ok(Math.abs(state.fov - 50) < 1e-9, `fov: ${state.fov}`)
  })

  test('holds the field of view inside what the slider reaches', () => {
    const wide = Object.assign(initial(), { b: 0, fov: 100 })
    zoomBy(wide, 10)
    strictEqual(wide.fov, 115)
    const narrow = Object.assign(initial(), { b: 0, fov: 1 })
    zoomBy(narrow, 1e-6)
    strictEqual(narrow.fov, 0.1)
  })

  /** Away from the eye the zoom is the frame's size rather than an angle. */
  test('resizes the frame away from the eye', () => {
    const state = Object.assign(initial(), { b: 1, fov: 50, D: 100 })
    const was = frame(state)
    zoomBy(state, 2)
    ok(Math.abs(frame(state) - 2 * was) < 1e-6, `${frame(state)} should be twice ${was}`)
    strictEqual(state.fov, 50)
  })
})
