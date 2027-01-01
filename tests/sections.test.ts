import { deepStrictEqual, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { isSection, readFolded, SECTIONS, writeFolded } from '../src/sections.ts'

describe('the panel sections', () => {
  test('names each section once', () => {
    strictEqual(new Set(SECTIONS).size, SECTIONS.length)
  })

  test('recognises each name it draws', () => {
    for (const name of SECTIONS) {
      strictEqual(isSection(name), true, name)
    }
  })

  test('recognises nothing else', () => {
    for (const value of ['', 'Ground', 'panel', ' ground', 'ground ', 0, null, undefined, {}, ['ground']]) {
      strictEqual(isSection(value), false, JSON.stringify(value))
    }
  })

  test('reads an empty list as nothing folded', () => {
    deepStrictEqual(readFolded(''), new Set())
  })

  test('reads the names a list gives', () => {
    deepStrictEqual(readFolded('sky ground'), new Set(['ground', 'sky']))
  })

  /** A name a later version drops leaves nothing for this one to fold. */
  test('refuses a list naming anything else', () => {
    for (const text of ['sky ground trains', 'trains', ' ', 'sky  ground', 'SKY']) {
      strictEqual(readFolded(text), null, JSON.stringify(text))
    }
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
