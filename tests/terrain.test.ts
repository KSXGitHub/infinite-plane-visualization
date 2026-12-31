import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { forest, green, meadow } from '../src/terrain.ts'

/**
 * The values here come from running the original `forest`, the inline green
 * ramp and `meadow`, copied out of the `life.js` of commit bc43e33. The ground
 * shader paints from the same functions in `src/shaders/common.glsl`, so a
 * change here puts a tree on bare paint.
 */
describe('forest', () => {
  test('answers the original at chosen points', () => {
    strictEqual(forest(-540, 640), 377.68272511463596)
    strictEqual(forest(0, 0), -256.0287754891569)
  })

  /** The wood is centred on 540 m west and 640 m north, and reaches no further. */
  test('is inside the wood at its middle and outside it far away', () => {
    ok(forest(-540, 640) > 0)
    ok(forest(0, 0) < 0)
    ok(forest(-540, 4000) < 0)
    ok(forest(2000, 640) < 0)
  })
})

describe('green', () => {
  test('answers the original at chosen points', () => {
    strictEqual(green(0, 0), 1)
    strictEqual(green(68.5, 0), 0.5)
    strictEqual(green(100, 0), 0)
  })

  /** Past 73 m east is the shore, and the salt wind leaves nothing growing. */
  test('falls to nothing at the shore', () => {
    strictEqual(green(73, 0), 0)
    strictEqual(green(64, 0), 1)
  })

  /** Far inland the wind off the sea no longer reaches, and nor does the green. */
  test('falls to nothing far inland', () => {
    strictEqual(green(-1700, 0), 0)
    strictEqual(green(-1200, 0), 1)
  })

  test('falls to nothing far along the shore, either way', () => {
    strictEqual(green(0, 3000), 0)
    strictEqual(green(0, -3000), 0)
    strictEqual(green(0, 2300), 1)
  })
})

describe('meadow', () => {
  test('answers the original at chosen points', () => {
    strictEqual(meadow(0, 0), 0)
    strictEqual(meadow(-200, 400), 0.10895492766871895)
  })

  /** Nothing grows where there is no green to grow in. */
  test('reports nothing where the land is not green', () => {
    strictEqual(meadow(100, 0), 0)
    strictEqual(meadow(-1700, 0), 0)
  })

  /** The paint, the track, the road and the dock are all kept clear. */
  test('keeps off the painted square', () => {
    strictEqual(meadow(4, 18), 0)
  })

  test('keeps off the railway', () => {
    strictEqual(meadow(-6, 400), 0)
  })

  test('keeps off the road', () => {
    strictEqual(meadow(40, 400), 0)
  })

  test('keeps off the dock', () => {
    strictEqual(meadow(60, 142), 0)
  })

  test('stays between 0 and 1', () => {
    for (let i = 0; i < 300; i++) {
      const m = meadow(i * 2.3 - 400, i * 7.1 - 300)
      ok(m >= 0 && m <= 1, `step ${i} gave ${m}`)
    }
  })
})
