/** What `pre-push` is fed on its standard input. */

import { readFileSync } from 'node:fs'

/**
 * The lines on a descriptor, or none where it cannot be read.
 *
 * Git feeds `pre-push` one line per ref it is about to update. Run by hand
 * there is nothing to read, and a terminal reports `EAGAIN` rather than an
 * end of input, so a hook invoked that way reports on no update instead of
 * failing.
 */
export function readRefs(fd: number = 0): string[] {
  try {
    return readFileSync(fd, 'utf8').split('\n')
  } catch {
    return []
  }
}
