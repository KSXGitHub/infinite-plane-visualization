import { ok, strictEqual, throws } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { boot, startsShut } from '../src/boot.ts'
import { EN } from '../src/i18n/en.ts'
import { findPanel } from '../src/panel.ts'
import { fovTo } from '../src/scales.ts'
import { initial } from '../src/state.ts'
import { encode, SHARE_GROUPS, SHARED_BY_DEFAULT } from '../src/share.ts'
import { KEY, shelf, written } from '../src/store.ts'
import { STOPS } from '../src/tour.ts'
import { openPage } from './dom.ts'

/**
 * A document with no WebGL2 is every document a test can open, so every boot
 * here ends on the screen that says the browser refused the drawing. What the
 * boot did before reaching it is what these tests read.
 */
describe('booting the page', () => {
  test('shows the screen for a browser that cannot draw it', () => {
    const page = openPage()
    boot(page.doc)
    strictEqual(page.doc.getElementById('fail')?.hidden, false)
    page.close()
  })

  test('says which element the page is missing', () => {
    const page = openPage()
    page.doc.getElementById('ball')?.remove()
    throws(() => {
      boot(page.doc)
    }, /no element with the id ball/)
    page.close()
  })

  test('says which element the page draws on is not a canvas', () => {
    const page = openPage()
    const stand = page.doc.createElement('div')
    stand.id = 'ov'
    page.doc.getElementById('ov')?.replaceWith(stand)
    throws(() => {
      boot(page.doc)
    }, /ov is not a canvas/)
    page.close()
  })

  test('speaks the language the browser asks for', () => {
    const page = openPage()
    boot(page.doc)
    strictEqual(page.doc.documentElement.lang, EN.tag)
    page.close()
  })

  /**
   * A first visit opens at the tour's first stop, which the controls show
   * because the boot hands them the sandbox it made.
   */
  test('opens at the first stop', () => {
    const page = openPage()
    boot(page.doc)
    const stop = STOPS[0]
    ok(stop)
    ok(stop.s.fov !== undefined)
    strictEqual(Number(findPanel(page.doc).fov.value), fovTo(stop.s.fov))
    page.close()
  })

  /** A narrow screen has no room for the controls beside the frame. */
  test('starts with the controls shut on a narrow screen', () => {
    const page = openPage(400)
    boot(page.doc)
    ok(page.doc.body.classList.contains('shut'))
    page.close()
  })

  test('leaves the controls open on a wide screen', () => {
    const page = openPage(1200)
    boot(page.doc)
    strictEqual(page.doc.body.classList.contains('shut'), false)
    page.close()
  })

  /** A viewer who asked for less movement gets a still plane to open on. */
  test('stops the life where less movement was asked for', () => {
    const page = openPage()
    page.reduceMotion()
    boot(page.doc)
    strictEqual(findPanel(page.doc).checks.get('move')?.checked, false)
    page.close()
  })

  /** A sandbox the last visit left is what the page opens on. */
  test('opens on a kept sandbox rather than the first stop', () => {
    const page = openPage()
    const kept = Object.assign(initial(), { world: 1, air: 0.25 })
    shelf().setItem(KEY, written({ state: kept, lang: 'vi', share: [...SHARED_BY_DEFAULT] }))
    boot(page.doc)
    strictEqual(page.doc.documentElement.lang, 'vi')
    const panel = findPanel(page.doc)
    strictEqual(Number(panel.air.value), 0.25)
    strictEqual(panel.world.querySelector('button[aria-pressed="true"]')?.getAttribute('data-v'), '1')
    page.close()
  })

  /**
   * On a screen the panel covers there is nothing to see behind it, so a
   * visit opens on the plane whatever the last one was looking at.
   */
  test('hides the panel on a narrow screen even where a kept sandbox had it open', () => {
    const page = openPage(400)
    const kept = Object.assign(initial(), { shut: 0 as const })
    shelf().setItem(KEY, written({ state: kept, lang: 'en', share: [...SHARED_BY_DEFAULT] }))
    boot(page.doc)
    ok(page.doc.body.classList.contains('shut'))
    page.close()
  })

  /**
   * Beside the frame the panel is a part of the sandbox, so a reader who hid
   * it finds it hidden and one who left it open finds it open.
   */
  test('keeps the panel open on a wide screen where a kept sandbox had it open', () => {
    const page = openPage(1200)
    const kept = Object.assign(initial(), { shut: 0 as const })
    shelf().setItem(KEY, written({ state: kept, lang: 'en', share: [...SHARED_BY_DEFAULT] }))
    boot(page.doc)
    strictEqual(page.doc.body.classList.contains('shut'), false)
    page.close()
  })

  test('keeps the panel hidden on a wide screen where a kept sandbox had it hidden', () => {
    const page = openPage(1200)
    const kept = Object.assign(initial(), { shut: 1 as const })
    shelf().setItem(KEY, written({ state: kept, lang: 'en', share: [...SHARED_BY_DEFAULT] }))
    boot(page.doc)
    ok(page.doc.body.classList.contains('shut'))
    page.close()
  })
})

/**
 * A visit that arrives on a share link opens on what the link carries, and
 * keeps nothing in the browser's own store, so the reader's own sandbox from
 * their last visit is still there when they open the page without a link.
 */
