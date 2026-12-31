import { strictEqual, deepStrictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { takeLiteral, takeRun, takeWhile } from '../tools/lib/take.ts'

describe('takeWhile', () => {
  /** The prefix and the remainder are both returned, which is what lets a caller go on. */
  test('takes the longest run of allowed characters', () => {
    deepStrictEqual(takeWhile('123abc', new Set('0123456789')), ['123', 'abc'])
  })

  /** A `take*` declines rather than returning an empty prefix, so the caller can try another. */
  test('declines when the first character is not allowed', () => {
    strictEqual(takeWhile('abc', new Set('0123456789')), null)
  })

  /** The empty string has no first character to allow. */
  test('declines empty input', () => {
    strictEqual(takeWhile('', new Set('0123456789')), null)
  })

  /** Running to the end leaves an empty remainder, which is what an owning parse requires. */
  test('leaves an empty remainder when it consumes everything', () => {
    deepStrictEqual(takeWhile('123', new Set('0123456789')), ['123', ''])
  })
})

describe('takeLiteral', () => {
  test('takes a prefix the text starts with', () => {
    deepStrictEqual(takeLiteral('feat: a', 'feat'), ['feat', ': a'])
  })

  test('declines a prefix the text does not start with', () => {
    strictEqual(takeLiteral('fix: a', 'feat'), null)
  })

  /** A `take*` consumes a prefix, so a match further along the text is not one. */
  test('declines a prefix the text holds somewhere other than the start', () => {
    strictEqual(takeLiteral('a feat: thing', 'feat'), null)
  })

  test('takes an empty prefix, leaving the text whole', () => {
    deepStrictEqual(takeLiteral('feat: a', ''), ['', 'feat: a'])
  })
})

describe('takeRun', () => {
  test('takes repetitions of one character and stops at the next', () => {
    deepStrictEqual(takeRun('```code', '`'), ['```', 'code'])
  })

  test('declines where the character is not first', () => {
    strictEqual(takeRun('code```', '`'), null)
  })
})
