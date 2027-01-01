import { strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { bindModal, type ModalPieces, underModal } from '../src/modal.ts'
import { elementIn, type Page, openPage } from './dom.ts'

/** A dialog of the page, which the share dialog stands in for. */
const pieces = (page: Page): ModalPieces => ({
  dialog: elementIn(page, 'setupbox', HTMLDialogElement),
  close: elementIn(page, 'setupclose', HTMLButtonElement),
})

describe('bindModal', () => {
  test('opens the dialog over the page', () => {
    const page = openPage()
    const parts = pieces(page)
    const modal = bindModal(parts)
    strictEqual(parts.dialog.open, false)
    modal.open()
    strictEqual(parts.dialog.open, true)
    page.close()
  })

  test('shuts it when asked', () => {
    const page = openPage()
    const parts = pieces(page)
    const modal = bindModal(parts)
    modal.open()
    modal.shut()
    strictEqual(parts.dialog.open, false)
    page.close()
  })

  test('shuts it from the button it was given', () => {
    const page = openPage()
    const parts = pieces(page)
    bindModal(parts).open()
    parts.close.click()
    strictEqual(parts.dialog.open, false)
    page.close()
  })

  /**
   * Escape shuts a modal dialog without asking the page, and what it shuts
   * sends the same event as the button, so what a dialog has to let go of is
   * let go of either way.
   */
  test('says so whenever it shuts, however it was shut', () => {
    const page = openPage()
    const parts = pieces(page)
    let shut = 0
    const modal = bindModal(parts, () => {
      shut++
    })
    modal.open()
    strictEqual(shut, 0, 'it said so before anything shut it')
    parts.close.click()
    strictEqual(shut, 1, 'it said nothing when the button shut it')
    modal.open()
    parts.dialog.close()
    strictEqual(shut, 2, 'it said nothing when the dialog itself shut')
    page.close()
  })
})

describe('underModal', () => {
  test('says so while a dialog is open over the page', () => {
    const page = openPage()
    const parts = pieces(page)
    strictEqual(underModal(page.doc), false)
    bindModal(parts).open()
    strictEqual(underModal(page.doc), true)
    parts.close.click()
    strictEqual(underModal(page.doc), false)
    page.close()
  })
})
