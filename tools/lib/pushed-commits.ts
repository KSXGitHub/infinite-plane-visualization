/**
 * Which commits a push would send, and whether each of them may be published.
 *
 * `commit-msg` can be bypassed and can be missed. `git commit --no-verify`
 * skips it, a clone that has not run `just install-git-hooks` never had it,
 * and a rebase, a cherry-pick, an amend of an older commit and a merge all
 * write messages without calling it. So the same checks run again at the push,
 * which is the last moment a message can be rewritten without rewriting
 * published history.
 *
 * The report names every commit that failed rather than stopping at the first,
 * because the fix is an interactive rebase and whoever is about to do one
 * wants the whole list before starting.
 */

import { CHECKS } from './commit-checks.ts'
import { fromStored } from './commit-message.ts'
import { gitOutput, gitSucceeds } from './git.ts'

/** Anchored and total, which is what a regular expression is right for. */
const ALL_ZERO = /^0+$/
const NEW_BRANCH_LIMIT = 200

/** One commit a push would send that a check rejects. */
export interface Failure {
  readonly revision: string
  readonly subject: string
  readonly report: string
}

/**
 * What `pre-push` is fed: `<local-ref> <local-sha> <remote-ref> <remote-sha>`.
 *
 * A line of fewer than four fields is not an update git wrote, so it is left
 * alone rather than guessed at.
 */
export function updates(lines: readonly string[]): [local: string, remote: string][] {
  const found: [string, string][] = []
  for (const line of lines) {
    const fields = line.split(/\s+/).filter(field => field !== '')
    if (fields.length >= 4) {
      found.push([fields[1], fields[3]])
    }
  }
  return found
}

/**
 * Whether git spelled this side of the update as the all-zero object.
 *
 * Git writes it for a ref that does not exist: on the local side that is a
 * deletion, and on the remote side a branch the remote has never seen.
 */
export function isAbsent(sha: string): boolean {
  return sha === '' || ALL_ZERO.test(sha)
}

/**
 * The `rev-list` arguments for one update.
 *
 * `fromRemote` is whether the remote's tip can be named here. Where it cannot,
 * the range cannot be asked for and what no remote is known to hold is asked
 * for instead, which over-reports at worst: a commit every remote already has
 * is scanned again, and scanning a commit twice costs nothing.
 */
export function listed(local: string, remote: string, fromRemote: boolean): string[] {
  if (fromRemote) {
    return ['rev-list', `${remote}..${local}`]
  }
  return ['rev-list', `--max-count=${NEW_BRANCH_LIMIT}`, local, '--not', '--remotes']
}

/**
 * The commits one update would send, newest first.
 *
 * A branch the remote does not have yet is cut to what no remote holds, so a
 * first push of a fork does not re-check the whole history it was forked from.
 * A remote tip this clone has not fetched is read the same way, for the same
 * reason: neither can be named, so neither can begin a range.
 */
export function revisions(repo: string, local: string, remote: string): string[] {
  if (isAbsent(local)) {
    return []
  }
  const fromRemote = !isAbsent(remote) && gitSucceeds(['cat-file', '-e', `${remote}^{commit}`], repo)
  return gitOutput(listed(local, remote, fromRemote), repo)
    .split('\n')
    .filter(line => line !== '')
}

/** Every commit a push would send whose message a check rejects. */
export function failures(repo: string, lines: readonly string[]): Failure[] {
  const found: Failure[] = []
  const seen = new Set<string>()
  for (const [local, remote] of updates(lines)) {
    for (const revision of revisions(repo, local, remote)) {
      if (seen.has(revision)) {
        continue
      }
      seen.add(revision)
      const stored = fromStored(gitOutput(['log', '-1', '--format=%B', revision], repo))
      if (stored.subject === '') {
        continue
      }
      for (const check of CHECKS) {
        const report = check(stored)
        if (report !== null) {
          found.push({
            revision,
            subject: gitOutput(['log', '-1', '--format=%s', revision], repo).trim(),
            report,
          })
          break
        }
      }
    }
  }
  return found
}
