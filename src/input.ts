/**
 * Looking, moving and zooming: the pointer, the wheel, the keys and the
 * on-screen stick.
 *
 * Nothing here moves the viewer. The keys and the stick are recorded as they
 * are pressed, and the loop reads them once a frame and moves by however long
 * that frame took, so the speed does not depend on the frame rate.
 */

import { asDegrees, type Degrees } from './angle.ts'
import type { Sandbox } from './state.ts'
import { type Pressed, pressedSlider, putBack } from './sliding.ts'
import { turnedBy } from './viewing.ts'

/** What is being held down, which the loop reads once a frame. */
export interface Motion {
  readonly keys: ReadonlySet<string>
  /** Where the stick is pushed, from -1 to 1 on each axis. */
  readonly joy: readonly [number, number]
  /** Whether a slider is being dragged, whose value the panel leaves alone. */
  readonly dragging: boolean
}

/** What the input asks the rest of the page to do. */
export interface Handlers {
  readonly dirty: () => void
  /** A control was touched, so a travelling camera stops where it is. */
  readonly halt: () => void
  /** Zoom by a factor: the field of view, or the frame, depending on the camera. */
  readonly zoom: (factor: number) => void
  /** Put the state back into the panel now. */
  readonly refresh: () => void
}

/** The keys that move the viewer, which are the only ones taken. */
const MOVING = /^(Key[WASDQE]|Arrow\w+|Shift\w+)$/

/** How far from the stick's middle counts as fully pushed, in CSS pixels. */
const STICK_REACH = 40

/** How far the knob moves from the stick's middle, in CSS pixels. */
const KNOB_TRAVEL = 32

/** Half the stick's width in CSS pixels. */
const STICK_HALF = 52

/** How far one notch of a wheel that reports lines is, in pixels. */
const LINE = 20

/**
 * The field of view a taken pointer turns at where the camera is pulled back.
 *
 * A pulled-back camera has no field of view of its own, since its frame is
 * measured in metres, so one is chosen that turns at a comfortable rate.
 */
const TAKEN_FOV = asDegrees(60)

export class Input implements Motion {
  readonly keys = new Set<string>()
  joy: [number, number] = [0, 0]
  dragging = false
  private readonly pointers = new Map<number, [number, number]>()
  private pinch = 0
  /** Where the pitch was when the drag started, which is clamped on the way. */
  private restPitch: Degrees = asDegrees(0)
  /** Whether the pointer was the page's at the last move it reported. */
  private taken = false
  /** The slider a press is on, and the value it had when the press landed. */
  private pressed: Pressed | null = null

