/** Running `git` and reading its output. */

import { spawnSync } from 'node:child_process'

/** A `git` invocation that exited non-zero. */
export class GitError extends Error {}

/**
 * Whether `git` exited zero, for a question whose answer is the status.
 *
 * `gitOutput` throws on a non-zero exit, which is what a caller reading the
 * output wants and the opposite of what a caller asking a yes-or-no question
 * wants. `cat-file -e` reports a missing object by exiting non-zero and
 * writing nothing at all, so asking it through `gitOutput` turns "no" into an
 * exception.
 */
export function gitSucceeds(args: readonly string[], cwd?: string): boolean {
  return spawnSync('git', args, { cwd, encoding: 'utf8' }).status === 0
}

/**
 * Run `git` with the given arguments and return its standard output.
 *
 * The output keeps whatever trailing newline git wrote. A caller comparing a
 * commit message needs those bytes; a caller reading one line strips them.
 */
export function gitOutput(args: readonly string[], cwd?: string): string {
  const process_ = spawnSync('git', args, { cwd, encoding: 'utf8' })
  if (process_.status !== 0) {
    const command = ['git', ...args].join(' ')
    throw new GitError(`${command} exited ${process_.status}: ${(process_.stderr ?? '').trim()}`)
  }
  return process_.stdout
}
