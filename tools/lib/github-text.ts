/**
 * Finding what GitHub would autolink in a commit message.
 *
 * A boundary here is GitHub's: `#` or `@` opens an autolink only when the
 * character before it is not an ASCII word character. That is what keeps
 * `owner/repo#123` and `user@example.com` from reading as bare.
 *
 * Both scanners are written with the `take*` functions rather than with a
 * regular expression, for the reason `take.ts` gives. The two faults that
 * retired the regular expressions upstream are the cases to keep in mind:
 * a pattern that consumes the character after a reference reports the first
 * and the third of `#1 #2 #3`, and a pattern that pairs backticks greedily
 * reads a handle inside a span opened by two of them as bare.
 */

import { takeLiteral, takeRun, takeWhile, type Taken } from './take.ts'

const letters = 'abcdefghijklmnopqrstuvwxyz'
const digits = '0123456789'

const WORD = new Set(`${digits}${letters}${letters.toUpperCase()}_`)
const DIGITS = new Set(digits)
const HANDLE_START = new Set(`${digits}${letters}${letters.toUpperCase()}`)
const HANDLE_REST = new Set([...HANDLE_START, '-'])

/**
 * Take a code span, opening backtick run and closing run included.
 *
 * CommonMark closes a run of N backticks with the next run of exactly N, so a
 * span opened by two is closed by two and may hold single ones. A run that
 * never closes opens nothing and is ordinary text.
 */
export function takeCodeSpan(text: string): Taken {
  const opening = takeRun(text, '`')
  if (opening === null) {
    return null
  }
  const [ticks] = opening
  let rest = opening[1]
  let inside = ''
  while (rest.length > 0) {
    const run = takeRun(rest, '`')
    if (run === null) {
      inside += rest[0]
      rest = rest.slice(1)
      continue
    }
    const [closing, after] = run
    if (closing.length === ticks.length) {
      return [ticks + inside + closing, after]
    }
    inside += closing
    rest = after
  }
  return null
}

/**
 * Take a mention's handle, without the `@`.
 *
 * A handle is a letter or digit then any of letter, digit and hyphen, and may
 * carry one `/`-separated second part, which covers `@org/team` and
 * `@scope/pkg`.
 */
export function takeHandle(text: string): Taken {
  const first = takeWhile(text, HANDLE_REST)
  // `HANDLE_REST` holds the hyphen because a handle may carry one, and
  // `HANDLE_START` does not because a handle may not open with one, so the
  // first character is judged against the narrower set.
  if (first === null || !HANDLE_START.has(text[0])) {
    return null
  }
  const [name, rest] = first
  const slash = takeLiteral(rest, '/')
  if (slash !== null) {
    const second = takeHandle(slash[1])
    if (second !== null) {
      return [`${name}/${second[0]}`, second[1]]
    }
  }
  return [name, rest]
}

/**
 * Every `#NNN` that GitHub would resolve against the repository it is read in.
 *
 * A word character after the digits means this is not a reference at all,
 * which is what keeps `#123abc` and the fragments `#L123` and
 * `#issuecomment-1` out. Code spans are not skipped: GitHub autolinks a commit
 * message as plain text, so backticks around a number buy nothing.
 */
export function bareIssueReferences(text: string): string[] {
  const found: string[] = []
  let previous = ''
  let rest = text
  while (rest.length > 0) {
    if (rest[0] === '#' && !WORD.has(previous)) {
      const taken = takeWhile(rest.slice(1), DIGITS)
      if (taken !== null) {
        const [number, after] = taken
        if (after.length === 0 || !WORD.has(after[0])) {
          found.push(`#${number}`)
          previous = number[number.length - 1]!
          rest = after
          continue
        }
      }
    }
    previous = rest[0]!
    rest = rest.slice(1)
  }
  return found
}

/**
 * Every `@handle` outside a code span that GitHub would turn into a mention.
 *
 * A span is stepped over whole, so a handle written inside one is never
 * examined. That is the escape this repository asks for in a commit message.
 */
export function bareMentions(text: string): string[] {
  const found: string[] = []
  let previous = ''
  let rest = text
  while (rest.length > 0) {
    const span = takeCodeSpan(rest)
    if (span !== null) {
      previous = span[0][span[0].length - 1]!
      rest = span[1]
      continue
    }
    if (rest[0] === '@' && !WORD.has(previous)) {
      const handle = takeHandle(rest.slice(1))
      if (handle !== null) {
        const [name, after] = handle
        found.push(`@${name}`)
        previous = name[name.length - 1]!
        rest = after
        continue
      }
    }
    previous = rest[0]!
    rest = rest.slice(1)
  }
  return found
}
