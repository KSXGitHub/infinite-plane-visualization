import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { EN } from '../src/i18n/en.ts'
import { VI } from '../src/i18n/vi.ts'
import { bindPanel, findPanel, type Handlers, type Panel, refresh, speak, type Status } from '../src/panel.ts'
import { CLEAR, fovTo, HEAVY_MIST, heightTo, naturalFov, ONE_G } from '../src/scales.ts'
import { initial, type Sandbox } from '../src/state.ts'
import { openPage, type Page } from './dom.ts'

/** A resting page: both sky catalogues read, no slider held, in English. */
const READY: Status = { skyFailed: false, skyLoading: false, dragging: false, lang: 'auto' }

/** What the handlers were asked to do, so a test can read it back. */
interface Calls {
  dirty: number
  halt: number
  refresh: number
  go: number[]
  spoke: string[]
}

interface Bound {
  readonly page: Page
  readonly panel: Panel
  readonly state: Sandbox
  readonly calls: Calls
  /** Put the state back into the controls, as the frame loop does. */
  readonly settle: () => void
}

/**
 * The page with its controls wired to a sandbox, as `src/app.ts` wires them.
 *
 * `dragging` answers false, which is the resting case: a control the viewer
 * is not holding is written back from the state on every refresh.
 */
const bound = (fields: Partial<Sandbox> = {}): Bound => {
  const page = openPage()
  const panel = findPanel(page.doc)
  const state = Object.assign(initial(), fields)
  const calls: Calls = { dirty: 0, halt: 0, refresh: 0, go: [], spoke: [] }
  const on: Handlers = {
    dirty: () => {
      calls.dirty++
    },
    halt: () => {
      calls.halt++
    },
    go: index => {
      calls.go.push(index)
    },
    dragging: () => false,
    refresh: () => {
      calls.refresh++
    },
    speak: lang => {
      calls.spoke.push(lang)
    },
  }
  bindPanel(panel, state, on)
  return { page, panel, state, calls, settle: () => refresh(panel, EN, state, READY) }
}

/** Slide a range control to a value, as a pointer drag does. */
const slide = (input: HTMLInputElement, to: number): void => {
  input.value = String(to)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('the sliders', () => {
  test('sets the eye height from the first slider', () => {
    const { panel, state, calls, page } = bound({ b: 0 })
    slide(panel.size, heightTo(19.5))
    ok(Math.abs(state.h - 19.5) < 1e-6, `height: ${state.h}`)
    strictEqual(calls.halt, 1, 'a travelling camera should stop')
    ok(calls.dirty > 0, 'the frame should be redrawn')
    page.close()
  })

  test('sets the field of view', () => {
    const { panel, state, page } = bound()
    slide(panel.fov, fovTo(42))
    ok(Math.abs(state.fov - 42) < 1e-6, `field of view: ${state.fov}`)
    page.close()
  })

  test('sets the gravity', () => {
    const { panel, state, page } = bound()
    slide(panel.grav, ONE_G)
    ok(Math.abs(state.g - 1) < 1e-6, `gravity: ${state.g}`)
    page.close()
  })

  /** A slider the viewer is not holding is written back from the state. */
  test('writes the state back into the controls', () => {
    const { panel, settle, page } = bound({ b: 0, h: 19.5, fov: 42 })
    settle()
    ok(Math.abs(Number(panel.size.value) - heightTo(19.5)) < 1e-6)
    ok(Math.abs(Number(panel.fov.value) - fovTo(42)) < 1e-6)
    strictEqual(panel.fovOut.textContent, '42\u00b0')
    page.close()
  })
})

describe('the slider marks', () => {
  /**
   * Each mark stands at a value and sets the slider to it when pressed, which
   * is what makes a reading a press rather than a drag to the right pixel.
   */
  test('sets the value the mark stands at', () => {
    const { panel, state, page } = bound({ h: 500, air: 0.9 })
    panel.groundMark.click()
    strictEqual(state.h, 0)
    panel.standingMark.click()
    ok(Math.abs(state.h - 1.7) < 1e-9, `height: ${state.h}`)
    panel.clearMark.click()
    strictEqual(state.air, CLEAR)
    panel.heavyMistMark.click()
    strictEqual(state.air, HEAVY_MIST)
    page.close()
  })

  /**
   * The natural field of view follows the frame's shape, which a document
   * with no layout reports as zero, so the mark falls back to a square frame.
   */
  test('sets the field of view the frame shows naturally', () => {
    const { panel, state, page } = bound({ fov: 90 })
    panel.naturalMark.click()
    ok(state.fov > 0 && state.fov < 90, `field of view: ${state.fov}`)
    ok(Math.abs(state.fov - naturalFov(panel.frame.clientWidth / Math.max(1, panel.frame.clientHeight))) < 1e-9)
    page.close()
  })

  test('places every mark along its track', () => {
    const { panel, settle, page } = bound()
    settle()
    for (const mark of [panel.groundMark, panel.standingMark, panel.clearMark, panel.naturalMark, panel.oneG]) {
      ok(/^calc\(11px \+ \(100% - 22px\)\*[\d.]+\)$/.test(mark.style.left), `${mark.id}: ${mark.style.left}`)
    }
    page.close()
  })
})

describe('the map in the corner', () => {
  test('zooms in and out by its buttons', () => {
    const { panel, state, page } = bound()
    panel.mapIn.click()
    strictEqual(state.mapZoom, 1)
    panel.mapOut.click()
    panel.mapOut.click()
    strictEqual(state.mapZoom, -1)
    page.close()
  })

  test('zooms by a wheel over the map', () => {
    const { panel, state, page } = bound()
    panel.map.dispatchEvent(new WheelEvent('wheel', { deltaY: -120 }))
    strictEqual(state.mapZoom, 1)
    panel.map.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 }))
    strictEqual(state.mapZoom, 0)
    page.close()
  })

  /** The zoom stops rather than running on, so the map always covers ground. */
  test('stops at the closest and furthest it goes', () => {
    const { panel, state, page } = bound()
    for (let press = 0; press < 20; press++) {
      panel.mapIn.click()
    }
    strictEqual(state.mapZoom, 4)
    for (let press = 0; press < 40; press++) {
      panel.mapOut.click()
    }
    strictEqual(state.mapZoom, -4)
    page.close()
  })

  /** A press that changes nothing should not ask for a frame. */
  test('asks for no frame once it cannot zoom further', () => {
    const { panel, calls, page } = bound({ mapZoom: 4 })
    panel.mapIn.click()
    strictEqual(calls.dirty, 0)
    page.close()
  })

  test('folds down to its button and back', () => {
    const { panel, state, settle, page } = bound()
    panel.mapFold.click()
    strictEqual(state.mapMin, 1)
    settle()
    ok(panel.mapBox.classList.contains('min'))
    strictEqual(panel.mapFold.getAttribute('aria-expanded'), 'false')
    panel.mapFold.click()
    strictEqual(state.mapMin, 0)
    page.close()
  })
})

