/**
 * The commit-message checks, each returning the report it would print.
 *
 * A check reports rather than throwing, so the hook that runs them decides
 * what to do with the report: `commit-msg` prints the first one and stops the
 * commit, and `pre-push` prints every one it found across the commits being
 * pushed.
 */

import { bareIssueReferences, bareMentions } from './github-text.ts'
import { takeLiteral, takeWhile, type Taken } from './take.ts'
import type { CommitMessage } from './commit-message.ts'

export const SUBJECT_LIMIT = 72
export const LONG_SUBJECT_OPT_OUT = 'INFINITE_PLANE_ALLOW_LONG_SUBJECT'
export const REPOSITORY = 'KSXGitHub/infinite-plane-visualization'

/** The Conventional Commits types this repository writes. */
export const TYPES = ['build', 'chore', 'ci', 'docs', 'feat', 'fix', 'perf', 'refactor', 'revert', 'style', 'test']

const LOWERCASE = new Set('abcdefghijklmnopqrstuvwxyz')

/** What a check is: a message, and the report against it or nothing. */
export type Check = (message: CommitMessage) => string | null

function listed(items: readonly string[]): string {
  return items.map(item => `    ${item}`).join('\n')
}

/** Reject a `#NNN` that GitHub would resolve against this repository. */
export const bareIssueReferenceCheck: Check = message => {
  const found = bareIssueReferences(message.text)
  if (found.length === 0) {
    return null
  }
  return `✖ Commit message rejected: it contains a bare "#NNN" reference.

${listed([...new Set(found)].sort())}

A bare "#123" is ambiguous and a common way to mis-reference an issue:

  • Used to enumerate list items ("#1", "#2", "#3"), it instead reads as
    issue or pull request 1, 2, 3. Number the items another way, such as
    "item 1", "1.", or "(1)".

  • Used for a real issue or pull request, GitHub resolves a bare "#123"
    against THIS repository, so a number meant for another repository
    silently links to the wrong issue here.

Use an unambiguous form instead:

  • Same repo:    ${REPOSITORY}#123
  • Another repo: owner/repo#123
  • Absolute URL: https://github.com/owner/repo/issues/123

Qualified ("owner/repo#123") and URL forms are always accepted, so it is
safe to qualify even same-repository references.`
}

/** Reject an `@handle` that GitHub would turn into a mention. */
export const bareMentionCheck: Check = message => {
  const found = bareMentions(message.text)
  if (found.length === 0) {
    return null
  }
  return `✖ Commit message rejected: it contains a bare "@handle" mention.

${listed([...new Set(found)].sort())}

Outside backticks, GitHub autolinks "@foo" as a user or team mention:

  • If you meant it as code (a CLI flag, a path like @scope/pkg, a version
    like pkg@1.2.3), GitHub still reads it as a mention.

  • If you meant a real account, every commit, comment, and rebase that
    carries the message pings that person again.

Wrap the handle in backticks so it renders as code and never pings:

  • \`@foo\`  instead of  @foo

A genuinely intended mention belongs in the pull request or issue body,
not in a commit message.`
}

/**
 * Reject a first paragraph of more than one line.
 *
 * Git takes every line up to the first blank one and joins them with spaces,
 * so each of them lands in the title rather than in the body.
 */
export const multilineSubjectCheck: Check = message => {
  const paragraph = message.firstParagraph
  if (paragraph.length <= 1) {
    return null
  }
  const joined = paragraph.map(line => line.trimEnd()).join(' ')
  return `✖ Commit message rejected: the subject spans more than one line.

${listed(paragraph)}

Git does not read the subject as the first line: it takes every line up to
the first blank one and joins them with spaces. So every line above lands
in the title rather than the body, and the subject reads:

    ${joined}

Put a blank line after the subject so the rest becomes the body, or fold
the extra words into the subject itself. A first paragraph of more than
one line has no legitimate form, so this check has no opt-out.`
}

/**
 * Reject a subject past the conventional 72-character cap.
 *
 * The count is of characters rather than bytes, because that is what GitHub
 * truncates by and what an accented or non-Latin subject should be judged on.
 */
