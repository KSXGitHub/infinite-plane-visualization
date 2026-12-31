import { strictEqual, deepStrictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { bareIssueReferences, bareMentions, takeCodeSpan, takeHandle } from '../tools/lib/github-text.ts'

describe('takeCodeSpan', () => {
  test('takes a span with its backticks', () => {
    deepStrictEqual(takeCodeSpan('`code` rest'), ['`code`', ' rest'])
  })

  /** CommonMark closes a run of N backticks with the next run of exactly N. */
  test('a span opened by two backticks may hold one', () => {
    deepStrictEqual(takeCodeSpan('``a `b` c`` rest'), ['``a `b` c``', ' rest'])
  })

  /** This is the case a greedy backtick pattern gets wrong, reading `@foo` as bare. */
  test('a run is closed by a run of the same length', () => {
    deepStrictEqual(takeCodeSpan('``@foo`` rest'), ['``@foo``', ' rest'])
  })

  test('declines a run that never closes', () => {
    strictEqual(takeCodeSpan('`@foo'), null)
  })

  test('declines text that does not start with a backtick', () => {
    strictEqual(takeCodeSpan('code`'), null)
  })
})

describe('takeHandle', () => {
  test('takes letters, digits and hyphens', () => {
    deepStrictEqual(takeHandle('foo-bar9 rest'), ['foo-bar9', ' rest'])
  })

  test('takes a slash-separated second part', () => {
    deepStrictEqual(takeHandle('org/team rest'), ['org/team', ' rest'])
  })

  /** The slash is only taken where a second part follows it. */
  test('a trailing slash is left in the remainder', () => {
    deepStrictEqual(takeHandle('org/ rest'), ['org', '/ rest'])
  })

  test('declines a handle that starts with a hyphen', () => {
    strictEqual(takeHandle('-foo'), null)
  })

  test('declines empty input', () => {
    strictEqual(takeHandle(''), null)
  })
})

describe('bareIssueReferences', () => {
  /** The fault that retired the pattern these replaced: it reported the first and the third. */
  test('reports every reference in a run of them', () => {
    deepStrictEqual(bareIssueReferences('#1 #2 #3'), ['#1', '#2', '#3'])
  })

  test('a reference qualified by an owner and a repository is not bare', () => {
    deepStrictEqual(bareIssueReferences('owner/repo#123'), [])
  })

  /** A word character before the `#` is what stops GitHub autolinking it. */
  test('a reference preceded by a word character is not bare', () => {
    deepStrictEqual(bareIssueReferences('C#123'), [])
  })

  /** A word character after the digits means this is a fragment rather than a reference. */
  test('a fragment is not a reference', () => {
    deepStrictEqual(bareIssueReferences('#L123 #issuecomment-1 #123abc'), [])
  })

  test('digits are required', () => {
    deepStrictEqual(bareIssueReferences('# not a reference'), [])
  })

  /** GitHub autolinks a commit message as plain text, so backticks buy nothing. */
  test('backticks do not exempt a reference', () => {
    deepStrictEqual(bareIssueReferences('`#123`'), ['#123'])
  })
})

describe('bareMentions', () => {
  test('reports a mention', () => {
    deepStrictEqual(bareMentions('thanks @someone for this'), ['@someone'])
  })

  /** This is the escape the repository asks for, so it has to hold for every span length. */
  test('a mention inside a code span is not reported', () => {
    deepStrictEqual(bareMentions('`@foo` and ``@bar``'), [])
  })

  /** GitHub's boundary: a word character before the `@` stops the autolink. */
  test('an email address is not a mention', () => {
    deepStrictEqual(bareMentions('user@example.com'), [])
  })

  test('reports a team mention with its second part', () => {
    deepStrictEqual(bareMentions('ask @org/team'), ['@org/team'])
  })

  /** An unclosed backtick run opens nothing, so what follows it is ordinary text. */
  test('an unclosed backtick run does not hide a mention', () => {
    deepStrictEqual(bareMentions('`@foo'), ['@foo'])
  })

  test('an at sign with no handle after it is not a mention', () => {
    deepStrictEqual(bareMentions('@ @-'), [])
  })
})
