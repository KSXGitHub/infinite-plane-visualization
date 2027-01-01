import { ok, strictEqual, throws } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { boot } from '../src/boot.ts'
import { EN } from '../src/i18n/en.ts'
import { findPanel } from '../src/panel.ts'
import { fovTo } from '../src/scales.ts'
import { initial } from '../src/state.ts'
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
    shelf().setItem(KEY, written({ state: kept, lang: 'vi' }))
    boot(page.doc)
    strictEqual(page.doc.documentElement.lang, 'vi')
    const panel = findPanel(page.doc)
    strictEqual(Number(panel.air.value), 0.25)
    strictEqual(panel.world.querySelector('button[aria-pressed="true"]')?.getAttribute('data-v'), '1')
    page.close()
  })
})
