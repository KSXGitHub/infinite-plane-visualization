/**
 * How coarsely the frame is drawn, decided by how long the last frames took.
 *
 * A frame drawn at every pixel of a large display costs more than a weak
 * driver can pay at a useful rate, so a run of slow frames shrinks the
 * drawing and a long run of fast ones grows it back. The two runs are
 * different lengths because shrinking has to answer a stutter within a second
 * while growing must not start one.
 */

/** How long a frame may take before the drawing is made smaller, in ms. */
const SLOW = 26

/** How short a frame has to be before the drawing grows again, in ms. */
const FAST = 19

/** How many slow frames in a row it takes to make the drawing smaller. */
const SLOW_RUN = 8

/** How many fast frames in a row it takes to make the drawing larger. */
const FAST_RUN = 240

/** The smallest fraction of the display's pixels the frame is drawn at. */
export const COARSEST = 0.4

/** How much of each step shrinks or grows the drawing. */
const STEP = 0.8

export class Pace {
  /** The frame rate, smoothed over the frames before it. */
  fps = 0

  /** The fraction of the display's pixels the frame is drawn at. */
  quality = 1

  private slow = 0
  private fast = 0

  /** Take the time one frame took, in ms, and decide what the next costs. */
  measure(ms: number): void {
    this.fps = Math.round(this.fps ? this.fps * 0.9 + 100 / ms : 1000 / ms)
    if (ms > SLOW) {
      this.fast = 0
      if (++this.slow > SLOW_RUN && this.quality > COARSEST) {
        // Without the clamp a step from just above the floor lands beneath
        // it, because the test that allows the step is made before it.
        this.quality = Math.max(COARSEST, this.quality * STEP)
        this.slow = 0
      }
    } else {
      this.slow = 0
      if (ms < FAST && ++this.fast > FAST_RUN && this.quality < 1) {
        this.quality = Math.min(1, this.quality / STEP)
        this.fast = 0
      }
    }
  }
}
