import { deepStrictEqual, ok, strictEqual, throws } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { EN } from '../src/i18n/en.ts'
import { VI } from '../src/i18n/vi.ts'
import type { Cardinal } from '../src/compass.ts'
import { bindPanel, findPanel, type Handlers, type Panel, refresh, speak, type Status } from '../src/panel.ts'
import { ISOMETRIC_PITCH } from '../src/panel/wording.ts'
import { FRESH_BREEZE, GENTLE_BREEZE, STORM, STRONG_GALE, WIND_TOP } from '../src/wind.ts'
import {
  CLEAR,
  fovTo,
  frameTo,
  HEAVY_MIST,
  heightTo,
  HORIZON_GRAVITY,
  LIGHT_MIST,
  MIST,
  naturalFov,
  ONE_G,
} from '../src/scales.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'
import { SQUARE_VIEW } from '../src/world.ts'
import { arrowOf, BOX } from '../src/windcompass.ts'
import { boxOf, openPage, type Page } from './dom.ts'
import { asDegrees } from '../src/angle.ts'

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
const bound = (fields: Setup = {}): Bound => {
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

/** How wide the wind's compass is in these tests, whose middle is at 100, 100. */
const SIZE = 200

/**
 * The wind's compass, made to report a box `size` pixels wide.
 *
 * happy-dom lays nothing out, so a press is read against a box a test gives
 * the compass rather than against one the page measured.
 */
const laidOut = (panel: Panel, size: number): HTMLElement => {
  const { compass } = panel.windCompass
  compass.getBoundingClientRect = () => boxOf(0, 0, size, size)
  return compass
}

/** A press, a move or a release of the pointer at that point of the page. */
const press = (kind: string, x: number, y: number): PointerEvent =>
  new PointerEvent(kind, { bubbles: true, pointerId: 1, clientX: x, clientY: y })

/** The label for a direction on the wind's compass, which carries one of each. */
const labelFor = (panel: Panel, which: Cardinal): HTMLButtonElement => {
  const found = panel.windCompass.labels.get(which)
  if (!found) {
    throw new Error(`the compass carries no label for ${which}`)
  }
  return found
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

  /** At the bottom of its track the gravity is off rather than very weak. */
  test('turns the gravity off at the bottom of its track', () => {
    const { panel, state, page } = bound({ g: 1 })
    slide(panel.grav, 0)
    strictEqual(state.g, 0)
    page.close()
  })

  /**
   * A finger dragging past one gravity lands on it rather than beside it,
   * which a value set any other way does not.
   */
  test('snaps a dragged gravity to one gravity', () => {
    const page = openPage()
    const panel = findPanel(page.doc)
    const state = initial()
    bindPanel(panel, state, {
      dirty: () => {},
      halt: () => {},
      go: () => {},
      dragging: () => true,
      refresh: () => {},
      speak: () => {},
    })
    slide(panel.grav, ONE_G + 0.01)
    strictEqual(state.g, 1)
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
    for (const [mark, air] of [
      [panel.clearMark, CLEAR],
      [panel.lightMistMark, LIGHT_MIST],
      [panel.mistMark, MIST],
      [panel.heavyMistMark, HEAVY_MIST],
    ] as const) {
      mark.click()
      strictEqual(state.air, air, mark.id)
    }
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

  /**
   * The sphere of view is an inset of its own, as the map is, so it is shown
   * and hidden from its own button rather than from the controls panel.
   */
  test('folds the sphere away from its own button and back', () => {
    const { panel, state, settle, page } = bound({ ball: 1 })
    panel.sphereFold.click()
    strictEqual(state.ball, 0)
    settle()
    ok(panel.ballBox.classList.contains('min'))
    strictEqual(panel.sphereFold.getAttribute('aria-expanded'), 'false')
    panel.sphereFold.click()
    strictEqual(state.ball, 1)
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

  /**
   * The toggle stands on the frame whether the panel is open or shut, so it
   * is the only thing on the frame that says which of the two the page is in.
   */
  test('wears whether the panel is open, and says what a press would do', () => {
    const { panel, settle, page } = bound({ shut: 1 })
    settle()
    strictEqual(panel.open.getAttribute('aria-pressed'), 'false')
    strictEqual(panel.open.getAttribute('aria-label'), EN.ui.controls)
    panel.open.click()
    settle()
    strictEqual(panel.open.getAttribute('aria-pressed'), 'true')
    strictEqual(panel.open.getAttribute('aria-label'), EN.ui.hideControls)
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

  test('folds the card down to its button and back', () => {
    const { panel, state, settle, page } = bound()
    panel.minimise.click()
    strictEqual(state.min, 1)
    settle()
    ok(panel.card.classList.contains('min'))
    panel.minimise.click()
    strictEqual(state.min, 0)
    page.close()
  })
})

describe('the ground and the views', () => {
  test('picks the ground the buttons offer', () => {
    const { panel, state, calls, page } = bound()
    for (const [value, world] of [
      ['2', 2],
      ['1', 1],
      ['0', 0],
    ] as const) {
      panel.world.querySelector(`button[data-v="${value}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      strictEqual(state.world, world)
    }
    strictEqual(calls.dirty, 3)
    page.close()
  })

  /** A press on the gap between two buttons names no ground. */
  test('ignores a press that lands beside a button', () => {
    const { panel, state, calls, page } = bound({ world: 0 })
    panel.world.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    strictEqual(state.world, 0)
    strictEqual(calls.dirty, 0)
    page.close()
  })

  /**
   * A press can land on a run of text rather than on an element, which names
   * no button either.
   */
  test('ignores a press that lands on a run of text', () => {
    const { panel, state, calls, page } = bound({ world: 0 })
    const text = page.doc.createTextNode(' ')
    panel.world.append(text)
    text.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    strictEqual(state.world, 0)
    strictEqual(calls.dirty, 0)
    page.close()
  })

  /**
   * Each parallel view sets the camera to one of the four the buttons name,
   * and every one of them is a parallel projection, which `b` at 1 is.
   */
  test('turns the camera to each parallel view', () => {
    for (const [value, yaw, pitch] of [
      ['iso', 45, ISOMETRIC_PITCH],
      ['under', 45, -ISOMETRIC_PITCH],
      ['top', 0, -90],
      ['edge', 0, 0],
    ] as const) {
      const { panel, state, page } = bound({ b: 0, h: 1.7, x: 0, z: 0 })
      panel.views.querySelector(`button[data-v="${value}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      strictEqual(state.b, 1, value)
      strictEqual(state.yaw, yaw, value)
      ok(Math.abs(state.pitch - pitch) < 1e-9, `${value}: ${state.pitch}`)
      page.close()
    }
  })

  /**
   * Seen edge-on the plane is one line, so the focus point sits on it. The
   * camera starts parallel, where the retreat that would zero the focus point
   * on its own way does not run.
   */
  test('puts the focus point on the plane for the edge-on view', () => {
    const { panel, state, page } = bound({ b: 1, Fy: 40 })
    panel.views.querySelector('button[data-v="edge"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    strictEqual(state.Fy, 0)
    page.close()
  })

  /**
   * A camera at the eye is moved back to see anything at all, and from near
   * the painted square it is moved to the view of the square rather than to
   * wherever it happened to be standing.
   */
  test('retreats a camera that was at the eye', () => {
    const { panel, state, page } = bound({ b: 0, h: 1.7, x: 2, z: 2 })
    panel.views.querySelector('button[data-v="iso"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    strictEqual(state.D, 70)
    page.close()
  })

  test('leaves a camera far from the square looking at what is in front of it', () => {
    const { panel, state, page } = bound({ b: 0, h: 1.7, x: 4000, z: 0 })
    panel.views.querySelector('button[data-v="top"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    ok(state.x !== SQUARE_VIEW.x || state.z !== SQUARE_VIEW.z, 'it should not have jumped to the square')
    page.close()
  })

  /** A field of view far from the middle of its range is brought back to 50. */
  test('brings a wide field of view back', () => {
    const { panel, state, page } = bound({ b: 0, fov: 110 })
    panel.views.querySelector('button[data-v="iso"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    strictEqual(state.fov, 50)
    page.close()
  })

  test('ignores a press that names no view', () => {
    const { panel, state, page } = bound({ b: 0 })
    panel.views.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    strictEqual(state.b, 0)
    page.close()
  })
})

describe('the remaining controls', () => {
  test('sets the air from its slider', () => {
    const { panel, state, page } = bound()
    slide(panel.air, 0.7)
    ok(Math.abs(state.air - 0.7) < 1e-9, `air: ${state.air}`)
    page.close()
  })

  /**
   * Away from the eye the first slider is the frame's own height, which the
   * camera distance carries at a fixed field of view.
   */
  test('sets the frame height rather than the eye height for a retreated camera', () => {
    const { panel, state, page } = bound({ b: 0.5, D: 70, fov: 50, h: 1.7 })
    slide(panel.size, frameTo(30))
    ok(Math.abs(state.D - 30 / (2 * Math.tan((50 * Math.PI) / 360))) < 1e-6, `distance: ${state.D}`)
    strictEqual(state.h, 1.7)
    page.close()
  })

  /**
   * The horizon mark sets the pull a static observer feels just above the
   * horizon of a black hole of the Sun's mass, where this model's light turns
   * back at twice the hole's radius.
   */
  test('sets a solar-mass horizon from its mark', () => {
    const { panel, state, page } = bound({ g: 1 })
    panel.horizonMark.click()
    ok(Math.abs(state.g - HORIZON_GRAVITY) < 1e-6 * HORIZON_GRAVITY, `gravity: ${state.g}`)
    page.close()
  })

  test('sets one gravity from its button', () => {
    const { panel, state, page } = bound({ g: 0 })
    panel.oneG.click()
    strictEqual(state.g, 1)
    page.close()
  })

  test('turns a flag on and off from its checkbox', () => {
    const { panel, state, page } = bound({ stars: 0 })
    const box = panel.checks.get('stars')
    ok(box)
    box.checked = true
    box.dispatchEvent(new Event('change', { bubbles: true }))
    strictEqual(state.stars, 1)
    box.checked = false
    box.dispatchEvent(new Event('change', { bubbles: true }))
    strictEqual(state.stars, 0)
    page.close()
  })
})

describe('writing the state back', () => {
  /** A slider the viewer is holding keeps the value their finger set. */
  test('leaves a slider alone while it is being dragged', () => {
    const page = openPage()
    const panel = findPanel(page.doc)
    const state = Object.assign(initial(), { b: 0, h: 19.5 })
    panel.size.value = '0.123'
    panel.size.focus()
    refresh(panel, EN, state, { ...READY, dragging: true })
    strictEqual(panel.size.value, '0.123')
    refresh(panel, EN, state, READY)
    ok(Math.abs(Number(panel.size.value) - heightTo(19.5)) < 1e-6)
    page.close()
  })

  /** The ground mark says nothing once the slider is a frame height. */
  test('hides the height marks for a retreated camera', () => {
    const { panel, page } = bound({ b: 0.5, D: 70 })
    refresh(panel, EN, Object.assign(initial(), { b: 0.5, D: 70 }), READY)
    strictEqual(panel.heightMarks.style.visibility, 'hidden')
    page.close()
  })

  /** A view button shows as pressed while the camera is in that view. */
  test('marks the view the camera is in', () => {
    const { panel, page } = bound()
    const state = Object.assign(initial(), { b: 1, yaw: 0, pitch: -90 })
    refresh(panel, EN, state, READY)
    strictEqual(panel.views.querySelector('button[data-v="top"]')?.getAttribute('aria-pressed'), 'true')
    strictEqual(panel.views.querySelector('button[data-v="iso"]')?.getAttribute('aria-pressed'), 'false')
    page.close()
  })

  /**
   * The sphere of view is folded away by a class on its box rather than by
   * hiding the box, because the button that brings it back sits in that box
   * and has to stay where it is.
   */
  test('folds the sphere of view away and keeps its button', () => {
    const { panel, page } = bound()
    refresh(panel, EN, Object.assign(initial(), { ball: 0 }), READY)
    ok(panel.ballBox.classList.contains('min'))
    strictEqual(panel.sphereFold.getAttribute('aria-expanded'), 'false')
    refresh(panel, EN, Object.assign(initial(), { ball: 1 }), READY)
    ok(!panel.ballBox.classList.contains('min'))
    strictEqual(panel.sphereFold.getAttribute('aria-expanded'), 'true')
    page.close()
  })
})

describe('reading the markup', () => {
  /**
   * The page and the panel are written apart, so a control that goes missing
   * or changes kind is caught when the panel is read rather than when a
   * viewer presses it.
   */
  test('says which element is missing', () => {
    for (const id of ['fov', 'wfarrow']) {
      const page = openPage()
      page.doc.getElementById(id)?.remove()
      throws(() => findPanel(page.doc), new RegExp(`no element with the id ${id}`))
      page.close()
    }
  })

  test('says which element is not the kind it has to be', () => {
    for (const [id, complaint] of [
      ['fov', /fov is not an input/],
      ['next', /next is not a button/],
      ['mini', /mini is not a canvas/],
      ['pick', /pick is not a details/],
      ['fovo', /fovo is not an output/],
    ] as const) {
      const page = openPage()
      const found = page.doc.getElementById(id)
      ok(found)
      const stand = page.doc.createElement('section')
      stand.id = id
      // The stand-in keeps the children, because the panel reads some of them
      // by their own id and would otherwise report one of those missing.
      stand.append(...found.childNodes)
      found.replaceWith(stand)
      throws(() => findPanel(page.doc), complaint)
      page.close()
    }
  })
})

describe('the language menu', () => {
  /** A menu left open covers the plane, so a press anywhere else shuts it. */
  test('shuts when a press lands outside it', () => {
    const { panel, page } = bound()
    panel.pick.open = true
    page.doc.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    strictEqual(panel.pick.open, false)
    page.close()
  })

  test('stays open for a press inside it', () => {
    const { panel, page } = bound()
    panel.pick.open = true
    panel.langs.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    strictEqual(panel.pick.open, true)
    page.close()
  })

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

  /** A section the viewer folds is written to the state the store keeps. */
  test('records a folded section', () => {
    const { panel, state, calls, page } = bound()
    const sky = panel.sections.get('sky')
    ok(sky, 'the panel should hold a sky section')
    sky.open = false
    sky.dispatchEvent(new Event('toggle'))
    strictEqual(state.folded, 'sky')
    ok(calls.dirty > 0, 'folding a section should ask for the state to be written')
    sky.open = true
    sky.dispatchEvent(new Event('toggle'))
    strictEqual(state.folded, '')
    page.close()
  })

  test('folds every section the state names', () => {
    const { panel, settle, page } = bound({ folded: 'ground sky' })
    settle()
    deepStrictEqual(
      [...panel.sections].filter(([, section]) => !section.open).map(([name]) => name),
      ['ground', 'sky'],
    )
    page.close()
  })

  /** A list the panel cannot read leaves every section as the markup draws it. */
  test('opens every section where the state names none it knows', () => {
    const { panel, settle, page } = bound({ folded: 'trains' })
    settle()
    strictEqual(
      [...panel.sections.values()].every(section => section.open),
      true,
    )
    page.close()
  })

  test('picks the grid from its buttons', () => {
    const { panel, state, page } = bound()
    for (const [v, grid] of [
      ['0', 0],
      ['1', 1],
      ['2', 2],
      ['3', 3],
    ] as const) {
      const button = panel.grid.querySelector(`button[data-v="${v}"]`)
      ok(button, `the panel should offer a grid button for ${v}`)
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      strictEqual(state.grid, grid)
    }
    page.close()
  })

  /** Nothing is drawn to make stronger where the grid is off. */
  test('stops the strength being set where the grid is off', () => {
    const { panel, settle, page } = bound({ grid: 0 })
    settle()
    strictEqual(panel.gridInk.disabled, true)
    strictEqual(panel.gridPlain.disabled, true)
    page.close()
  })

  test('sets the strength the page draws the grid at from its mark', () => {
    const { panel, state, page } = bound({ gridInk: 2.5 })
    panel.gridPlain.click()
    strictEqual(state.gridInk, 1)
    page.close()
  })

  test('sets each wind its marks name', () => {
    const { panel, state, page } = bound()
    for (const [mark, speed] of [
      [panel.breezeMark, GENTLE_BREEZE],
      [panel.freshMark, FRESH_BREEZE],
      [panel.galeMark, STRONG_GALE],
      [panel.stormMark, STORM],
    ] as const) {
      mark.click()
      strictEqual(state.wind, speed)
    }
    page.close()
  })

  /** Each label of the compass sets the wind to blow from the direction it names. */
  test('sets each bearing its compass labels name', () => {
    const { panel, state, page } = bound()
    for (const [which, from] of [
      ['north', 0],
      ['east', 90],
      ['south', 180],
      ['west', 270],
    ] as const) {
      labelFor(panel, which).click()
      strictEqual(state.windFrom, from, which)
    }
    page.close()
  })

  /** The wind's slider runs from still to the strongest the page blows. */
  test('reads the wind off its slider', () => {
    const { panel, state, calls, page } = bound()
    panel.wind.value = '1'
    panel.wind.dispatchEvent(new Event('input'))
    strictEqual(state.wind, WIND_TOP)
    panel.wind.value = '0'
    panel.wind.dispatchEvent(new Event('input'))
    strictEqual(state.wind, 0)
    ok(calls.dirty > 0, 'setting the wind should ask for a frame')
    page.close()
  })

  /** The compass is drawn for a range, and that range is what a keyboard sets. */
  test('reads the bearing off the range in degrees', () => {
    const { panel, state, page } = bound()
    panel.windCompass.range.value = '123'
    panel.windCompass.range.dispatchEvent(new Event('input'))
    strictEqual(state.windFrom, 123)
    page.close()
  })

  test('puts the wind on its slider and the bearing on its range', () => {
    const { panel, settle, page } = bound({ wind: STORM, windFrom: 200 })
    settle()
    ok(Math.abs(Number(panel.wind.value) - STORM / WIND_TOP) < 0.002, panel.wind.value)
    strictEqual(panel.windCompass.range.value, '200')
    page.close()
  })
})

describe("the wind's compass", () => {
  /**
   * The arrow runs away from the source, so a wind from the west points east.
   * The outline starts at the arrow's own point, which is what the first
   * corner of the path the page draws is.
   */
  test('draws the arrow from where the wind comes from', () => {
    const { panel, settle, page } = bound({ windFrom: 270, yaw: 0 })
    settle()
    const drawn = panel.windCompass.arrow.getAttribute('d') ?? ''
    const tip = /^M(?<x>[\d.]+) (?<y>[\d.]+)L/.exec(drawn)?.groups
    ok(tip, `the page drew ${drawn}`)
    ok(Number(tip['x']) > BOX / 2, `the arrow points at ${tip['x']}`)
    ok(Math.abs(Number(tip['y']) - BOX / 2) < 0.01, `the arrow points at ${tip['y']} down`)
    page.close()
  })

  test('rides the labels round as the viewer turns', () => {
    const { panel, state, settle, page } = bound({ yaw: 0 })
    const north = labelFor(panel, 'north')
    settle()
    ok(Math.abs(Number.parseFloat(north.style.left) - 50) < 0.01, `north sits across at ${north.style.left}`)
    ok(Number.parseFloat(north.style.top) < 50, `north sits down at ${north.style.top}`)
    state.yaw = asDegrees(90)
    settle()
    ok(Number.parseFloat(north.style.left) < 50, `facing east, north sits across at ${north.style.left}`)
    ok(Math.abs(Number.parseFloat(north.style.top) - 50) < 0.01, `facing east, north sits down at ${north.style.top}`)
    page.close()
  })

  /** A number says nothing about which direction it is, so the range says both. */
  test('gives the range the sentence the readout shows', () => {
    const { panel, settle, page } = bound({ windFrom: 241 })
    settle()
    const said = panel.windCompass.range.getAttribute('aria-valuetext')
    ok(said !== null && said !== '', 'the range says nothing')
    strictEqual(said, panel.windFromOut.value)
    page.close()
  })

  test('drags the root to where the wind comes from', () => {
    const { panel, state, calls, page } = bound({ windFrom: 270, yaw: 0 })
    const compass = laidOut(panel, SIZE)
    const { root } = arrowOf(SIZE, asDegrees(270), asDegrees(0))
    compass.dispatchEvent(press('pointerdown', root[0], root[1]))
    compass.dispatchEvent(press('pointermove', 100, 40))
    strictEqual(state.windFrom, 0)
    compass.dispatchEvent(press('pointermove', 160, 100))
    strictEqual(state.windFrom, 90)
    ok(calls.halt > 0, 'a travelling camera should stop')
    page.close()
  })

  /** Dragging the point pushes the wind along rather than turning it back. */
  test('drags the point to where the wind blows', () => {
    const { panel, state, page } = bound({ windFrom: 270, yaw: 0 })
    const compass = laidOut(panel, SIZE)
    const { point } = arrowOf(SIZE, asDegrees(270), asDegrees(0))
    compass.dispatchEvent(press('pointerdown', point[0], point[1]))
    compass.dispatchEvent(press('pointermove', 100, 40))
    strictEqual(state.windFrom, 180)
    page.close()
  })

  test('leaves the bearing alone for a press in the middle', () => {
    const { panel, state, page } = bound({ windFrom: 270, yaw: 0 })
    const compass = laidOut(panel, SIZE)
    compass.dispatchEvent(press('pointerdown', 104, 97))
    compass.dispatchEvent(press('pointermove', 100, 40))
    strictEqual(state.windFrom, 270)
    page.close()
  })

  /** A label sets the direction it names, so a press on one starts no drag. */
  test('leaves the bearing alone for a press on a label', () => {
    const { panel, state, page } = bound({ windFrom: 270, yaw: 0 })
    const compass = laidOut(panel, SIZE)
    labelFor(panel, 'east').dispatchEvent(press('pointerdown', 20, 20))
    compass.dispatchEvent(press('pointermove', 100, 40))
    strictEqual(state.windFrom, 270)
    page.close()
  })

  test('stops following the pointer once it is let go', () => {
    const { panel, state, page } = bound({ windFrom: 270, yaw: 0 })
    const compass = laidOut(panel, SIZE)
    const { root } = arrowOf(SIZE, asDegrees(270), asDegrees(0))
    compass.dispatchEvent(press('pointerdown', root[0], root[1]))
    compass.dispatchEvent(press('pointermove', 100, 40))
    compass.dispatchEvent(press('pointerup', 100, 40))
    compass.dispatchEvent(press('pointermove', 160, 100))
    strictEqual(state.windFrom, 0)
    page.close()
  })

  test('stops following a pointer the browser takes away', () => {
    const { panel, state, page } = bound({ windFrom: 270, yaw: 0 })
    const compass = laidOut(panel, SIZE)
    const { root } = arrowOf(SIZE, asDegrees(270), asDegrees(0))
    compass.dispatchEvent(press('pointerdown', root[0], root[1]))
    compass.dispatchEvent(press('pointercancel', root[0], root[1]))
    compass.dispatchEvent(press('pointermove', 100, 40))
    strictEqual(state.windFrom, 270)
    page.close()
  })
})

describe('the controls toggle', () => {
  /**
   * The tool bar's button both opens the panel and hides it, so a reader who
   * opened the panel from that button closes it from the same place.
   */
  test('hides the panel it opened', () => {
    const { page, panel, state } = bound({ shut: 1 })
    panel.open.click()
    strictEqual(state.shut, 0)
    panel.open.click()
    strictEqual(state.shut, 1)
    page.close()
  })

  /** The panel's own close button still hides it, which is the only way out of a sheet. */
  test('leaves the close button inside the panel hiding it', () => {
    const { page, panel, state } = bound({ shut: 0 })
    panel.close.click()
    strictEqual(state.shut, 1)
    page.close()
  })
})
