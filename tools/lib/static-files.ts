/**
 * Which file on disk a request names, and what it is served as.
 *
 * Each question is answered from the request target alone, with no disk
 * access and no socket, so the server is left with the reading and the
 * writing.
 */

import { extname, join, resolve, sep } from 'node:path'

/** What each extension is served as. An extension not listed here is refused. */
export const TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.csv', 'text/csv; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.glsl', 'text/plain; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.ico', 'image/x-icon'],
])

/** A request that names a file under the directory being served. */
export interface Route {
  readonly file: string
  readonly type: string
}

/**
 * The file a request target names, under `root` and nowhere else.
 *
 * The target is taken apart by hand rather than through `new URL`, because
 * that parser resolves `..` against the origin before anything here sees it:
 * `/../secret` arrives as `/secret`, which is already inside the directory, so
 * a check for the climb would never fire and would sit here untested. Read
 * this way the climb survives into the path, and the comparison against
 * `base` is what refuses it.
 *
 * A target is refused unless it is origin-form, which is what a browser sends
 * and the only form this server answers. A request for a directory names the
 * `index.html` in it.
 */
export function resolveRequest(root: string, url: string): string | null {
  const [target] = url.split(/[?#]/, 1)
  if (!target.startsWith('/')) {
    return null
  }
  let path: string
  try {
    path = decodeURIComponent(target)
  } catch {
    // `new URL` accepts a lone `%` and a `%zz`, and `decodeURIComponent`
    // throws on them, so the decode is where a malformed target is refused.
    return null
  }
  const file = resolve(join(root, path.endsWith('/') ? `${path}index.html` : path))
  const base = resolve(root)
  return file === base || file.startsWith(`${base}${sep}`) ? file : null
}

/** The file and content type a request target names, or nothing where it names neither. */
export function route(root: string, url: string): Route | null {
  const file = resolveRequest(root, url)
  if (file === null) {
    return null
  }
  const type = TYPES.get(extname(file))
  return type === undefined ? null : { file, type }
}
