import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { COARSEST, Pace } from '../src/pace.ts'

/** Frame times, in ms, that the drawing is decided from. */
const SLOW_FRAME = 40
const FAST_FRAME = 10
const EASY_FRAME = 22

describe('how coarsely the frame is drawn', () => {
  test('draws at every pixel until the frames run slow', () => {
    const pace = new Pace()
    strictEqual(pace.quality, 1)
    for (let i = 0; i < 100; i++) {
      pace.measure(EASY_FRAME)
    }
    strictEqual(pace.quality, 1)
  })

  /**
   * A run of slow frames shrinks the drawing, and a single fast frame in the
   * middle of that run starts the count again.
   */
  test('shrinks the drawing after a run of slow frames', () => {
    const pace = new Pace()
    for (let i = 0; i < 9; i++) {
      pace.measure(SLOW_FRAME)
    }
    ok(pace.quality < 1, `quality: ${pace.quality}`)
  })

  test('starts the count again where a frame comes back fast', () => {
    const pace = new Pace()
    for (let i = 0; i < 8; i++) {
      pace.measure(SLOW_FRAME)
    }
    pace.measure(FAST_FRAME)
    for (let i = 0; i < 8; i++) {
      pace.measure(SLOW_FRAME)
    }
    strictEqual(pace.quality, 1)
  })

  test('shrinks the drawing no further than the coarsest it draws at', () => {
    const pace = new Pace()
    for (let i = 0; i < 2000; i++) {
      pace.measure(SLOW_FRAME)
    }
    ok(pace.quality >= COARSEST, `quality: ${pace.quality}`)
  })

  /** A long run of fast frames grows the drawing back to every pixel. */
  test('grows the drawing back after a long run of fast frames', () => {
    const pace = new Pace()
    for (let i = 0; i < 2000; i++) {
      pace.measure(SLOW_FRAME)
    }
    const shrunk = pace.quality
    for (let i = 0; i < 241; i++) {
      pace.measure(FAST_FRAME)
    }
    ok(pace.quality > shrunk, `quality: ${pace.quality}`)
  })

  test('grows the drawing no further than every pixel', () => {
    const pace = new Pace()
    for (let i = 0; i < 2000; i++) {
      pace.measure(SLOW_FRAME)
    }
    strictEqual(pace.quality, COARSEST)
    for (let i = 0; i < 20000; i++) {
      pace.measure(FAST_FRAME)
    }
    strictEqual(pace.quality, 1)
  })

  /**
   * A frame that is neither slow nor fast holds the drawing where it is,
   * which is what the gap between the two thresholds is for.
   */
  test('holds the drawing where a frame is neither slow nor fast', () => {
    const pace = new Pace()
    for (let i = 0; i < 2000; i++) {
      pace.measure(SLOW_FRAME)
    }
    const shrunk = pace.quality
    for (let i = 0; i < 2000; i++) {
      pace.measure(EASY_FRAME)
    }
    strictEqual(pace.quality, shrunk)
  })

  /** The first frame measured is the whole of the rate it reports. */
  test('reports the rate of the first frame it is given', () => {
    const pace = new Pace()
    pace.measure(20)
    strictEqual(pace.fps, 50)
  })

  /** A frame after the first is smoothed together with the ones before it. */
  test('smooths the rate over the frames before it', () => {
    const pace = new Pace()
    pace.measure(20)
    pace.measure(10)
    strictEqual(pace.fps, Math.round(50 * 0.9 + 10))
  })
})
