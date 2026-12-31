import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { failures, isAbsent, listed, revisions, updates } from '../tools/lib/pushed-commits.ts'
import { gitOutput } from '../tools/lib/git.ts'

const ALL_ZERO = '0'.repeat(40)

describe('updates', () => {
  /** Git writes `<local-ref> <local-sha> <remote-ref> <remote-sha>`, and only the shas are read. */
  test('reads the local and remote shas of one line', () => {
    deepStrictEqual(updates(['refs/heads/master abc refs/heads/master def']), [['abc', 'def']])
  })

  test('reads every line it is given', () => {
    deepStrictEqual(updates(['a b c d', 'e f g h']), [
      ['b', 'd'],
      ['f', 'h'],
    ])
  })

  /** Git ends its input with a newline, which arrives here as an empty last line. */
  test('skips an empty line', () => {
    deepStrictEqual(updates(['a b c d', '']), [['b', 'd']])
  })

  test('skips a line of fewer than four fields', () => {
    deepStrictEqual(updates(['a b c']), [])
  })

  test('reads a line separated by more than one space', () => {
    deepStrictEqual(updates(['a   b  c    d']), [['b', 'd']])
  })

  test('reads nothing from no lines at all', () => {
    deepStrictEqual(updates([]), [])
  })
})

describe('isAbsent', () => {
  test('the all-zero object is absent', () => {
    ok(isAbsent(ALL_ZERO))
  })

  test('the empty string is absent', () => {
    ok(isAbsent(''))
  })

  test('a sha is present', () => {
    ok(!isAbsent('1234567890abcdef1234567890abcdef12345678'))
  })

  /** The test is anchored and total, so a sha that merely starts with zeros is present. */
  test('a sha that begins with zeros is present', () => {
    ok(!isAbsent('0000000000000000000000000000000000000001'))
  })
})

describe('listed', () => {
  test('asks for the range when the remote tip can be named', () => {
    deepStrictEqual(listed('local', 'remote', true), ['rev-list', 'remote..local'])
  })

  /** Where no range can be asked for, what no remote holds is asked for instead. */
  test('asks for what no remote holds when the remote tip cannot be named', () => {
    const args = listed('local', 'remote', false)
    ok(args.includes('--not'))
    ok(args.includes('--remotes'))
    ok(args.some(argument => argument.startsWith('--max-count=')))
  })
})

/** A throwaway repository, so `revisions` and `failures` are asked of a real git. */
function repository(): string {
  const root = mkdtempSync(join(tmpdir(), 'pushed-commits-'))
  gitOutput(['init', '--quiet', '--initial-branch=master'], root)
  gitOutput(['config', 'user.name', 'Test'], root)
  gitOutput(['config', 'user.email', 'test@example.com'], root)
  gitOutput(['config', 'commit.gpgsign', 'false'], root)
  return root
}

function commit(root: string, message: string): string {
  gitOutput(['commit', '--quiet', '--allow-empty', '--no-verify', '-m', message], root)
  return gitOutput(['rev-parse', 'HEAD'], root).trim()
}

describe('revisions', () => {
  const root = repository()
  const first = commit(root, 'feat: the first')
  const second = commit(root, 'feat: the second')

  /** A deletion sends no commit, so there is nothing to check. */
  test('a local side that is absent sends nothing', () => {
    deepStrictEqual(revisions(root, ALL_ZERO, first), [])
  })

  test('a range names the commits after the remote tip, newest first', () => {
    deepStrictEqual(revisions(root, second, first), [second])
  })

  test('a range names nothing when the two sides are the same commit', () => {
    deepStrictEqual(revisions(root, second, second), [])
  })

  /** This clone has no remote, so nothing is held by one and the whole history is named. */
  test('a remote side that is absent names what no remote holds', () => {
    deepStrictEqual(revisions(root, second, ALL_ZERO), [second, first])
  })

  /**
   * A remote tip this clone has never fetched cannot begin a range, so it is
   * read the same way as a branch the remote does not have.
   */
  test('a remote tip this clone does not hold names what no remote holds', () => {
    deepStrictEqual(revisions(root, second, '1234567890abcdef1234567890abcdef12345678'), [second, first])
  })
})

/**
 * The failures of a push of one commit per subject.
 *
 * Each call builds a repository of its own, so one case's commits are not in
 * another case's range.
 */
function pushing(subjects: readonly string[]): ReturnType<typeof failures> {
  const root = repository()
  const base = commit(root, 'feat: the base')
  const local = subjects.reduce((_, subject) => commit(root, subject), base)
  return failures(root, [`refs/heads/master ${local} refs/heads/master ${base}`])
}

describe('failures', () => {
  test('reports nothing for a commit every check passes', () => {
    deepStrictEqual(pushing(['feat: a good subject']), [])
  })

  test('reports a commit carrying a bare reference', () => {
    const found = pushing(['fix: close #123'])
    strictEqual(found.length, 1)
    strictEqual(found[0].subject, 'fix: close #123')
  })

  test('reports a commit carrying a bare mention', () => {
    const found = pushing(['docs: ping @someone'])
    strictEqual(found.length, 1)
  })

  /** The report names the commit, because the fix is a rebase and it has to be found. */
  test('the report carries the revision it is about', () => {
    const found = pushing(['fix: close #123'])
    strictEqual(found[0].revision.length, 40)
  })

  /** Whoever is about to rebase wants the whole list before starting. */
  test('reports every failing commit rather than stopping at the first', () => {
    strictEqual(pushing(['fix: close #1', 'fix: close #2']).length, 2)
  })

  test('reports only the failing commits of a push that also sends good ones', () => {
    const found = pushing(['feat: a good one', 'fix: close #1', 'feat: another good one'])
    strictEqual(found.length, 1)
    strictEqual(found[0].subject, 'fix: close #1')
  })

  /** One check per commit, so the author is not handed the same commit twice. */
  test('reports one failure for a commit that breaks more than one check', () => {
    strictEqual(pushing(['a thing #123']).length, 1)
  })

  test('reports nothing when the push sends no commit', () => {
    deepStrictEqual(pushing([]), [])
  })

  /**
   * A push of one branch to two remote refs names the same commits twice, and
   * whoever is about to rebase should see each of them once.
   */
  test('reports a commit once however many updates name it', () => {
    const root = repository()
    const base = commit(root, 'feat: the base')
    const local = commit(root, 'fix: close #123')
    const line = `refs/heads/master ${local} refs/heads/master ${base}`
    strictEqual(failures(root, [line, line]).length, 1)
  })

  /**
   * `git commit --allow-empty-message` writes a commit with nothing to check,
   * and so does the empty tree at the start of a history rewrite.
   */
  test('skips a commit whose message is empty', () => {
    const root = repository()
    const base = commit(root, 'feat: the base')
    gitOutput(['commit', '--quiet', '--allow-empty', '--allow-empty-message', '--no-verify', '-m', ''], root)
    const local = gitOutput(['rev-parse', 'HEAD'], root).trim()
    deepStrictEqual(failures(root, [`refs/heads/master ${local} refs/heads/master ${base}`]), [])
  })
})
