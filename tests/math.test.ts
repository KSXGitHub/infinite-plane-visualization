import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { clamp, cross3, dot3, horizontal, mix, smoothStep, sub3, unit3, type Vec3, wrap } from '../src/math.ts'

describe('clamp', () => {
  test('holds a value between its bounds', () => {
    strictEqual(clamp(-2), 0)
    strictEqual(clamp(0.5), 0.5)
    strictEqual(clamp(2), 1)
  })

  test('takes bounds of its own', () => {
    strictEqual(clamp(5, 1, 3), 3)
    strictEqual(clamp(0, 1, 3), 1)
  })

  /** The upper bound wins where the two cross, which is what `Math.min` outside does. */
  test('reports the upper bound where the bounds cross', () => {
    strictEqual(clamp(5, 3, 1), 1)
  })
})

describe('mix', () => {
  test('reports each end at 0 and 1', () => {
    strictEqual(mix(2, 8, 0), 2)
    strictEqual(mix(2, 8, 1), 8)
  })

  test('is linear between them', () => {
    strictEqual(mix(2, 8, 0.25), 3.5)
  })

  /** Nothing clamps `t`, which the tour's own travel relies on for its overshoot. */
  test('carries on past either end', () => {
    strictEqual(mix(0, 10, 2), 20)
    strictEqual(mix(0, 10, -1), -10)
  })
})

describe('smoothStep', () => {
  test('is flat outside the two edges', () => {
    strictEqual(smoothStep(0, 1, -1), 0)
    strictEqual(smoothStep(0, 1, 2), 1)
  })

  test('is a half at the middle', () => {
    strictEqual(smoothStep(0, 1, 0.5), 0.5)
    strictEqual(smoothStep(10, 20, 15), 0.5)
  })

  /**
   * GLSL leaves `smoothstep` undefined where the first edge is above the
   * second, and the ground shader calls it that way, so the CPU twin has to
   * answer with the decreasing ramp for the two sides to agree.
   */
  test('falls where the first edge is above the second', () => {
    strictEqual(smoothStep(73, 64, 64), 1)
    strictEqual(smoothStep(73, 64, 73), 0)
    strictEqual(smoothStep(73, 64, 68.5), 0.5)
  })

  /** The ends are flat, which is what keeps a ramp from showing a seam. */
  test('eases into both ends', () => {
    ok(smoothStep(0, 1, 0.1) < 0.1)
    ok(smoothStep(0, 1, 0.9) > 0.9)
  })
})

describe('wrap', () => {
  test('takes the sign of the second argument', () => {
    strictEqual(wrap(7, 5), 2)
    strictEqual(wrap(-7, 5), 3)
    strictEqual(wrap(-1, 360), 359)
  })

  test('reports zero at a whole multiple', () => {
    strictEqual(wrap(10, 5), 0)
    strictEqual(wrap(-10, 5), 0)
  })
})

describe('dot3', () => {
  test('multiplies and sums each axis', () => {
    strictEqual(dot3([1, 2, 3], [4, 5, 6]), 32)
  })

  test('reports zero for two directions at a right angle', () => {
    strictEqual(dot3([1, 0, 0], [0, 0, 1]), 0)
  })
})

describe('sub3', () => {
  test('subtracts each axis', () => {
    deepStrictEqual(sub3([1, 2, 3], [4, 6, 8]), [-3, -4, -5])
  })
})

describe('cross3', () => {
  /** The scene is right-handed with +y up, which this fixes. */
  test('takes east and north to up', () => {
    deepStrictEqual(cross3([0, 0, 1], [1, 0, 0]), [0, 1, 0])
  })

  test('reports no length for two directions along one line', () => {
    deepStrictEqual(cross3([2, 0, 0], [3, 0, 0]), [0, 0, 0])
  })
})

describe('unit3', () => {
  test('scales to unit length', () => {
    deepStrictEqual(unit3([0, 5, 0]), [0, 1, 0])
    const a = unit3([3, 0, 4])
    strictEqual(Math.hypot(a[0], a[1], a[2]), 1)
  })

  /** Without the guard this would be three `NaN`s, which spread through a frame. */
  test('leaves a direction with no length alone', () => {
    deepStrictEqual(unit3([0, 0, 0]), [0, 0, 0])
  })
})

describe('horizontal', () => {
  test('measures across the two level axes only', () => {
    strictEqual(horizontal([3, 100, 4]), 5)
  })

  /**
   * The light paths divide by this, so straight up reports a floor rather than
   * zero.
   */
  test('never reports zero', () => {
    const up: Vec3 = [0, 1, 0]
    strictEqual(horizontal(up), 1e-4)
  })
})
