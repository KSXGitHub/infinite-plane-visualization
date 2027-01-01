import { deepStrictEqual, ok, rejects, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { EN } from '../src/i18n/en.ts'
import { findPanel } from '../src/panel.ts'
import { decode, SHARE_GROUPS, SHARED_BY_DEFAULT, type ShareGroup } from '../src/share.ts'
import {
  bindShare,
  linkTo,
  openShare,
  putOnClipboard,
  shareState,
  type ShareAsk,
  type SharePieces,
} from '../src/sharing.ts'
import { initial, type Sandbox } from '../src/state.ts'
import type { Shareable } from '../src/store.ts'
import { openPage, type Page } from './dom.ts'

/** The share panel as the page holds it, with a setup to make links of. */
const shareOn = (
  page: Page,
  fields: Partial<Sandbox> = {},
  copy: (text: string) => Promise<void> = () => Promise.resolve(),
): {
  readonly pieces: SharePieces
  readonly ask: ShareAsk
  readonly saved: Shareable
  readonly chose: ShareGroup[][]
} => {
  const pieces = findPanel(page.doc).share
  const saved: Shareable = { state: Object.assign(initial(), fields), lang: 'en' }
  openShare(pieces)
  const chose: ShareGroup[][] = []
  const ask: ShareAsk = {
    saved: () => saved,
    say: () => EN,
    here: () => 'https://example.com/p/#old',
    copy,
    chose: groups => chose.push([...groups]),
  }
  bindShare(pieces, ask)
  return { pieces, ask, saved, chose }
}

/** Open the dialog, as a reader asking to share what they are looking at. */
const open = (pieces: SharePieces): void => {
  pieces.show.click()
}

/** Press the button that copies the link, and let whatever it awaited settle. */
const press = async (pieces: SharePieces): Promise<void> => {
  pieces.copy.click()
  await Promise.resolve()
  await Promise.resolve()
}

/** The setup the link in the field carries, read back from its code. */
const carried = (pieces: SharePieces): Shareable => {
  const read = decode(pieces.link.value.split('#')[1] ?? '')
  ok(read.ok, 'the field holds no link that reads back')
  return read.saved
}

describe('the address a code makes a link of', () => {
  test('replaces whatever followed the # rather than adding to it', () => {
    strictEqual(linkTo('https://example.com/p/#old', 'NEW'), 'https://example.com/p/#NEW')
    strictEqual(linkTo('https://example.com/p/', 'NEW'), 'https://example.com/p/#NEW')
    strictEqual(linkTo('https://example.com/p/?q=1', 'NEW'), 'https://example.com/p/?q=1#NEW')
  })
})

describe('the share dialog', () => {
  test('opens with every part checked but the language', () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    for (const group of SHARE_GROUPS) {
      strictEqual(pieces.boxes.get(group)?.checked, SHARED_BY_DEFAULT.has(group), `${group} opened wrong`)
    }
    page.close()
  })

  /** Nothing of the dialog is on the page until the reader asks for it. */
  test('stays shut until the button in the chrome is pressed', () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    strictEqual(pieces.dialog.open, false)
    open(pieces)
    strictEqual(pieces.dialog.open, true)
    page.close()
  })

  /** The reader came to copy a link, so the link is there to be copied. */
  test('holds the link to the setup as soon as it opens', () => {
    const page = openPage()
    const { pieces } = shareOn(page, { x: 4321, yaw: 90 })
    open(pieces)
    ok(pieces.link.value.startsWith('https://example.com/p/#'), pieces.link.value)
    strictEqual(pieces.note.hidden, true)
    const state = carried(pieces).state
    strictEqual(state.x, 4321)
    strictEqual(state.yaw, 90)
    page.close()
  })

  /** Selected, the link is one keystroke from the clipboard however it is reached. */
  test('selects the whole link it holds', () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    open(pieces)
    strictEqual(pieces.link.selectionStart, 0)
    strictEqual(pieces.link.selectionEnd, pieces.link.value.length)
    page.close()
  })

  /**
   * Selecting the link scrolls the field to the end of it, so a link too long
   * for the field would show its last characters and say nothing about which
   * page it opens.
   */
  test('winds the field back to the front of the link', () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    const wound: number[] = []
    Object.defineProperty(pieces.link, 'scrollLeft', {
      get: () => 0,
      set: (value: number) => {
        wound.push(value)
      },
    })
    open(pieces)
    deepStrictEqual(wound, [0])
    page.close()
  })

  test('shuts again from its own button', () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    open(pieces)
    pieces.close.click()
    strictEqual(pieces.dialog.open, false)
    page.close()
  })

  test('says the link was copied once the clipboard took it', async () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    open(pieces)
    await press(pieces)
    strictEqual(pieces.note.textContent, EN.ui.shareCopied)
    page.close()
  })

  /** A copy the clipboard has yet to make is no copy to tell the reader about. */
  test('says nothing of a copy that has not happened', async () => {
    const page = openPage()
    const { pieces } = shareOn(page, {}, () => new Promise<void>(() => {}))
    open(pieces)
    await press(pieces)
    strictEqual(pieces.note.hidden, true)
    page.close()
  })

  /** A browser that refuses the clipboard still leaves the link to copy by hand. */
  test('says so where the clipboard was refused, and leaves the link selected', async () => {
    const page = openPage()
    const { pieces } = shareOn(page, {}, () => Promise.reject(new Error('refused')))
    open(pieces)
    await press(pieces)
    strictEqual(pieces.note.textContent, EN.ui.shareManual)
    ok(pieces.link.value.includes('#'), pieces.link.value)
    strictEqual(pieces.link.selectionEnd, pieces.link.value.length)
    page.close()
  })

  /** What the dialog said the last time it was open is no news this time. */
  test('says nothing of its own when it opens again', async () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    open(pieces)
    await press(pieces)
    strictEqual(pieces.note.hidden, false)
    pieces.close.click()
    open(pieces)
    strictEqual(pieces.note.hidden, true)
    page.close()
  })

  /** A link carrying no part of the setup would say nothing about the plane. */
  test('asks for a part to carry where nothing is checked', () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    for (const box of pieces.boxes.values()) {
      box.checked = false
    }
    open(pieces)
    strictEqual(pieces.note.textContent, EN.ui.shareNothing)
    strictEqual(pieces.link.value, '')
    page.close()
  })

  /** A setup past what a link can carry has no link, which the dialog says. */
  test('says where the setup reaches further than a link can carry', () => {
    const page = openPage()
    const { pieces } = shareOn(page, { x: 1e39 })
    open(pieces)
    strictEqual(pieces.note.textContent, EN.ui.shareTooFar)
    strictEqual(pieces.link.value, '')
    page.close()
  })

  /**
   * A box moved makes whatever link was shown stand for something else, so the
   * link is written again rather than sitting there meaning what it no longer
   * means.
   */
  test('writes the link again once a box is moved', () => {
    const page = openPage()
    const { pieces } = shareOn(page, { x: 4321, stars: 0 })
    open(pieces)
    const was = pieces.link.value
    const life = pieces.boxes.get('life')
    ok(life)
    life.checked = false
    life.dispatchEvent(new Event('change'))
    ok(pieces.link.value !== was, 'the link did not change')
    const state = carried(pieces).state
    strictEqual(state.x, 4321)
    strictEqual(state.stars, initial().stars)
    page.close()
  })
})