describe('booting on a share link', () => {
  test('opens on the setup the link carries', () => {
    const shared = Object.assign(initial(), { world: 2, air: 0.75 })
    const code = encode({ state: shared, lang: 'en' }, new Set(SHARE_GROUPS))
    ok(code !== null)
    const page = openPage(1024, `#${code}`)
    boot(page.doc)
    const panel = findPanel(page.doc)
    // The air is stored to sixteen bits, so it comes back as the nearest of
    // them rather than as the number it was set to.
    ok(Math.abs(Number(panel.air.value) - 0.75) < 1e-4, panel.air.value)
    strictEqual(panel.world.querySelector('button[aria-pressed="true"]')?.getAttribute('data-v'), '2')
    strictEqual(panel.visit.textContent, EN.ui.shareVisit)
    strictEqual(panel.visit.hidden, false)
    page.close()
  })

  test("leaves the browser's own store as the last visit left it", () => {
    const mine = Object.assign(initial(), { air: 0.125 })
    const shared = Object.assign(initial(), { air: 0.875 })
    const code = encode({ state: shared, lang: 'en' }, new Set(SHARE_GROUPS))
    ok(code !== null)
    const page = openPage(1024, `#${code}`)
    const text = written({ state: mine, lang: 'en', share: [...SHARED_BY_DEFAULT] })
    shelf().setItem(KEY, text)
    boot(page.doc)
    strictEqual(shelf().getItem(KEY), text)
    page.close()
  })

  /** A link that left the language out is opened in the reader's own. */
  test("keeps the reader's own language where the link left it out", () => {
    const code = encode({ state: initial(), lang: 'en' }, SHARED_BY_DEFAULT)
    ok(code !== null)
    const page = openPage(1024, `#${code}`)
    shelf().setItem(KEY, written({ state: initial(), lang: 'vi', share: [...SHARED_BY_DEFAULT] }))
    boot(page.doc)
    strictEqual(page.doc.documentElement.lang, 'vi')
    page.close()
  })

  test('speaks the language a link carrying it asks for', () => {
    const code = encode({ state: initial(), lang: 'vi' }, new Set(SHARE_GROUPS))
    ok(code !== null)
    const page = openPage(1024, `#${code}`)
    boot(page.doc)
    strictEqual(page.doc.documentElement.lang, 'vi')
    page.close()
  })

  /**
   * A fragment this page cannot read is cleared from the address bar, because
   * the visit goes on without it and a link that opens on something else is
   * worse than no link at all.
   */
  test('clears a fragment it cannot read, and says what was wrong with it', () => {
    for (const [hash, note] of [
      // A fragment holding a character no code is written in was never a code.
      ['#not.a.share.code', EN.ui.shareUnread],
      // One whose first character names a version this page does not know was
      // written by a newer page.
      ['#BAAAAAAAAA', EN.ui.shareNewer],
    ] as const) {
      const page = openPage(1024, hash)
      boot(page.doc)
      strictEqual(findPanel(page.doc).visit.textContent, note)
      strictEqual(findPanel(page.doc).visit.hidden, false)
      strictEqual(page.href(), 'https://example.com/')
      page.close()
    }
  })

  /** A visit with no fragment says nothing about links and leaves the address alone. */
  test('says nothing about links where the address carries none', () => {
    const page = openPage()
    boot(page.doc)
    strictEqual(findPanel(page.doc).visit.hidden, true)
    strictEqual(page.href(), 'https://example.com/')
    page.close()
  })
})

/**
 * A share link pasted into the address bar of a page already open changes the
 * fragment without loading anything, so the page reads it by loading again.
 * The page's own writes to the address bar go through `replaceState`, which
 * fires no such event, so this only ever follows something the reader did.
 */
describe('a fragment changed on an open page', () => {
  test('loads the page again', () => {
    const page = openPage()
    let loaded = 0
    Object.defineProperty(window.location, 'reload', {
      configurable: true,
      value: () => {
        loaded++
      },
    })
    boot(page.doc)
    strictEqual(loaded, 0)
    window.dispatchEvent(new Event('hashchange'))
    strictEqual(loaded, 1)
    page.close()
  })
})

/** Where the panel would cover the frame rather than stand in a column beside it. */
describe('startsShut', () => {
  test('hides the panel on a screen as narrow as a phone standing up', () => {
    strictEqual(startsShut(414, 897), true)
  })

  test('hides the panel on a screen as short as a phone on its side', () => {
    strictEqual(startsShut(897, 414), true)
  })

  test('leaves the panel open on a screen with room for a column beside the frame', () => {
    strictEqual(startsShut(1100, 700), false)
  })

  test('leaves the panel open on a tablet standing up', () => {
    strictEqual(startsShut(820, 1180), false)
  })

  test('hides the panel at the widest narrow screen and not one pixel wider', () => {
    strictEqual(startsShut(680, 1000), true)
    strictEqual(startsShut(681, 1000), false)
  })

  test('hides the panel at the tallest short screen and not one pixel taller', () => {
    strictEqual(startsShut(1000, 480), true)
    strictEqual(startsShut(1000, 481), false)
  })
})
