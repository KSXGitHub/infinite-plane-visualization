/**
 * `src/main.ts` is the bundle's entry, and boots the document it was loaded
 * into. The test runner gives each test file a process of its own, which is
 * what lets a module that boots on import be imported here at all.
 */

import { strictEqual } from 'node:assert/strict'
import { test } from 'node:test'
import { openPage } from './dom.ts'

test('the entry boots the page it was loaded into', async () => {
  const page = openPage()
  await import('../src/main.ts')
  // Every document a test can open has no WebGL2, so the boot ends on the
  // screen that says the browser refused the drawing.
  strictEqual(page.doc.getElementById('fail')?.hidden, false)
  page.close()
})
