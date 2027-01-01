import { deepStrictEqual, ok, strictEqual, throws } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { type Handlers, Input } from '../src/input.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'
import { boxOf, elementIn, openPage, type Page } from './dom.ts'

/** What the handlers were asked to do, so a test can read it back. */
interface Calls {
  dirty: number
  halt: number
  refresh: number
  zoom: number[]
}

interface Wired {
  readonly page: Page
  readonly canvas: HTMLCanvasElement
  readonly stick: HTMLElement
  readonly state: Sandbox
  readonly calls: Calls
  readonly input: Input
}

/**
 * The page with the canvas, the window and the stick wired, as `src/app.ts`
 * wires them.
 *
 * A document with no layout reports a height of zero, so the canvas is given
 * one: a drag turns by the field of view over the height, and without a
 * height every drag would turn by an infinity.
 */
const wired = (fields: Setup = {}, height = 800): Wired => {
  const page = openPage()
  const canvas = elementIn(page, 'gl', HTMLCanvasElement)
  const stick = elementIn(page, 'stick', HTMLElement)
  Object.defineProperty(canvas, 'clientHeight', { value: height, configurable: true })
  const state = Object.assign(initial(), fields)
  const calls: Calls = { dirty: 0, halt: 0, refresh: 0, zoom: [] }
  const on: Handlers = {
    dirty: () => {
      calls.dirty++
    },
    halt: () => {
      calls.halt++
    },
    zoom: factor => {
      calls.zoom.push(factor)
    },
    refresh: () => {
      calls.refresh++
    },
  }
  const input = new Input()
  input.bind(canvas, stick, state, on)
  return { page, canvas, stick, state, calls, input }
}

/** A pointer event of that kind at that point on the page. */
const at = (kind: string, x: number, y: number, pointerId = 1): PointerEvent =>
  new PointerEvent(kind, { pointerId, clientX: x, clientY: y, bubbles: true })

describe('dragging to look', () => {
  /**
   * A drag turns the head, so a drag to the right brings into view what was
   * off to the left: the yaw falls by the angle the frame covers over the
   * pixels it is drawn in.
   */
  test('turns the head by the angle the drag covers', () => {
    const { canvas, state, page } = wired({ b: 0, fov: 80, yaw: 0, pitch: 0 })
    canvas.dispatchEvent(at('pointerdown', 400, 400))
    canvas.dispatchEvent(at('pointermove', 500, 450))
    ok(Math.abs(state.yaw - -10) < 1e-9, `yaw: ${state.yaw}`)
    ok(Math.abs(state.pitch - 5) < 1e-9, `pitch: ${state.pitch}`)
    page.close()
  })

  /** A retreated camera drags the scene rather than the head, so it turns the other way. */
  test('turns the other way about for a retreated camera', () => {
    const { canvas, state, page } = wired({ b: 0.5, yaw: 0, pitch: 0 })
    canvas.dispatchEvent(at('pointerdown', 400, 400))
    canvas.dispatchEvent(at('pointermove', 500, 400))
    ok(state.yaw > 0, `yaw: ${state.yaw}`)
    page.close()
  })

  /** Looking straight up or straight down is as far as the pitch goes. */
  test('stops at straight up and straight down', () => {
    const { canvas, state, page } = wired({ b: 0, fov: 80, pitch: 0 })
    canvas.dispatchEvent(at('pointerdown', 400, 400))
    canvas.dispatchEvent(at('pointermove', 400, 40000))
    strictEqual(state.pitch, 90)
    canvas.dispatchEvent(at('pointermove', 400, -40000))
    strictEqual(state.pitch, -90)
    page.close()
  })

  /**
   * In parallel projection a pitch of exactly zero is the edge-on view, where
   * the whole plane is one line, so a drag that lands within a sliver of
   * level snaps to it rather than leaving a sliver of ground showing.
   */
  test('snaps to edge-on in parallel projection', () => {
    const { canvas, state, page } = wired({ b: 1, pitch: 0.2 })
    canvas.dispatchEvent(at('pointerdown', 400, 400))
    canvas.dispatchEvent(at('pointermove', 400, 400.3))
    strictEqual(state.pitch, 0)
    page.close()
  })

  test('ignores a pointer that never went down', () => {
    const { canvas, state, calls, page } = wired({ yaw: 12 })
    canvas.dispatchEvent(at('pointermove', 500, 500))
    strictEqual(state.yaw, 12)
    strictEqual(calls.dirty, 0)
    page.close()
  })

  test('forgets a pointer once it lifts', () => {
    const { canvas, state, page } = wired({ b: 0, fov: 80, yaw: 0 })
    canvas.dispatchEvent(at('pointerdown', 400, 400))
    canvas.dispatchEvent(at('pointerup', 400, 400))
    canvas.dispatchEvent(at('pointermove', 500, 400))
    strictEqual(state.yaw, 0)
    page.close()
  })
})