export const subjectLengthCheck: Check = message => {
  const optOut = process.env[LONG_SUBJECT_OPT_OUT] ?? ''
  if (optOut !== 'true' && optOut !== 'false' && optOut !== '') {
    return `✖ ${LONG_SUBJECT_OPT_OUT} must be 'true', 'false', empty, or unset; got: ${optOut}`
  }
  if (optOut === 'true') {
    return null
  }
  const subject = message.subject
  // Code points rather than UTF-16 units, because that is what GitHub counts
  // and what an accented or non-Latin subject should be judged on. Splitting a
  // grapheme cluster is the point here, not a fault.
  // oxlint-disable-next-line typescript/no-misused-spread
  const length = [...subject].length
  if (length <= SUBJECT_LIMIT) {
    return null
  }
  return `✖ Commit message rejected: the subject line is too long.

    ${subject}

The subject is ${length} characters; the limit is ${SUBJECT_LIMIT}.

GitHub truncates a subject past ${SUBJECT_LIMIT} characters in its web UI: it cuts the
line, appends an ellipsis, and folds the overflow into the body behind a
second one, so the commit reads as a mangled title and body.

Shorten the subject to ${SUBJECT_LIMIT} characters or fewer (the conventional ideal is
50). Move any detail that does not fit into the commit body: a blank line
after the subject, then the rest.

If a longer subject is genuinely warranted, re-run the commit with
${LONG_SUBJECT_OPT_OUT}=true to skip this check. The other
commit-message checks still apply.`
}

/** Take a Conventional Commits type, which is one of a fixed set. */
export function takeType(text: string): Taken {
  const taken = takeWhile(text, LOWERCASE)
  if (taken === null || !TYPES.includes(taken[0])) {
    return null
  }
  return taken
}

/**
 * Take a parenthesised scope, returning it with its parentheses.
 *
 * Conventional Commits puts no constraint on what a scope holds beyond its
 * being a noun, so anything up to the closing parenthesis is one.
 */
export function takeScope(text: string): Taken {
  const opening = takeLiteral(text, '(')
  if (opening === null) {
    return null
  }
  const closing = opening[1].indexOf(')')
  if (closing <= 0) {
    return null
  }
  return [text.slice(0, closing + 2), opening[1].slice(closing + 1)]
}

/**
 * Whether a subject is a Conventional Commits header.
 *
 * The parse owns the whole subject, so a tail it does not recognise is a
 * failure rather than something a caller has to remember to check.
 */
export function isConventional(subject: string): boolean {
  const type = takeType(subject)
  if (type === null) {
    return false
  }
  let rest = type[1]
  const scope = takeScope(rest)
  if (scope !== null) {
    rest = scope[1]
  }
  const breaking = takeLiteral(rest, '!')
  if (breaking !== null) {
    rest = breaking[1]
  }
  const separator = takeLiteral(rest, ': ')
  return separator !== null && separator[1].trim() !== ''
}

/** Reject a subject that is not a Conventional Commits header. */
export const conventionalSubjectCheck: Check = message => {
  const subject = message.subject
  if (isConventional(subject)) {
    return null
  }
  return `✖ Commit message rejected: the subject is not a Conventional Commits header.

    ${subject}

Every commit here is written as "type(scope): description", with the scope
optional and a "!" after the type or scope for a breaking change:

  • feat: let the camera retreat to infinity
  • fix(shaders): keep the grid exact at a light-year
  • refactor!: drop the global Life factory

The type is one of:

${listed([TYPES.join(', ')])}

The description follows ": " and is not empty. See
https://www.conventionalcommits.org/ for the full specification.`
}

/**
 * Run in this order, so that the subject is known to be one line before its
 * shape and its length are judged.
 */
export const CHECKS: readonly Check[] = [
  bareIssueReferenceCheck,
  bareMentionCheck,
  multilineSubjectCheck,
  conventionalSubjectCheck,
  subjectLengthCheck,
]
