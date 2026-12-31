import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { KIND, Sprites, STRIDE } from '../src/sky/sprites.ts'

/**
 * A float as the buffer holds it.
 *
 * The buffer is a `Float32Array`, so a value written to it comes back rounded
 * to single precision and 0.8 reads as 0.800000011920929.
 */
const stored = (x: number): number => Math.fround(x)

describe('Sprites', () => {
  test('starts empty', () => {
    const sprites = new Sprites()
    strictEqual(sprites.count, 0)
    strictEqual(sprites.filled().length, 0)
  })

  test('writes one body of thirteen floats', () => {
    const sprites = new Sprites()
    sprites.put(0.5, -0.25, 3, KIND.star, 0.8)
    strictEqual(sprites.count, 1)
    strictEqual(sprites.filled().length, STRIDE)
  })

  test('writes the place, the radius, the shape and the brightness it was given', () => {
    const sprites = new Sprites()
    sprites.put(0.5, -0.25, 3, KIND.galaxy, 0.8)
    const b = sprites.filled()
    strictEqual(b[0], 0.5)
    strictEqual(b[1], -0.25)
    strictEqual(b[2], 3)
    strictEqual(b[3], KIND.galaxy)
    strictEqual(b[7], stored(0.8))
  })

  /** What the four extras mean is each shape's own business. */
  test('writes the four extras it was given', () => {
    const sprites = new Sprites()
    sprites.put(0, 0, 1, KIND.saturn, 1, 0.1, 0.2, 0.3, 0.4)
    const b = sprites.filled()
    deepStrictEqual([...b.subarray(8, 12)], [0.1, 0.2, 0.3, 0.4].map(stored))
  })

  /** The colour and the depth are set once and then carried by each body. */
  test('writes the colour and the depth standing at the time', () => {
    const sprites = new Sprites()
    sprites.paint([0.2, 0.4, 0.6])
    sprites.depth = 0.75
    sprites.put(0, 0, 1, KIND.star, 1)
    const b = sprites.filled()
    deepStrictEqual([...b.subarray(4, 7)], [0.2, 0.4, 0.6].map(stored))
    strictEqual(b[12], 0.75)
  })

  /** A reset starts the buffer again rather than releasing it. */
  test('starts again on a reset', () => {
    const sprites = new Sprites()
    sprites.put(0, 0, 1, KIND.star, 1)
    sprites.reset()
    strictEqual(sprites.count, 0)
    strictEqual(sprites.filled().length, 0)
  })

  /** The buffer grows by doubling, since it is refilled on every frame. */
  test('grows to hold more bodies than it started with', () => {
    const sprites = new Sprites()
    for (let i = 0; i < 9000; i++) {
      sprites.put(i, 0, 1, KIND.star, 1)
    }
    strictEqual(sprites.count, 9000)
    strictEqual(sprites.filled().length, 9000 * STRIDE)
    strictEqual(sprites.filled()[8999 * STRIDE], 8999)
  })

  /** What is filled is a window on the buffer, so the GPU reads no further. */
  test('hands back only what was filled', () => {
    const sprites = new Sprites()
    sprites.put(1, 2, 3, KIND.star, 1)
    sprites.put(4, 5, 6, KIND.star, 1)
    strictEqual(sprites.filled().length, 2 * STRIDE)
  })

  /**
   * A pane drawn again unchanged needs its own copy, since the buffer is
   * refilled for the other pane in between.
   */
  test('copies what was filled for a pane drawn again', () => {
    const sprites = new Sprites()
    sprites.put(1, 2, 3, KIND.star, 1)
    const kept = sprites.snapshot()
    sprites.reset()
    sprites.put(9, 9, 9, KIND.star, 1)
    strictEqual(kept[0], 1)
    strictEqual(sprites.filled()[0], 9)
  })
})

describe('tint', () => {
  /** Hotter than the neutral point the colour runs to white and then to blue. */
  test('paints a hot body blue', () => {
    const sprites = new Sprites()
    sprites.tint(20)
    const [r, g, b] = sprites.colour
    ok(b > r, `${r}, ${g}, ${b}`)
  })

  /** Cooler than the neutral point it runs to orange and then to red. */
  test('paints a cool body red', () => {
    const sprites = new Sprites()
    sprites.tint(330)
    const [r, g, b] = sprites.colour
    ok(r > b, `${r}, ${g}, ${b}`)
  })

  /** At the neutral point itself the two sides have to meet. */
  test('meets at the neutral point', () => {
    const below = new Sprites()
    below.tint(153.999)
    const above = new Sprites()
    above.tint(154)
    ok(
      below.colour.every((x, i) => Math.abs(x - above.colour[i]) < 0.01),
      `${below.colour.join()} against ${above.colour.join()}`,
    )
  })

  /** Past the coolest the colour is held, rather than running out of range. */
  test('holds the colour past the coolest it paints', () => {
    const far = new Sprites()
    far.tint(1e6)
    const edge = new Sprites()
    edge.tint(330)
    deepStrictEqual([...far.colour], [...edge.colour])
  })

  test('keeps every channel between 0 and 1', () => {
    const sprites = new Sprites()
    for (let mi = 0; mi < 600; mi += 3) {
      sprites.tint(mi)
      for (const x of sprites.colour) {
        ok(x >= 0 && x <= 1, `at ${mi} a channel is ${x}`)
      }
    }
  })
})