describe('pinching and the wheel', () => {
  /** Two fingers drawn apart zoom in, which is a factor under one. */
  test('zooms by how far the two fingers moved apart', () => {
    const { canvas, calls, page } = wired()
    canvas.dispatchEvent(at('pointerdown', 400, 400, 1))
    canvas.dispatchEvent(at('pointerdown', 500, 400, 2))
    canvas.dispatchEvent(at('pointermove', 400, 400, 1))
    canvas.dispatchEvent(at('pointermove', 600, 400, 2))
    strictEqual(calls.zoom.length, 1)
    ok((calls.zoom[0] ?? 0) < 1, `factor: ${String(calls.zoom[0])}`)
    page.close()
  })

  test('zooms by the wheel', () => {
    const { canvas, calls, page } = wired()
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }))
    ok((calls.zoom[0] ?? 1) < 1, `factor: ${String(calls.zoom[0])}`)
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }))
    ok((calls.zoom[1] ?? 1) > 1, `factor: ${String(calls.zoom[1])}`)
    page.close()
  })

  /** A wheel that reports lines rather than pixels zooms by more per notch. */
  test('reads a wheel that counts lines', () => {
    const { canvas, calls, page } = wired()
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 3, deltaMode: 1, bubbles: true, cancelable: true }))
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 3, deltaMode: 0, bubbles: true, cancelable: true }))
    ok((calls.zoom[0] ?? 0) > (calls.zoom[1] ?? 0), `${String(calls.zoom[0])} vs ${String(calls.zoom[1])}`)
    page.close()
  })

  /** A wheel spun hard enough to overflow is held to what one spin can do. */
  test('holds a huge wheel to one spin', () => {
    const { canvas, calls, page } = wired()
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 1e9, bubbles: true, cancelable: true }))
    ok(Number.isFinite(calls.zoom[0]), `factor: ${String(calls.zoom[0])}`)
    ok(Math.abs((calls.zoom[0] ?? 0) - Math.exp(60 * 0.002)) < 1e-12)
    page.close()
  })
})

