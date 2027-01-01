import { deepStrictEqual, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { FOLDS, isFold, isSection, readFolded, SECTIONS, writeFolded } from '../src/sections.ts'

describe('the panel sections', () => {
  test('names each section once', () => {
    strictEqual(new Set(SECTIONS).size, SECTIONS.length)
  })

  test('recognises each name it draws', () => {
    for (const name of SECTIONS) {
      strictEqual(isSection(name), true, name)
    }
  })

  /** A section the panel no longer draws is no section of it, whatever a store holds. */
  test('recognises nothing else', () => {
    for (const value of ['', 'Ground', 'panel', 'share', ' ground', 'ground ', 0, null, undefined, {}, ['ground']]) {
      strictEqual(isSection(value), false, JSON.stringify(value))
    }
  })

  test('recognises every name a stored fold list may hold', () => {
    for (const name of FOLDS) {
      strictEqual(isFold(name), true, name)
    }
  })

  test('recognises nothing a stored fold list may not hold', () => {
    for (const value of ['', 'Share', 'panel', ' share', 0, null, undefined, {}]) {
      strictEqual(isFold(value), false, JSON.stringify(value))
    }
  })

  test('reads an empty list as nothing folded', () => {
    deepStrictEqual(readFolded(''), new Set())
  })

  test('reads the names a list gives', () => {
    deepStrictEqual(readFolded('sky ground'), new Set(['ground', 'sky']))
  })

  /** A list naming what no panel ever drew is one no panel wrote. */
  test('refuses a list naming anything else', () => {
    for (const text of ['sky ground trains', 'trains', ' ', 'sky  ground', 'SKY']) {
      strictEqual(readFolded(text), null, JSON.stringify(text))
    }
  })

  /**
   * A stored list written before a section left the panel still names it, and
   * a sandbox holding a name this page cannot read is thrown away whole.
   */
  test('reads a name the panel no longer draws', () => {
    deepStrictEqual(readFolded('ground share'), new Set(['ground', 'share']))
  })

  /** What the panel has no section for is gone from the next thing written. */
  test('writes nothing for a name the panel no longer draws', () => {
    strictEqual(writeFolded(new Set(['ground', 'share'])), 'ground')
  })

  test('reads a repeated name once', () => {
    deepStrictEqual(readFolded('sky sky'), new Set(['sky']))
  })

  test('writes in the order the panel draws', () => {
    strictEqual(writeFolded(new Set(['sky', 'ground', 'air'])), 'ground air sky')
  })

  test('writes nothing for nothing folded', () => {
    strictEqual(writeFolded(new Set()), '')
  })

  /** What is written is what is read back, for every set of sections. */
  test('reads back what it writes', () => {
    for (const taken of [[], ['ground'], ['air', 'sky'], [...SECTIONS]] as const) {
      const folded = new Set(taken)
      deepStrictEqual(readFolded(writeFolded(folded)), folded)
    }
  })
})
