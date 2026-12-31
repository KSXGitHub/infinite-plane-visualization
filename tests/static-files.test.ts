import { strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { resolveRequest, route } from '../tools/lib/static-files.ts'

const ROOT = '/srv/site'

describe('resolveRequest', () => {
  test('names the file a path asks for', () => {
    strictEqual(resolveRequest(ROOT, '/main.js'), '/srv/site/main.js')
  })

  /** A browser asks for `/`, which no file is called. */
  test('names the index of a directory', () => {
    strictEqual(resolveRequest(ROOT, '/'), '/srv/site/index.html')
  })

  test('names the index of a subdirectory', () => {
    strictEqual(resolveRequest(ROOT, '/debug/'), '/srv/site/debug/index.html')
  })

  /** The query is the page's business, not the file's. */
  test('ignores a query string', () => {
    strictEqual(resolveRequest(ROOT, '/main.js?v=2'), '/srv/site/main.js')
  })

  /** Normalising before joining is what stops the climb. */
  test('refuses a path that climbs out of the directory', () => {
    strictEqual(resolveRequest(ROOT, '/../secret'), null)
  })

  test('refuses a climb written in the middle of a path', () => {
    strictEqual(resolveRequest(ROOT, '/assets/../../secret'), null)
  })

  /** A browser sends the climb encoded, so the decode has to come before the normalise. */
  test('refuses a percent-encoded climb', () => {
    strictEqual(resolveRequest(ROOT, '/%2e%2e/secret'), null)
  })

  /**
   * `/srv/site-secret` starts with `/srv/site`, so a prefix test without the
   * separator would serve it.
   */
  test('refuses a sibling directory whose name extends the root', () => {
    strictEqual(resolveRequest(ROOT, '/../site-secret/main.js'), null)
  })

  /** A climb that returns inside the directory names a file that is served. */
  test('allows a climb that lands back inside the directory', () => {
    strictEqual(resolveRequest(ROOT, '/assets/../main.js'), '/srv/site/main.js')
  })

  /** `new URL` accepts a lone `%`, so the decode is where a malformed target is caught. */
  test('refuses a lone percent sign', () => {
    strictEqual(resolveRequest(ROOT, '/%'), null)
  })

  test('refuses a percent sign followed by non-hexadecimal digits', () => {
    strictEqual(resolveRequest(ROOT, '/%zz/main.js'), null)
  })

  /** A browser sends the path, not the whole address. */
  test('refuses a target that is not origin-form', () => {
    strictEqual(resolveRequest(ROOT, 'http://localhost/main.js'), null)
  })

  test('refuses an empty target', () => {
    strictEqual(resolveRequest(ROOT, ''), null)
  })

  /** A fragment is the browser's business and never reaches a server, but a script can send one. */
  test('ignores a fragment', () => {
    strictEqual(resolveRequest(ROOT, '/main.js#top'), '/srv/site/main.js')
  })
})

describe('route', () => {
  test('gives the file and what it is served as', () => {
    strictEqual(route(ROOT, '/main.js')?.type, 'text/javascript; charset=utf-8')
  })

  test('serves a catalogue as CSV', () => {
    strictEqual(route(ROOT, '/stars.csv')?.type, 'text/csv; charset=utf-8')
  })

  /** An extension the map does not hold is refused rather than guessed at. */
  test('refuses an extension it has no type for', () => {
    strictEqual(route(ROOT, '/notes.txt'), null)
  })

  test('refuses a file with no extension at all', () => {
    strictEqual(route(ROOT, '/LICENSE'), null)
  })

  test('refuses a path that climbs out of the directory', () => {
    strictEqual(route(ROOT, '/../secret.html'), null)
  })
})