describe('the keys', () => {
  test('holds a key down until it is let go', () => {
    const { page, input, calls } = wired()
    const win = page.doc.defaultView
    ok(win)
    win.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    ok(input.keys.has('KeyW'))
    strictEqual(calls.halt, 1)
    win.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
    ok(!input.keys.has('KeyW'))
    page.close()
  })

  /** Shift runs rather than moves, so it leaves a travelling camera alone. */
  test('lets a travelling camera run on under shift', () => {
    const { page, input, calls } = wired()
    page.doc.defaultView?.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
    ok(input.keys.has('ShiftLeft'))
    strictEqual(calls.halt, 0)
    page.close()
  })

  test('ignores a key that moves nothing', () => {
    const { page, input } = wired()
    page.doc.defaultView?.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ' }))
    deepStrictEqual([...input.keys], [])
    page.close()
  })

  /** A shortcut belongs to the browser, so it is left alone. */
  test('ignores a key held with a modifier', () => {
    const { page, input } = wired()
    page.doc.defaultView?.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', ctrlKey: true }))
    page.doc.defaultView?.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', metaKey: true }))
    page.doc.defaultView?.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', altKey: true }))
    deepStrictEqual([...input.keys], [])
    page.close()
  })

  /** An arrow on a slider nudges the slider, so it does not also walk. */
  test('leaves an arrow on a slider to the slider', () => {
    const { page, input } = wired()
    const slider = page.doc.getElementById('fov')
    slider?.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', bubbles: true }))
    deepStrictEqual([...input.keys], [])
    page.close()
  })

  test('walks by an arrow away from a slider', () => {
    const { page, input } = wired()
    page.doc.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', bubbles: true, cancelable: true }))
    ok(input.keys.has('ArrowLeft'))
    page.close()
  })

  /** A window that loses focus never sees the key lift, so every key is dropped. */
  test('drops every key when the page loses focus', () => {
    const { page, input } = wired()
    const win = page.doc.defaultView
    win?.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    win?.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }))
    strictEqual(input.keys.size, 2)
    win?.dispatchEvent(new Event('blur'))
    strictEqual(input.keys.size, 0)
    page.close()
  })
})

describe('dragging a slider', () => {
  /** A slider being dragged is left alone until the drag ends. */
  test('marks a slider drag and asks for a refresh when it ends', () => {
    const { page, input, calls } = wired()
    const slider = page.doc.getElementById('fov')
    slider?.dispatchEvent(at('pointerdown', 0, 0))
    strictEqual(input.dragging, true)
    page.doc.body.dispatchEvent(at('pointerup', 0, 0))
    strictEqual(input.dragging, false)
    strictEqual(calls.refresh, 1)
    page.close()
  })

  test('asks for no refresh when no slider was dragged', () => {
    const { page, calls } = wired()
    page.doc.body.dispatchEvent(at('pointerdown', 0, 0))
    page.doc.body.dispatchEvent(at('pointerup', 0, 0))
    strictEqual(calls.refresh, 0)
    page.close()
  })

  /**
   * A press moves a slider to where the finger landed before the browser says
   * whether the gesture was a scroll of the panel, and taking the pointer
   * back is what says it was.
   */
  test('puts a slider back where a taken pointer found it', () => {
    const { page } = wired()
    const slider = elementIn(page, 'fov', HTMLInputElement)
    slider.value = '0.4'
    slider.dispatchEvent(at('pointerdown', 0, 0))
    slider.value = '0.9'
    page.doc.body.dispatchEvent(at('pointercancel', 0, 0))
    strictEqual(slider.value, '0.4')
    page.close()
  })

  test('leaves a slider where a drag that ran to its end left it', () => {
    const { page } = wired()
    const slider = elementIn(page, 'fov', HTMLInputElement)
    slider.value = '0.4'
    slider.dispatchEvent(at('pointerdown', 0, 0))
    slider.value = '0.9'
    page.doc.body.dispatchEvent(at('pointerup', 0, 0))
    strictEqual(slider.value, '0.9')
    page.close()
  })

  /** A pointer taken from anything else has no slider to put back. */
  test('puts nothing back where the press was on no slider', () => {
    const { page } = wired()
    const slider = elementIn(page, 'fov', HTMLInputElement)
    slider.value = '0.4'
    page.doc.body.dispatchEvent(at('pointerdown', 0, 0))
    slider.value = '0.9'
    page.doc.body.dispatchEvent(at('pointercancel', 0, 0))
    strictEqual(slider.value, '0.9')
    page.close()
  })

  /**
   * A pointer taken back after the press on a slider is over belongs to
   * something else, and the slider it would otherwise put back has moved
   * since under a hand that meant it.
   */
  test('puts nothing back once the press on the slider is over', () => {
    const { page } = wired()
    const slider = elementIn(page, 'fov', HTMLInputElement)
    slider.value = '0.4'
    slider.dispatchEvent(at('pointerdown', 0, 0))
    page.doc.body.dispatchEvent(at('pointerup', 0, 0))
    slider.value = '0.9'
    page.doc.body.dispatchEvent(at('pointercancel', 0, 0))
    strictEqual(slider.value, '0.9')
    page.close()
  })

  /** A press reads the value the slider has then, not one an earlier press read. */
  test('puts back the value the latest press found', () => {
    const { page } = wired()
    const slider = elementIn(page, 'fov', HTMLInputElement)
    slider.value = '0.4'
    slider.dispatchEvent(at('pointerdown', 0, 0))
    page.doc.body.dispatchEvent(at('pointerup', 0, 0))
    slider.value = '0.6'
    slider.dispatchEvent(at('pointerdown', 0, 0))
    slider.value = '0.9'
    page.doc.body.dispatchEvent(at('pointercancel', 0, 0))
    strictEqual(slider.value, '0.6')
    page.close()
  })
})