describe('remembering which boxes were checked', () => {
  /** A visit with a remembered choice opens on it rather than on the defaults. */
  test('opens the boxes on a remembered choice', () => {
    const page = openPage()
    const pieces = findPanel(page.doc).share
    openShare(pieces, ['view', 'lang'])
    for (const group of SHARE_GROUPS) {
      strictEqual(pieces.boxes.get(group)?.checked, group === 'view' || group === 'lang', group)
    }
    page.close()
  })

  /** A visit with none opens with every part but the language checked. */
  test('opens on the defaults where nothing was remembered', () => {
    const page = openPage()
    const pieces = findPanel(page.doc).share
    openShare(pieces)
    for (const group of SHARE_GROUPS) {
      strictEqual(pieces.boxes.get(group)?.checked, SHARED_BY_DEFAULT.has(group), group)
    }
    page.close()
  })

  /** A choice of nothing is a choice, not an absence of one. */
  test('opens with no box checked where that is what was remembered', () => {
    const page = openPage()
    const pieces = findPanel(page.doc).share
    openShare(pieces, [])
    for (const group of SHARE_GROUPS) {
      strictEqual(pieces.boxes.get(group)?.checked, false, group)
    }
    page.close()
  })

  test('reports the choice whenever a box moves', () => {
    const page = openPage()
    const { pieces, chose } = shareOn(page)
    const box = pieces.boxes.get('lang')
    ok(box)
    box.checked = true
    box.dispatchEvent(new Event('change'))
    deepStrictEqual(
      chose.at(-1),
      SHARE_GROUPS.filter(group => SHARED_BY_DEFAULT.has(group) || group === 'lang'),
    )
    box.checked = false
    box.dispatchEvent(new Event('change'))
    deepStrictEqual(chose.at(-1), [...SHARED_BY_DEFAULT])
    page.close()
  })

  /**
   * A code says which groups it carries, since whoever reads it has to know
   * which parts of the sandbox are in it. What it never carries is the choice
   * as something to keep: the encoder is offered the sandbox and the language
   * alone, and what a code reads back as holds no choice for a reader to
   * inherit.
   */
  test('hands back no choice for a reader to inherit', () => {
    const page = openPage()
    const { pieces, ask } = shareOn(page)
    openShare(pieces, ['view'])
    const code = shareState(pieces, ask).link
    ok(code !== null)
    const read = decode(code.split('#')[1] ?? code)
    ok(read.ok)
    deepStrictEqual(Object.keys(read.saved).sort(), ['lang', 'state'])
    page.close()
  })
})

describe('putOnClipboard', () => {
  test('writes the text to the clipboard the browser gives', async () => {
    const written: string[] = []
    await putOnClipboard(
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
    await rejects(putOnClipboard(undefined, 'https://example.com/p/#CODE'))
  })

  /** A browser may offer a clipboard and still refuse the write. */
  test('refuses where the write is refused', async () => {
    await rejects(putOnClipboard({ writeText: () => Promise.reject(new Error('refused')) }, 'CODE'))
  })
})
