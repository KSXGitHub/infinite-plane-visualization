import { ok, strictEqual, throws } from 'node:assert/strict'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { repositoryRoot, rootOf } from '../tools/lib/layout.ts'

describe('repositoryRoot', () => {
  test('finds the checkout this module lives in', () => {
    ok(existsSync(join(repositoryRoot(), 'tools', 'githook.ts')))
  })

  test('finds the checkout holding the package manifest', () => {
    ok(existsSync(join(repositoryRoot(), 'package.json')))
  })

  test('gives an absolute path', () => {
    ok(repositoryRoot().startsWith('/'))
  })
})

describe('rootOf', () => {
  test('climbs two directories out of the one it is given', () => {
    strictEqual(rootOf(join(repositoryRoot(), 'tools', 'lib')), repositoryRoot())
  })

  /** The climb is checked, so a caller that has moved is told rather than reading nothing. */
  test('refuses a directory whose grandparent is not the checkout', () => {
    throws(() => rootOf(join(mkdtempSync(join(tmpdir(), 'layout-')), 'a', 'b')), /holds no tools\/githook\.ts/)
  })

  test('refuses a directory two levels under the checkout root', () => {
    throws(() => rootOf(join(repositoryRoot(), 'tools')), /holds no tools\/githook\.ts/)
  })
})