describe('the stick', () => {
  /**
   * The knob is pushed from the middle of the stick, which the test places at
   * 52 pixels in to match the half-width the code reads, and how far it is
   * pushed is held to the reach, so a push outside the stick is a full push
   * rather than a faster one.
   */
  test('pushes from the middle and holds to the reach', () => {
    const { stick, input, page } = wired()
    stick.getBoundingClientRect = () => boxOf(0, 0, 104, 104)
    stick.hasPointerCapture = () => true
    stick.dispatchEvent(at('pointerdown', 52, 52))
    deepStrictEqual(input.joy, [0, 0])
    stick.dispatchEvent(at('pointermove', 1000, 52))
    ok(Math.abs(input.joy[0] - 1) < 1e-9 && Math.abs(input.joy[1]) < 1e-9, `joy: ${String(input.joy)}`)
    stick.dispatchEvent(at('pointerup', 1000, 52))
    deepStrictEqual(input.joy, [0, 0])
    page.close()
  })

  /** A push short of the reach moves at that fraction of full speed. */
  test('pushes by a fraction when the push is short of the reach', () => {
    const { stick, input, page } = wired()
    stick.getBoundingClientRect = () => boxOf(0, 0, 104, 104)
    stick.hasPointerCapture = () => true
    stick.dispatchEvent(at('pointerdown', 72, 52))
    ok(Math.abs(input.joy[0] - 0.5) < 1e-9 && Math.abs(input.joy[1]) < 1e-9, `joy: ${String(input.joy)}`)
    page.close()
  })

  test('moves the knob with the push', () => {
    const { stick, page } = wired()
    stick.getBoundingClientRect = () => boxOf(0, 0, 104, 104)
    stick.hasPointerCapture = () => true
    const knob = stick.firstElementChild
    ok(knob instanceof HTMLElement)
    stick.dispatchEvent(at('pointerdown', 1000, 52))
    ok(knob.style.transform.startsWith('translate('), knob.style.transform)
    stick.dispatchEvent(at('pointercancel', 0, 0))
    strictEqual(knob.style.transform, '')
    page.close()
  })

  test('ignores a pointer the stick never captured', () => {
    const { stick, input, page } = wired()
    stick.getBoundingClientRect = () => boxOf(0, 0, 104, 104)
    stick.hasPointerCapture = () => false
    stick.dispatchEvent(at('pointermove', 1000, 52))
    deepStrictEqual(input.joy, [0, 0])
    page.close()
  })
})

describe('binding to a page', () => {
  /**
   * The keys are listened for on the window rather than the canvas, so a
   * canvas taken from a document with no window of its own has nothing to
   * bind to and says so rather than silently losing every key.
   */
  test('says when the canvas belongs to no window', () => {
    const page = openPage()
    const loose = page.doc.implementation.createHTMLDocument('')
    const canvas = loose.createElement('canvas')
    const stick = loose.createElement('div')
    stick.append(loose.createElement('i'))
    throws(() => {
      new Input().bind(canvas, stick, initial(), {
        dirty: () => {},
        halt: () => {},
        zoom: () => {},
        refresh: () => {},
      })
    }, /no window to listen on/)
    page.close()
  })
})

