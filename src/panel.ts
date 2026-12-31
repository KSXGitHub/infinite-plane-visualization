/**
 * The control panel: the elements, what they say, and what they do.
 *
 * Every control writes straight into the sandbox state and asks for a redraw.
 * Reading goes the other way: `refresh` puts the state back into the panel
 * after each frame, because moving with the keys or travelling to a tour stop
 * changes values the panel shows.
 *
 * A slider being dragged is left alone, since writing its own value back would
 * fight the drag.
 */

import {
  frame,
  frameAt,
  frameTo,
  fovAt,
  fovTo,
  gravityAt,
  gravityTo,
  heightAt,
  heightTo,
  offGround,
  ONE_G,
  setFrame,
  visibility,
} from './scales.ts'
import { H, L, latch, setB } from './camera.ts'
import { deg, dist, gfmt, sig } from './words.ts'
import { type Flag, flag, type Sandbox, type World } from './state.ts'
import { STOPS } from './tour.ts'
import { SQUARE_VIEW } from './world.ts'

/** The fields of the sandbox a checkbox sets. */
type FlagKey = { [K in keyof Sandbox]: Sandbox[K] extends Flag ? K : never }[keyof Sandbox]

/** The `data-v` values of the parallel-view buttons. */
export type ViewName = 'iso' | 'under' | 'top' | 'edge'

const VIEW_NAMES: readonly ViewName[] = ['iso', 'under', 'top', 'edge']

const isViewName = (v: string | undefined): v is ViewName => VIEW_NAMES.some(name => name === v)

const isWorld = (n: number): n is World => n === 0 || n === 1 || n === 2

/** The button a click landed on, or nothing where it landed beside one. */
const buttonOf = (e: Event): HTMLElement | null => (e.target instanceof Element ? e.target.closest('button') : null)

/** How far from a view's exact angles still counts as being in that view. */
const EXACT = 0.01

/** The isometric pitch: looking down the body diagonal of a cube. */
export const ISOMETRIC_PITCH = -35.264

export interface Panel {
  readonly sizeLabel: HTMLElement
  readonly size: HTMLInputElement
  readonly sizeOut: HTMLOutputElement
  readonly groundMark: HTMLElement
  readonly fov: HTMLInputElement
  readonly fovOut: HTMLOutputElement
  readonly proj: HTMLInputElement
  readonly projOut: HTMLOutputElement
  readonly grav: HTMLInputElement
  readonly gravOut: HTMLOutputElement
  readonly gravHint: HTMLElement
  readonly oneG: HTMLButtonElement
  readonly air: HTMLInputElement
  readonly airOut: HTMLOutputElement
  readonly world: HTMLElement
  readonly views: HTMLElement
  readonly skyHint: HTMLElement
  readonly ballBox: HTMLElement
  readonly stage: HTMLElement
  readonly read: HTMLElement
  readonly card: HTMLElement
  readonly minimise: HTMLButtonElement
  readonly title: HTMLElement
  readonly note: HTMLElement
  readonly count: HTMLElement
  readonly next: HTMLButtonElement
  readonly prev: HTMLButtonElement
  readonly close: HTMLButtonElement
  readonly open: HTMLButtonElement
  readonly perf: HTMLElement
  readonly r1: HTMLElement
  readonly r2: HTMLElement
  readonly r3: HTMLElement
  /** The overlay switches and the life and sky switches, by the field they set. */
  readonly checks: ReadonlyMap<FlagKey, HTMLInputElement>
}

/** Which checkbox sets which field of the sandbox. */
const CHECKS: readonly (readonly [string, FlagKey])[] = [
  ['oeye', 'eye'],
  ['osq', 'sq'],
  ['oball', 'ball'],
  ['kstars', 'stars'],
  ['kplanets', 'planets'],
  ['kgalaxies', 'galaxies'],
  ['knames', 'names'],
  ['kshift', 'shift'],
  ['ktraffic', 'traffic'],
  ['kships', 'ships'],
  ['kbirds', 'birds'],
  ['ksea', 'sea'],
  ['kplants', 'plants'],
  ['kmove', 'move'],
]

