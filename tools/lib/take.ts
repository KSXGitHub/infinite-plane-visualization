/**
 * The pieces a hand-written parser here is built from.
 *
 * A `take*` function is offered a string and either consumes a prefix of it or
 * declines. On success it returns the prefix it took and the remainder; on
 * failure it returns `null` and the caller tries something else. A parse that
 * owns its whole input finishes by requiring the remainder to be empty.
 *
 * This is the shape every non-trivial scanner here uses, in place of a regular
 * expression. A regular expression is right for an anchored, total check, and
 * wrong for a scan: what a scan gets wrong is boundaries and repetition, which
 * is exactly what a regular expression hides.
 */

/** What a `take*` returns: the prefix it consumed and the remainder, or nothing. */
export type Taken = readonly [taken: string, rest: string] | null

/** Take the longest non-empty prefix whose every character is in `allowed`. */
export function takeWhile(text: string, allowed: ReadonlySet<string>): Taken {
  let index = 0
  while (index < text.length && allowed.has(text[index]!)) {
    index += 1
  }
  return index > 0 ? [text.slice(0, index), text.slice(index)] : null
}

/** Take `prefix` if `text` starts with it. */
export function takeLiteral(text: string, prefix: string): Taken {
  return text.startsWith(prefix) ? [prefix, text.slice(prefix.length)] : null
}

/** Take the longest non-empty prefix of repetitions of one character. */
export function takeRun(text: string, character: string): Taken {
  return takeWhile(text, new Set([character]))
}
