import { strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { asDegrees, asRadians, degreesOf, radiansOf } from '../src/angle.ts'

describe('radiansOf', () => {
  /**
   * A half turn is π radians by the definition of a radian, and the page needs
   * that one exactly: the edge-on view and the readout test a pitch against
   * zero and a half turn against itself.
   */
  test('turns a half turn of degrees into exactly π radians', () => {
    strictEqual(radiansOf(asDegrees(180)), Math.PI)
    strictEqual(radiansOf(asDegrees(90)), Math.PI / 2)
    strictEqual(radiansOf(asDegrees(0)), 0)
  })
})

describe('degreesOf', () => {
  /** A half turn is π radians by the definition of a radian, so π radians is 180. */
  test('turns π radians into exactly a half turn of degrees', () => {
    strictEqual(degreesOf(asRadians(Math.PI)), 180)
    strictEqual(degreesOf(asRadians(0)), 0)
  })
})

describe('radiansOf and degreesOf together', () => {
  /**
   * Only the quarter turns are claimed: 241°, the bearing the wind opens at,
   * comes back one bit out, because neither multiplying by π/180 nor dividing
   * by it is exact.
   */
  test('carries every quarter turn there and back unchanged', () => {
    for (const d of [0, 90, 180, 270, 360, -90, -180]) {
      strictEqual(degreesOf(radiansOf(asDegrees(d))), d, `${d} degrees did not come back`)
    }
  })
})

describe('asDegrees and asRadians', () => {
  /**
   * The unit is a tag in the types, so saying which one a number is in leaves
   * the number alone. A test of this fails the moment either of them starts
   * wrapping, folding or checking what it is handed.
   */
  test('hand back the number they were given', () => {
    for (const n of [0, 1, -1, 0.1, 360, 1e27, -35.264, Infinity, -Infinity]) {
      strictEqual(asDegrees(n), n, `asDegrees changed ${n}`)
      strictEqual(asRadians(n), n, `asRadians changed ${n}`)
    }
  })
})
