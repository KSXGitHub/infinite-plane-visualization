import { match, ok, strictEqual } from 'node:assert/strict'
import { afterEach, describe, test } from 'node:test'
import {
  bareIssueReferenceCheck,
  bareMentionCheck,
  CHECKS,
  conventionalSubjectCheck,
  isConventional,
  LONG_SUBJECT_OPT_OUT,
  multilineSubjectCheck,
  REPOSITORY,
  SUBJECT_LIMIT,
  subjectLengthCheck,
  takeScope,
  takeType,
  TYPES,
} from '../tools/lib/commit-checks.ts'
import { fromStored } from '../tools/lib/commit-message.ts'

/** Run the whole ordered set the way a hook does, reporting only the first failure. */
function firstReport(message: string): string | null {
  const parsed = fromStored(message)
  for (const check of CHECKS) {
    const report = check(parsed)
    if (report !== null) {
      return report
    }
  }
  return null
}

describe('bareIssueReferenceCheck', () => {
  test('accepts a message with no reference at all', () => {
    strictEqual(bareIssueReferenceCheck(fromStored('feat: a thing')), null)
  })

  test('rejects a bare reference in the subject', () => {
    match(bareIssueReferenceCheck(fromStored('fix: close #123')) ?? '', /bare "#NNN"/)
  })

  test('rejects a bare reference in the body', () => {
    match(bareIssueReferenceCheck(fromStored('fix: a thing\n\nCloses #7.')) ?? '', /#7/)
  })

  test('accepts a reference qualified with this repository', () => {
    strictEqual(bareIssueReferenceCheck(fromStored(`fix: close ${REPOSITORY}#123`)), null)
  })

  test('accepts a reference qualified with another repository', () => {
    strictEqual(bareIssueReferenceCheck(fromStored('fix: see owner/repo#123')), null)
  })

  test('accepts an absolute URL', () => {
    strictEqual(bareIssueReferenceCheck(fromStored('fix: see https://github.com/owner/repo/issues/123')), null)
  })

  /** The report is what the author reads, so it names every reference rather than one. */
  test('names each distinct reference it found', () => {
    const report = bareIssueReferenceCheck(fromStored('fix: a thing\n\nCloses #7 and #9 and #7.')) ?? ''
    match(report, /#7/)
    match(report, /#9/)
    strictEqual(report.split('#7').length - 1, 1)
  })
})

describe('bareMentionCheck', () => {
  test('accepts a message with no handle', () => {
    strictEqual(bareMentionCheck(fromStored('feat: a thing')), null)
  })

  test('rejects a bare handle', () => {
    match(bareMentionCheck(fromStored('docs: thanks @someone')) ?? '', /@someone/)
  })

  test('accepts a handle wrapped in backticks', () => {
    strictEqual(bareMentionCheck(fromStored('docs: thanks `@someone`')), null)
  })

  /** GitHub needs a boundary before the `@`, so an address is not a mention. */
  test('accepts an email address', () => {
    strictEqual(bareMentionCheck(fromStored('docs: write to user@example.com')), null)
  })
})

describe('multilineSubjectCheck', () => {
  test('accepts a subject of one line', () => {
    strictEqual(multilineSubjectCheck(fromStored('feat: a thing')), null)
  })

  test('accepts a subject followed by a blank line and a body', () => {
    strictEqual(multilineSubjectCheck(fromStored('feat: a thing\n\nthe body')), null)
  })

  test('rejects a first paragraph of two lines', () => {
    match(multilineSubjectCheck(fromStored('feat: a thing\nand another')) ?? '', /more than one line/)
  })

  /** The report shows what git would make of it, which is the point the author is missing. */
  test('shows the subject git would join the lines into', () => {
    match(multilineSubjectCheck(fromStored('feat: a thing\nand another')) ?? '', /feat: a thing and another/)
  })
})

describe('subjectLengthCheck', () => {
  afterEach(() => {
    delete process.env[LONG_SUBJECT_OPT_OUT]
  })

  test('accepts a subject at the limit', () => {
    const subject = `feat: ${'a'.repeat(SUBJECT_LIMIT - 6)}`
    strictEqual(subject.length, SUBJECT_LIMIT)
    strictEqual(subjectLengthCheck(fromStored(subject)), null)
  })

  test('rejects a subject one character past the limit', () => {
    const subject = `feat: ${'a'.repeat(SUBJECT_LIMIT - 5)}`
    strictEqual(subject.length, SUBJECT_LIMIT + 1)
    match(subjectLengthCheck(fromStored(subject)) ?? '', /too long/)
  })

  /**
   * The count is of code points, so an accented subject is judged by what
   * GitHub displays rather than by the bytes it takes.
   */
  test('counts a character written outside ASCII once', () => {
    const subject = `feat: ${'é'.repeat(SUBJECT_LIMIT - 6)}`
    strictEqual(subjectLengthCheck(fromStored(subject)), null)
  })

  test('counts an astral character once', () => {
    const subject = `feat: ${'𝐀'.repeat(SUBJECT_LIMIT - 6)}`
    strictEqual(subjectLengthCheck(fromStored(subject)), null)
  })

  test('the opt-out skips the check', () => {
    process.env[LONG_SUBJECT_OPT_OUT] = 'true'
    strictEqual(subjectLengthCheck(fromStored(`feat: ${'a'.repeat(SUBJECT_LIMIT)}`)), null)
  })

  test('the opt-out set to false still enforces the cap', () => {
    process.env[LONG_SUBJECT_OPT_OUT] = 'false'
    match(subjectLengthCheck(fromStored(`feat: ${'a'.repeat(SUBJECT_LIMIT)}`)) ?? '', /too long/)
  })

  test('an empty opt-out still enforces the cap', () => {
    process.env[LONG_SUBJECT_OPT_OUT] = ''
    match(subjectLengthCheck(fromStored(`feat: ${'a'.repeat(SUBJECT_LIMIT)}`)) ?? '', /too long/)
  })

  /** A misspelt opt-out must not silently fail to apply, so it is rejected outright. */
  test('rejects an opt-out spelt as anything else', () => {
    process.env[LONG_SUBJECT_OPT_OUT] = 'yes'
    match(subjectLengthCheck(fromStored('feat: a thing')) ?? '', /must be 'true', 'false', empty, or unset/)
  })
})

describe('takeType', () => {
  test('takes a type the set holds', () => {
    strictEqual(takeType('feat: a thing')?.[0], 'feat')
  })

  test('declines a word the set does not hold', () => {
    strictEqual(takeType('frobnicate: a thing'), null)
  })

  /** The types are lowercase, so a capitalised one is not one of them. */
  test('declines a capitalised type', () => {
    strictEqual(takeType('Feat: a thing'), null)
  })

  test('declines input that starts with no letter', () => {
    strictEqual(takeType(': a thing'), null)
  })

  test('takes every type the set holds', () => {
    for (const type of TYPES) {
      strictEqual(takeType(`${type}: a thing`)?.[0], type)
    }
  })
})

describe('takeScope', () => {
  test('takes a scope with its parentheses', () => {
    strictEqual(takeScope('(shaders): a thing')?.[0], '(shaders)')
  })

  test('leaves the remainder after the closing parenthesis', () => {
    strictEqual(takeScope('(shaders): a thing')?.[1], ': a thing')
  })

  test('declines text that opens no scope', () => {
    strictEqual(takeScope(': a thing'), null)
  })

  test('declines a scope that is never closed', () => {
    strictEqual(takeScope('(shaders: a thing'), null)
  })

  /** An empty scope says nothing, so it is not a scope. */
  test('declines an empty scope', () => {
    strictEqual(takeScope('(): a thing'), null)
  })
})

describe('isConventional', () => {
  test('accepts a type and a description', () => {
    ok(isConventional('feat: a thing'))
  })

  test('accepts a scope', () => {
    ok(isConventional('fix(shaders): a thing'))
  })

  test('accepts a breaking change marked after the type', () => {
    ok(isConventional('feat!: a thing'))
  })

  test('accepts a breaking change marked after the scope', () => {
    ok(isConventional('feat(camera)!: a thing'))
  })

  test('rejects a subject with no type', () => {
    ok(!isConventional('a thing'))
  })

  test('rejects a type the set does not hold', () => {
    ok(!isConventional('frobnicate: a thing'))
  })

  /** The separator is a colon and a space, which is what the specification writes. */
  test('rejects a colon with no space after it', () => {
    ok(!isConventional('feat:a thing'))
  })

  test('rejects a description that is empty', () => {
    ok(!isConventional('feat: '))
  })

  test('rejects a description of nothing but spaces', () => {
    ok(!isConventional('feat:    '))
  })

  /** The parse owns the whole subject, so a tail it does not recognise fails. */
  test('rejects a type followed by something other than a scope or a separator', () => {
    ok(!isConventional('feat something: a thing'))
  })

  test('rejects an empty subject', () => {
    ok(!isConventional(''))
  })
})

describe('conventionalSubjectCheck', () => {
  test('accepts a conventional subject', () => {
    strictEqual(conventionalSubjectCheck(fromStored('feat: a thing')), null)
  })

  test('rejects a subject that is not one', () => {
    match(conventionalSubjectCheck(fromStored('a thing')) ?? '', /Conventional Commits header/)
  })

  /** The report lists the types, so the author does not have to find them. */
  test('names the types it accepts', () => {
    const report = conventionalSubjectCheck(fromStored('a thing')) ?? ''
    for (const type of TYPES) {
      match(report, new RegExp(type))
    }
  })
})

describe('CHECKS', () => {
  test('accepts a message every check passes', () => {
    strictEqual(firstReport('feat: let the camera retreat to infinity\n\nA body.'), null)
  })

  /**
   * The subject's shape is judged after it is known to be one line, so a
   * message that breaks both is reported as the multiline one. Reporting the
   * shape first would describe a subject the author did not write.
   */
  test('reports a multiline subject before its shape', () => {
    match(firstReport('a thing\nand another') ?? '', /more than one line/)
  })

  /** A reference is reported before the shape, because it fails whatever the shape is. */
  test('reports a bare reference before the shape', () => {
    match(firstReport('a thing #123') ?? '', /bare "#NNN"/)
  })
})
