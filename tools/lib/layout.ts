/** Where this checkout is. */

import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * The checkout holding `here`, found by climbing out of it.
 *
 * The climb is checked rather than trusted: moving the caller to another
 * depth would otherwise read a file from the wrong directory, or from none,
 * and the failure would arrive somewhere else.
 */
export function rootOf(here: string): string {
  const root = resolve(here, '..', '..')
  if (!existsSync(join(root, 'tools', 'githook.ts'))) {
    throw new Error(`${root} holds no tools/githook.ts; the caller has moved and the climb out of it has not`)
  }
  return root
}

/** The checkout this module lives in. */
export function repositoryRoot(): string {
  return rootOf(dirname(fileURLToPath(import.meta.url)))
}
