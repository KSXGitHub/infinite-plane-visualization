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

/** Press the button that makes a link, and let whatever it awaited settle. */
const press = async (pieces: SharePieces): Promise<void> => {
  pieces.copy.click()
  await Promise.resolve()
  await Promise.resolve()
}

describe('the address a code makes a link of', () => {
  test('replaces whatever followed the # rather than adding to it', () => {
    strictEqual(linkTo('https://example.com/p/#old', 'NEW'), 'https://example.com/p/#NEW')
    strictEqual(linkTo('https://example.com/p/', 'NEW'), 'https://example.com/p/#NEW')
    strictEqual(linkTo('https://example.com/p/?q=1', 'NEW'), 'https://example.com/p/?q=1#NEW')
  })
})

describe('the share panel', () => {
  test('opens with every part checked but the language', () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    for (const group of SHARE_GROUPS) {
      strictEqual(pieces.boxes.get(group)?.checked, SHARED_BY_DEFAULT.has(group), `${group} opened wrong`)
    }
    page.close()
  })

  test('shows no link until one is asked for', () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    strictEqual(pieces.link.hidden, true)
    strictEqual(pieces.note.hidden, true)
    page.close()
  })

  /** The link is the page's own address with the code after the `#`. */
  test('shows a link to the setup it was asked about', async () => {
    const page = openPage()
    const { pieces } = shareOn(page, { x: 4321, yaw: 90 })
    await press(pieces)
    strictEqual(pieces.link.hidden, false)
    ok(pieces.link.value.startsWith('https://example.com/p/#'), pieces.link.value)
    const read = decode(pieces.link.value.split('#')[1])
    ok(read.ok)
    strictEqual(read.saved.state.x, 4321)
    strictEqual(read.saved.state.yaw, 90)
    strictEqual(pieces.note.textContent, EN.ui.shareCopied)
    page.close()
  })

  /** A browser that refuses the clipboard still leaves the link to copy by hand. */
  test('says so where the clipboard was refused, and shows the link anyway', async () => {
    const page = openPage()
    const { pieces } = shareOn(page, {}, () => Promise.reject(new Error('refused')))
    await press(pieces)
    strictEqual(pieces.note.textContent, EN.ui.shareManual)
    strictEqual(pieces.link.hidden, false)
    ok(pieces.link.value.includes('#'), pieces.link.value)
    page.close()
  })

  /** A link carrying no part of the setup would say nothing about the plane. */
  test('asks for a part to carry where nothing is checked', async () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    for (const box of pieces.boxes.values()) {
      box.checked = false
    }
    await press(pieces)
    strictEqual(pieces.note.textContent, EN.ui.shareNothing)
    strictEqual(pieces.link.hidden, true)
    page.close()
  })

  /** A setup past what a link can carry has no link, which the panel says. */
  test('says where the setup reaches further than a link can carry', async () => {
    const page = openPage()
    const { pieces } = shareOn(page, { x: 1e39 })
    await press(pieces)
    strictEqual(pieces.note.textContent, EN.ui.shareTooFar)
    strictEqual(pieces.link.hidden, true)
    page.close()
  })

  /**
   * A box moved makes whatever link was shown stand for something else, so the
   * link goes rather than sitting there meaning what it no longer means.
   */
  test('drops the link it showed once a box is moved', async () => {
    const page = openPage()
    const { pieces } = shareOn(page)
    await press(pieces)
    strictEqual(pieces.link.hidden, false)
    const box = pieces.boxes.get('life')
    ok(box)
    box.checked = false
    box.dispatchEvent(new Event('change'))
    strictEqual(pieces.link.hidden, true)
    strictEqual(pieces.note.hidden, true)
    page.close()
  })

  /** Only the parts left checked reach the link. */
  test('leaves out the parts that were unchecked', async () => {
    const page = openPage()
    const { pieces } = shareOn(page, { x: 4321, stars: 0 })
    const life = pieces.boxes.get('life')
    ok(life)
    life.checked = false
    await press(pieces)
    const read = decode(pieces.link.value.split('#')[1])
    ok(read.ok)
    strictEqual(read.saved.state.x, 4321)
    strictEqual(read.saved.state.stars, initial().stars)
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
