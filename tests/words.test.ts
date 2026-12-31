import { strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { Frame } from '../src/math.ts'
import { deg, dist, gfmt, shape, sig, sup } from '../src/words.ts'

/**
 * Every value here comes from running the original `sig`, `dist`, `sup`,
 * `gfmt`, `deg` and `shape`, copied out of the `index.html` of commit bc43e33.
 * The page shows these words to the viewer, so a change to one is a change to
 * what the sandbox claims.
 */
describe('sig', () => {
  test('reports two significant figures by default', () => {
    strictEqual(sig(1.234), '1.2')
    strictEqual(sig(0.0456), '0.046')
  })

  test('takes a count of its own', () => {
    strictEqual(sig(1.234, 3), '1.23')
  })

  /**
   * Past a thousand the figures are no use and the grouping is, so the number
   * is rounded and grouped instead.
   */
  test('groups a number of a thousand or more', () => {
    strictEqual(sig(1234.5), '1,230')
    strictEqual(sig(1e6), '1,000,000')
  })

  test('keeps a number under a thousand ungrouped', () => {
    strictEqual(sig(999, 3), '999')
    strictEqual(sig(12), '12')
  })
})

describe('dist', () => {
  test('uses centimetres under a metre', () => {
    strictEqual(dist(0.5), '50 cm')
    strictEqual(dist(0.012), '1.2 cm')
  })

  test('uses metres up to a kilometre', () => {
    strictEqual(dist(1.7), '1.7 m')
    strictEqual(dist(19.5), '19.5 m')
    strictEqual(dist(999), '999 m')
  })

  test('uses kilometres up to a million', () => {
    strictEqual(dist(1000), '1 km')
    strictEqual(dist(115000), '115 km')
    strictEqual(dist(357000), '357 km')
  })

  /** Past 100 billion km the astronomical unit is the measure people read. */
  test('uses astronomical units across the solar system', () => {
    strictEqual(dist(9.04 * 1.496e11), '9.04 AU')
  })

  test('uses light-years across the galaxy', () => {
    strictEqual(dist(0.863 * 9.4607e15), '0.863 light-years')
  })

  test('uses millions and billions of light-years beyond it', () => {
    strictEqual(dist(2.5e6 * 9.4607e15), '2.5 million light-years')
    strictEqual(dist(3e9 * 9.4607e15), '3 billion light-years')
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
    strictEqual(gfmt(1), '1 g')
    strictEqual(gfmt(9.8), '9.8 g')
    strictEqual(gfmt(0.01), '0.01 g')
  })

  test('raises the exponent outside that range', () => {
    strictEqual(gfmt(9.2e12), '9.2 × 10¹² g')
    strictEqual(gfmt(1e-6), '1 × 10⁻⁶ g')
  })
})

describe('deg', () => {
  test('rounds to whole degrees at ten and above', () => {
    strictEqual(deg(24), '24°')
    strictEqual(deg(-35.264), '35°')
  })

  test('keeps one decimal between one and ten', () => {
    strictEqual(deg(3.2), '3.2°')
    strictEqual(deg(5), '5.0°')
  })

  test('keeps two significant figures under one degree', () => {
    strictEqual(deg(0.02), '0.02°')
  })

  /** Below a ten-thousandth of a degree the number says nothing a reader can use. */
  test('says only that the angle is tiny below a ten-thousandth', () => {
    strictEqual(deg(1e-5), 'under 0.0001°')
    strictEqual(deg(0), 'under 0.0001°')
  })

  /** The sign is in the sentence around it, so the number itself is unsigned. */
  test('reports the angle unsigned', () => {
    strictEqual(deg(-24), deg(24))
  })
})

describe('shape', () => {
  const square: readonly Frame[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]

  test('names a square', () => {
    strictEqual(shape(square, 1.5, 700), 'A square')
  })

  test('names a rectangle', () => {
    strictEqual(
      shape(
        [
          [-2, -1],
          [2, -1],
          [2, 1],
          [-2, 1],
        ],
        3,
        700,
      ),
      'A rectangle',
    )
  })

  /** Equal sides without right angles, which is what parallel projection gives. */
  test('names a rhombus', () => {
    strictEqual(
      shape(
        [
          [0, 0],
          [1, 0],
          [1.6, 0.8],
          [0.6, 0.8],
        ],
        3,
        700,
      ),
      'A rhombus',
    )
  })

  /** A diamond with equal diagonals is a square however it is turned. */
  test('names a turned square a square', () => {
    strictEqual(
      shape(
        [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ],
        1.5,
        700,
      ),
      'A square',
    )
  })

  test('names a parallelogram', () => {
    strictEqual(
      shape(
        [
          [-1, -1],
          [1, -1],
          [1.6, 1],
          [-0.4, 1],
        ],
        3,
        700,
      ),
      'A parallelogram',
    )
  })

  test('names a trapezium', () => {
    strictEqual(
      shape(
        [
          [-2, -1],
          [2, -1],
          [1, 1],
          [-1, 1],
        ],
        3,
        700,
      ),
      'A trapezium',
    )
  })

  test('names a four-sided shape with no sides parallel', () => {
    strictEqual(
      shape(
        [
          [-2, -1],
          [2, -1.3],
          [0.7, 1],
          [-1, 0.6],
        ],
        3,
        700,
      ),
      'A lopsided four-sided shape, no sides parallel',
    )
  })

  /** A corner with no sight line to the frame is behind the camera. */
  test('says the square is behind the viewer where no corner lands', () => {
    strictEqual(shape([null, null, null, null], 1.5, 700), 'Behind you')
  })

  test('says the square is partly behind where one corner is missing', () => {
    strictEqual(shape([[0, 0], [1, 0], null, [0, 1]], 1.5, 700), 'Partly behind you')
  })

  /** Every corner on one side of the frame means none of it is in view. */
  test('says the square is out of view beyond one edge', () => {
    strictEqual(
      shape(
        [
          [2, 0],
          [3, 0],
          [3, 1],
          [2, 1],
        ],
        1.5,
        700,
      ),
      'Out of view',
    )
    strictEqual(
      shape(
        [
          [0, 2],
          [1, 2],
          [1, 3],
          [0, 3],
        ],
        1.5,
        700,
      ),
      'Out of view',
    )
  })

  /** Under four pixels across there is nothing to tell the shape from. */
  test('says a shape under four pixels is a speck', () => {
    strictEqual(
      shape(
        [
          [0, 0],
          [0.005, 0],
          [0.005, 0.005],
          [0, 0.005],
        ],
        1.5,
        700,
      ),
      'A speck, too small to tell',
    )
  })

  /** Seen edge-on the plane collapses, and the square with it. */
  test('names a line where the corners fall on one', () => {
    strictEqual(
      shape(
        [
          [-1, 0],
          [1, 0],
          [0.5, 0],
          [-0.5, 0],
        ],
        1.5,
        700,
      ),
      'A line',
    )
  })

  /** Two corners on one point leave a side with no length to measure. */
  test('names a line where two corners meet', () => {
    strictEqual(
      shape(
        [
          [-1, 0],
          [-1, 0],
          [1, 0],
          [1, 0],
        ],
        1.5,
        700,
      ),
      'A line',
    )
  })
})
