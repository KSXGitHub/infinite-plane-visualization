/**
 * Reading a git commit message, once, for every check that needs one.
 *
 * A message reaches a hook in one of two shapes, and they are not parsed the
 * same way. A message *file* still carries whatever `git commit` put in it:
 * comment lines, and under `git commit -v` a scissors line with the diff after
 * it. A *stored* message has been through git's cleanup already, so a line
 * starting with the comment character is text the author meant to keep.
 */

import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const DEFAULT_COMMENT_CHAR = '#'
const SCISSORS = '>8'

/**
 * The effective `core.commentChar`.
 *
 * Honour it so that a user who has changed it does not have template comment
 * lines read as part of the message. Anything other than a single character,
 * which includes the unset case and `auto`, falls back to `#`.
 */
export function commentChar(cwd?: string): string {
  const result = spawnSync('git', ['config', '--get', 'core.commentChar'], { cwd, encoding: 'utf8' })
  const configured = result.status === 0 ? result.stdout.trim() : ''
  return configured.length === 1 ? configured : DEFAULT_COMMENT_CHAR
}

/** The lines of a message that the author wrote. */
export class CommitMessage {
  readonly lines: readonly string[]

  constructor(lines: readonly string[]) {
    this.lines = lines
  }

  /** The first non-blank line, or the empty string if there is none. */
  get subject(): string {
    return this.lines.find(line => line.trim() !== '') ?? ''
  }

  /** Every line up to the first blank one, which is what git joins into the subject. */
  get firstParagraph(): readonly string[] {
    const paragraph: string[] = []
    for (const line of this.lines) {
      if (line.trim() === '') {
        if (paragraph.length > 0) {
          break
        }
        continue
      }
      paragraph.push(line)
    }
    return paragraph
  }

  get text(): string {
    return this.lines.join('\n')
  }
}

/**
 * Read a message file, dropping what `git commit` added to it.
 *
 * The comment character is read from the repository the hook is running in
 * unless the caller names one, which is what lets a test ask for a message
 * written under a character the running checkout has not configured.
 */
export function fromFile(path: string, marker: string = commentChar()): CommitMessage {
  const lines: string[] = []
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (line.startsWith(marker)) {
      if (line.includes(SCISSORS)) {
        break
      }
      continue
    }
    lines.push(line)
  }
  return new CommitMessage(lines)
}

/** Wrap a message git has already cleaned up, such as `git log --format=%B` output. */
export function fromStored(message: string): CommitMessage {
  return new CommitMessage(message.split('\n'))
}
