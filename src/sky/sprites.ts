/**
 * The buffer every star, planet and galaxy is drawn from.
 *
 * One square per body, filled here and handed to the GPU as one instance
 * buffer. The buffer grows by doubling and is never released, because it is
 * refilled from scratch on every frame the camera moves and an allocation per
 * body would cost more than the drawing.
 */

import type { Vec3 } from '../math.ts'

/** How many floats each body takes: position and kind, colour, extras, depth. */
export const STRIDE = 13

/** Which of the sprite shader's shapes a body is drawn as. */
export const KIND = {
  star: 0,
  galaxy: 1,
  litBall: 2,
  sunWithGlare: 3,
  saturn: 4,
} as const

export type Kind = (typeof KIND)[keyof typeof KIND]

/** The temperature, as 10⁶ over kelvin, at which the tint turns from blue to red. */
const NEUTRAL = 154

export class Sprites {
  private buffer = new Float32Array(STRIDE * 4096)
  count = 0
  /** The colour the next body is written with. */
  readonly colour: [number, number, number] = [1, 1, 1]
  /** The depth the next body is written with. */
  depth = 0

  reset(): void {
    this.count = 0
  }

  /**
   * Set the colour from a temperature, given as 10⁶ over kelvin.
   *
   * Hotter than the neutral point the colour runs to white and then to blue;
   * cooler it runs to orange and then to red.
   */
  tint(mi: number): void {
    const t = mi < NEUTRAL ? mi / NEUTRAL : Math.min(1, (mi - NEUTRAL) / 176)
    if (mi < NEUTRAL) {
      this.colour[0] = 0.6 + 0.4 * t
      this.colour[1] = 0.73 + 0.24 * t
      this.colour[2] = 1 - 0.05 * t
    } else {
      this.colour[0] = 1
      this.colour[1] = 0.97 - 0.27 * t
      this.colour[2] = 0.95 - 0.53 * t
    }
  }

  /** Set the colour outright, for a body whose colour is catalogued. */
  paint(colour: Vec3): void {
    this.colour[0] = colour[0]
    this.colour[1] = colour[1]
    this.colour[2] = colour[2]
  }

  /**
   * Add one body.
   *
   * `x` and `y` are its place on the frame and `rad` its radius in canvas
   * pixels. What the four extras mean is the shape's own business: a galaxy
   * takes the direction and roundness of its major axis, a lit ball the
   * direction of the Sun, and the Sun itself the size of its disc inside its
   * glare.
   */
  put(x: number, y: number, rad: number, kind: Kind, a: number, e0 = 0, e1 = 0, e2 = 1, e3 = 0): void {
    if (STRIDE * (this.count + 1) > this.buffer.length) {
      const grown = new Float32Array(this.buffer.length * 2)
      grown.set(this.buffer)
      this.buffer = grown
    }
    const i = STRIDE * this.count++
    const b = this.buffer
    b[i] = x
    b[i + 1] = y
    b[i + 2] = rad
    b[i + 3] = kind
    b[i + 4] = this.colour[0]
    b[i + 5] = this.colour[1]
    b[i + 6] = this.colour[2]
    b[i + 7] = a
    b[i + 8] = e0
    b[i + 9] = e1
    b[i + 10] = e2
    b[i + 11] = e3
    b[i + 12] = this.depth
  }

  /** What has been filled so far, as the GPU reads it. */
  filled(): Float32Array {
    return this.buffer.subarray(0, STRIDE * this.count)
  }

  /** A copy of what has been filled, for a pane that is drawn again unchanged. */
  snapshot(): Float32Array {
    return this.buffer.slice(0, STRIDE * this.count)
  }
}
