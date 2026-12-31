import { strictEqual } from 'node:assert/strict'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { repositoryRoot } from '../tools/lib/layout.ts'

const SERVE = join(repositoryRoot(), 'tools', 'serve.ts')
const ANNOUNCEMENT = /http:\/\/localhost:(\d+)\//

/** A directory holding the shapes the page is built from. */
function site(): string {
  const root = mkdtempSync(join(tmpdir(), 'serve-'))
  writeFileSync(join(root, 'index.html'), '<!doctype html><title>root</title>\n')
  writeFileSync(join(root, 'main.js'), 'console.log(1)\n')
  writeFileSync(join(root, 'stars.csv'), 'ra,dec\n0,0\n')
  writeFileSync(join(root, 'notes.txt'), 'not served\n')
  mkdirSync(join(root, 'debug'))
  writeFileSync(join(root, 'debug', 'index.html'), '<!doctype html><title>debug</title>\n')
  return root
}

/**
 * Start the server on a port the system chooses, and wait for it to say which.
 *
 * Asking for port 0 is what lets this run beside anything else on the machine,
 * and the announcement is the only place the chosen port is reported.
 */
function start(root: string): Promise<{ child: ChildProcessWithoutNullStreams; origin: string }> {
  const child = spawn(process.execPath, [SERVE, '--directory', root, '--port', '0'])
  return new Promise((resolve, reject) => {
    child.stderr.on('data', (chunk: Buffer) => {
      const found = ANNOUNCEMENT.exec(chunk.toString())
      if (found !== null) {
        resolve({ child, origin: `http://localhost:${found[1]}` })
      }
    })
    child.on('error', reject)
    child.on('exit', code => reject(new Error(`the server exited with ${code} before it was listening`)))
  })
}

describe('serve', () => {
  const root = site()
  let server: { child: ChildProcessWithoutNullStreams; origin: string }

  before(async () => {
    server = await start(root)
  })

  after(() => {
    server.child.kill()
  })

  test('serves the index of the directory it was given', async () => {
    const response = await fetch(`${server.origin}/`)
    strictEqual(response.status, 200)
    strictEqual(response.headers.get('content-type'), 'text/html; charset=utf-8')
    strictEqual((await response.text()).includes('<title>root</title>'), true)
  })

  test('serves a file the page asks for', async () => {
    const response = await fetch(`${server.origin}/main.js`)
    strictEqual(response.status, 200)
    strictEqual(response.headers.get('content-type'), 'text/javascript; charset=utf-8')
  })

  /** The page fetches the catalogues over HTTP, which is the reason this exists. */
  test('serves a catalogue as CSV', async () => {
    const response = await fetch(`${server.origin}/stars.csv`)
    strictEqual(response.status, 200)
    strictEqual(response.headers.get('content-type'), 'text/csv; charset=utf-8')
  })

  test('serves the index of a subdirectory', async () => {
    strictEqual((await (await fetch(`${server.origin}/debug/`)).text()).includes('<title>debug</title>'), true)
  })

  test('refuses an extension it has no type for', async () => {
    strictEqual((await fetch(`${server.origin}/notes.txt`)).status, 404)
  })

  test('refuses a file the directory does not hold', async () => {
    strictEqual((await fetch(`${server.origin}/nonsuch.js`)).status, 404)
  })

  /**
   * A directory with no `index.html` resolves to a file that is not there, so
   * the read fails and the request is refused rather than crashing the server.
   */
  test('refuses a directory holding no index', async () => {
    mkdirSync(join(root, 'empty'))
    strictEqual((await fetch(`${server.origin}/empty/`)).status, 404)
  })

  test('stays up after a request it refused', async () => {
    await fetch(`${server.origin}/nonsuch.js`)
    strictEqual((await fetch(`${server.origin}/main.js`)).status, 200)
  })
})
