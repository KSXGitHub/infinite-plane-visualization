import { deepStrictEqual } from 'node:assert/strict'
import { closeSync, mkdtempSync, openSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, test } from 'node:test'
import { readRefs } from '../tools/lib/refs.ts'

const directory = mkdtempSync(join(tmpdir(), 'refs-'))

function readable(text: string): number {
  const path = join(directory, `refs-${text.length}`)
  writeFileSync(path, text)
  return openSync(path, 'r')
}

describe('readRefs', () => {
  const open: number[] = []

  after(() => {
    for (const fd of open) {
      closeSync(fd)
    }
  })

  function keep(fd: number): number {
    open.push(fd)
    return fd
  }

  test('reads one line per ref git wrote', () => {
    const fd = keep(readable('refs/heads/master abc refs/heads/master def\n'))
    deepStrictEqual(readRefs(fd), ['refs/heads/master abc refs/heads/master def', ''])
  })

  test('reads every line of several updates', () => {
    deepStrictEqual(readRefs(keep(readable('a b c d\ne f g h\n'))), ['a b c d', 'e f g h', ''])
  })

  /**
   * Run by hand in a terminal the descriptor reports `EAGAIN`, and a
   * write-only descriptor reports `EBADF`. Either way nothing can be read, and
   * a hook that cannot read its input reports on no update rather than
   * failing.
   */
  test('reads nothing from a descriptor it cannot read', () => {
    const path = join(directory, 'write-only')
    writeFileSync(path, '')
    deepStrictEqual(readRefs(keep(openSync(path, 'w'))), [])
  })

  test('reads nothing from a descriptor that is not open', () => {
    deepStrictEqual(readRefs(9999), [])
  })
})