const byId = (doc: Document, id: string): HTMLElement => {
  const found = doc.getElementById(id)
  if (!found) {
    throw new Error(`the page has no element with the id ${id}`)
  }
  return found
}

const inputById = (doc: Document, id: string): HTMLInputElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLInputElement)) {
    throw new Error(`the element ${id} is not an input`)
  }
  return found
}

const buttonById = (doc: Document, id: string): HTMLButtonElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLButtonElement)) {
    throw new Error(`the element ${id} is not a button`)
  }
  return found
}

const outputById = (doc: Document, id: string): HTMLOutputElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLOutputElement)) {
    throw new Error(`the element ${id} is not an output`)
  }
  return found
}

/** Find every control the panel drives. */
export const findPanel = (doc: Document): Panel => {
  const checks = new Map<FlagKey, HTMLInputElement>()
  for (const [id, key] of CHECKS) {
    checks.set(key, inputById(doc, id))
  }
  return {
    sizeLabel: byId(doc, 'sizel'),
    size: inputById(doc, 'size'),
    sizeOut: outputById(doc, 'sizeo'),
    groundMark: byId(doc, 'gm'),
    fov: inputById(doc, 'fov'),
    fovOut: outputById(doc, 'fovo'),
    proj: inputById(doc, 'proj'),
    projOut: outputById(doc, 'projo'),
    grav: inputById(doc, 'grav'),
    gravOut: outputById(doc, 'gravo'),
    gravHint: byId(doc, 'gravh'),
    oneG: buttonById(doc, 'g1'),
    air: inputById(doc, 'air'),
    airOut: outputById(doc, 'airo'),
    world: byId(doc, 'world'),
    views: byId(doc, 'views'),
    skyHint: byId(doc, 'skyh'),
    ballBox: byId(doc, 'ballbox'),
    stage: byId(doc, 'stage'),
    read: byId(doc, 'read'),
    card: byId(doc, 'card'),
    minimise: buttonById(doc, 'tmin'),
    title: byId(doc, 'st'),
    note: byId(doc, 'sp'),
    count: byId(doc, 'sn'),
    next: buttonById(doc, 'next'),
    prev: buttonById(doc, 'prev'),
    close: buttonById(doc, 'close'),
    open: buttonById(doc, 'open'),
    perf: byId(doc, 'perf'),
    r1: byId(doc, 'r1'),
    r2: byId(doc, 'r2'),
    r3: byId(doc, 'r3'),
    checks,
  }
}

/** What the tour note says when the viewer has changed the setup themselves. */
export const FREE = {
  t: 'Exploring on your own',
  p: 'You have changed the setup, so the tour note is hidden. Press Next or Back to return to the tour.',
} as const

/** The note for the sandbox as it stands: the stop's own, or the free note. */
export const note = (state: Sandbox): { readonly t: string; readonly p: string } => {
  const stop = STOPS[state.stop]
  const own =
    (stop.s.world ?? 0) !== state.world ||
    (stop.s.b !== undefined && stop.s.b > 0) !== state.b > 0 ||
    (stop.s.g !== undefined && stop.s.g > 0) !== state.g > 0
  return own ? FREE : stop
}

/** What a frame's refresh needs beyond the state itself. */
export interface Status {
  /** Whether a sky catalogue failed to load. */
  readonly skyFailed: boolean
  /** Whether a catalogue the panel asked for has yet to arrive. */
  readonly skyLoading: boolean
  /** Whether a slider is being dragged, whose value is left alone. */
  readonly dragging: boolean
}