describe('the controls panel', () => {
  test('keeps whether it is shut', () => {
    const { panel, state, settle, page } = bound()
    panel.close.click()
    strictEqual(state.shut, 1)
    settle()
    ok(panel.card.ownerDocument.body.classList.contains('shut'))
    panel.open.click()
    strictEqual(state.shut, 0)
    settle()
    ok(!panel.card.ownerDocument.body.classList.contains('shut'))
    page.close()
  })

  test('names its fold button rather than lettering it', () => {
    const { panel, settle, page } = bound()
    settle()
    strictEqual(panel.minimise.getAttribute('aria-label'), EN.panel.minimize)
    strictEqual(panel.minimise.textContent?.trim(), '')
    page.close()
  })
})

describe('the tour', () => {
  test('steps forward and back', () => {
    const { panel, calls, page } = bound()
    panel.next.click()
    panel.prev.click()
    deepStrictEqual(calls.go, [1, -1])
    page.close()
  })

  test('folds the card down to its button', () => {
    const { panel, state, settle, page } = bound()
    panel.minimise.click()
    strictEqual(state.min, 1)
    settle()
    ok(panel.card.classList.contains('min'))
    page.close()
  })
})

describe('the language menu', () => {
  test('asks for the language the viewer picked', () => {
    const { panel, calls, page } = bound()
    const vietnamese = panel.langs.querySelector('button[data-l="vi"]')
    ok(vietnamese, 'the menu should offer Vietnamese')
    vietnamese.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    deepStrictEqual(calls.spoke, ['vi'])
    page.close()
  })

  /** Every word on the page comes from the catalogue, the page's title too. */
  test('puts a whole catalogue into the markup', () => {
    const page = openPage()
    speak(page.doc, VI)
    strictEqual(page.doc.documentElement.lang, 'vi')
    strictEqual(page.doc.title, VI.ui.title)
    strictEqual(page.doc.getElementById('next')?.textContent, VI.ui.next)
    strictEqual(page.doc.getElementById('mzin')?.getAttribute('aria-label'), VI.ui.mapIn)
    page.close()
  })
})
