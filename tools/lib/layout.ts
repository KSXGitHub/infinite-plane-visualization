/** Where this checkout is. */

import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * The checkout this module lives in, found by climbing out of `tools/lib`.
 *
 * The climb is checked rather than trusted: moving this module without
 * changing the count would otherwise read a file from the wrong directory, or
 * from none, and the failure would arrive somewhere else.
 */
export function repositoryRoot(): string {
  const here = dirname(fileURLToPath(import.meta.url))
  const root = resolve(here, '..', '..')
  if (!existsSync(join(root, 'tools', 'githook.ts'))) {
    throw new Error(`${root} holds no tools/githook.ts; this module has moved and the climb out of it has not`)
  }
  return root
}