/** Put the state back into the panel. */
export const refresh = (panel: Panel, state: Sandbox, status: Status): void => {
  const doc = panel.size.ownerDocument
  const o = state.b > 0
  const g = L(state)
  const h = H(state)
  /** How far the bend drops over the frame, in metres. */
  const sag = (state.D * state.D) / 2 / g
  const set = (input: HTMLInputElement, v: number): void => {
    if (doc.activeElement !== input || !status.dragging) {
      input.value = String(v)
    }
  }

  panel.sizeLabel.textContent = o ? 'Frame height' : 'Eye height'
  panel.sizeOut.value = o ? dist(frame(state)) : h < 0 ? `${dist(-h)} below ground` : dist(h)
  set(panel.size, o ? frameTo(frame(state)) : heightTo(h))
  panel.groundMark.style.visibility = o ? 'hidden' : ''

  panel.fovOut.value = o ? '' : deg(state.fov)
  panel.fov.disabled = o
  set(panel.fov, fovTo(state.fov))

  panel.projOut.value = state.b === 1 ? 'infinite' : o ? `${sig(1 / (1 - state.b) ** 2, 3)}× farther` : 'at your eye'
  set(panel.proj, state.b)

  panel.gravOut.value = state.g === 0 ? 'off' : g === 0 ? 'paused' : gfmt(state.g)
  panel.grav.disabled = panel.oneG.disabled = state.world === 1
  set(panel.grav, gravityTo(state.g))
  panel.gravHint.textContent =
    state.world === 1
      ? 'Paused: only works on the plane.'
      : !g
        ? 'Uniform gravity over the whole plane, with unlimited time for light to arrive.'
        : `Light turns back over about ${dist(g)}. ${
            !o && state.h < h
              ? 'You cannot sink deeper than this: further down, light can no longer climb.'
              : o && state.pitch < -1 && sag < frame(state) / 800
                ? 'Across this view the bend is thinner than a pixel. Raise the strength or the frame height to see it.'
                : state.b === 1
                  ? 'Sight lines start side by side, then each one falls.'
                  : 'Light has had unlimited time to arrive.'
          }`

  panel.airOut.value = state.air > 0 ? `visibility ${dist(visibility(state))}` : 'none'
  set(panel.air, state.air)

  for (const b of panel.world.querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(Number(b.dataset.v) === state.world))
  }
  const quarter = ((state.yaw % 90) + 90) % 90
  const inView: Record<ViewName, boolean> = {
    iso: Math.abs(state.pitch - ISOMETRIC_PITCH) < EXACT && Math.abs(quarter - 45) < EXACT,
    under: Math.abs(state.pitch + ISOMETRIC_PITCH) < EXACT && Math.abs(quarter - 45) < EXACT,
    top: state.pitch === -90,
    edge: state.pitch === 0,
  }
  for (const b of panel.views.querySelectorAll('button')) {
    const name = b.dataset.v
    b.setAttribute('aria-pressed', String(state.b === 1 && isViewName(name) && inView[name]))
  }
  for (const [key, input] of panel.checks) {
    input.checked = Boolean(state[key])
  }

  panel.skyHint.textContent = status.skyFailed
    ? 'A sky catalogue could not be loaded. Reload the page to try again.'
    : status.skyLoading
      ? 'Loading the catalogues…'
      : state.stars || state.planets || state.galaxies
        ? 'Ground far from the Sun is dark. Turn all three off for a bright, bare grid.'
        : ''
  panel.ballBox.style.visibility = state.ball ? '' : 'hidden'
  panel.stage.style.setProperty('--rb', `${panel.read.offsetHeight}px`)

  panel.card.classList.toggle('min', Boolean(state.min))
  panel.minimise.textContent = state.min ? 'Expand' : 'Minimize'
  panel.minimise.setAttribute('aria-expanded', String(!state.min))
  const q = note(state)
  if (panel.title.textContent !== q.t) {
    panel.title.textContent = q.t
    panel.note.textContent = q.p
  }
  panel.count.textContent = `${state.stop + 1} of ${STOPS.length}`
}

