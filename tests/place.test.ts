import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { L, view } from '../src/camera.ts'
import { LIGHT_YEAR } from '../src/constants.ts'
import { fall } from '../src/projection.ts'
import { place, placed } from '../src/sky/place.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup): Sandbox => Object.assign(initial(), fields)

/**
 * The height of the falling sight line that leaves height `from` with slope
 * `slope`, at horizontal distance `s`.
 *
 * The path is the circle light follows under gravity whose turn is `g`, which
 * `src/projection.ts` solves the other way round, for where it meets the
 * ground.
 */
const onArc = (from: number, slope: number, g: number, s: number): number => {
  const e = from / g
  const x = s / g
  return g * (-1 + Math.sqrt(1 + e * (e + 2) + 2 * (1 + e) * slope * x - x * x))
}

/** A star 10 light-years up, which every camera above the ground can see. */
const OVERHEAD = [0, 10 * LIGHT_YEAR, 0] as const

describe('place', () => {
  test('puts a body straight ahead at the middle of the frame', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: 0 })
    const out = placed()
    ok(place(out, state, view(state), 0, 1.7, 1e18, 0, 1))
    ok(Math.abs(out.x) < 1e-9, `across: ${out.x}`)
    ok(Math.abs(out.y) < 1e-9, `up: ${out.y}`)
  })

  /**
   * Testing which half of the sky the camera can see comes first, which keeps
   * the whole catalogue from being projected before being thrown away.
   */
  test('refuses a body on the half of the sky the camera cannot see', () => {
    const state = sandbox({ b: 0, h: 1.7 })
    const out = placed()
    strictEqual(place(out, state, view(state), 0, -1e18, 1e18, 0, 1), false)
    strictEqual(place(out, state, view(state), 0, 1e18, 1e18, 0, -1), false)
  })

  /** A camera that sees both halves of the sky refuses neither. */
  test('places a body either side for a camera that sees both', () => {
    const state = sandbox({ b: 1, D: 4000, Fy: 0, pitch: 0 })
    const out = placed()
    ok(place(out, state, view(state), 0, 1e18, 1e18, 0, 0))
    ok(place(out, state, view(state), 0, -1e18, 1e18, 0, 0))
  })

  test('refuses a body behind the camera', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: 0 })
    strictEqual(place(placed(), state, view(state), 0, 1.7, -1e18, 0, 1), false)
  })

  /** A nearer body is brighter, so the distance has to rise with the distance. */
  test('measures how far away a body is from the eye', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: 45 })
    const near = placed()
    const far = placed()
    ok(place(near, state, view(state), 0, 1e16, 1e16, 0, 1))
    ok(place(far, state, view(state), 0, 1e17, 1e17, 0, 1))
    ok(far.d > near.d, `${near.d} then ${far.d}`)
    ok(far.size < near.size, `${near.size} then ${far.size}`)
  })

  /**
   * A retreated camera has no single eye point, so brightness is measured from
   * the frame instead: a body is as bright as it would be to an eye seeing
   * that frame at a 60 degree field of view.
   */
  test('measures brightness from the frame for a retreated camera', () => {
    const wide = sandbox({ b: 1, D: 4000, Fy: 0, pitch: 45, fov: 60 })
    const narrow = sandbox({ b: 1, D: 4000, Fy: 0, pitch: 45, fov: 6 })
    const a = placed()
    const b = placed()
    ok(place(a, wide, view(wide), OVERHEAD[0], OVERHEAD[1], OVERHEAD[2], 0, 0))
    ok(place(b, narrow, view(narrow), OVERHEAD[0], OVERHEAD[1], OVERHEAD[2], 0, 0))
    ok(b.d < a.d, `a narrower frame should brighten a body: ${a.d} then ${b.d}`)
  })

  /** Straight light shifts nothing, so the ratio is exactly one. */
  test('reports no shift under straight light', () => {
    const state = sandbox({ b: 0, h: 1.7, pitch: 45 })
    const out = placed()
    ok(place(out, state, view(state), 0, 1e18, 1e18, 0, 1))
    strictEqual(out.shift, 1)
  })

  /**
   * Light that climbed out of a well arrives at a longer wavelength than it
   * left at, so a body seen from below the ground is redder.
   */
  test('reports a shift under falling light', () => {
    const state = sandbox({ b: 0, h: 1e9, pitch: 45, g: 1 })
    const g = L(state)
    const out = placed()
    ok(place(out, state, view(state), 0, 1e18, 1e18, g, 1))
    ok(out.shift !== 1, `the ratio is ${out.shift}`)
  })

  /** Below a depth of L light can never reach the viewer from above. */
  test('refuses a body deeper than light can climb from', () => {
    const state = sandbox({ b: 0, h: 1.7, pitch: 45, g: 1 })
    const g = L(state)
    strictEqual(place(placed(), state, view(state), 0, -g, 1e18, g, 0), false)
  })

  /**
   * From under the ground the ground itself is a ceiling the sight line would
   * have to pass through, so a body beyond it is not placed.
   */
  test('refuses a body behind the ceiling from under the ground', () => {
    const state = sandbox({ b: 0, h: -6, pitch: 20, g: 1 })
    const g = L(state)
    const out = placed()
    strictEqual(place(out, state, view(state), 0, 1e18, 1e18, g, -1), false)
  })

  /**
   * A body on the camera's own sight line lands at the middle of the frame,
   * which is what checks the bisection the bent case searches with.
   */
  test('places a body on a bent sight line at the middle of the frame', () => {
    const state = sandbox({ b: 0.5, D: 4000, Fy: 0, pitch: 20, g: 1e6, yaw: 0 })
    const v = view(state)
    const g = L(state)
    const arc = fall(v.start, v.f, g, false)
    ok(arc !== null)
    const s = arc.t * 0.2
    const out = placed()
    ok(place(out, state, v, v.start[0], onArc(v.start[1], arc.T, g, s), v.start[2] + s, g, 1))
    ok(Math.abs(out.x) < 1e-4, `across: ${out.x}`)
    ok(Math.abs(out.y) < 1e-4, `up: ${out.y}`)
  })

  /**
   * In parallel projection every sight line has the same slope, so the one
   * through a body is solved for rather than searched for. The camera plane is
   * put above the ground, since from below it the ground is a ceiling the
   * sight line would have to pass through.
   */
  test('places a body on a bent sight line in parallel projection', () => {
    const state = sandbox({ b: 1, D: 4000, Fy: 1e4, pitch: 20, g: 1e6, yaw: 0 })
    const v = view(state)
    const g = L(state)
    const arc = fall(v.start, v.f, g, false)
    ok(arc !== null)
    const s = arc.t * 0.2
    const out = placed()
    ok(place(out, state, v, v.start[0], onArc(v.start[1], arc.T, g, s), v.start[2] + s, g, 1))
    ok(Math.abs(out.x) < 1e-4, `across: ${out.x}`)
    ok(Math.abs(out.y) < 1e-4, `up: ${out.y}`)
  })

  /** The record the caller owns is written into rather than a new one returned. */
  test('writes into the record it was given', () => {
    const state = sandbox({ b: 0, h: 1.7, pitch: 45 })
    const out = placed()
    const before = out
    ok(place(out, state, view(state), 0, 1e18, 1e18, 0, 1))
    strictEqual(out, before)
    ok(out.d !== 1, 'the distance was not written')
  })

  /**
   * Under very weak falling light the turn is longer than the slider's whole
   * range, so the eye can be taken a whole turn below the plane. Every case
   * here is that sandbox: gravity of a millionth of one, and the eye at the
   * bottom of its slider, 30,000 km under the plane.
   */
  describe('from far below the plane under weak light', () => {
    /**
     * A body the ground stands between, whose light the eye cannot receive.
     * A refused body leaves the record as it was, so that the caller never
     * draws from a half-written one.
     */
    test('refuses a body the ground cuts off from a standing eye', () => {
      const state = sandbox({ g: 1e-6, h: -3e7, b: 0, D: 70, pitch: -60, yaw: 0, fov: 50, Fy: 0 })
      const out = placed()
      strictEqual(place(out, state, view(state), 0, 1e3, 1e6, L(state), 0), false)
      strictEqual(out.t, placed().t)
      strictEqual(out.d, placed().d)
    })

    test('refuses a body the ground cuts off in parallel projection', () => {
      const state = sandbox({ g: 1e-6, h: -3e7, b: 1, D: 70, pitch: 30, yaw: 0, fov: 50, Fy: 0 })
      strictEqual(place(placed(), state, view(state), 0, 1e16, 1e16, L(state), 0), false)
    })

    /** Between the two the sight line is searched for rather than solved. */
    test('refuses a body no sight line of a retreated camera bends to', () => {
      const state = sandbox({ g: 1e-6, h: -3e7, b: 0.5, D: 70, pitch: -60, yaw: 0, fov: 50, Fy: 0 })
      strictEqual(place(placed(), state, view(state), 0, 1e3, 1e6, L(state), 0), false)
    })

    /**
     * A camera taken a whole turn below the plane sees no sky at all, which
     * is the one case the light paths have no answer for.
     */
    test('refuses every body for a camera a whole turn below the plane', () => {
      const state = sandbox({ g: 1e-3, h: -3e7, b: 0.5, D: 1e22, pitch: 30, yaw: 0, fov: 50, Fy: 0 })
      const v = view(state)
      ok(v.start[1] <= -L(state), `the camera is not below the turn: ${v.start[1]}`)
      const out = placed()
      strictEqual(place(out, state, v, 0, 1e3, 1e6, L(state), 0), false)
      // A shift is a ratio of wavelengths, so the record keeps its own 1
      // rather than the negative this camera would otherwise work out.
      strictEqual(out.shift, placed().shift)
    })
  })

  /**
   * The basis carries no roll, so the up vector leans exactly as far as the
   * view does. Two rejections inside the parallel branch lean on that: with
   * it the discriminant is a sum of two squares and the solved point is never
   * under the turn, so each of them answers a rounding error rather than a
   * shape of the sky.
   */
  test('builds a view whose up vector carries no roll', () => {
    for (const pitch of [-90, -45, 0, 45, 89]) {
      for (const yaw of [0, 37, 123, 270]) {
        const v = view(sandbox({ pitch, yaw, h: 1.7, D: 70, b: 1 }))
        const flat = Math.hypot(v.f[0], v.f[2])
        ok(Math.abs(v.u[1] - flat) < 1e-12, `pitch ${pitch}, yaw ${yaw}: ${v.u[1]} against ${flat}`)
      }
    }
  })

  /** A fresh record reads as a body one metre ahead, unshifted. */
  test('starts a record at one metre and no shift', () => {
    const out = placed()
    strictEqual(out.d, 1)
    strictEqual(out.size, 1)
    strictEqual(out.shift, 1)
  })
})
