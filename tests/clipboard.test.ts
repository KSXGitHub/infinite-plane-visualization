import { deepStrictEqual, rejects, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { putPictureOnClipboard, putTextOnClipboard } from '../src/clipboard.ts'

/** A picture the clipboard is offered, which no test here looks inside. */
const PICTURE = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })

/**
 * An item standing in for one a browser would make of a picture.
 *
 * Node has no `ClipboardItem` to make, so what the clipboard is offered here
 * is an object of a test's own, bridged to the type the browser's clipboard
 * takes. It carries what it was made of, so a test can tell an item made of
 * one picture from an item made of another.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const itemOf = (picture: Blob): ClipboardItem => ({ kind: picture.type, of: picture.size }) as unknown as ClipboardItem

describe('putTextOnClipboard', () => {
  test('writes the text to the clipboard the browser gives', async () => {
    const written: string[] = []
    await putTextOnClipboard(
      {
        writeText: async text => {
          written.push(text)
        },
      },
      'https://example.com/p/#CODE',
    )
    deepStrictEqual(written, ['https://example.com/p/#CODE'])
  })

  /** A page served over plain HTTP is given no clipboard to write to. */
  test('refuses where the browser offers none', async () => {
    await rejects(putTextOnClipboard(undefined, 'https://example.com/p/#CODE'))
  })

  /** A browser may offer a clipboard and still refuse the write. */
  test('refuses where the write is refused', async () => {
    await rejects(putTextOnClipboard({ writeText: () => Promise.reject(new Error('refused')) }, 'CODE'))
  })
})

describe('putPictureOnClipboard', () => {
  /** Firefox takes one item a write and refuses a list of more. */
  test('offers the picture as one item, named by its own kind', async () => {
    const written: (readonly ClipboardItem[])[] = []
    await putPictureOnClipboard(
      {
        write: async items => {
          written.push(items)
        },
      },
      PICTURE,
      itemOf,
    )
    strictEqual(written.length, 1)
    deepStrictEqual(written[0], [itemOf(PICTURE)])
  })

  test('refuses where the browser offers no clipboard', async () => {
    await rejects(putPictureOnClipboard(undefined, PICTURE, itemOf))
  })

  /** A browser that takes text may still refuse a picture. */
  test('refuses where the write is refused', async () => {
    await rejects(putPictureOnClipboard({ write: () => Promise.reject(new Error('refused')) }, PICTURE, itemOf))
  })

  /** A browser with no `ClipboardItem` to make has no picture to offer. */
  test('refuses where there is no item to make', async () => {
    await rejects(
      putPictureOnClipboard({ write: async () => {} }, PICTURE, () => {
        throw new Error('no ClipboardItem here')
      }),
    )
  })
})
