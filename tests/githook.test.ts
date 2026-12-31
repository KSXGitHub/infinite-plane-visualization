import { match, ok, strictEqual } from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { gitOutput } from '../tools/lib/git.ts'
import { repositoryRoot } from '../tools/lib/layout.ts'

const HOOK = join(repositoryRoot(), 'tools', 'githook.ts')

interface Run {
  readonly status: number
  readonly stdout: string
  readonly stderr: string
}

/** Run the command the way a hook does, with the refs a push would feed it on stdin. */
function run(args: readonly string[], stdin = ''): Run {
  const finished = spawnSync(process.execPath, [HOOK, ...args], { input: stdin, encoding: 'utf8' })
  return { status: finished.status ?? -1, stdout: finished.stdout, stderr: finished.stderr }
}

function messageFile(text: string): string {
  const file = join(mkdtempSync(join(tmpdir(), 'githook-')), 'COMMIT_EDITMSG')
  writeFileSync(file, text)
  return file
}

describe('the command itself', () => {
  test('prints the usage and fails when given no hook', () => {
    const finished = run([])
    strictEqual(finished.status, 2)
    match(finished.stderr, /Usage: githook\.ts/)
  })

  test('prints the usage and fails for a hook it does not know', () => {
    const finished = run(['post-receive'])
    strictEqual(finished.status, 2)
    match(finished.stderr, /Usage: githook\.ts/)
  })

  /** A hook's explanation must not land in whatever was reading its output. */
  test('writes its report to stderr and leaves stdout empty', () => {
    strictEqual(run(['post-receive']).stdout, '')
  })
})

describe('commit-msg', () => {
  test('fails when given no message file', () => {
    const finished = run(['commit-msg'])
    strictEqual(finished.status, 2)
    match(finished.stderr, /needs the path of the message file/)
  })

  test('accepts a message every check passes', () => {
    strictEqual(run(['commit-msg', messageFile('feat: a thing\n')]).status, 0)
  })

  test('rejects a message carrying a bare reference', () => {
    const finished = run(['commit-msg', messageFile('fix: close #123\n')])
    strictEqual(finished.status, 1)
    match(finished.stderr, /bare "#NNN"/)
  })

  test('rejects a subject that is not a Conventional Commits header', () => {
    strictEqual(run(['commit-msg', messageFile('a thing\n')]).status, 1)
  })

  /** Git rejects an empty message itself, so there is nothing here to report on. */
  test('accepts a message of nothing but comments', () => {
    strictEqual(run(['commit-msg', messageFile('# Please enter a commit message.\n#\n')]).status, 0)
  })

  test('accepts an empty message', () => {
    strictEqual(run(['commit-msg', messageFile('')]).status, 0)
  })

  /** Under `git commit -v` the diff follows the scissors line, and is not the message. */
  test('ignores what git put after the scissors line', () => {
    const text = 'feat: a thing\n\n# ------------------------ >8 ------------------------\ndiff --git a/x b/x\n+#123\n'
    strictEqual(run(['commit-msg', messageFile(text)]).status, 0)
  })

  test('rejects a reference written in the body', () => {
    strictEqual(run(['commit-msg', messageFile('feat: a thing\n\nCloses #7.\n')]).status, 1)
  })
})

function commit(root: string, message: string): string {
  gitOutput(['commit', '--quiet', '--allow-empty', '--no-verify', '-m', message], root)
  return gitOutput(['rev-parse', 'HEAD'], root).trim()
}

/** A throwaway repository, because the hook reads the commits a push would send. */
function repository(): { root: string; base: string } {
  const root = mkdtempSync(join(tmpdir(), 'githook-push-'))
  gitOutput(['init', '--quiet', '--initial-branch=master'], root)
  gitOutput(['config', 'user.name', 'Test'], root)
  gitOutput(['config', 'user.email', 'test@example.com'], root)
  gitOutput(['config', 'commit.gpgsign', 'false'], root)
  return { root, base: commit(root, 'feat: the base') }
}

/** Run `pre-push` over a branch holding one commit per subject, as a push of it would. */
function push(subjects: readonly string[]): Run {
  const { root, base } = repository()
  const local = subjects.reduce((_, subject) => commit(root, subject), base)
  return run(['--repo', root, 'pre-push'], `refs/heads/master ${local} refs/heads/master ${base}\n`)
}

describe('pre-push', () => {
  test('accepts a push whose commits every check passes', () => {
    strictEqual(push(['feat: a good subject']).status, 0)
  })

  test('rejects a push carrying a commit a check rejects', () => {
    const finished = push(['fix: close #123'])
    strictEqual(finished.status, 1)
    match(finished.stderr, /Push rejected/)
  })

  /** The fix is an interactive rebase, so the report says so. */
  test('the report says how to rewrite the commits', () => {
    match(push(['fix: close #123']).stderr, /git rebase -i/)
  })

  test('the report counts the commits it rejected', () => {
    match(push(['fix: close #1', 'fix: close #2']).stderr, /2 commit\(s\)/)
  })

  /** Run by hand there is nothing on stdin, so there is no update to check. */
  test('accepts a run with nothing on stdin', () => {
    const { root } = repository()
    strictEqual(run(['--repo', root, 'pre-push'], '').status, 0)
  })

  /** Git runs the hook inside the repository, so the checkout is where it looks. */
  test('falls back to this checkout when no repository is named', () => {
    strictEqual(run(['pre-push'], '').status, 0)
  })

  test('writes its report to stderr and leaves stdout empty', () => {
    const finished = push(['fix: close #123'])
    strictEqual(finished.stdout, '')
    ok(finished.stderr.length > 0)
  })
})
