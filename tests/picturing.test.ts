import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { EN } from '../src/i18n/en.ts'
import { findPanel } from '../src/panel.ts'
import { bindPictures, type PictureAsk, type PicturePieces } from '../src/picturing.ts'
import { openPage, type Page } from './dom.ts'

/** A picture the dialog is given, which no test here looks inside. */
const picture = (bytes = 4): Blob => new Blob([new Uint8Array(bytes)], { type: 'image/png' })

/** What the dialog asked the page for, which a test reads back. */
interface Asked {
  readonly held: string[]
  readonly released: string[]
  readonly copied: Blob[]
  readonly saved: string[]
}

/**
 * The picture dialog as the page holds it, wired to a page that writes down
 * what it was asked to do and hands back addresses a test can tell apart.
 */
const dialogOn = (
  page: Page,
  copy: (picture: Blob) => Promise<void> = () => Promise.resolve(),
): {
  readonly pieces: PicturePieces
  readonly asked: Asked
  readonly show: (picture: Blob) => void
} => {
  const pieces = findPanel(page.doc).pictures
  const asked: Asked = { held: [], released: [], copied: [], saved: [] }
  const ask: PictureAsk = {
    say: () => EN,
    address: () => {
      const href = `blob:https://example.com/${asked.held.length}`
      asked.held.push(href)
      return href
    },
    release: href => asked.released.push(href),
    copy: taken => {
      asked.copied.push(taken)
      return copy(taken)
    },
    save: href => asked.saved.push(href),
  }
  return { pieces, asked, show: bindPictures(pieces, ask) }
}

/** Press a button, and let whatever it awaited settle. */
const press = async (button: HTMLButtonElement): Promise<void> => {
  button.click()
  await Promise.resolve()
  await Promise.resolve()
}

describe('the picture dialog', () => {
  test('stays shut until a picture has been taken', () => {
    const page = openPage()
    const { pieces } = dialogOn(page)
    strictEqual(pieces.dialog.open, false)
    page.close()
  })

  /** The picture is shown and opened at the address it is held at. */
  test('shows the picture it was given, and points the tab at it', () => {
    const page = openPage()
    const { pieces, asked, show } = dialogOn(page)
    show(picture())
    strictEqual(pieces.dialog.open, true)
    strictEqual(pieces.shown.getAttribute('src'), asked.held[0])
    strictEqual(pieces.tab.getAttribute('href'), asked.held[0])
    page.close()
  })

  /**
   * An address holds the picture in memory until it is let go of, so the
   * dialog lets go of the last one as it shuts rather than leaving a visit's
   * worth of pictures behind it.
   */
  test('lets go of the picture when it shuts', () => {
    const page = openPage()
    const { pieces, asked, show } = dialogOn(page)
    show(picture())
    pieces.close.click()
    deepStrictEqual(asked.released, [asked.held[0]])
    strictEqual(pieces.shown.hasAttribute('src'), false)
    strictEqual(pieces.tab.hasAttribute('href'), false)
    page.close()
  })

  /** One picture is held at a time, whether or not the dialog was shut between. */
  test('lets go of the one before it when another is taken', () => {
    const page = openPage()
    const { pieces, asked, show } = dialogOn(page)
    show(picture())
    show(picture(8))
    deepStrictEqual(asked.released, [asked.held[0]])
    strictEqual(pieces.shown.getAttribute('src'), asked.held[1])
    page.close()
  })

  test('copies the picture it is holding', async () => {
    const page = openPage()
    const { pieces, asked, show } = dialogOn(page)
    const taken = picture()
    show(taken)
    await press(pieces.copy)
    deepStrictEqual(asked.copied, [taken])
    strictEqual(pieces.note.textContent, EN.ui.pictureCopied)
    strictEqual(pieces.note.hidden, false)
    page.close()
  })

  /** A browser that refuses the picture leaves it where its own menu reaches it. */
  test('says so where the browser would not take the picture', async () => {
    const page = openPage()
    const { pieces, show } = dialogOn(page, () => Promise.reject(new Error('refused')))
    show(picture())
    await press(pieces.copy)
    strictEqual(pieces.note.textContent, EN.ui.pictureManual)
    page.close()
  })

  /** A copy the clipboard has yet to make is no copy to tell the reader about. */
  test('says nothing of a copy that has not happened', async () => {
    const page = openPage()
    const { pieces, show } = dialogOn(page, () => new Promise<void>(() => {}))
    show(picture())
    await press(pieces.copy)
    strictEqual(pieces.note.hidden, true)
    page.close()
  })

  test('saves the file from the address it is holding', () => {
    const page = openPage()
    const { pieces, asked, show } = dialogOn(page)
    show(picture())
    pieces.save.click()
    deepStrictEqual(asked.saved, [asked.held[0]])
    page.close()
  })

  /** What the dialog said of the last picture is no news about this one. */
  test('says nothing of its own about a picture just taken', async () => {
    const page = openPage()
    const { pieces, show } = dialogOn(page)
    show(picture())
    await press(pieces.copy)
    strictEqual(pieces.note.hidden, false)
    pieces.close.click()
    show(picture(8))
    strictEqual(pieces.note.hidden, true)
    page.close()
  })

  /** Nothing is held before a picture has been taken, so nothing is done with one. */
  test('copies and saves nothing while it holds no picture', async () => {
    const page = openPage()
    const { pieces, asked } = dialogOn(page)
    await press(pieces.copy)
    pieces.save.click()
    deepStrictEqual(asked.copied, [])
    deepStrictEqual(asked.saved, [])
    ok(pieces.note.hidden)
    page.close()
  })
})
