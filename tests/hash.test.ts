import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { hash2, valueNoise } from '../src/hash.ts'

/**
 * The values here come from running the original `h21` and `vn`, copied out of
 * the `life.js` of commit bc43e33, which this module replaced. A change to
 * either number is a change to where every plant and every vehicle stands, so
 * it is a drift rather than a correction unless the GLSL moves with it.
 */
describe('hash2', () => {
  test('answers the original at chosen cells', () => {
    strictEqual(hash2(0, 0), 0)
    strictEqual(hash2(1, 2), 0.8830856763474317)
    strictEqual(hash2(-1, -1), 0.17023825029041656)
    strictEqual(hash2(123456, 654321), 0.7357713019958565)
  })

  test('stays between 0 and 1', () => {
    for (let x = -50; x < 50; x++) {
      for (let y = -3; y < 3; y++) {
        const h = hash2(x, y)
        ok(h >= 0 && h < 1, `hash2(${x}, ${y}) = ${h}`)
      }
    }
  })

  /**
   * The two axes carry different multipliers, so swapping them has to give a
   * different answer: a symmetric hash would put the forest on a diagonal.
   */
  test('is not symmetric in its two arguments', () => {
    ok(hash2(3, 7) !== hash2(7, 3))
  })

  /**
   * The hash must be unsigned 32-bit on both sides. In TypeScript that means
   * `Math.imul` and `>>> 0`: plain multiplication loses the low bits past 2⁵³
   * and gives another answer here.
   */
  test('wraps at 32 bits rather than losing precision', () => {
    strictEqual(hash2(2 ** 31, 0), hash2(-(2 ** 31), 0))
    ok(hash2(2 ** 32 + 5, 0) === hash2(5, 0))
  })
})

describe('valueNoise', () => {
  test('answers the original at chosen points', () => {
    strictEqual(valueNoise(0.5, 0.5), 0.4850625395904796)
    strictEqual(valueNoise(-3.25, 7.75), 0.33850614645289745)
  })

  /** At a whole number it is the hash of that cell, with no blend at all. */
  test('is the hash of that cell at a corner', () => {
    strictEqual(valueNoise(4, 9), hash2(4, 9))
    strictEqual(valueNoise(-2, 0), hash2(-2, 0))
  })

  test('stays between 0 and 1', () => {
    for (let i = 0; i < 400; i++) {
      const v = valueNoise(i * 0.37 - 70, i * 0.11 + 3)
      ok(v >= 0 && v <= 1, `valueNoise at step ${i} = ${v}`)
    }
  })

  /**
   * The ground paint and the plant placement read this at points a hair apart,
   * so a step between two cells would show as a seam in the meadow.
   */
  test('changes smoothly across a cell boundary', () => {
    const before = valueNoise(5 - 1e-6, 2.5)
    const after = valueNoise(5 + 1e-6, 2.5)
    ok(Math.abs(after - before) < 1e-5, `${before} then ${after}`)
  })
})
