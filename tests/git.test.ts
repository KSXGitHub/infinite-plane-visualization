import { match, ok, strictEqual, throws } from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { GitError, gitOutput, gitSucceeds } from '../tools/lib/git.ts'

/** A throwaway repository holding one commit. */
function repository(): { root: string; revision: string } {
  const root = mkdtempSync(join(tmpdir(), 'git-'))
  gitOutput(['init', '--quiet', '--initial-branch=master'], root)
  gitOutput(['config', 'user.name', 'Test'], root)
  gitOutput(['config', 'user.email', 'test@example.com'], root)
  gitOutput(['config', 'commit.gpgsign', 'false'], root)
  gitOutput(['commit', '--quiet', '--allow-empty', '--no-verify', '-m', 'feat: a thing'], root)
  return { root, revision: gitOutput(['rev-parse', 'HEAD'], root).trim() }
}

describe('gitSucceeds', () => {
  const { root, revision } = repository()

  test('reports a commit the repository holds', () => {
    ok(gitSucceeds(['cat-file', '-e', `${revision}^{commit}`], root))
  })

  /**
   * `cat-file -e` reports a missing object by exiting non-zero and writing
   * nothing, which is why the question is asked this way rather than through
   * `gitOutput`.
   */
  test('reports a commit the repository does not hold', () => {
    ok(!gitSucceeds(['cat-file', '-e', '1234567890abcdef1234567890abcdef12345678^{commit}'], root))
  })
})

describe('gitOutput', () => {
  const { root, revision } = repository()

  test('returns what git wrote', () => {
    strictEqual(gitOutput(['log', '-1', '--format=%s', revision], root).trim(), 'feat: a thing')
  })

  /** A caller comparing a commit message needs the bytes git wrote, newline included. */
  test('keeps the trailing newline', () => {
    ok(gitOutput(['log', '-1', '--format=%s', revision], root).endsWith('\n'))
  })

  test('throws on a non-zero exit', () => {
    throws(() => gitOutput(['cat-file', '-e', 'nonsuch^{commit}'], root), GitError)
  })

  /**
   * git never runs when its working directory is not there, so it writes no
   * diagnostic and the report has to say why by itself.
   */
  test('throws when git cannot be run at all', () => {
    throws(() => gitOutput(['status'], join(root, 'nonsuch')), /could not be run/)
  })

  /** The report names the command, because a hook's failure is read without a debugger. */
  test('the error names the command it ran', () => {
    try {
      gitOutput(['rev-parse', '--verify', 'nonsuch'], root)
      ok(false, 'gitOutput returned instead of throwing')
    } catch (error) {
      ok(error instanceof GitError)
      match(error.message, /git rev-parse --verify nonsuch/)
    }
  })
})
