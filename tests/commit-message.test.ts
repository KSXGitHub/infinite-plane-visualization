import { deepStrictEqual, strictEqual } from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { commentChar, fromFile, fromStored } from '../tools/lib/commit-message.ts'
import { gitOutput } from '../tools/lib/git.ts'

/** Write a message file the way `git commit` leaves one, and read it back. */
function readMessage(text: string, marker?: string): ReturnType<typeof fromFile> {
  const file = join(mkdtempSync(join(tmpdir(), 'commit-message-')), 'COMMIT_EDITMSG')
  writeFileSync(file, text)
  return marker === undefined ? fromFile(file) : fromFile(file, marker)
}

describe('fromStored', () => {
  test('the subject is the first non-blank line', () => {
    strictEqual(fromStored('\n\nfeat: a thing\n\nbody').subject, 'feat: a thing')
  })

  test('a message of nothing but blank lines has an empty subject', () => {
    strictEqual(fromStored('\n  \n').subject, '')
  })

  /** Git joins every line up to the first blank one, so each of them is part of the title. */
  test('the first paragraph is every line up to the first blank one', () => {
    deepStrictEqual(fromStored('one\ntwo\n\nthree').firstParagraph, ['one', 'two'])
  })

  /** Leading blank lines open no paragraph, so the first paragraph starts at the first word. */
  test('leading blank lines are not the first paragraph', () => {
    deepStrictEqual(fromStored('\n\none\n\ntwo').firstParagraph, ['one'])
  })

  test('the text is the lines joined back together', () => {
    strictEqual(fromStored('one\ntwo').text, 'one\ntwo')
  })
})

describe('fromFile', () => {
  /** `git commit` fills the file with comment lines, and none of them is the author's. */
  test('comment lines are dropped', () => {
    strictEqual(readMessage('feat: a thing\n# Please enter the commit message\n').subject, 'feat: a thing')
  })

  /** Under `git commit -v` the diff follows a scissors line, and holds whatever the diff holds. */
  test('everything after a scissors line is dropped', () => {
    const message = readMessage('feat: a thing\n# ------------------------ >8 ------------------------\n+ @someone\n')
    strictEqual(message.text.includes('@someone'), false)
  })

  test('a file of nothing but comments reads as empty', () => {
    strictEqual(readMessage('# only a comment\n').subject, '')
  })
})

/** A repository whose `core.commentChar` is whatever the case needs. */
function repository(configured: string | null): string {
  const root = mkdtempSync(join(tmpdir(), 'comment-char-'))
  gitOutput(['init', '--quiet', '--initial-branch=master'], root)
  if (configured !== null) {
    gitOutput(['config', 'core.commentChar', configured], root)
  }
  return root
}

describe('commentChar', () => {
  test('honours a character the repository configures', () => {
    strictEqual(commentChar(repository(';')), ';')
  })

  test('falls back where the repository configures none', () => {
    strictEqual(commentChar(repository(null)), '#')
  })

  /**
   * `auto` asks git to pick a character that the message does not already use,
   * and nothing here can know which it picked, so it falls back.
   */
  test('falls back where the repository configures auto', () => {
    strictEqual(commentChar(repository('auto')), '#')
  })
})

describe('fromFile with a comment character handed in', () => {
  test('drops a line starting with that character', () => {
    strictEqual(readMessage('feat: a thing\n; a comment\n', ';').text.includes('a comment'), false)
  })

  /** Under another character, `#` starts an ordinary line the author wrote. */
  test('keeps a line starting with the default character', () => {
    strictEqual(readMessage('feat: a thing\n#123 is the issue\n', ';').text.includes('#123'), true)
  })

  test('stops at a scissors line written with that character', () => {
    const text = 'feat: a thing\n; ----- >8 -----\ndiff --git a/x b/x\n'
    strictEqual(readMessage(text, ';').text.includes('diff --git'), false)
  })
})