  /**
   * Wire the canvas, the window and the stick.
   *
   * `stick` is the element the knob sits in, whose first child is the knob.
   */
  bind(cv: HTMLCanvasElement, stick: HTMLElement, state: Sandbox, on: Handlers): void {
    const knob = stick.firstElementChild
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, [e.clientX, e.clientY])
      on.halt()
      this.pinch = 0
      this.restPitch = state.pitch
      cv.focus({ preventScroll: true })
    })
    cv.addEventListener('pointermove', e => {
      // With the pointer taken there is nothing to drag: the mouse moves the
      // view directly, and the same way it moves, so that looking right means
      // moving right. A drag turns the other way about, since the viewer has
      // hold of the scene rather than of their own head.
      if (cv.ownerDocument.pointerLockElement === cv) {
        const turn = (moved: number): number => turnedBy(moved, state.b ? TAKEN_FOV : state.fov, cv.clientHeight)
        on.halt()
        // The pitch carries on from where the view is, and then from itself,
        // because in parallel projection a view that snapped to level would
        // otherwise be read back as level and never leave it.
        if (!this.taken) {
          this.taken = true
          this.restPitch = state.pitch
        }
        state.yaw = asDegrees(state.yaw + turn(e.movementX))
        this.restPitch = asDegrees(Math.min(90, Math.max(-90, this.restPitch - turn(e.movementY))))
        state.pitch = state.b === 1 && Math.abs(this.restPitch) < 0.35 ? asDegrees(0) : this.restPitch
        on.dirty()
        return
      }
      this.taken = false
      const p = this.pointers.get(e.pointerId)
      if (!p) {
        return
      }
      const dx = e.clientX - p[0]
      const dy = e.clientY - p[1]
      p[0] = e.clientX
      p[1] = e.clientY
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()]
        const d = Math.hypot(a[0] - b[0], a[1] - b[1])
        if (this.pinch && d) {
          on.zoom(this.pinch / d)
        }
        this.pinch = d
        return
      }
      // A retreated camera turns at a fixed rate and the other way about, since
      // the viewer is dragging the scene rather than their own head.
      const k = state.b ? 0.3 : state.fov / cv.clientHeight
      const sense = state.b ? -1 : 1
      state.yaw = asDegrees(state.yaw - dx * k * sense)
      this.restPitch = asDegrees(Math.min(90, Math.max(-90, this.restPitch + dy * k * sense)))
      // In parallel projection a pitch of exactly 0 is the edge-on view, so a
      // drag that lands within a sliver of level snaps to it.
      state.pitch = state.b === 1 && Math.abs(this.restPitch) < 0.35 ? asDegrees(0) : this.restPitch
      on.dirty()
    })
    for (const n of ['pointerup', 'pointercancel'] as const) {
      cv.addEventListener(n, e => {
        this.pointers.delete(e.pointerId)
        this.pinch = 0
      })
    }
    cv.addEventListener(
      'wheel',
      e => {
        e.preventDefault()
        const d = e.deltaMode ? e.deltaY * LINE : e.deltaY
        on.zoom(Math.exp(Math.max(-60, Math.min(60, d)) * 0.002))
      },
      { passive: false },
    )

    const page = cv.ownerDocument.defaultView
    if (!page) {
      throw new Error('the page has no window to listen on')
    }
    page.addEventListener('keydown', e => {
      const onSlider = e.target instanceof HTMLInputElement && e.target.type === 'range'
      if (!MOVING.test(e.code) || e.ctrlKey || e.metaKey || e.altKey || (onSlider && e.code.startsWith('Arrow'))) {
        return
      }
      if (e.code.startsWith('Arrow')) {
        e.preventDefault()
      }
      if (!e.code.startsWith('Shift')) {
        on.halt()
      }
      this.keys.add(e.code)
      on.dirty()
    })
    page.addEventListener('keyup', e => {
      this.keys.delete(e.code)
    })
    page.addEventListener('blur', () => {
      this.keys.clear()
    })

    // A slider being dragged is left alone until the drag ends.
    page.addEventListener(
      'pointerdown',
      e => {
        this.pressed = pressedSlider(e.target)
        this.dragging = this.pressed !== null
      },
      true,
    )
    // The browser taking the pointer back is what says the press became a
    // scroll of the panel rather than a drag along the slider, and the press
    // had moved the slider before either was known.
    const ended = (taken: boolean): void => {
      if (this.pressed && taken) {
        putBack(this.pressed)
      }
      this.pressed = null
      if (this.dragging) {
        this.dragging = false
        on.refresh()
      }
    }
    page.addEventListener('pointerup', () => ended(false), true)
    page.addEventListener('pointercancel', () => ended(true), true)

    const push = (e: PointerEvent): void => {
      const b = stick.getBoundingClientRect()
      const x = (e.clientX - b.left - STICK_HALF) / STICK_REACH
      const y = (e.clientY - b.top - STICK_HALF) / STICK_REACH
      const l = Math.max(1, Math.hypot(x, y))
      this.joy = [x / l, y / l]
      if (knob instanceof HTMLElement) {
        knob.style.transform = `translate(${this.joy[0] * KNOB_TRAVEL}px,${this.joy[1] * KNOB_TRAVEL}px)`
      }
      on.halt()
      on.dirty()
    }
    stick.addEventListener('pointerdown', e => {
      stick.setPointerCapture(e.pointerId)
      push(e)
    })
    stick.addEventListener('pointermove', e => {
      if (stick.hasPointerCapture(e.pointerId)) {
        push(e)
      }
    })
    for (const n of ['pointerup', 'pointercancel'] as const) {
      stick.addEventListener(n, () => {
        this.joy = [0, 0]
        if (knob instanceof HTMLElement) {
          knob.style.transform = ''
        }
      })
    }
  }
}
