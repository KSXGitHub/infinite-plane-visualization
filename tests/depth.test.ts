import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { depthOf } from '../src/depth.ts'

/**
 * The values here come from running the original `zOf`, copied out of the
 * `index.html` of commit bc43e33. The ground writes its depth on the GPU
 * through `zm` in `src/shaders/common.glsl` and a sprite carries one from
 * here, so a change to these numbers sinks the stars into the ground.
 */
describe('depthOf', () => {
  test('answers the original at chosen distances', () => {
    strictEqual(depthOf(0), 0)
    strictEqual(depthOf(1), 0.011111111111111112)
    strictEqual(depthOf(-1), -0.011111111111111112)
  })

  test('rises with the distance', () => {
    let last = depthOf(0)
    for (let e = -2; e < 27; e++) {
      const next = depthOf(10 ** e)
      ok(next > last, `10^${e} gave ${next}, after ${last}`)
      last = next
    }
  })

  /**
   * Two distances a hair apart must not land on one depth, which is why the
   * bits are read rather than `log2` taken: a metre at a light-year still has
   * to sort in front of a metre further on.
   */
  test('keeps the order of two nearby distances', () => {
    const near = depthOf(9.4607e15)
    const far = depthOf(9.4607e15 + 1e9)
    ok(far > near, `${near} then ${far}`)
  })

  /** Past the span the value is held at 1, so nothing is written outside it. */
  test('holds at 1 past the furthest distance it covers', () => {
    strictEqual(depthOf(1e30), 1)
    strictEqual(depthOf(Infinity), 1)
  })

  /** 10²⁷ metres is the furthest the sandbox reaches, and lands inside the span. */
  test('leaves room at the furthest distance the sandbox reaches', () => {
    const z = depthOf(1e27)
    ok(z > 0.9 && z < 1, `10^27 gave ${z}`)
  })

  /** A sight line behind the camera carries a negative depth of its own. */
  test('mirrors about zero', () => {
    for (const t of [0.5, 17, 1e9, 1e20]) {
      strictEqual(depthOf(-t), -depthOf(t))
    }
  })
})
