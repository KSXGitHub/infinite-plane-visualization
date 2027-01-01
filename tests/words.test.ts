import { strictEqual } from 'node:assert/strict'
import { EN } from '../src/i18n/en.ts'
import { VI } from '../src/i18n/vi.ts'
import { describe, test } from 'node:test'
import { deg, dist, gfmt, sig, sup } from '../src/words.ts'
import { asDegrees } from '../src/angle.ts'

/**
 * Every value here comes from running the original `sig`, `dist`, `sup`,
 * `gfmt`, `deg` and `shape`, copied out of the `index.html` of commit bc43e33.
 * The page shows these words to the viewer, so a change to one is a change to
 * what the sandbox claims.
 */
describe('sig', () => {
  test('reports two significant figures by default', () => {
    strictEqual(sig(EN, 1.234), '1.2')
    strictEqual(sig(EN, 0.0456), '0.046')
  })

  test('takes a count of its own', () => {
    strictEqual(sig(EN, 1.234, 3), '1.23')
  })

  /**
   * Past a thousand the figures are no use and the grouping is, so the number
   * is rounded and grouped instead.
   */
  test('groups a number of a thousand or more', () => {
    strictEqual(sig(EN, 1234.5), '1,230')
    strictEqual(sig(EN, 1e6), '1,000,000')
  })

  test('keeps a number under a thousand ungrouped', () => {
    strictEqual(sig(EN, 999, 3), '999')
    strictEqual(sig(EN, 12), '12')
  })
})

describe('dist', () => {
  test('uses centimetres under a metre', () => {
    strictEqual(dist(EN, 0.5), '50 cm')
    strictEqual(dist(EN, 0.012), '1.2 cm')
  })

  test('uses metres up to a kilometre', () => {
    strictEqual(dist(EN, 1.7), '1.7 m')
    strictEqual(dist(EN, 19.5), '19.5 m')
    strictEqual(dist(EN, 999), '999 m')
  })

  test('uses kilometres up to a million', () => {
    strictEqual(dist(EN, 1000), '1 km')
    strictEqual(dist(EN, 115000), '115 km')
    strictEqual(dist(EN, 357000), '357 km')
  })

  /** Past 100 billion km the astronomical unit is the measure people read. */
  test('uses astronomical units across the solar system', () => {
    strictEqual(dist(EN, 9.04 * 1.496e11), '9.04 AU')
  })

  test('uses light-years across the galaxy', () => {
    strictEqual(dist(EN, 0.863 * 9.4607e15), '0.863 light-years')
  })

  test('uses millions and billions of light-years beyond it', () => {
    strictEqual(dist(EN, 2.5e6 * 9.4607e15), '2.5 million light-years')
    strictEqual(dist(EN, 3e9 * 9.4607e15), '3 billion light-years')
  })
})

describe('sup', () => {
  test('raises each digit', () => {
    strictEqual(sup(12), '¹²')
    strictEqual(sup(0), '⁰')
  })

  test('raises a minus sign', () => {
    strictEqual(sup(-6), '⁻⁶')
  })

  /** There is no superscript full stop, so one is left as it was written. */
  test('leaves a character it has no raised form for', () => {
    strictEqual(sup(1.5), '¹.⁵')
  })
})

describe('gfmt', () => {
  test('says the plain number over the range a reader can hold', () => {
    strictEqual(gfmt(EN, 1), '1 g')
    strictEqual(gfmt(EN, 9.8), '9.8 g')
    strictEqual(gfmt(EN, 0.01), '0.01 g')
  })

  test('raises the exponent outside that range', () => {
    strictEqual(gfmt(EN, 9.2e12), '9.2 × 10¹² g')
    strictEqual(gfmt(EN, 1e-6), '1 × 10⁻⁶ g')
  })
})

describe('deg', () => {
  test('rounds to whole degrees at ten and above', () => {
    strictEqual(deg(EN, asDegrees(24)), '24°')
    strictEqual(deg(EN, asDegrees(-35.264)), '35°')
  })

  test('keeps one decimal between one and ten', () => {
    strictEqual(deg(EN, asDegrees(3.2)), '3.2°')
    strictEqual(deg(EN, asDegrees(5)), '5.0°')
  })

  test('keeps two significant figures under one degree', () => {
    strictEqual(deg(EN, asDegrees(0.02)), '0.02°')
  })

  /** Below a ten-thousandth of a degree the number says nothing a reader can use. */
  test('says only that the angle is tiny below a ten-thousandth', () => {
    strictEqual(deg(EN, asDegrees(1e-5)), 'under 0.0001°')
    strictEqual(deg(EN, asDegrees(-1e-5)), 'under 0.0001°')
  })

  /**
   * An angle of exactly zero is not too small to write: it is a value a reader
   * chose, as pressing North on the wind's compass does, and writing it as
   * smaller than a ten-thousandth denies what they set.
   */
  test('writes an angle of exactly zero as a number', () => {
    strictEqual(deg(EN, asDegrees(0)), '0°')
    strictEqual(deg(VI, asDegrees(0)), '0°')
  })

  /** The sign is in the sentence around it, so the number itself is unsigned. */
  test('reports the angle unsigned', () => {
    strictEqual(deg(EN, asDegrees(-24)), deg(EN, asDegrees(24)))
  })
})
