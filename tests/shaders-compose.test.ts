import { ok, strictEqual, throws } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { withCommon, withOtherMain } from '../src/shaders/compose.ts'

describe('withCommon', () => {
  test('puts the shared functions where the marker was', () => {
    strictEqual(withCommon('float f(){}\n', 'a\n//#common\nb\n'), 'a\nfloat f(){}\nb\n')
  })

  /** The marker carries a note of what the chunk is for, which is not matched. */
  test('takes a marker with a note after it', () => {
    strictEqual(withCommon('X\n', '//#common shared with the life shaders\nb\n'), 'X\nb\n')
  })

  /**
   * Without the check a shader that lost its marker would compile with the
   * shared functions missing, and fail in the driver rather than here.
   */
  test('refuses a shader with no marker', () => {
    throws(() => withCommon('X\n', 'void main(){}\n'), /no \/\/#common line/)
  })

  /** The marker has to start its own line, or a mention of it in a comment would match. */
  test('refuses a marker that does not start its line', () => {
    throws(() => withCommon('X\n', '// see //#common for the rest\n'), /no \/\/#common line/)
  })

  /** Only the first marker is replaced, since each shader asks once. */
  test('replaces the first marker only', () => {
    strictEqual(withCommon('X\n', '//#common\na\n//#common\n'), 'X\na\n//#common\n')
  })
})

describe('withOtherMain', () => {
  /**
   * A droplet needs the same `proj` as every other vertex and none of the
   * rest, so the entry point the meshes use is left in place under another
   * name and the dot shader's own takes over.
   */
  test('puts the entry point aside and adds the one it was given', () => {
    const out = withOtherMain('float proj(){}\nvoid main() { a(); }\n', 'void main() { b(); }\n')
    ok(out.includes('void main0() { a(); }'), out)
    ok(out.includes('void main() { b(); }'), out)
    ok(out.includes('float proj(){}'), out)
  })

  test('refuses a shader with no entry point to put aside', () => {
    throws(() => withOtherMain('float proj(){}\n', 'void main(){}\n'), /no main to put aside/)
  })

  /** The trailing blank lines go, so the shader that follows starts on its own line. */
  test('starts what it adds on a line of its own', () => {
    const out = withOtherMain('void main() {}\n\n\n', 'void main() { b(); }\n')
    ok(out.includes('}\nvoid main() { b(); }'), JSON.stringify(out))
  })
})
