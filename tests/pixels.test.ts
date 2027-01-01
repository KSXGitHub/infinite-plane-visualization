import { strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { MAX_DPR, pixelRatio } from '../src/pixels.ts'

describe('pixelRatio', () => {
  test('draws one pixel to one on a display that packs one into a CSS pixel', () => {
    strictEqual(pixelRatio(1), 1)
  })

  test('draws at what a display packs while that is under the limit', () => {
    strictEqual(pixelRatio(1.5), 1.5)
  })

  /** Past the limit the detail is finer than an eye resolves and only the cost grows. */
  test('draws at the limit on a display that packs more than it', () => {
    strictEqual(pixelRatio(MAX_DPR + 1), MAX_DPR)
    strictEqual(pixelRatio(MAX_DPR * 2), MAX_DPR)
  })

  test('draws at the limit on a display that packs exactly it', () => {
    strictEqual(pixelRatio(MAX_DPR), MAX_DPR)
  })

  /**
   * The limit is two, which is the number a handheld's starting quality is
   * the reciprocal of. At three a handheld would start under the coarsest the
   * pacer shrinks to and open on the coarsest drawing there is, so moving the
   * limit moves where a handheld starts as much as what the frame is drawn
   * at.
   */
  test('holds the limit at two pixels of the display to one CSS pixel', () => {
    strictEqual(MAX_DPR, 2)
  })

  /** Drawing at none of a display's pixels would draw nothing at all. */
  test('draws one pixel to one where the browser reports nothing', () => {
    strictEqual(pixelRatio(0), 1)
    strictEqual(pixelRatio(Number.NaN), 1)
  })
})
