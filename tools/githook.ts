#!/usr/bin/env node
/**
 * What the git hooks run.
 *
 * Every hook in `.githooks/` is a wrapper that names a subcommand here, so the
 * checks live in `tools/lib/`, where the type checker reads them and the unit
 * tests exercise them, rather than in shell that neither tool can see.
 *
 * The hooks run at the two moments a message can still be rewritten without
 * rewriting published history:
 *
 * - `commit-msg` runs the message checks on the message being written.
 * - `pre-push` runs them again over every commit the push would send, because
 *   a rebase, a cherry-pick, an amend, a merge, a clone that never installed
 *   the hooks, and `--no-verify` each write a commit the first never saw.
 *
 * Node runs this file directly, stripping the type annotations as it reads it,
 * so a hook needs no build step and no installed package. This file is run and
 * never imported, which is why it holds its argument parsing and nothing else.
 */

import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { CHECKS } from './lib/commit-checks.ts'
import { fromFile } from './lib/commit-message.ts'
import { say } from './lib/console.ts'
import { repositoryRoot } from './lib/layout.ts'
import { failures } from './lib/pushed-commits.ts'

const USAGE = `Usage: githook.ts [--repo <path>] <hook> [argument]

Hooks:
  commit-msg <file>   check the message about to be written
  pre-push            check the commits being pushed, read on stdin`

function commitMessageHook(messageFile: string): number {
  const message = fromFile(messageFile)

  // Git rejects an empty message on its own, and a message of nothing but
  // comments reads as empty here too.
  if (message.subject === '') {
    return 0
  }

  for (const check of CHECKS) {
    const report = check(message)
    if (report !== null) {
      say(report)
      return 1
    }
  }
  return 0
}

function prePushHook(repo: string, lines: readonly string[]): number {
  const found = failures(repo, lines)
  if (found.length === 0) {
    return 0
  }
  say(`✖ Push rejected: ${found.length} commit(s) must not be published as they stand.\n`)
  for (const { revision, subject, report } of found) {
    say(`── ${revision.slice(0, 12)} ${subject}`)
    say(report)
    say('')
  }
  say('Rewrite them with `git rebase -i`, then push again.')
  return 1
}

/** The refs git feeds `pre-push`, or nothing where the hook was run by hand. */
function readStdin(): string[] {
  try {
    return readFileSync(0, 'utf8').split('\n')
  } catch {
    return []
  }
}

function main(argv: readonly string[]): number {
  const { values, positionals } = parseArgs({
    args: [...argv],
    options: { repo: { type: 'string' } },
    allowPositionals: true,
  })
  const [hook, ...rest] = positionals
  if (hook === 'commit-msg') {
    const messageFile = rest[0]
    if (messageFile === undefined) {
      say('✖ commit-msg needs the path of the message file.')
      return 2
    }
    return commitMessageHook(messageFile)
  }
  if (hook === 'pre-push') {
    return prePushHook(values.repo ?? repositoryRoot(), readStdin())
  }
  say(USAGE)
  return 2
}

process.exitCode = main(process.argv.slice(2))