/** Say that the pointer is the canvas's, as a browser does once it grants it. */
const lockTo = (wired: Wired, element: Element | null): void => {
  Object.defineProperty(wired.page.doc, 'pointerLockElement', { value: element, configurable: true })
}

/** A mouse movement of that much, which a taken pointer reports instead of a place. */
const moved = (x: number, y: number): PointerEvent =>
  new PointerEvent('pointermove', { pointerId: 1, movementX: x, movementY: y, bubbles: true })

describe('looking with the pointer taken', () => {
  /**
   * With the pointer taken the mouse moves the view directly, so no button has
   * to be held: a movement turns the view with no press before it, which is
   * what a drag needs.
   */
  test('turns the view with no button held', () => {
    const it = wired({ b: 0, fov: 80, yaw: 0, pitch: 0 })
    lockTo(it, it.canvas)
    it.canvas.dispatchEvent(moved(400, 0))
    strictEqual(it.state.yaw, 40)
    it.page.close()
  })

  /**
   * The mouse and the view go the same way, which is the opposite of a drag:
   * moving right looks right, and moving forwards looks up.
   */
  test('looks the way the mouse moves', () => {
    const it = wired({ b: 0, fov: 80, yaw: 0, pitch: 0 })
    lockTo(it, it.canvas)
    it.canvas.dispatchEvent(moved(100, 100))
    ok(it.state.yaw > 0, `${it.state.yaw}`)
    ok(it.state.pitch < 0, `${it.state.pitch}`)
    it.page.close()
  })

  /** A view pointed straight up or down goes no further, as a dragged one does. */
  test('holds the pitch within a quarter turn either way', () => {
    const it = wired({ b: 0, fov: 80, pitch: 0 })
    lockTo(it, it.canvas)
    for (let push = 0; push < 20; push++) {
      it.canvas.dispatchEvent(moved(0, -400))
    }
    strictEqual(it.state.pitch, 90)
    for (let push = 0; push < 40; push++) {
      it.canvas.dispatchEvent(moved(0, 400))
    }
    strictEqual(it.state.pitch, -90)
    it.page.close()
  })

  /**
   * In parallel projection a pitch of exactly 0 is the edge-on view, which the
   * pitch has to be able to leave again: a view that snapped to level and then
   * read itself back as level would never move off it.
   */
  test('leaves the edge-on view again', () => {
    const it = wired({ b: 1, pitch: 0 })
    lockTo(it, it.canvas)
    for (let push = 0; push < 5; push++) {
      it.canvas.dispatchEvent(moved(0, -1))
    }
    ok(it.state.pitch !== 0, `the pitch stayed at ${it.state.pitch}`)
    it.page.close()
  })

  /** The pointer is the page's only while the browser says it is. */
  test('drags rather than looks once the pointer is given back', () => {
    const it = wired({ b: 0, fov: 80, yaw: 0, pitch: 0 })
    lockTo(it, null)
    it.canvas.dispatchEvent(moved(400, 0))
    strictEqual(it.state.yaw, 0)
    it.page.close()
  })

  /** A taken pointer on another element is not this canvas's to read. */
  test('leaves a pointer taken elsewhere alone', () => {
    const it = wired({ b: 0, fov: 80, yaw: 0 })
    lockTo(it, it.stick)
    it.canvas.dispatchEvent(moved(400, 0))
    strictEqual(it.state.yaw, 0)
    it.page.close()
  })

  /** A travelling camera stops where it is, as it does for a drag. */
  test('stops a travelling camera', () => {
    const it = wired({ b: 0, fov: 80 })
    lockTo(it, it.canvas)
    it.canvas.dispatchEvent(moved(10, 0))
    ok(it.calls.halt > 0)
    ok(it.calls.dirty > 0)
    it.page.close()
  })
})
