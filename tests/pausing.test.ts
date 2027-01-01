import { ok, strictEqual } from 'node:assert/strict'
import { test } from 'node:test'
import { asksToPause, bindPausing, typingIn } from '../src/pausing.ts'
import { openPage } from './dom.ts'

/** A press with nothing held down, which a test changes one key of. */
const NOTHING_HELD = { altKey: false, ctrlKey: false, metaKey: false }

test('asksToPause', async t => {
  await t.test('takes the letter however the keyboard gives it', () => {
    for (const key of ['p', 'P']) {
      ok(asksToPause(key, NOTHING_HELD), `${key} was not read as a pause`)
    }
  })

  /**
   * The Pause key reaches a page under the name Pause rather than as a
   * letter, which a run of Chromium in this repository confirmed.
   */
  await t.test('takes the Pause key', () => {
    ok(asksToPause('Pause', NOTHING_HELD))
  })

  await t.test('leaves every other key alone', () => {
    for (const key of ['q', 'Enter', 'PageUp', ' ', 'Escape']) {
      ok(!asksToPause(key, NOTHING_HELD), `${key} was read as a pause`)
    }
  })

  await t.test('leaves a press with a modifier held to the browser', () => {
    for (const held of ['altKey', 'ctrlKey', 'metaKey'] as const) {
      ok(!asksToPause('p', { ...NOTHING_HELD, [held]: true }), `${held} did not hold the press back`)
    }
  })
})

test('typingIn', async t => {
  const page = openPage()
  t.after(page.close)

  await t.test('a field that takes text reads the letter itself', () => {
    for (const kind of ['text', 'search', 'email', 'number']) {
      const field = page.doc.createElement('input')
      field.type = kind
      ok(typingIn(field), `a ${kind} field was read as leaving letters to the page`)
    }
    ok(typingIn(page.doc.createElement('textarea')), 'a textarea was read as leaving letters to the page')
  })

  await t.test('a slider and a box read the arrows and the space bar', () => {
    for (const kind of ['range', 'checkbox']) {
      const input = page.doc.createElement('input')
      input.type = kind
      ok(!typingIn(input), `a ${kind} was read as taking letters`)
    }
  })

  await t.test('a button does not take the letter, so the key still works after a click', () => {
    ok(!typingIn(page.doc.createElement('button')))
  })

  await t.test('a span inside a field counts as the field', () => {
    const field = page.doc.createElement('div')
    field.setAttribute('contenteditable', '')
    const inside = page.doc.createElement('span')
    field.append(inside)
    ok(typingIn(inside))
  })

  await t.test('a target that is no element leaves the key to the page', () => {
    ok(!typingIn(null))
  })
})

/**
 * The key flips the box the panel already has for whether the scene moves and
 * tells it that it changed, because everything that follows from the scene
 * stopping hangs off that one event.
 */
test('bindPausing flips the box and says so', () => {
  const page = openPage()
  const box = page.doc.getElementById('kmove')
  ok(box instanceof HTMLInputElement, 'the page has no box for whether everything moves')
  const view = page.doc.defaultView
  ok(view !== null)
  let told = 0
  box.addEventListener('change', () => told++)
  let busy = false
  bindPausing(box, view, () => busy)

  const press = (key: string): void => {
    page.doc.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  }
  box.checked = true
  press('p')
  strictEqual(box.checked, false, 'the first press did not stop the scene')
  press('Pause')
  strictEqual(box.checked, true, 'the second press did not start it again')
  strictEqual(told, 2, 'the box was not told that it changed')

  press('q')
  strictEqual(told, 2, 'another key moved the box')

  // A dialog open over the page has the press, and the scene behind it is
  // not what the reader is looking at.
  busy = true
  press('p')
  strictEqual(told, 2, 'the key moved the box while a dialog had the page')
  page.close()
})