/**
 * Put the camera into one of the parallel views.
 *
 * A standing eye first retreats to a focus point: the square where the viewer
 * is near it, and whatever is in front of them where they are not.
 */
export const toView = (state: Sandbox, v: ViewName): void => {
  if (state.b === 0) {
    if (Math.abs(state.h) > 2e3 || Math.hypot(state.x, state.z) > 500) {
      latch(state)
    } else {
      Object.assign(state, SQUARE_VIEW, { D: 70 })
    }
  }
  if (state.fov < 20 || state.fov > 80) {
    const w = frame(state)
    state.fov = 50
    setFrame(state, Math.max(w, 20))
  }
  state.b = 1
  if (v === 'iso') {
    state.yaw = 45
    state.pitch = ISOMETRIC_PITCH
  }
  if (v === 'under') {
    state.yaw = 45
    state.pitch = -ISOMETRIC_PITCH
  }
  if (v === 'top') {
    state.yaw = 0
    state.pitch = -90
  }
  if (v === 'edge') {
    state.yaw = 0
    state.pitch = 0
    state.Fy = 0
  }
}

/** What the panel asks the rest of the page to do. */
export interface Handlers {
  /** Something changed and the frame has to be drawn again. */
  readonly dirty: () => void
  /** A control was touched, so a travelling camera stops where it is. */
  readonly halt: () => void
  /** Go to a tour stop, counted from the one showing. */
  readonly go: (index: number) => void
  /** Whether a slider is being dragged, which `refresh` is told about. */
  readonly dragging: () => boolean
  /** Put the state back into the panel now. */
  readonly refresh: () => void
}

/** Wire every control to the state. */
export const bindPanel = (panel: Panel, state: Sandbox, on: Handlers): void => {
  const slider = (input: HTMLInputElement, fn: (v: number) => void): void => {
    input.addEventListener('input', () => {
      on.halt()
      fn(Number(input.value))
      on.dirty()
    })
  }
  slider(panel.size, v => {
    if (state.b) {
      setFrame(state, frameAt(v))
    } else {
      state.h = offGround(heightAt(v))
    }
  })
  slider(panel.fov, v => {
    state.fov = fovAt(v)
  })
  slider(panel.proj, v => setB(state, v))
  slider(panel.grav, v => {
    // A drag that lands within a sliver of the mark snaps to exactly 1 g.
    state.g = on.dragging() && Math.abs(v - ONE_G) < 0.014 ? 1 : v <= 0 ? 0 : gravityAt(v)
  })
  slider(panel.air, v => {
    state.air = v
  })
  panel.oneG.addEventListener('click', () => {
    state.g = 1
    on.dirty()
  })
  panel.oneG.style.left = `calc(11px + (100% - 22px)*${ONE_G})`

  panel.world.addEventListener('click', e => {
    const world = Number(buttonOf(e)?.dataset.v)
    if (isWorld(world)) {
      state.world = world
      on.dirty()
    }
  })
  panel.views.addEventListener('click', e => {
    const name = buttonOf(e)?.dataset.v
    if (!isViewName(name)) {
      return
    }
    on.halt()
    toView(state, name)
    on.dirty()
  })
  for (const [key, input] of panel.checks) {
    input.addEventListener('change', () => {
      state[key] = flag(input.checked)
      on.dirty()
    })
  }
  panel.next.addEventListener('click', () => on.go(state.stop + 1))
  panel.prev.addEventListener('click', () => on.go(state.stop - 1))
  panel.minimise.addEventListener('click', () => {
    state.min = state.min ? 0 : 1
    on.refresh()
    on.dirty()
  })
  const shut = (v: boolean): void => {
    panel.card.ownerDocument.body.classList.toggle('shut', v)
    on.dirty()
  }
  panel.close.addEventListener('click', () => shut(true))
  panel.open.addEventListener('click', () => shut(false))
}
